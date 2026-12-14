/* One shared 3D world (Three.js r149) for the example shop.
   Every slide with <div class="w3" data-view="..."> borrows the same canvas; the camera flies between views
   and the shop changes state (problem -> solved) with the slide's click steps. */
(function(){
const HOSTS=[...document.querySelectorAll('.w3')]; if(!HOSTS.length||!window.THREE) return;
const T=THREE, ALL=/[?&](all|still)/.test(location.search);
if(T.ColorManagement) T.ColorManagement.legacyMode=false;
const cv=document.createElement('canvas');
const R=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:ALL});
R.setPixelRatio(Math.min(2,(window.devicePixelRatio||1)*1.2));
R.shadowMap.enabled=true; R.shadowMap.type=T.PCFSoftShadowMap; R.outputEncoding=T.sRGBEncoding;
const S=new T.Scene(), cam=new T.PerspectiveCamera(30,1,.1,200);
S.add(new T.HemisphereLight(0xffffff,0xa9aab4,.55));
const sun=new T.DirectionalLight(0xffffff,.95); sun.position.set(-6,14,9); sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048); Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12}); sun.shadow.radius=4; S.add(sun);

const C={ink:0x17171A,grey:0x9C9DA4,amber:0xF5A524,red:0xE5484D,teal:0x17C3A5,violet:0x7C6BFF,skin:0xF2C9A0,crate:0xD9A066,white:0xffffff};
const mat=(c,o={})=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.75,metalness:0},o));
function mesh(g,m,x=0,y=0,z=0,p){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;(p||S).add(o);return o}
function rbox(w,h,d,r=.08){
  const s=new T.Shape(),x=-w/2,y=-d/2;
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+d-r);s.quadraticCurveTo(x+w,y+d,x+w-r,y+d);
  s.lineTo(x+r,y+d);s.quadraticCurveTo(x,y+d,x,y+d-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
  const g=new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelThickness:Math.min(r,.06),bevelSize:Math.min(r,.06),bevelSegments:3,curveSegments:6});
  g.rotateX(-Math.PI/2); return g}
function sprite(draw,w,h,sc){
  const c=document.createElement('canvas');c.width=w*2;c.height=h*2;const x=c.getContext('2d');x.scale(2,2);draw(x);
  const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;const s=new T.Sprite(new T.SpriteMaterial({map:t,depthWrite:false}));
  s.scale.set(sc*w/h,sc,1);S.add(s);return s}
const FONT='"IBM Plex Sans Thai",sans-serif';
const bubble=(col,ch)=>sprite(x=>{x.fillStyle=col;x.beginPath();x.arc(40,36,30,0,7);x.fill();x.beginPath();x.moveTo(26,58);x.lineTo(20,76);x.lineTo(42,64);x.fill();
  x.fillStyle='#fff';x.font='700 38px '+FONT;x.textAlign='center';x.textBaseline='middle';x.fillText(ch,40,38)},80,80,.62);
const pill=(col,txt,w=150)=>sprite(x=>{x.fillStyle=col;x.beginPath();x.roundRect(0,0,w,46,23);x.fill();x.fillStyle='#fff';x.font='700 24px '+FONT;x.textAlign='center';x.textBaseline='middle';x.fillText(txt,w/2,24)},w,46,.42);
const ease=k=>k<0?0:k>1?1:k*k*(3-2*k);

/* ---------- ground + factory ---------- */
mesh(rbox(16.5,.35,10,.6),mat(0xE2E2E7),-.6,-.35,-.2);
const fac=new T.Group(); S.add(fac); fac.position.set(-.5,0,-3.6);
mesh(rbox(8.4,2.6,2.6,.1),mat(0xF4F4F6),0,0,0,fac);
for(let i=0;i<4;i++){
  const sh=new T.Shape(); sh.moveTo(0,0); sh.lineTo(2.1,0); sh.lineTo(2.1,1.1); sh.lineTo(0,0);
  const g=new T.ExtrudeGeometry(sh,{depth:2.6,bevelEnabled:false}); g.translate(-4.2+i*2.1,2.75,-1.3);
  mesh(g,mat(C.ink,{roughness:.5}),0,0,0,fac);
  mesh(new T.BoxGeometry(.06,1,2.5),mat(0x9fd8ff,{roughness:.2,emissive:0x3b9eff,emissiveIntensity:.15}),-4.2+i*2.1+2.08,3.25,0,fac);
}
mesh(new T.BoxGeometry(1.4,1.7,.08),mat(C.ink),2.6,.85,1.33,fac);
for(let i=0;i<3;i++) mesh(new T.BoxGeometry(1,.6,.06),mat(0xBFE3FF,{roughness:.2}),-3+i*1.6,1.5,1.33,fac);
mesh(new T.CylinderGeometry(.22,.26,2.2,16),mat(0xD4D4D8),3.6,3.6,-.6,fac);

