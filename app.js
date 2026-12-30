"use strict";
const elements = new Map();
function $(id){
 if(!elements.has(id)){
   const el=document.getElementById(id);
   // Dynamic form controls may not exist until setup.
   if(el)elements.set(id,el);
   return el;
 }
 return elements.get(id);
}
const frames = [0,1], N = 1549;
const colors = ['#086758'];
const paint = {paper:'#fbfdfb',desk:'#e5eeea',grid:'#e3ebe4',sub:'#526c63',ink:'#192d2b',
               robot:'#263e3a',amber:'#b96c20',warn:'#b0433b',stroke:'#cfdad4',ok:'#086758'};
const modes = {off:'无增阻',drag:'滚动增阻',swivel:'转向增阻',bind:'强增阻'};
const names = {0:'偏航与增阻',58:'对齐双椅',99:'多轮强增阻'};
const recordedValue=val;
val = (i,t,key)=>live ? data[i][index[key]] : recordedValue(i,t,key);
const fmt = (x,d=1) => x==null ? '—' : Number(x).toFixed(d);
const mode = ev => modes[ev.mode];
let plot, latest, liveMotion, liveAnimation, repaint, dragAnimation;
let livePose, angleCycles, shownFilm;
function showText(id,value){
 const el=$(id);
 if(el.textContent!==value)el.textContent=value;
}
let K,index,db,preset,config,active,data=[], frame=0, busy=false, live=false, result=null, playing=false, animation;
const cfields = [
 ['x','X（cm）',68,79,'any'], ['y','Y（cm）',-87,87,'any'], ['yaw','偏航（°）',-18,18,'any'],
 ['onset','阶段内开始（s）',.20,12.2,.02], ['duration','持续（s）',.02,12,.02],
 ['gain','滚动阻力倍率',1,18,'any'], ['turn','转向阻力倍率',1,100,'any'],
 ['stiffness','网面刚度（N/m）',550,2200,'any']
];
function field(i,[key,caption,lo,hi,step]){
 if(key==='y') [lo,hi]=i?[26,87]:[-87,-26];
 return `<label>${caption}<input data-chair="${i}" data-key="${key}" type="number" min="${lo}" max="${hi}" step="${step}" required></label>`;
}
function controls(){
 const root=$('chair-controls');
 root.innerHTML=frames.map(i=>`<details ${i===0?'open':''}><summary>第${i+1}把椅子</summary>
 <div class="chair-settings">
 <div class="fieldgrid coordgrid">${cfields.slice(0,3).map(f=>field(i,f)).join('')}</div>
 <label>脚轮阻力模式<select data-chair="${i}" data-key="mode">${Object.entries(modes).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
 <span class="note">增阻脚轮</span>
 <div class="wheels" aria-label="第${i+1}把椅子的增阻脚轮">${[0,1,2,3,4].map(j=>`<button type="button" aria-pressed="false" data-chair="${i}" data-wheel="${j}">W${j}</button>`).join('')}</div>
 <div class="fieldgrid">${cfields.slice(3).map(f=>field(i,f)).join('')}</div>
 <p class="note" id="event${i}"></p></div></details>`).join('');
 for(const [i,min,max] of [[0,-87,-26],[1,26,87]]){
   const el=root.querySelector(`[data-chair="${i}"][data-key="y"]`);
   el.min=min;el.max=max;
 }
 root.oninput=e=>{
   const {chair,key}=e.target.dataset;
   if(key===undefined)return;
   const item=config.chairs[chair];
   if(key==='mode'){
     item[key]=e.target.value;
     if(item.mode==='off')item.wheels=[];
     else if(!item.wheels.length)item.wheels=[0];
     const gains={drag:[3.5,10],swivel:[3.5,55],bind:[12,45]};
     if(gains[item.mode])[item.gain,item.turn]=gains[item.mode];
     fill();
   }else{
     if(!Number.isFinite(e.target.valueAsNumber))return;
     item[key]=e.target.valueAsNumber;
   }
   updateDistances(key);
   preview();
 };
 for(const b of root.querySelectorAll('[data-wheel]')){
   b.onclick=()=>{
     const item=config.chairs[b.dataset.chair], w=Number(b.dataset.wheel);
     item.wheels=item.wheels.includes(w)?item.wheels.filter(j=>j!==w):[...item.wheels,w];
     if(!item.wheels.length)item.mode='off';
     fill();preview();
   };
 }
 for(const i of [0,1,2,3,4]) $('trace').add(new Option(i*20+' ms',i));
}
function valDisplay(x){return Number(fmt(x,4));}
function fill(){
 $('preset').value=config.preset;
 $('trace').value=config.trace;
 for(const axis of ['x','y'])$('robot-'+axis).value=valDisplay(config.robot[axis]);
 for(const el of document.querySelectorAll('[data-key]')){
   const item=config.chairs[el.dataset.chair], key=el.dataset.key;
   el.value=key==='mode'?item.mode:valDisplay(item[key]);
   el.disabled=item.mode==='off'&&['gain','turn','onset','duration'].includes(key);
 }
 for(const el of document.querySelectorAll('[data-wheel]')){
   const item=config.chairs[el.dataset.chair];
   el.setAttribute('aria-pressed',String(item.wheels.includes(Number(el.dataset.wheel))));
   el.disabled=item.mode==='off';
 }
 updateDistances();
}
function updateDistances(key){
 if(key!=='spacing') $('spacing').value=valDisplay(config.chairs[1].y-config.chairs[0].y);
 $('firstgap').textContent='首椅距机器人 '+fmt(config.chairs[0].y-config.robot.y)+' cm';
 for(const i of frames){
   const a=config.chairs[i], t=i*18.76+a.onset;
   $('event'+i).textContent=a.mode==='off'?'本把椅子保持基础阻力':`全任务 ${fmt(t,2)}–${fmt(t+a.duration,2)} s 增阻`;
 }
}
function setPreset(id){
 preset=db.items.find(p=>p.config.preset===Number(id));
 config=structuredClone(preset.config);
 fill();preview();
}
function phase(tick){return tick>=N?'终态':tick<611?'第一把':tick<938?'沿桌换位':'第二把';}
function timelineEvents(){
 return config.chairs.map((c,i)=>({start:938*i+Math.round(c.onset*50),frames:Math.round(c.duration*50),mode:c.mode,wheels:c.wheels}));
}
function transform(q,i){
 const a=config.chairs[i], b=preset.config.chairs[i], n=i+1, pre=i?'next_':'';
 const x=b.x*10,y=b.y*10, angle=(a.yaw-b.yaw)*Math.PI/180;
 const cx=Math.cos(angle),sy=Math.sin(angle);
 for(const k of db.keys.filter(k=>k.startsWith(pre+'wheel_')||k.startsWith(pre+'web_'))){
   if(!k.endsWith('.x'))continue;
   const u=index[k],v=u+1,dx=q[u]-x,dy=q[v]-y;
   q[u]=a.x*10+cx*dx-sy*dy;
   q[v]=a.y*10+sy*dx+cx*dy;
 }
 for(let w=0;w<5;w++)q[index[pre+'fork_'+w+'.angle']]+=(a.yaw-b.yaw)*10;
 q[index[n+'.x']]=a.x*10;q[index[n+'.y']]=a.y*10;
 q[index[n+'.lateral']]=(a.y-preset.centers[i]*100)*100;
 q[index[n+'.depth']]=(a.x-124+23*Math.cos(a.yaw*Math.PI/180))*100;
 q[index[n+'.yaw']]=a.yaw*100;
}
function preview(){
 if(busy)return;
 pause();resetLive();hideFilm();result=null;plot=null;
 const q=preset.q.slice(), x=(config.robot.x-preset.config.robot.x)*10, y=(config.robot.y-preset.config.robot.y)*10;
 for(let a=0;a<24;a+=2){q[a]+=x;q[a+1]+=y;}
 for(const i of frames)transform(q,i);
 active={centers:preset.centers,events:timelineEvents(),results:[{frames:0,contacts:[]}]};
 data=[q];frame=0;
 $('stage').textContent='场景预览';
 $('viewhint').textContent='可拖动机器人或椅子，橙点标出选中的脚轮';
 $('result').hidden=true;$('playback').hidden=true;$('progress').hidden=true;
 $('message').textContent='';$('message').className='';$('error-log').hidden=true;
 scheduleRender();
}
function projection(w,h){
 const k=Math.min(w/3080,h/1660);
 return {k,xy:(x,y)=>[w/2-(y+90)*k,h/2-(x-955)*k]};
}
function annotate(){
 const canvas=$('map0'),w=canvas.clientWidth,h=canvas.clientHeight, c=canvas.getContext('2d'), {xy,k}=projection(w,h);
 const q=data[0];
 for(const i of frames)for(let j=0;j<5;j++){
   const at=index[(i?'next_':'')+'wheel_'+j+'.x'];
   const x=q[at],y=q[at+1], dx=x-config.chairs[i].x*10,dy=y-config.chairs[i].y*10;
   const [u,v]=xy(x+dx*.22,y+dy*.22);
   const on=config.chairs[i].wheels.includes(j);
   dot(c,[u,v],Math.max(8,35*k),on?'#fff0d6':paint.paper,on?paint.amber:paint.stroke,on?1.8:1);
   text(c,'W'+j,u,v,on?'#86450b':paint.sub,w<500?7:9,'center',650);
 }
}
function render(){
 if(!active)return;
 map(0);
 if(!busy&&!result)annotate();
 if(!result)$('force0').textContent='';
 if(result){
   showText('clock',fmt(frame/50,2)+' / '+fmt(result.metrics.frames/50,2)+' s');
   if($('time').value!==String(frame))$('time').value=frame;
   showText('stage',phase(frame));
   drawCurve();
 }
}
function scheduleRender(){
 if(repaint!==undefined)return;
 repaint=requestAnimationFrame(()=>{
   repaint=undefined;
   render();
 });
}
function dragScene(){
 const canvas=$('map0');
 let drag;
 canvas.addEventListener('pointerdown',e=>{
   if(busy||result)return;
   const {width:w,height:h,left,top}=canvas.getBoundingClientRect(), p=projection(w,h), q=data[0];
   const candidates=[[config.robot,q[0],q[1],61,69,-150,-88],...config.chairs.map((c,i)=>[c,c.x*10,c.y*10,68,79,...(i?[26,87]:[-87,-26])])];
   const picked=candidates.map(r=>[r,Math.hypot(...p.xy(r[1],r[2]).map((a,i)=>a-(i?e.clientY-top:e.clientX-left)))])
                    .sort((a,b)=>a[1]-b[1])[0];
   if(picked[1]>Math.max(24,p.k*246))return;
   const [item,,,xmin,xmax,ymin,ymax]=picked[0];
   drag={item,x:item.x,y:item.y,xmin,xmax,ymin,ymax,u:e.clientX,v:e.clientY,scale:10*p.k};
   canvas.setPointerCapture(e.pointerId);
 });
 canvas.addEventListener('pointermove',e=>{
   if(!drag)return;
   const {item,x,y,xmin,xmax,ymin,ymax,u,v,scale}=drag;
   item.x=Number(fmt(Math.min(xmax,Math.max(xmin,x-(e.clientY-v)/scale)),2));
   item.y=Number(fmt(Math.min(ymax,Math.max(ymin,y-(e.clientX-u)/scale)),2));
   if(dragAnimation===undefined) dragAnimation=requestAnimationFrame(()=>{
     dragAnimation=undefined;
     fill();preview();
   });
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{drag=null;});
}
function checkBusy(value){
 busy=value;
 for(const id of ['settings','reset','send','command'])$(id).disabled=value;
 $('progress').hidden=!value;
}
function status(s,message){
 showText('stage',s);showText('message',message);$('message').className='';
}
function fail(message){
 checkBusy(false);
 if(live)preview();
 $('stage').textContent='运行中断';$('message').textContent=message;
 $('message').className='error';
}
async function request(url, options){
 const response=await fetch(url,options), data=await response.json();
 if(!response.ok)throw Error(data.message||'请求失败');
 return data;
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function resetLive(){
 cancelAnimationFrame(liveAnimation);
 liveAnimation=undefined;liveMotion=null;latest=null;live=false;
}
function sampleLive(now){
 if(!liveMotion)return 1;
 const {start,duration,from,to,begin,end}=liveMotion;
 const ratio=Math.min(1,Math.max(0,(now-start)/duration));
 for(let k=0;k<K;k++){
   const delta=to[k]-from[k], cycle=angleCycles[k];
   const step=cycle?delta-cycle*Math.round(delta/cycle):delta;
   livePose[k]=ratio===1?to[k]:from[k]+ratio*step;
 }
 frame=begin+(end-begin)*ratio;
 return ratio;
}
function animateLive(now){
 liveAnimation=undefined;
 // The 30 Hz display cap leaves input and scrolling time on high-DPI screens.
 const ratio=sampleLive(now);
 if(ratio===1 || now-liveMotion.lastDraw>=32){
   liveMotion.lastDraw=now;
   render();
 }
 if(ratio<1)liveAnimation=requestAnimationFrame(animateLive);
}
function showLive(packet){
 const tick=packet.tick||0;
 if(latest && tick<=latest.tick)return;
 active={centers:packet.centers||active.centers,events:packet.events||active.events,results:[{frames:tick,contacts:[]}]};
 const now=performance.now(), prev=latest;
 latest={tick,now};
 if(!prev){
   livePose.set(packet.q);
   data=[livePose];frame=tick;live=true;render();
   return;
 }
 sampleLive(now);
 liveMotion={start:now,duration:Math.min(450,Math.max(140,now-prev.now)),lastDraw:now-32,
             from:livePose.slice(0,K),to:packet.q,begin:frame,end:tick};
 if(liveAnimation===undefined)liveAnimation=requestAnimationFrame(animateLive);
}

async function monitor(id){
 const url='/api/runs/'+id;
 checkBusy(true);
 $('run-log').href=url+'/log';
 try{
   for(;;){
     const packet=await request(url);
     if(packet.state==='error')throw Error(packet.message);
     if(packet.state==='done'){
       await finish(await request(url+'/result'),id);
       return;
     }
     if(packet.q && packet.state!=='checking'){
       showLive(packet);
       showText('viewhint',packet.state==='frame'?'仿真执行中 · 采样点之间平滑显示':'摆位已重置 · 等待首个动作');
     }
     $('progress').value=packet.tick||0;
     if(packet.state==='frame')status(phase(packet.tick),`仿真时间 ${fmt(packet.tick/50,2)} / 30.98 s`);
     else if(packet.state==='checking')status('校验与评分','正在核对动作与轨迹并计算终态评分。');
     else status('准备仿真','正在本机重置摆位、推头和轮阻参数。');
     await wait(document.hidden ? 1200 : packet.state==='frame' ? 220 : 500);
   }
 }catch(e){fail(e.message);$('error-log').href=url+'/log';$('error-log').hidden=false;}
}
async function start(e){
 e.preventDefault();
 if(busy)return;
 preview();
 config.command=$('command').value;
 checkBusy(true);
 status('提交仿真','正在发送当前场景配置。');
 try{
   const {id}=await request('/api/runs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(config)});
   history.replaceState(null,'','?run='+id);
   await monitor(id);
 }catch(e){fail(e.message);}
}
async function unpack(base64, n){
 const raw=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
 const readable=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
 const delta=new Int16Array(await new Response(readable).arrayBuffer()),out=new Int16Array(n*K);
 if(delta.length!==out.length)throw Error('轨迹帧数不一致');
 for(let k=0;k<K;k++)for(let x=0,t=0;t<n;t++){x+=delta[k*n+t];out[t*K+k]=x;}
 return out;
}
function hideFilm(){
 if(!shownFilm)return;
 shownFilm=null;
 const player=$('film-player');
 player.pause();player.removeAttribute('src');player.removeAttribute('poster');player.load();
 $('film').hidden=true;$('film-player').hidden=true;$('film-file').hidden=true;$('film-share').hidden=true;
}
async function watchFilm(id){
 shownFilm=id;
 $('film').hidden=false;
 const base='/api/runs/'+id;
 const player=$('film-player');
 showText('film-status','正在查询视频进度。');
 try{
   while(shownFilm===id){
     const meta=await request(base+'/film');
     if(shownFilm!==id)return;
     if(meta.state==='ready'){
       player.poster=base+'/mujoco.jpg';
       player.src=base+'/mujoco.mp4';
       player.hidden=false;
       const link=$('film-file');
       link.href=player.src;
       link.download='mujoco-'+id+'.mp4';
       link.hidden=false;$('film-share').hidden=false;
       showText('film-status',`${fmt(meta.seconds,1)} 秒 · ${meta.fps} fps · 场景全景`);
       return;
     }
     if(meta.state==='disabled'){
       showText('film-status',meta.message||'本次启动禁用了视频渲染。');
       return;
     }
     showText('film-status',meta.state==='queued'?'正在排队。轨迹和评分已经可以查看。':'正在本机渲染 MuJoCo 视频。');
     await wait(1400);
   }
 }catch(e){
   if(shownFilm!==id)return;
   showText('film-status',e.message);
 }
}

async function finish(packet,id){
 const m=packet.metrics;
 const samples=await unpack(packet.sample,m.frames+1);
 resetLive();
 data=[samples];plot=null;
 active={centers:packet.centers,events:packet.events,results:[{frames:m.frames,contacts:[]}]};
 result=packet;frame=0;live=false;
 $('verdict').textContent=m.strict?'两把椅子终态到位':'两把椅子未同时到位';
 const translations={full_episode:'完整执行',upright:'姿态稳定',allowed_contacts:'接触限制',
 walls:'墙隙',wall_clearance:'墙隙',walk:'走位距离',first_stays:'首椅保持',second_waits:'次椅等待',first_push:'第一把推行',second_push:'第二把推行'};
 const failures=Object.entries(m.checks).filter(([k,v])=>!v&&(k!=='allowed_contacts'||m.other.length)).map(([k])=>translations[k]||k);
 $('metrics').textContent=`模型位移 ${fmt(m.walk_cm)} cm · 本地 MuJoCo · ${m.frames} 个控制周期`+(failures.length?' · 未通过 '+failures.join('、'):'');
 $('chairs-result').replaceChildren(...m.chairs.map((c,i)=>{
   const li=document.createElement('li');
   li.textContent=`第${i+1}把 · 深度 ${fmt(c.depth_cm,2)} cm · 横偏 ${fmt(c.lateral_cm,2)} cm · 偏航 ${fmt(c.yaw_deg,2)}° · 带载近停 ${c.stall_ms} ms`;
   return li;
 }));
 $('result').hidden=false;$('playback').hidden=false;
 $('data-file').href='/api/runs/'+id+'/result';$('run-log').href='/api/runs/'+id+'/log';
 $('time').max=m.frames;
 $('end').onclick=()=>jump(m.frames);
 $('marks').replaceChildren(...packet.events.filter(e=>e.wheels.length&&e.start<m.frames).map(e=>{
   const marker=document.createElement('i');marker.style.left=(100*e.start/m.frames)+'%';
   marker.style.width=(100*Math.min(e.frames,m.frames-e.start)/m.frames)+'%';
   return marker;
 }));
 for(const i of frames){
   const b=$('jam'+(i+1)), e=packet.events[i];
   b.disabled=!e.wheels.length||e.start>=m.frames;
   b.onclick=()=>jump(e.start);
 }
 for(const b of document.querySelectorAll('[data-frame]')) b.disabled=Number(b.dataset.frame)>m.frames;
 checkBusy(false);
 status('运行完成',`回合 ${id} 已保存，可以播放或调整场景后再次运行。`);
 $('viewhint').textContent='橙色脚轮增阻 · 红圈表示带载近停';
 render();
 void watchFilm(id);
}
function plotBackground(key,seat){
 const n=result.metrics.frames;
 const [c,w,h]=context($('plot')), x0=44,x1=w-12,y0=16,y1=h-25;
 const vals=Array.from({length:n+1},(_,t)=>get(0,t,seat,key));
 const min=Math.min(0,...vals),max=Math.max(1,...vals);
 const x=t=>x0+t/Math.max(1,n)*(x1-x0),y=v=>y1-(v-min)/(max-min)*(y1-y0);
 for(const ev of active.events)if(ev.wheels.length&&ev.start<n){
   c.fillStyle='#fff0d6';c.fillRect(x(ev.start),y0,x(Math.min(n,ev.start+ev.frames))-x(ev.start),y1-y0);
 }
 for(let i=0;i<=4;i++){
   const v=min+(max-min)*i/4;
   path(c,[[x0,y(v)],[x1,y(v)]],paint.grid,1);
   text(c,fmt(v),x0-6,y(v),paint.sub,10,'right');
 }
 for(let t=0;t<=n;t+=250)text(c,fmt(t/50,0)+' s',x(t),y1+12,paint.sub,10);
 path(c,vals.map((v,t)=>[x(t),y(v)]),colors[0],1.7);
 return {key,seat,x,dotY:vals.map(v=>y(v)-y0-3.5)};
}
function drawCurve(){
 const key=$('curve-signal').value, seat=Number($('curve-chair').value);
 if(!plot || plot.key!==key || plot.seat!==seat) plot=plotBackground(key,seat);
 $('cursor').style.transform=`translateX(${plot.x(frame)}px)`;
 $('cursor-dot').style.transform=`translateY(${plot.dotY[frame]}px)`;
}
function pause(){playing=false;cancelAnimationFrame(animation);$('play').textContent='播放';}
function jump(t){if(!result)return;pause();frame=Math.max(0,Math.min(result.metrics.frames,Math.round(t)));scheduleRender();}
function play(){
 if(playing){pause();return;}
 if(!result)return;
 const n=result.metrics.frames,initial=frame>=n?0:frame,time=performance.now();
 playing=true;$('play').textContent='暂停';
 const tick=now=>{
   const next=Math.min(n,initial+Math.floor((now-time)/20));
   if(next!==frame){frame=next;render();}
   if(frame>=n)pause();else animation=requestAnimationFrame(tick);
 };
 animation=requestAnimationFrame(tick);
}
async function init(){
 db=await request('/presets.json');K=db.keys.length;index=Object.fromEntries(db.keys.map((k,i)=>[k,i]));
 livePose=new Float32Array(K);
 angleCycles=db.keys.map(k=>k.endsWith('.angle')?3600:k.endsWith('.yaw')?36000:0);
 controls();dragScene();
 for(const sample of db.items){const id=sample.config.preset;$('preset').add(new Option(names[id],id));}
 $('preset').onchange=()=>setPreset($('preset').value);
 $('reset').onclick=()=>{setPreset($('preset').value);history.replaceState(null,'','/');};
 $('trace').onchange=()=>{config.trace=Number($('trace').value);preview();};
 $('form').onsubmit=start;
 $('form').addEventListener('invalid',event=>{
   const section=event.target.closest('details');
   if(section)section.open=true;
 },true);
 $('command').oninput=()=>config.command=$('command').value;
 for(const axis of ['x','y'])$('robot-'+axis).oninput=e=>{
   if(!Number.isFinite(e.target.valueAsNumber))return;
   config.robot[axis]=e.target.valueAsNumber;updateDistances();preview();
 };
 $('spacing').oninput=e=>{
   if(!Number.isFinite(e.target.valueAsNumber))return;
   config.chairs[1].y=config.chairs[0].y+e.target.valueAsNumber;
   document.querySelector('[data-chair="1"][data-key="y"]').value=valDisplay(config.chairs[1].y);
   preview();
 };
 $('play').onclick=play;$('time').oninput=e=>jump(Number(e.target.value));
 $('step-back').onclick=()=>jump(frame-1);$('step-next').onclick=()=>jump(frame+1);
 for(const b of document.querySelectorAll('[data-frame]'))b.onclick=()=>jump(Number(b.dataset.frame));
 $('plot').onclick=e=>{const r=$('plot').getBoundingClientRect();jump(result.metrics.frames*(e.clientX-r.left-44)/(r.width-56));};
 for(const s of ['curve-chair','curve-signal'])$(s).onchange=render;
 window.addEventListener('resize',()=>{plot=null;scheduleRender();});
 setPreset(58);
 const last=new URLSearchParams(location.search).get('run');
 if(last&&/^[a-f0-9]{16}$/.test(last)){
   config=await request('/api/runs/'+last+'/request');
   preset=db.items.find(p=>p.config.preset===config.preset);
   fill();preview();$('command').value=config.command;
   await monitor(last);
 }
}
init().catch(e=>fail(e.message));
