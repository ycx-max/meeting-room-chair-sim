"""CPU MuJoCo demonstration with a position-controlled contact tool."""
import base64
import gzip
import hashlib
from math import cos, pi, sin
from pathlib import Path
from xml.etree.ElementTree import Element, SubElement, tostring

import mujoco as mj
import numpy as np

from inputs import PHASES

N = PHASES[-1]
EDGE = 1.24
WALL = .19
ROOT = Path(__file__).resolve().parent
CAMERA = 'overview'
TOOL_Z = .82


def values(numbers):
    return ' '.join(map(str, numbers))


def box(parent, name, pos, size, color, **fields):
    return SubElement(parent, 'geom', name=name, type='box', pos=values(pos),
                      size=values(size), rgba=color, **fields)


def scene(centers, config):
    model = Element('mujoco', model='Two-chair narrow meeting room')
    SubElement(model, 'compiler', angle='radian')
    SubElement(model, 'option', timestep='.001', integrator='implicitfast', iterations='30')
    visual = SubElement(model, 'visual')
    SubElement(visual, 'global', offwidth='960', offheight='540')
    SubElement(visual, 'headlight', ambient='.45 .45 .45', diffuse='.5 .5 .5')
    world = SubElement(model, 'worldbody')
    SubElement(world, 'light', pos='1 -.8 3', dir='0 .15 -1', diffuse='.55 .53 .49')
    # Fixed oblique camera, with the two chairs arranged horizontally in view.
    SubElement(world, 'camera', name=CAMERA, pos='-1.35 -.65 2.65',
               xyaxes='0 -1 0 .64 0 .77', fovy='44')
    SubElement(world, 'geom', name='floor', type='plane', size='4 4 .1',
               rgba='.77 .82 .79 1', friction='.8 .005 .0001')
    box(world, 'wall', (WALL-.04,0,.29), (.04,1.62,.29), '.68 .75 .73 1')
    box(world, 'table', (EDGE+.45,0,.735), (.45,1.39,.028), '.77 .61 .42 1')
    for i, y in enumerate((-1.29,1.29)):
        for j, x in enumerate((EDGE+.1,EDGE+.79)):
            box(world, f'table_leg_{i}_{j}', (x,y,.355), (.028,.028,.355), '.43 .46 .43 1')
    for i, y in enumerate(centers):
        box(world, f'target_{i}', (1.30,y,.001), (.16,.24,.001), '.40 .68 .54 1',
            contype='0', conaffinity='0')
    for i, c in enumerate(config['chairs']):
        chair(world, i, c)
    robot = SubElement(world, 'body', name='robot', mocap='true')
    box(robot, 'robot_base', (0,0,.14), (.145,.12,.14), '.16 .25 .28 1', contype='0', conaffinity='0')
    box(robot, 'robot_body', (0,0,.6), (.085,.10,.31), '.23 .37 .41 1', contype='0', conaffinity='0')
    box(robot, 'robot_head', (0,0,1.02), (.066,.073,.069), '.23 .37 .41 1', contype='0', conaffinity='0')
    tool = SubElement(world, 'body', name='tool')
    act = SubElement(model,'actuator')
    for k, axis in enumerate(('1 0 0','0 1 0','0 0 1')):
        joint = f'tool_{k}'
        SubElement(tool,'joint', name=joint, type='slide', axis=axis, damping='10', armature='.02')
        SubElement(act,'position', joint=joint, kp='850', kv='20', forcerange='-75 75')
    SubElement(tool,'geom',name='pad',type='sphere',size='.035',mass='1.2',
               rgba='.22 .44 .48 1', friction='.8 .015 .001')
    return mj.MjModel.from_xml_string(tostring(model,encoding='unicode'))


