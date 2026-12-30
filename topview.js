/* Orthographic measured FK projection. Adapted from ../pai60/viewer.template.html. */
function val(i,f,key){return data[i][Math.min(f,active.results[i].frames)*K+index[key]]}
function get(i,f,j,k){
 if(k==='force')return val(i,f,'force')/100;
 return val(i,f,(j+1)+'.'+k)/100;
}
function context(canvas){
 const r=canvas.getBoundingClientRect(),dpr=Math.min(2.5,window.devicePixelRatio||1);
 const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const ctx=canvas.getContext('2d');
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
 return [ctx,r.width,r.height];
}
function path(ctx,points,stroke,width,dash=[]){
 ctx.beginPath();points.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function dot(ctx,p,r,fill,stroke,width=1){
 ctx.beginPath();ctx.arc(p[0],p[1],r,0,2*Math.PI);if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
}
function text(ctx,txt,x,y,color,length=12,align='center',weight=500){
 ctx.fillStyle=color;ctx.font=weight+' '+length+'px system-ui, sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(txt,x,y);
}
function map(i){
 const [c,w,h]=context($('map'+i)), k=Math.min(w/3080,h/1660), t=frame, C=paint, main=colors[i];
 const xy=(x,y)=>[w/2-(y+90)*k,h/2-(x-955)*k];
 const point=(name,f=t)=>xy(val(i,f,name+'.x'),val(i,f,name+'.y'));
 const y=x=>xy(x,0)[1],title=w<430?11:12;
 c.lineCap='round';c.lineJoin='round';
 c.fillStyle=C.paper;c.fillRect(0,0,w,h);
 for(let x=240;x<1200;x+=250)path(c,[[0,y(x)],[w,y(x)]],C.grid,.65);
 for(let y0=-1500;y0<=1500;y0+=250)path(c,[xy(190,y0),xy(1240,y0)],C.grid,.65);
 c.fillStyle=C.desk;c.fillRect(0,0,w,y(1240));c.fillRect(0,y(190),w,h-y(190));
 path(c,[[0,y(190)],[w,y(190)]],C.sub,1.4);
 path(c,[[0,y(1240)],[w,y(1240)]],C.sub,1.25);
 text(c,'桌沿',7,y(1240)-11,C.sub,title,'left');
 const labelX=w*.50;
 text(c,'← 沿桌换位',labelX,Math.min(h-10,y(190)+13),C.sub,title);
 const side=w-13;
 path(c,[[side-4,y(1240)+3],[side+4,y(1240)+3],[side,y(1240)+3],[side,y(190)-3],[side-4,y(190)-3],[side+4,y(190)-3]],C.sub,.9);
 c.save();c.translate(side,(y(1240)+y(190))/2);c.rotate(-Math.PI/2);
 c.fillStyle=C.paper;c.fillRect(-24,-8,48,16);text(c,'1.05 m',0,0,C.sub,11);c.restore();
 for(const j of frames){
   const p=xy(1310,active.centers[j]*1000);
   c.strokeStyle=C.sub;c.setLineDash([4,4]);c.lineWidth=1;c.strokeRect(p[0]-245*k,p[1]-230*k,490*k,460*k);c.setLineDash([]);
   path(c,[[p[0],y(1580)],[p[0],y(380)]],C.sub,.7,[3,5]);
   text(c,(j?'第二把':'第一把'),p[0],y(1690),C.ink,title);
 }
 function trail(name,color){
  const ps=[];for(let f=0;f<t;f+=5)ps.push(point(name,f));ps.push(point(name));
  c.globalAlpha=.72;path(c,ps,color,1.4,[3,4]);c.globalAlpha=1;
 }
 trail('trunk',C.robot);
 for(const j of frames){
   const highlighted=[];
   const n=String(j+1), ev=active.events[j], loaded=t>=ev.start&&t<ev.start+ev.frames, mask=val(i,t,'stop'+n), pre=j?'next_':'';
   trail(n,main);
   const p=point(n),theta=-get(i,t,j,'yaw')*Math.PI/180;
   for(let z=0;z<5;z++){
    const at=point(pre+'wheel_'+z), ang=-val(i,t,pre+'fork_'+z+'.angle')*Math.PI/1800;
    const raised=loaded&&ev.wheels.includes(z), stopped=!!(mask&(1<<z));
    path(c,[p,at],C.sub,Math.max(1.2,k*15));
    c.save();c.translate(...at);c.rotate(ang);
    const size=Math.max(3.1,k*22);
    path(c,[[0,-size],[0,size]],raised?C.amber:C.sub,Math.max(3,k*26));
    if(raised)highlighted.push({at,ang,size,stopped});
    c.restore();
   }
   c.save();c.translate(...p);c.rotate(theta);
   c.beginPath();c.roundRect(-245*k,-230*k,490*k,460*k,55*k);
   c.globalAlpha=.9;c.fillStyle=C.paper;c.fill();
   c.globalAlpha=.13;c.fillStyle=main;c.fill();c.globalAlpha=1;c.strokeStyle=main;c.lineWidth=1.75;c.stroke();
   path(c,[[0,-70*k],[0,-178*k]],main,1.7);
   path(c,[[-35*k,-140*k],[0,-178*k],[35*k,-140*k]],main,1.7);
   c.restore();
   const back=Array.from({length:7},(_,z)=>point(pre+'web_'+z));
   path(c,back,main,Math.max(k*30,3.5));
   for(const q of back)dot(c,q,1,C.paper);
   for(const v of highlighted){
     c.save();c.translate(...v.at);c.rotate(v.ang);
     path(c,[[0,-v.size],[0,v.size]],C.amber,Math.max(3,k*26));
     if(v.stopped)dot(c,[0,0],v.size+3,null,C.warn,2);c.restore();
   }
   text(c,n,p[0],p[1]+k*42,main,Math.max(13,Math.round(85*k)),'center',650);
 }
 const trunk=point('trunk'),arm=(lr)=>[point(lr+'_shoulder_pitch_link'),point(lr+'_elbow_pitch_link'),point(lr+'_wrist_roll_link'),point('grasp_site_'+lr)];
 const left=arm('left'),right=arm('right');
 for(const side of ['left','right']){
   const ankle=point(side+'_ankle_roll_link');
   path(c,[trunk,ankle],C.sub,Math.max(2,25*k),[2,2]);dot(c,ankle,Math.max(3,41*k),C.sub,C.paper,1);
 }
 path(c,[left[0],right[0]],C.robot,Math.max(6,110*k));
 dot(c,trunk,Math.max(7,k*115),C.robot,C.paper,1.5);
 for(const ps of [right,left]){
   const color=ps===left?main:C.robot;
   path(c,ps,C.paper,Math.max(4,48*k)+1.7);path(c,ps,color,Math.max(3,38*k));
   ps.slice(0,3).forEach(p=>dot(c,p,Math.max(2.6,27*k),C.paper,color,1.5));
   dot(c,ps[3],Math.max(3.2,36*k),color,C.paper,1.15);
 }
 const mount=point('yam_gripper_camera_mount_base_link_left'),r=Math.max(2.5,25*k);
 c.fillStyle=C.robot;c.fillRect(mount[0]-r,mount[1]-r,2*r,2*r);
 if(active.results[i].contacts.some(e=>e.ignored&&Math.floor(e.begin/20)<=t&&t<=Math.floor(e.end/20)))dot(c,mount,2*r+2,null,C.warn,1.7);
 const hand=get(i,t,0,'force');
 $('force'+i).innerHTML='推头峰值 <b>'+fmt(hand)+' N</b>';
 let str=t>active.results[i].frames?'已终止':'基础阻力';
 for(const j of frames){
  const ev=active.events[j];if(t>active.results[i].frames||t<ev.start||t>=ev.start+ev.frames)continue;
  const mask=val(i,t,'stop'+(j+1)),stops=ev.wheels.filter(u=>mask&(1<<u)).length;
  str=ev.wheels.length+' 轮'+mode(ev)+(stops?' · '+stops+' 轮近停':'');
 }
 $('caster'+i).textContent=str;
 for(const j of frames)for(const key of ['depth','yaw','lateral','flex'])$('v'+i+j+key).textContent=fmt(get(i,t,j,key));
}
