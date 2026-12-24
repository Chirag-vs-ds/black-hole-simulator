'use strict';
const $=s=>document.querySelector(s);
const canvas=$('#sky');
let dirty=true;
const compact=matchMedia('(max-width:760px),(max-height:610px)');
let sim;
try{sim=createScene(canvas)}catch(error){$('#error').hidden=false;throw error}
const {renderer,uniforms:u}=sim;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const themes=[
  ['Solar','#ffb563','#fff5c5','#ff922e','#b43606',[1,.69,.23],[1,.245,.048]],
  ['Glacier','#73dcff','#e1fdff','#42caff','#1742bf',[.28,.86,1],[.045,.42,1]],
  ['Nebula','#c09aff','#f6dcff','#ae6aff','#4827b9',[.85,.41,1],[.32,.085,1]],
  ['Crimson','#ff7881','#ffe1d7','#ff4957','#a80730',[1,.33,.31],[1,.046,.085]],
  ['Aurora','#66efd0','#e0fff5','#21dfa9','#006a71',[.25,1,.77],[.03,.74,.51]]
];
function selectTheme(index){
  dirty=true;
  const [name,accent,,,,warm,cool]=themes[index];
  document.documentElement.style.setProperty('--accent',accent);
  $('#themeName').textContent=name;
  u.warm.value.fromArray(warm);u.cool.value.fromArray(cool);
  [...$('#colors').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
}
themes.forEach(([name,,hi,mid,lo],i)=>{
  const b=document.createElement('button');
  b.title=name;b.setAttribute('aria-label',name);
  b.style.cssText='--hi:'+hi+';--mid:'+mid+';--lo:'+lo;
  b.onclick=()=>selectTheme(i);$('#colors').append(b);
});
const controls=[...document.querySelectorAll('input')];
function readControls(){
  dirty=true;
  for(const input of controls){
    input.style.setProperty('--fill',100*(input.value-input.min)/(input.max-input.min)+'%');
    input.previousElementSibling.textContent=Number(input.value).toFixed(2)+'×';
  }
  u.gravity.value=+$('#gravity').value;
}
controls.forEach(input=>input.oninput=readControls);
let zoom=1,targetZoom=1,targetPitch=.105,targetYaw=0;
function resetCamera(){targetZoom=1;targetPitch=.105;targetYaw=0}
$('#home').onclick=resetCamera;
function reset(){
  controls.forEach(input=>input.value=input.defaultValue);
  selectTheme(0);readControls();resetCamera();
}
reset();$('#reset').onclick=reset;
function fold(closed){
  $('#settings').hidden=closed;
  $('#fold').setAttribute('aria-expanded',!closed);
}
$('#fold').onclick=()=>fold(!$('#settings').hidden);
compact.onchange=()=>{fold(compact.matches);resize()};
fold(compact.matches);
let paused=false,elapsed=0;
function action(id,name,title,path){
  const b=$(id);
  b.setAttribute('aria-label',name);b.title=name+' ('+title+')';
  b.querySelector('svg').innerHTML=path;
}
$('#pause').onclick=()=>{
  paused=!paused;
  $('#status').textContent=paused?'PAUSED':'LIVE';
  action('#pause',paused?'Resume':'Pause','Space',paused?'<path fill="currentColor" d="M6 4v16l13-8Z"/>':'<path stroke-width="4" d="M8 5v14M16 5v14"/>');
};
$('#full').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
};
$('#full').hidden=!document.fullscreenEnabled;
document.onfullscreenchange=()=>{
  const full=!!document.fullscreenElement;
  action('#full',full?'Exit fullscreen':'Fullscreen','F',full?'<path d="M9 4v5H4M15 4v5h5M4 15h5v5M15 20v-5h5"/>':'<path d="M9 4H4v5M15 4h5v5M4 15v5h5M15 20h5v-5"/>');
};
const pointers=new Map();
function spread(){
  const [a,b]=pointers.values();
  return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1;
}
function orbit(dx,dy){
  targetYaw+=dx*.006;
  targetPitch=clamp(targetPitch+dy*.004,.012,1.55);
}
function dolly(scale){targetZoom=clamp(targetZoom*scale,.42,2.75)}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)};
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
canvas.onpointermove=e=>{
  const old=pointers.get(e.pointerId);
  if(!old)return;
  const distance=pointers.size===2?spread():0;
  pointers.set(e.pointerId,e);
  if(distance)dolly(spread()/distance);
  else orbit(e.clientX-old.clientX,e.clientY-old.clientY);
};
canvas.onwheel=e=>{e.preventDefault();dolly(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-160,160)*.0014))};
window.onkeydown=e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key===' ') {
    if(e.target.closest('button') && e.target.matches(':focus-visible'))return;
    e.preventDefault();if(!e.repeat)$('#pause').click();
  }
  if(e.key.toLowerCase()==='f'&&document.fullscreenEnabled&&!e.repeat)$('#full').click();
  if(e.key.toLowerCase()==='r')resetCamera();
  if(e.target.matches('input'))return;
  if(e.key==='ArrowLeft')orbit(-22,0);
  if(e.key==='ArrowRight')orbit(22,0);
  if(e.key==='ArrowUp')orbit(0,22);
  if(e.key==='ArrowDown')orbit(0,-22);
  if(e.key==='+'||e.key==='=')dolly(1.12);
  if(e.key==='-')dolly(1/1.12);
};
// Limit fill rate on high-DPI monitors and reduce resolution on slow GPUs.
let quality=1,baseRadius,targetCenter=new THREE.Vector2(),frames=0,sample=0;
function resize(){
  const w=innerWidth,h=innerHeight;
  const scale=Math.min(devicePixelRatio,1.6,Math.sqrt(2050000/(w*h)))*quality;
  renderer.setSize(Math.floor(w*scale),Math.floor(h*scale),false);
  u.view.value.set(canvas.width,canvas.height);
  const available=compact.matches?w:w-$('aside').offsetWidth-w*.03;
  baseRadius=Math.min(h*.192,available*.166)*scale;
  updateCenter();
  u.center.value.copy(targetCenter);
  dirty=true;
}
function updateCenter(){
  const panel=$('aside'),open=!$('#settings').hidden;
  const room=compact.matches||!open?innerWidth:innerWidth-panel.offsetWidth-innerWidth*.03;
  const topArea=compact.matches&&open&&innerHeight>innerWidth?panel.getBoundingClientRect().top+50:innerHeight;
  targetCenter.set(room*(open && !compact.matches ? .51 : .5)*canvas.width/innerWidth,
                   canvas.height*(1-.49*topArea/innerHeight));
}
$('#fold').addEventListener('click',updateCenter);
window.onresize=resize;resize();
let last=performance.now(),lastSecond=-1;
function frame(now){
  const seconds=Math.max(0,(now-last)/1000);last=now;
  const dt=Math.min(.1,seconds);
  if(!paused){
    u.clockTime.value+=dt*+$('#speed').value*Math.sqrt(u.gravity.value)*2.8;
    elapsed+=seconds;
    if(Math.floor(elapsed)!==lastSecond){
      lastSecond=Math.floor(elapsed);
      $('time').textContent=[Math.floor(elapsed/3600),Math.floor(elapsed/60)%60,lastSecond%60].map(v=>String(v).padStart(2,'0')).join(':');
    }
  }
  const ease=1-Math.exp(-12*dt);
  zoom+=(targetZoom-zoom)*ease;
  u.pitch.value+=(targetPitch-u.pitch.value)*ease;
  u.yaw.value+=(targetYaw-u.yaw.value)*ease;
  u.radius.value=baseRadius*zoom*+$('#size').value;
  const center=u.center.value;
  const moving=center.distanceTo(targetCenter)>.05 || Math.abs(targetZoom-zoom)+
    Math.abs(targetPitch-u.pitch.value)+Math.abs(targetYaw-u.yaw.value)>.00001;
  center.lerp(targetCenter,ease);
  if(!paused){
    sample+=dt;frames++;
    if(sample>2){
      const fps=frames/sample;
      const next=clamp(quality*(fps<32 ? .84 : fps>56 ? 1.05 : 1),.6,1);
      if(Math.abs(next-quality)>.02){quality=next;resize();u.radius.value=baseRadius*zoom*Number($("#size").value)}
      frames=sample=0;
    }
  }
  if(!paused||dirty||moving)sim.draw();
  dirty=false;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.onvisibilitychange=()=>{last=performance.now()};
