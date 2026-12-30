"""Run the demo locally. The HTTP server binds to loopback only."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import sys
from threading import Lock
import traceback
from urllib.parse import urlsplit

from inputs import validate

if sys.platform.startswith('linux') and not os.environ.get('DISPLAY'):
    os.environ.setdefault('MUJOCO_GL','egl')

import simulation

HERE = Path(__file__).resolve().parent
STATIC = {'/':'index.html','/app.js':'app.js','/style.css':'style.css',
          '/presets.json':'presets.json','/topview.js':'topview.js',
          '/replay/':'replay/index.html','/replay/topview.js':'replay/topview.js',
          '/replay/viewer.js':'replay/viewer.js','/replay/replay.css':'replay/replay.css',
          '/replay/trajectory.json':'replay/trajectory.json',
          '/demo/original-t2.mp4':'demo/original-t2.mp4',
          '/demo/original-t2.jpg':'demo/original-t2.jpg'}
MEDIA = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
         '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8',
         '.log':'text/plain; charset=utf-8', '.mp4':'video/mp4', '.jpg':'image/jpeg'}
FILES = {'request':'request.json','result':'result.json','log':'worker.log',
         'film':'film.json','mujoco.mp4':'mujoco.mp4','mujoco.jpg':'mujoco.jpg'}


def save(path, data):
    temp=path.with_suffix('.tmp')
    temp.write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8')
    temp.replace(path)


class LocalServer(ThreadingHTTPServer):
    def __init__(self, port, runs, video):
        super().__init__(('127.0.0.1',port), Handler)
        self.runs=runs
        self.jobs={}
        self.lock=Lock()
        self.pool=ThreadPoolExecutor(1,thread_name_prefix='simulation')
        self.video=video
        self.presets=json.loads((HERE/'presets.json').read_text(encoding='utf-8'))

    def update(self, id_, **values):
        with self.lock:
            self.jobs[id_].update(values)

    def simulate(self, id_, config):
        folder=self.runs/id_
        log=folder/'worker.log'
        try:
            preset=next(p for p in self.presets['items'] if p['config']['preset']==config['preset'])

            def publish(tick, q, events):
                self.update(id_,state='frame',tick=tick,q=q,events=events,centers=preset['centers'])

            self.update(id_,state='preparing')
            result,model,qpos,mocap=simulation.run(config,preset,self.presets['keys'],publish)
            self.update(id_,state='checking',tick=result['metrics']['frames'])
            log.write_text(f"MuJoCo CPU · {result['metrics']['frames']} control cycles\n",encoding='utf-8')
            save(folder/'film.json',dict(state='queued' if self.video else 'disabled'))
            save(folder/'result.json',result)
            self.update(id_,state='done')
        except Exception:
            log.write_text(traceback.format_exc(),encoding='utf-8')
            self.update(id_,state='error',message='本地仿真未完成，请查看执行日志。')
            return
        if self.video:
            try:
                save(folder/'film.json',dict(state='rendering'))
                save(folder/'film.json',simulation.render(folder,model,qpos,mocap))
            except Exception:
                with log.open('a',encoding='utf-8') as out:
                    out.write(traceback.format_exc())
                save(folder/'film.json',dict(state='disabled',message='当前 OpenGL 或视频编码环境不可用。轨迹和评分仍可查看。'))


class Handler(BaseHTTPRequestHandler):
    def trusted(self):
        return self.headers.get('Host')==f'127.0.0.1:{self.server.server_port}'

    def send_data(self, content, media, status=200):
        self.send_response(status)
        self.send_header('Content-Type',media)
        self.send_header('Content-Length',str(len(content)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(content)

    def reply(self, data, status=200):
        content=json.dumps(data,ensure_ascii=False,allow_nan=False).encode()
        self.send_data(content,'application/json; charset=utf-8',status)

    def file(self, path):
        media=MEDIA[path.suffix]
        with path.open('rb') as stream:
            size=path.stat().st_size
            start,end=0,size-1
            flag=self.headers.get('Range') if path.suffix=='.mp4' else None
            if flag:
                match=re.fullmatch(r'bytes=(\d{0,18})-(\d{0,18})',flag)
                if match and any(match.groups()):
                    left,right=match.groups()
                    if left:
                        start=int(left)
                        end=min(end,int(right)) if right else end
                    else:
                        start=max(0,size-int(right))
                if not match or not any(match.groups()) or start>end:
                    self.send_response(416)
                    self.send_header('Content-Range',f'bytes */{size}')
                    self.send_header('Content-Length','0')
                    self.end_headers()
                    return
            self.send_response(206 if flag else 200)
            self.send_header('Content-Type',media)
            self.send_header('Content-Length',str(end-start+1))
            self.send_header('X-Content-Type-Options','nosniff')
            if path.suffix=='.mp4':
                self.send_header('Accept-Ranges','bytes')
            if flag:
                self.send_header('Content-Range',f'bytes {start}-{end}/{size}')
            self.end_headers()
            stream.seek(start)
            remaining=end-start+1
            try:
                while remaining:
                    chunk=stream.read(min(remaining,128*1024))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining-=len(chunk)
            except (BrokenPipeError,ConnectionResetError):
                pass

    def do_GET(self):
        if not self.trusted():
            return self.reply({'message':'请使用 127.0.0.1 打开本机页面。'},403)
        path=urlsplit(self.path).path
        if path=='/replay':
            self.send_response(308)
            self.send_header('Location','/replay/')
            self.send_header('Content-Length','0')
            self.end_headers()
            return
        if path in STATIC:
            file=HERE/STATIC[path]
            if file.suffix in ('.mp4','.jpg'):
                return self.file(file)
            return self.send_data(file.read_bytes(),MEDIA[file.suffix])
        match=re.fullmatch(r'/api/runs/([a-f0-9]{16})(?:/([a-z0-9.]+))?',path)
        if match:
            id_,detail=match.groups()
            folder=self.server.runs/id_
            if detail in FILES:
                file=folder/FILES[detail]
                if file.is_file():
                    return self.file(file)
            if detail is None:
                with self.server.lock:
                    state=self.server.jobs.get(id_,{}).copy()
                if state:
                    return self.reply(state)
                if (folder/'result.json').is_file():
                    return self.reply({'state':'done'})
                if (folder/'worker.log').is_file():
                    return self.reply({'state':'error','message':'这次运行未完成，请从保存的参数重新运行。'})
        self.reply({'message':'记录不存在。'},404)

    def do_POST(self):
        origin=f'http://127.0.0.1:{self.server.server_port}'
        if not self.trusted() or self.headers.get('Origin')!=origin:
            return self.reply({'message':'请从本机界面提交。'},403)
        if self.path!='/api/runs':
            return self.reply({'message':'地址不存在。'},404)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=8192 or self.headers.get_content_type()!='application/json':
                raise ValueError('无效的请求格式。')
            config=validate(json.loads(self.rfile.read(size)))
        except (TypeError,ValueError) as e:
            return self.reply({'message':str(e)},400)
        with self.server.lock:
            if any(j['state'] not in ('done','error') for j in self.server.jobs.values()):
                return self.reply({'message':'已有回合正在运行。'},409)
            id_=secrets.token_hex(8)
            folder=self.server.runs/id_
            folder.mkdir()
            save(folder/'request.json',config)
            self.server.jobs[id_]={'state':'queued','tick':0}
            self.server.pool.submit(self.server.simulate,id_,config)
        self.reply({'id':id_},202)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,default=8765)
    parser.add_argument('--runs',type=Path,default=HERE/'runs')
    parser.add_argument('--no-video',action='store_true',help='skip optional MuJoCo MP4 rendering')
    args=parser.parse_args()
    args.runs.mkdir(parents=True,exist_ok=True)
    with LocalServer(args.port,args.runs,not args.no_video) as server:
        print(f'http://127.0.0.1:{server.server_port}/',flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            return
        finally:
            server.pool.shutdown(cancel_futures=True)


if __name__=='__main__':
    main()