/* ---------- people ---------- */
function person(col,scale=1){
  const g=new T.Group();
  mesh(new T.CapsuleGeometry(.28*scale,.55*scale,6,14),mat(col),0,.58*scale,0,g);
  mesh(new T.SphereGeometry(.24*scale,24,16),mat(C.skin,{roughness:.6}),0,1.35*scale,0,g);
  S.add(g); return g}
const KX=-.4,KZ=.9, KEY=new T.Vector3(KX,1.6,KZ);
const keng=person(C.ink,1.25); keng.position.set(KX,0,KZ);
mesh(new T.CylinderGeometry(.3,.34,.16,20),mat(C.amber),0,1.95,0,keng);
mesh(new T.CylinderGeometry(.42,.42,.04,24),mat(C.amber),0,1.88,0,keng);
const ring=new T.Mesh(new T.TorusGeometry(1,.06,12,64),mat(C.amber,{emissive:C.amber,emissiveIntensity:.6}));
ring.rotation.x=-Math.PI/2; ring.position.set(KX,.04,KZ); S.add(ring);
const ring2=ring.clone(); ring2.material=ring.material.clone(); ring2.material.transparent=true; S.add(ring2);

/* scene 1: colleagues, questions in (problem) / Skill copies out (solved) */
const ASK=[[-3.6,2.6],[-3.3,-.6],[2.4,2.9],[1.7,-1.0]];
const PEOPLE=[],QS=[],OKS=[],REDL=[],TEAL=[],INF=[],OUTF=[],COPIES=[];
const mkLine=(curve,col)=>{const l=new T.Line(new T.BufferGeometry().setFromPoints(curve.getPoints(40)),new T.LineDashedMaterial({color:col,dashSize:.18,gapSize:.14}));l.computeLineDistances();S.add(l);return l};
const dot=col=>{const d=mesh(new T.SphereGeometry(.09,12,8),mat(col,{emissive:col,emissiveIntensity:.5}));d.castShadow=false;return d};
function doc(scale){ // a little Skill file: white page, amber header band
  const g=new T.Group();
  mesh(new T.BoxGeometry(.9*scale,1.15*scale,.06*scale),mat(C.white,{roughness:.5}),0,0,0,g);
  mesh(new T.BoxGeometry(.9*scale,.24*scale,.07*scale),mat(C.amber,{emissive:C.amber,emissiveIntensity:.3}),0,.45*scale,0,g);
  for(let k=0;k<4;k++) mesh(new T.BoxGeometry(.6*scale,.05*scale,.075*scale),mat(0xC9CAD0),-.05*scale,(.15-k*.18)*scale,0,g);
  S.add(g); return g}
ASK.forEach(([x,z],i)=>{
  const p=person(C.grey,.95); p.position.set(x,0,z); p.lookAt(KX,0,KZ); PEOPLE.push(p);
  const q=bubble('#E5484D','?'); q.position.set(x,2.15,z); QS.push(q);
  const ok=bubble('#17C3A5','✓'); ok.position.set(x,2.15,z); OKS.push(ok);
  const cIn=new T.QuadraticBezierCurve3(new T.Vector3(x,1.2,z),new T.Vector3((x+KX)/2,2.6,(z+KZ)/2),new T.Vector3(KX,1.6,KZ));
  const cOut=new T.QuadraticBezierCurve3(new T.Vector3(KX,3.2,KZ),new T.Vector3((x+KX)/2,3.6,(z+KZ)/2),new T.Vector3(x,2.6,z));
  REDL.push(mkLine(cIn,C.red)); TEAL.push(mkLine(cOut,C.teal));
  for(let k=0;k<3;k++){INF.push({d:dot(C.red),c:cIn,o:(k/3+i*.17)%1});OUTF.push({d:dot(C.teal),c:cOut,o:(k/3+i*.17)%1})}
  const cp=doc(.45); COPIES.push({g:cp,c:cOut,i});
});
const SKILL=doc(1.1); const skillTag=pill('#F5A524','SKILL.md',130);

