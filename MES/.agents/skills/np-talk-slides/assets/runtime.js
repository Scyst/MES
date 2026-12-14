(function(){
const stage=document.getElementById('stage'),S=[...document.querySelectorAll('.s')],bar=document.querySelector('#bar i'),nb=document.getElementById('notes');
const ALL=/[?&]all/.test(location.search);
/* The Claude preview shows the deck in a sandboxed about:srcdoc iframe: history, storage and
   fullscreen calls throw there. Every such call goes through safe() so the deck keeps working. */
const safe=f=>{try{const r=f();if(r&&r.catch)r.catch(()=>{})}catch(e){}};
const CAN_URL=location.protocol!=='about:';
let cur=0,step=0;
const maxStep=s=>{let m=0;s.querySelectorAll('[data-s]').forEach(e=>m=Math.max(m,+e.dataset.s));return m};
function setStep(n){step=n;S[cur].querySelectorAll('[data-s]').forEach(e=>e.classList.toggle('in',+e.dataset.s<=n))}
function go(i,end){
  i=Math.max(0,Math.min(S.length-1,i));
  S.forEach((s,k)=>s.classList.toggle('on',k===i));
  cur=i;setStep(end||ALL?maxStep(S[i]):0);
  bar.style.width=((i+1)/S.length*100)+'%';
  const n=S[i].querySelector('aside.notes');nb.textContent=(i+1)+' / '+S.length+'\n'+(n?n.textContent:'');
  if(CAN_URL)safe(()=>history.replaceState(null,'','#'+(i+1)));
}
function next(){step<maxStep(S[cur])?setStep(step+1):go(cur+1)}
function prev(){step>0?setStep(step-1):go(cur-1,true)}
function fit(){const k=Math.min(innerWidth/1600,innerHeight/900);stage.style.transform='translate(-50%,-50%) scale('+k+')'}
addEventListener('resize',fit);fit();
addEventListener('keydown',e=>{
  const k=e.key;
  if(['ArrowRight',' ','PageDown','Enter','ArrowDown'].includes(k)){e.preventDefault();next()}
  else if(['ArrowLeft','PageUp','Backspace','ArrowUp'].includes(k)){e.preventDefault();prev()}
  else if(k==='Home')go(0);else if(k==='End')go(S.length-1);
  else if(k==='f'||k==='F'){safe(()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())}
  else if(k==='n'||k==='N')nb.classList.toggle('shown');
});
document.getElementById('vp').addEventListener('click',e=>{e.clientX<innerWidth*0.2?prev():next()});
/* 3D models: drag to orbit, gentle sway otherwise */
const M=[...document.querySelectorAll('.m3')].map(el=>{
  const o={el,rx:+el.dataset.rx,rz:+el.dataset.rz,sw:+(el.dataset.sw||5),drx:0,drz:0,drag:false,moved:false};
  let sx,sy;
  el.addEventListener('pointerdown',e=>{o.drag=true;o.moved=false;sx=e.clientX;sy=e.clientY;el.setPointerCapture(e.pointerId);el.classList.add('drag')});
  el.addEventListener('pointermove',e=>{if(!o.drag)return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.abs(dx)+Math.abs(dy)>4)o.moved=true;
    o.drz+=dx*0.35;o.drx=Math.max(-28,Math.min(22,o.drx-dy*0.25));sx=e.clientX;sy=e.clientY});
  const up=()=>{o.drag=false;el.classList.remove('drag')};
  el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  el.addEventListener('click',e=>{if(o.moved)e.stopPropagation()});
  el.addEventListener('dblclick',e=>{o.drx=0;o.drz=0;e.stopPropagation()});
  return o});
const still=ALL||/[?&]still/.test(location.search);
function tick(t){
  M.forEach(o=>{if(!o.el.closest('.s').classList.contains('on'))return;
    const sway=still?0:o.sw*Math.sin(t/2600);
    o.el.style.setProperty('--rx',(o.rx+o.drx)+'deg');o.el.style.setProperty('--rz',(o.rz+o.drz+sway)+'deg')});
  requestAnimationFrame(tick)}
M.forEach(o=>{o.el.style.setProperty('--rx',o.rx+'deg');o.el.style.setProperty('--rz',o.rz+'deg')});
requestAnimationFrame(tick);
const h=parseInt((location.hash||'#1').slice(1))||1;go(h-1);
window.deck={go,count:S.length};
})();