def chair(world, i, c):
    color = ('.12 .42 .37 1', '.23 .42 .61 1')[i]
    root = SubElement(world,'body',name=f'chair_{i}', pos=values((c['x']/100,c['y']/100,0)))
    SubElement(root,'freejoint',name=f'root_{i}')
    box(root,f'pedestal_{i}',(0,0,.19),(.033,.033,.12),'.30 .34 .32 1',mass='4.5')
    for w in range(5):
        a = 2*pi*w/5
        x,y = .238*cos(a), .238*sin(a)
        SubElement(root,'geom',name=f'leg_{i}_{w}',type='capsule',size='.018',mass='.24',
                   fromto=values((0,0,.13,x,y,.09)),rgba='.29 .34 .33 1')
        fork = SubElement(root,'body',name=f'fork_{i}_{w}',pos=values((x,y,.045)))
        SubElement(fork,'joint',name=f'swivel_{i}_{w}',type='hinge',axis='0 0 1',
                   damping='.008',frictionloss='.004',armature='.001')
        SubElement(fork,'geom',type='capsule',size='.012',mass='.07',contype='0',conaffinity='0',
                   fromto='0 0 .035 -.027 0 0',rgba='.21 .23 .22 1')
        wheel = SubElement(fork,'body',name=f'wheel_{i}_{w}',pos='-.027 0 0')
        SubElement(wheel,'joint',name=f'roll_{i}_{w}',type='hinge',axis='0 1 0',
                   damping='.001',frictionloss='.007',armature='.0003')
        SubElement(wheel,'geom',name=f'tyre_{i}_{w}',type='cylinder',size='.045 .013',
                   euler='1.570796 0 0',mass='.095',rgba='.13 .15 .15 1',friction='.65 .005 .0001')
    seat = SubElement(root,'body',name=f'seat_{i}',euler=values((0,0,c['yaw']*pi/180)))
    SubElement(seat,'joint',name=f'seat_yaw_{i}',type='hinge',axis='0 0 1',
               damping='1.15',frictionloss='.40',armature='.06')
    box(seat,f'cushion_{i}',(0,0,.43),(.23,.235,.036),color,mass='3.2')
    for side in (-1,1):
        SubElement(seat,'geom',type='capsule',size='.02',mass='.34',rgba=color,
                   fromto=values((-.18,side*.226,.45,-.259,side*.226,.955)))
    for w in range(7):
        y = (w-3)*.062
        panel = SubElement(seat,'body',name=f'web_{i}_{w}',pos=values((-.258+abs(w-3)*.004,y,.79)))
        SubElement(panel,'joint',name=f'flex_{i}_{w}',type='slide',axis='1 0 0',
                   range='-.02 .038',stiffness=str(c['stiffness']),damping='6')
        box(panel,f'panel_{i}_{w}',(0,0,0),(.013,.030,.163),color,mass='.13')

    for geom in root.iter('geom'):
        if geom.get('contype')!='0':
            geom.set('contype',str(2 << i))
            geom.set('conaffinity',str(1 | (4 >> i)))


def slide(start, end, fraction):
    f = max(0.,min(1.,fraction))
    return start+(end-start)*(f*f*(3-2*f))


def seat_pose(sim, i):
    body = sim.body(f'seat_{i}')
    r = body.xmat.reshape(3,3)
    return np.array([*body.xpos[:2],np.arctan2(r[1,0],r[0,0])])


def tool_goal(t, pose, start_pose, center):
    x,y,yaw = pose
    sx,sy,angle = start_pose
    entry_y = sy-.258*sin(angle)
    tuck_x = max(WALL+.051,sx-.37)
    if t < 1.8:
        return tuck_x, entry_y, slide(1.15,TOOL_Z,t/1.8)
    offset = np.clip(.36*yaw+.50*(y-center),-.15,.15)
    contact_y = y-.258*sin(yaw)+offset
    if t < 9.6:
        drive = slide(tuck_x,1.028,(t-1.8)/7.8)
        # Bias the point opposite the yaw correction. Lift and reset after the push.
        return min(drive,x-.258*cos(yaw)+.085), contact_y, TOOL_Z
    if t < 10.4:
        return slide(x-.30,max(WALL+.055,x-.47),(t-9.6)/.8), contact_y, TOOL_Z
    return max(WALL+.055,x-.47), y, slide(TOOL_Z,1.15,(t-10.4)/1.4)


def resistance(model, i, c, active):
    for w in c['wheels']:
        roll = model.joint(f'roll_{i}_{w}').dofadr[0]
        turn = model.joint(f'swivel_{i}_{w}').dofadr[0]
        model.dof_frictionloss[roll] = .007*(c['gain'] if active and c['mode'] in ('drag','bind') else 1)
        model.dof_frictionloss[turn] = .004*(c['turn'] if active and c['mode'] in ('swivel','bind') else 1)