/* scene 2: desk, bills (problem) / robot arm + small tray (solved) */
const desk=new T.Group(); desk.position.set(4.6,0,1.4); S.add(desk);
mesh(rbox(2.4,.12,1.4,.06),mat(0xE9E9EC),0,1,0,desk);
[[-1,-.55],[1,-.55],[-1,.55],[1,.55]].forEach(([x,z])=>mesh(new T.BoxGeometry(.1,1,.1),mat(C.grey),x,.5,z,desk));
const clerk=person(C.violet,.95); clerk.position.set(6.1,0,.9); clerk.lookAt(4.6,0,1.4);
const BILLS=[];
for(let s=0;s<2;s++)for(let i=0;i<14;i++){
  const b=mesh(new T.BoxGeometry(.62,.035,.82),mat(i%4==3?0xFFE7E8:C.white,{roughness:.9}),(s?.45:-.35)+Math.sin(i*1.7)*.05,1.15+i*.045,.05+Math.cos(i*2.3)*.05,desk);
  b.rotation.y=Math.sin(i*3.1)*.18; BILLS.push(b)}
const tagP=pill('#E5484D','×6 รอบ/ใบ'); tagP.position.set(4.6,2.25,1.4);
const tagS=pill('#7C6BFF','บอตกรอก',130); tagS.position.set(3.7,2.85,1.6);
const tagA=pill('#17C3A5','AI อ่าน',110); tagA.position.set(5.0,2.85,1.6);
const incoming=[0,1,2].map(k=>{const m=mesh(new T.BoxGeometry(.62,.035,.82),mat(k==1?0xFFE7E8:C.white,{roughness:.9}),0,0,0,desk);m.castShadow=false;return m});
const aiPlane=new T.Mesh(new T.PlaneGeometry(.75,.95),new T.MeshBasicMaterial({color:C.teal,transparent:true,opacity:.35,side:T.DoubleSide,depthWrite:false}));
aiPlane.rotation.x=-Math.PI/2; desk.add(aiPlane);
const odd=mesh(new T.BoxGeometry(.62,.035,.82),mat(0xFFD2D4,{roughness:.9}),0,0,0,desk);
const exc=bubble('#F5A524','!'); exc.position.set(6.1,2.5,.9);
const bot=new T.Group(); bot.position.set(.55,1.06,-.15); desk.add(bot);
const vm=mat(C.violet,{roughness:.45}), jm=mat(C.ink,{roughness:.4});
mesh(new T.CylinderGeometry(.22,.26,.14,20),jm,0,.07,0,bot);
const arm1=new T.Group(); arm1.position.y=.14; bot.add(arm1);
mesh(new T.BoxGeometry(.14,.7,.14),vm,0,.35,0,arm1);
const arm2=new T.Group(); arm2.position.y=.7; arm1.add(arm2);
mesh(new T.SphereGeometry(.11,14,10),jm,0,0,0,arm2);
mesh(new T.BoxGeometry(.6,.12,.12),vm,-.3,0,0,arm2);
mesh(new T.BoxGeometry(.08,.18,.18),jm,-.6,-.08,0,arm2);
const TRAY=[];
for(let i=0;i<3;i++) TRAY.push(mesh(new T.BoxGeometry(.62,.035,.82),mat(C.white,{roughness:.9}),-.45,1.15+i*.045,.05,desk));
const flyBill=mesh(new T.BoxGeometry(.62,.035,.82),mat(C.white,{roughness:.9}),0,0,0,desk);

