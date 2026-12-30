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
const fmt = (x,d=1) => x==null ? '—' : Number(x).toFixed(d);
const mode = event => modes[event.mode];
let K,index,active,data,frame=0,result,plot,playing=false,animation,repaint;

function phase(tick){return tick>=N?'终态':tick<611?'第一把':tick<938?'沿桌换位':'第二把';}
function render(){
 if(!active)return;
 map(0);
 if(result){
   $('clock').textContent=(fmt(frame/50,2)+' / '+fmt(result.metrics.frames/50,2)+' s');
   if($('time').value!==String(frame))$('time').value=frame;
   $('stage').textContent=phase(frame);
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
async function unpack(base64, n){
 const raw=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
 const readable=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
 const delta=new Int16Array(await new Response(readable).arrayBuffer()),out=new Int16Array(n*K);
 if(delta.length!==out.length)throw Error('轨迹帧数不一致');
 for(let k=0;k<K;k++)for(let x=0,t=0;t<n;t++){x+=delta[k*n+t];out[t*K+k]=x;}
 return out;
}
async function finish(packet){
 const m=packet.metrics;
 const samples=await unpack(packet.sample,m.frames+1);
 data=[samples];plot=null;
 active={centers:packet.centers,events:packet.events,results:[{frames:m.frames,contacts:[]}]};
 result=packet;frame=0;
 $('verdict').textContent=m.strict?'双椅严格通过':'双椅未达到严格通过';
 const translations={full_episode:'完整执行',upright:'姿态稳定',allowed_contacts:'接触限制',
 walls:'墙隙',wall_clearance:'墙隙',walk:'走位距离',first_stays:'首椅保持',second_waits:'次椅等待',first_push:'第一把推行',second_push:'第二把推行'};
 const failures=Object.entries(m.checks).filter(([k,v])=>!v&&(k!=='allowed_contacts'||m.other.length)).map(([k])=>translations[k]||k);
 $('metrics').textContent=`换位 ${fmt(m.walk_cm)} cm · 50 Hz 采样墙隙下界 ${fmt(m.wall_mm,2)} mm · 模型推理 ${m.model_calls} 次`+(failures.length?' · 未通过 '+failures.join('、'):'');
 $('chairs-result').replaceChildren(...m.chairs.map((c,i)=>{
   const li=document.createElement('li');
   li.textContent=`第${i+1}把 · 深度 ${fmt(c.depth_cm,2)} cm · 横偏 ${fmt(c.lateral_cm,2)} cm · 偏航 ${fmt(c.yaw_deg,2)}° · 带载近停 ${c.stall_ms} ms`;
   return li;
 }));
 $('result').hidden=false;$('playback').hidden=false;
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
 $('viewhint').textContent='橙色脚轮增阻 · 红圈表示带载近停';
 render();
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
 const response=await fetch('trajectory.json');
 if(!response.ok)throw Error('读取原实验轨迹失败');
 const packet=await response.json();
 K=packet.keys.length;
 index=Object.fromEntries(packet.keys.map((key,i)=>[key,i]));
 $('replay-status').textContent=`原 8765 页面回合 ${packet.run} · 已保存轨迹，可逐帧查看`;
 $('film-status').textContent=`${fmt(packet.video_seconds,1)} 秒 · ${packet.video_fps} fps · 场景全景和手部近景`;
 $('play').onclick=play;
 $('time').oninput=event=>jump(Number(event.target.value));
 $('step-back').onclick=()=>jump(frame-1);
 $('step-next').onclick=()=>jump(frame+1);
 for(const button of document.querySelectorAll('[data-frame]'))button.onclick=()=>jump(Number(button.dataset.frame));
 $('plot').onclick=event=>{
   const rect=$('plot').getBoundingClientRect();
   jump(result.metrics.frames*(event.clientX-rect.left-44)/(rect.width-56));
 };
 for(const name of ['curve-chair','curve-signal'])$(name).onchange=render;
 window.addEventListener('resize',()=>{plot=null;scheduleRender();});
 await finish(packet);
}
init().catch(error=>{$('replay-status').textContent=error.message;});