def landmarks(data, poses, centers, force, masks, keys):
    robot = data.mocap_pos[0,:2]
    tip = data.body('tool').xpos[:2]
    points = {'trunk':robot,'left_shoulder_pitch_link':robot+[0,.11],
              'left_elbow_pitch_link':.5*(robot+tip)+[-.06,.04],
              'left_wrist_roll_link':tip+[-.04,0],'grasp_site_left':tip,
              'right_shoulder_pitch_link':robot+[0,-.11],'right_elbow_pitch_link':robot+[-.07,-.15],
              'right_wrist_roll_link':robot+[0,-.19],'grasp_site_right':robot+[.03,-.20],
              'left_ankle_roll_link':robot+[.04,.07],'right_ankle_roll_link':robot+[.04,-.07],
              'yam_gripper_camera_mount_base_link_left':tip+[-.06,0]}
    packed = {'force':force*100,'stop1':masks[0],'stop2':masks[1]}
    for i, (p,pose) in enumerate(zip(('', 'next_'),poses,strict=True)):
        x,y,a = pose
        for w in range(5):
            wheel = data.body(f'wheel_{i}_{w}')
            fork = data.body(f'fork_{i}_{w}')
            points[p+f'wheel_{w}'] = wheel.xpos[:2]
            delta = wheel.xpos-fork.xpos
            packed[p+f'fork_{w}.angle'] = np.degrees(np.arctan2(delta[1],delta[0]))*10
        for w in range(7):
            points[p+f'web_{w}'] = data.body(f'web_{i}_{w}').xpos[:2]
        flex = max(float(data.joint(f'flex_{i}_{w}').qpos[0]) for w in range(7))
        for k,v in zip(('x','y','yaw','depth','lateral','flex'),
                       (x*1000,y*1000,np.degrees(a)*100,(x+.23*cos(a)-EDGE)*10000,
                        (y-centers[i])*10000,flex*100000),strict=True):
            packed[f'{i+1}.{k}'] = v
    for k,(x,y) in points.items():
        packed[k+'.x'],packed[k+'.y'] = x*1000,y*1000
    return np.clip(np.rint([packed[k] for k in keys]),-32767,32767).astype('<i2')