/* scene 3: crates (problem: a few sampled) / scanner gate checks every crate (solved) */
const crates=new T.Group(); crates.position.set(-6.2,0,1.6); S.add(crates);
const fruitM=[mat(0x8BC34A,{roughness:.55}),mat(0xF2C230,{roughness:.55})], crateM=mat(C.crate,{roughness:.85});
const SAMPLED=[1,6,9], CRATES=[];
for(let r=0;r<4;r++)for(let c=0;c<3;c++){
  const i=r*3+c, g=new T.Group(); g.position.set(c*1.05-1.05,0,r*1.0-1.5); crates.add(g);
  const bx=mesh(new T.BoxGeometry(.9,.45,.8),crateM,0,.23,0,g);
  for(let f=0;f<4;f++) mesh(new T.SphereGeometry(.16,14,10),fruitM[(i+f)%2],(f%2-.5)*.38,.5,(Math.floor(f/2)-.5)*.32,g);
  CRATES.push({bx,tm:mat(C.teal,{emissive:C.teal,emissiveIntensity:.25}),sampled:SAMPLED.includes(i),r});
}
const gate=new T.Group(); gate.position.set(-6.2,0,1.6); S.add(gate);
const gm=mat(C.ink,{roughness:.4});
mesh(new T.BoxGeometry(.18,1.6,.18),gm,-1.85,.8,0,gate); mesh(new T.BoxGeometry(.18,1.6,.18),gm,1.85,.8,0,gate);
mesh(new T.BoxGeometry(3.9,.22,.3),gm,0,1.65,0,gate);
const lens=mesh(new T.CylinderGeometry(.12,.12,.12,16),mat(C.teal,{emissive:C.teal,emissiveIntensity:1}),0,1.52,0,gate); lens.rotation.x=Math.PI/2;
const scan=new T.Mesh(new T.PlaneGeometry(3.6,.07),new T.MeshBasicMaterial({color:C.teal,transparent:true,opacity:0}));
scan.rotation.x=-Math.PI/2; scan.position.set(-6.2,.9,1.6); S.add(scan);
const beam=new T.Mesh(new T.PlaneGeometry(3.6,1.5),new T.MeshBasicMaterial({color:C.teal,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));
beam.position.set(-6.2,.78,1.6); S.add(beam);

/* ---------- views ---------- */
const V={
  overview:{t:[-.5,.7,.6],az:.28,el:.6,r:25},
  keng:{t:[-.7,.5,1.0],az:.1,el:.8,r:15.5},
  crates:{t:[-6.2,.5,1.6],az:.5,el:.72,r:11},
  skill:{t:[-.6,1.7,1.0],az:.12,el:.5,r:13},
  scan:{t:[-6.2,.6,1.4],az:.45,el:.55,r:11},
  desk:{t:[4.6,1.4,1.1],az:.3,el:.5,r:7.4},
  deskbot:{t:[4.6,1.5,1.1],az:.3,el:.52,r:7},
  final:{t:[-.8,.6,.8],az:.32,el:.62,r:21.5}};
function flags(view,st){
  const f={g1:1,g2:1,g3:1,g4:1,doc:0,copies:0,checks:0,gate:0,allK:0,bot:0,ai:0,hum:0};
  if(view==='overview'){f.g1=st>=1;f.g2=st>=2;f.g3=st>=3;f.g4=st>=4}
  if(view==='skill'){f.doc=st>=1;f.copies=st>=2;f.checks=st>=3}
  if(view==='scan'){f.gate=st>=1;f.allK=st>=2}
  if(view==='desk'||view==='deskbot'){f.g2=0}
  if(view==='deskbot'){f.bot=st>=1;f.ai=st>=2;f.hum=st>=3}
  if(view==='final'){f.doc=f.copies=f.checks=st>=1;f.bot=f.ai=f.hum=st>=2;f.gate=f.allK=st>=3}
  for(const k in f) f[k]=!!f[k];
  return f}
const since={}; let prevF={};
function apply(f,t){
  for(const k in f){ if(!!f[k]!==!!prevF[k]) since[k]=t } prevF=f;
  const age=k=>t-(since[k]||-99);
  // พี่เก่ง
  const k1=f.g1?1:0; ring.scale.setScalar(1+.06*Math.sin(t*3)*k1); ring.material.emissiveIntensity=.25+.5*k1;
  const p=(t*.7)%1; ring2.scale.setScalar(1+p*.9); ring2.material.opacity=k1*(1-p)*.6*(f.checks?.3:1);
  // scene 1
  PEOPLE.forEach(o=>o.visible=!!f.g2);
  QS.forEach((q,i)=>{q.visible=f.g2&&!f.checks; q.position.y=2.15+Math.sin(t*2+i)*.06});
  OKS.forEach((q,i)=>{q.visible=!!f.checks; const s=ease(age('checks')/.5); q.scale.set(.62*s,.62*s,1); q.position.y=2.15+Math.sin(t*2+i)*.06});
  REDL.forEach(l=>l.visible=f.g2&&!f.copies); INF.forEach(o=>{o.d.visible=f.g2&&!f.copies;o.d.position.copy(o.c.getPoint((o.o+t*.35)%1))});
  TEAL.forEach(l=>l.visible=!!f.copies); OUTF.forEach(o=>{o.d.visible=!!f.copies;o.d.position.copy(o.c.getPoint((o.o+t*.35)%1))});
  SKILL.visible=skillTag.visible=!!f.doc;
  const ds=ease(age('doc')/.6); SKILL.scale.setScalar(Math.max(.001,ds)); SKILL.position.set(KX,3.3+Math.sin(t*1.5)*.08,KZ); SKILL.rotation.y=t*.8;
  skillTag.position.set(KX,4.3,KZ);
  COPIES.forEach(o=>{o.g.visible=!!f.copies; const k=ease((age('copies')-o.i*.15)/1.1);
    o.g.position.copy(o.c.getPoint(Math.min(1,Math.max(0,k)))); o.g.position.y+= k>=1?.25+Math.sin(t*2+o.i)*.05:0; o.g.rotation.y=t*.8+o.i});
  // scene 2
  const pile=f.g3&&!f.bot;
  BILLS.forEach((b,i)=>b.visible=pile||(!f.bot&&i<4)); tagP.visible=pile; tagP.position.y=2.25+Math.sin(t*2)*.05;
  bot.visible=TRAY[0].visible=TRAY[1].visible=TRAY[2].visible=tagS.visible=!!f.bot; tagS.position.y=2.85+Math.sin(t*2)*.05;
  incoming.forEach((m,k)=>{m.visible=pile; if(!pile)return; const c=(t*.45+k/3)%1;
    m.position.set(-2.4+c*2.2-(k%2)*.1, 2.4-c*.75+Math.sin(c*Math.PI)*.5, .3-c*.25); m.rotation.y=c*1.5+k; m.rotation.z=(1-c)*.4});
  clerk.position.y=pile?Math.abs(Math.sin(t*6))*.05:0;
  tagA.visible=aiPlane.visible=!!f.ai; tagA.position.y=2.85+Math.sin(t*2+1)*.05;
  if(f.ai){aiPlane.position.copy(flyBill.position).y+=.06; aiPlane.rotation.z=-flyBill.rotation.y; aiPlane.material.opacity=.25+.15*Math.sin(t*8)}
  odd.visible=exc.visible=!!f.hum; if(f.hum){const k=ease(age('hum')/1); odd.position.set(.2+k*.85,1.2+k*.4,-.1-k*.4); odd.rotation.z=k*.8; exc.position.y=2.5+Math.sin(t*3)*.06}
  flyBill.visible=!!f.bot;
  if(f.bot){const c=(t*.5)%1; arm1.rotation.y=Math.sin(c*Math.PI*2)*.9; arm2.rotation.z=.25+Math.sin(c*Math.PI*2+1)*.25;
    flyBill.position.set(.55-Math.cos(arm1.rotation.y)*.6, 1.95-Math.abs(Math.sin(c*Math.PI))*.3, Math.sin(arm1.rotation.y)*.6-.15); flyBill.rotation.y=arm1.rotation.y}
  // scene 3
  CRATES.forEach((c,i)=>{
    const on=f.allK?age('allK')>c.r*.45+.3:(c.sampled&&f.g4);
    c.bx.material=on?c.tm:crateM; c.tm.emissiveIntensity=.2+.15*Math.sin(t*4+i)});
  gate.visible=!!f.gate; const gs=ease(age('gate')/.6); gate.scale.set(1,Math.max(.001,gs),1);
  if(f.allK){const z=-1.5+((age('allK')*.9)%1)*3.2; gate.position.z=1.6+Math.min(z,1.7); beam.position.z=gate.position.z; beam.material.opacity=.14; scan.material.opacity=0}
  else{gate.position.z=1.6-2.1; beam.position.z=gate.position.z; beam.material.opacity=f.gate?.08:0; scan.material.opacity=f.g4&&!f.gate?.55:0; scan.position.z=1.6+Math.sin(t*1.2)*1.5}
}

/* ---------- camera ---------- */
const cur={t:new T.Vector3(...V.overview.t),az:V.overview.az,el:V.overview.el,r:V.overview.r};
let from=null,to=null,tStart=0;
function setCam(view,k){ // k: 0..1 progress of the fly
  const B=V[view];
  if(k>=1||!from){cur.t.set(...B.t);cur.az=B.az;cur.el=B.el;cur.r=B.r}
  else{const e=ease(k);cur.t.lerpVectors(from.t,new T.Vector3(...B.t),e);cur.az=from.az+(B.az-from.az)*e;cur.el=from.el+(B.el-from.el)*e;
    cur.r=from.r+(B.r-from.r)*e+Math.sin(e*Math.PI)*3}}
function placeCam(sway,daz,del){
  const a=cur.az+daz+sway,e=cur.el+del;
  cam.position.set(cur.t.x+Math.sin(a)*Math.cos(e)*cur.r, cur.t.y+Math.sin(e)*cur.r, cur.t.z+Math.cos(a)*Math.cos(e)*cur.r);
  cam.lookAt(cur.t)}
function place(host,W,H){
  const v=new T.Vector3();
  host.querySelectorAll('[data-at]').forEach(el=>{v.set(...el.dataset.at.split(',').map(Number)).project(cam);
    el.style.left=((v.x+1)/2*W).toFixed(1)+'px';el.style.top=((1-v.y)/2*H).toFixed(1)+'px'})}
const stepOf=sec=>{let m=0;sec.querySelectorAll('[data-s]').forEach(e=>{if(e.classList.contains('in'))m=Math.max(m,+e.dataset.s)});return m};
const maxStep=sec=>{let m=0;sec.querySelectorAll('[data-s]').forEach(e=>m=Math.max(m,+e.dataset.s));return m};
function size(host){const W=+host.dataset.w,H=+host.dataset.h;R.setSize(W,H,false);cv.style.width=W+'px';cv.style.height=H+'px';cam.aspect=W/H;cam.updateProjectionMatrix();return [W,H]}

/* still / print mode: one picture per host */
if(ALL){
  HOSTS.forEach(h=>{const sec=h.closest('.s'),[W,H]=size(h),f=flags(h.dataset.view,maxStep(sec));prevF={};for(const k in f)since[k]=-99;
    setCam(h.dataset.view,1);placeCam(0,0,0);apply(f,10);apply(f,20);R.render(S,cam);place(h,W,H);
    const img=new Image();img.src=cv.toDataURL('image/png');img.className='w3img';img.style.width=W+'px';img.style.height=H+'px';h.prepend(img)});
  return}

/* live mode: canvas moves to the active slide's host, camera flies there */
let host=null,daz=0,del=0,drag=false,moved=false,sx,sy;
cv.addEventListener('pointerdown',e=>{drag=true;moved=false;sx=e.clientX;sy=e.clientY;cv.setPointerCapture(e.pointerId)});
cv.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;
  daz-=dx*.006;del=Math.max(-.3,Math.min(.35,del+dy*.004));sx=e.clientX;sy=e.clientY});
const up=()=>drag=false; cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',up);
cv.addEventListener('click',e=>{if(moved)e.stopPropagation()});
cv.addEventListener('dblclick',e=>{daz=0;del=0;e.stopPropagation()});
const clock=new T.Clock(); let t=0,W=900,H=520;
function frame(){
  requestAnimationFrame(frame);
  const sec=document.querySelector('.s.on'); const h=sec&&sec.querySelector('.w3'); if(!h) return;
  t+=Math.min(clock.getDelta(),.05);
  if(h!==host){ // arrived on a new 3D slide
    const fresh=!host; host=h; h.prepend(cv); [W,H]=size(h); daz=0; del=0;
    from=fresh?null:{t:cur.t.clone(),az:cur.az,el:cur.el,r:cur.r}; tStart=t; to=h.dataset.view}
  setCam(to,from?(t-tStart)/1.6:1); placeCam(Math.sin(t*.25)*.12,daz,del);
  apply(flags(to,stepOf(sec)),t); place(h,W,H); R.render(S,cam)}
frame();
})();