def run(config, preset, keys, publish):
    centers = preset['centers']
    m = scene(centers,config)
    d = mj.MjData(m)
    for i,c in enumerate(config['chairs']):
        for w in range(5):
            # The presets use different initial caster orientations, independent of the seat yaw.
            d.joint(f'swivel_{i}_{w}').qpos[0] = 0. if config['preset']==58 else sin((w+1)*(i+1)+config['preset'])*.7
    start_x,start_y = (config['robot'][a]/100 for a in ('x','y'))
    walk_y = config['chairs'][1]['y']/100-(config['chairs'][0]['y']/100-start_y)
    d.mocap_pos[0] = [start_x,start_y,0]
    mj.mj_forward(m,d)
    start = [seat_pose(d,i) for i in range(2)]
    pos = tool_goal(0,start[0],start[0],centers[0])
    for j in range(3):
        d.joint(f'tool_{j}').qpos[0] = pos[j]
    d.ctrl[:] = pos
    mj.mj_forward(m,d)
    pad = m.geom('pad').id
    force = np.zeros(N+1)
    roll = np.zeros((N+1,2,5))
    speed = np.zeros((N+1,2))
    stops = np.zeros((N+1,2),dtype=int)
    poses = np.zeros((N+1,2,3))
    qpos = np.empty((N+1,m.nq))
    mocap = np.empty((N+1,3))
    samples = np.empty((N+1,len(keys)),dtype='<i2')
    events = [dict(start=938*i+round(c['onset']*50),frames=round(c['duration']*50),
                   mode=c['mode'],wheels=c['wheels'],stiff=c['stiffness'])
              for i,c in enumerate(config['chairs'])]
    normal = np.empty(6)
    delay = config['trace']
    history = []
    for tick in range(N+1):
        poses[tick] = [seat_pose(d,i) for i in range(2)]
        qpos[tick],mocap[tick] = d.qpos,d.mocap_pos[0]
        if tick:
            speed[tick] = np.linalg.norm(poses[tick,:,:2]-poses[tick-1,:,:2],axis=1)*50
        for i,e in enumerate(events):
            for w in e['wheels']:
                roll[tick,i,w] = abs(d.joint(f'roll_{i}_{w}').qvel[0])
                if e['start'] <= tick < e['start']+e['frames'] and force[tick] > .05:
                    prior=roll[max(0,e['start']-10):e['start'],i,w].mean()
                    if prior>=1 and roll[tick,i,w]<.5 and speed[tick,i]<.025:
                        stops[tick,i] |= 1<<w
        samples[tick] = landmarks(d,poses[tick],centers,force[tick],stops[tick],keys)
        if tick%25==0:
            publish(tick,samples[tick].tolist(),events)
        if tick==N:
            break
        for i,e in enumerate(events):
            if tick in (e['start'],e['start']+e['frames']):
                resistance(m,i,config['chairs'][i],tick==e['start'])
        if 611<=tick<938:
            f=(tick-611)/327
            d.mocap_pos[0,1]=slide(start_y,walk_y,f)
            next_pos=tool_goal(0,poses[tick,1],start[1],centers[1])
            goal=[slide(d.ctrl[0],next_pos[0],min(1.,f*8)),
                  slide(start[0][1],next_pos[1],f),1.15]
        else:
            i=int(tick>=938)
            goal=tool_goal((tick-938*i)/50,poses[tick,i],start[i],centers[i])
        history.append(goal)
        d.ctrl[:] = history[max(0,tick-delay)]
        for _ in range(20):
            mj.mj_step(m,d)
            for k,c in enumerate(d.contact):
                if pad in c.geom and any(m.geom(g).name.startswith('panel_') for g in c.geom):
                    mj.mj_contactForce(m,d,k,normal)
                    force[tick+1]=max(force[tick+1],normal[0])
    chairs=[]
    for i,(first,last) in enumerate(((0,611),(938,N))):
        x,y,a=poses[-1,i]
        depth=(x+.23*cos(a)-EDGE)*100
        yaw=np.degrees(a)
        lateral=(y-centers[i])*100
        ok=bool(25<=depth<=40 and abs(yaw)<=4 and abs(lateral)<=5)
        stalled=0
        mask=stops[:,i]!=0
        for group in np.split(mask,np.flatnonzero(np.diff(mask))+1):
            if group.any():
                stalled=max(stalled,len(group)*20)
        chairs.append(dict(depth_cm=float(depth),yaw_deg=float(yaw),lateral_cm=float(lateral),stall_ms=stalled,
                           loaded_frames=int(np.count_nonzero(force[first:last]>.05)),strict=ok))
    checks={'full_episode':True,'first_push':chairs[0]['strict'],'second_push':chairs[1]['strict']}
    metrics=dict(strict=all(checks.values()),frames=N,checks=checks,chairs=chairs,other=[],
                 walk_cm=(walk_y-start_y)*100,model_calls=0,reason='horizon')
    delta = np.diff(samples,axis=0,prepend=np.zeros((1,len(keys)),dtype='<i2')).T.copy()
    sample = base64.b64encode(gzip.compress(delta.tobytes(),mtime=0)).decode()
    result = dict(sample=sample,digest=hashlib.sha256(samples.tobytes()).hexdigest(),metrics=metrics,
                  centers=centers,events=events,engine='mujoco-cpu')
    return result, m, qpos, mocap


def render(folder, model, qpos, mocap):
    import av
    from PIL import Image

    target=folder/'mujoco.mp4'
    temp=folder/'mujoco.part.mp4'
    d=mj.MjData(model)
    with mj.Renderer(model,height=540,width=960) as renderer, av.open(str(temp),'w',format='mp4') as movie:
        stream=movie.add_stream('libx264',rate=25)
        stream.width,stream.height,stream.pix_fmt=960,540,'yuv420p'
        stream.options={'preset':'veryfast','crf':'23'}
        for j in range(0,len(qpos),2):
            d.qpos[:],d.mocap_pos[0]=qpos[j],mocap[j]
            mj.mj_forward(model,d)
            renderer.update_scene(d,camera=CAMERA)
            pixels=renderer.render()
            if j==0:
                Image.fromarray(pixels).save(folder/'mujoco.jpg',quality=88)
            for packet in stream.encode(av.VideoFrame.from_ndarray(pixels,format='rgb24')):
                movie.mux(packet)
        for packet in stream.encode():
            movie.mux(packet)
    temp.replace(target)
    return dict(state='ready',seconds=len(range(0,len(qpos),2))/25,fps=25)
