/* Bot-at-work screen: a 3D monitor whose screen is an animated canvas texture */
(function(){
const host=document.getElementById('botscreen'); if(!host||!window.THREE) return;
const T=THREE, ALL=/[?&](all|still)/.test(location.search);
const W=host.clientWidth||900, H=host.clientHeight||540;
const R=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:ALL});
R.setPixelRatio(Math.min(2,window.devicePixelRatio||1)); R.setSize(W,H);
R.outputEncoding=T.sRGBEncoding; host.appendChild(R.domElement);
const S=new T.Scene();
const C=new T.PerspectiveCamera(32,W/H,0.1,100); C.position.set(-0.9,2.05,6.1); C.lookAt(0.45,1.45,0);
S.add(new T.HemisphereLight(0xffffff,0xdfe3ea,0.95));
const dl=new T.DirectionalLight(0xffffff,0.75); dl.position.set(3,6,5); S.add(dl);
const mat=(c,r)=>new T.MeshStandardMaterial({color:c,roughness:r==null?0.6:r,metalness:0.05});
// desk
const desk=new T.Mesh(new T.BoxGeometry(8,0.18,3.6),mat(0xf3f3f5,0.9)); desk.position.set(0.3,-0.09,0.6); S.add(desk);
// monitor
const bez=new T.Mesh(new T.BoxGeometry(4.5,2.85,0.16),mat(0x1d1e22,0.4)); bez.position.set(0,1.75,0); S.add(bez);
const neck=new T.Mesh(new T.BoxGeometry(0.3,0.5,0.14),mat(0x2b2c31)); neck.position.set(0,0.2,-0.05); S.add(neck);
const foot=new T.Mesh(new T.BoxGeometry(1.4,0.06,0.7),mat(0x2b2c31)); foot.position.set(0,0.03,0.05); S.add(foot);
// screen texture
const cv=document.createElement('canvas'); cv.width=1280; cv.height=780;
const g=cv.getContext('2d'); const tex=new T.CanvasTexture(cv); tex.encoding=T.sRGBEncoding;
tex.anisotropy=R.capabilities.getMaxAnisotropy();
const scr=new T.Mesh(new T.PlaneGeometry(4.3,2.62),new T.MeshBasicMaterial({map:tex}));
scr.position.set(0,1.75,0.085); S.add(scr);
// keyboard
const kb=new T.Mesh(new T.BoxGeometry(2.2,0.08,0.75),mat(0xdedfe4,0.7)); kb.position.set(0.1,0.04,1.45); S.add(kb);
// little bot
const P=0x7048e8, bot=new T.Group(); bot.position.set(2.3,0,1.45); S.add(bot);
const body=new T.Mesh(new T.CylinderGeometry(0.34,0.4,0.75,24),mat(P,0.45)); body.position.y=0.38; bot.add(body);
const head=new T.Mesh(new T.SphereGeometry(0.36,32,24),mat(0xffffff,0.35)); head.position.y=1.0; bot.add(head);
const visor=new T.Mesh(new T.BoxGeometry(0.46,0.18,0.1),mat(0x1d1e22,0.3)); visor.position.set(-0.12,1.02,0.3); visor.rotation.y=-0.45; bot.add(visor);
const eyeM=new T.MeshBasicMaterial({color:0x63e6be});
const e1=new T.Mesh(new T.SphereGeometry(0.035,12,8),eyeM), e2=e1.clone();
e1.position.set(-0.2,1.03,0.33); e2.position.set(-0.04,1.03,0.37); bot.add(e1); bot.add(e2);
const ant=new T.Mesh(new T.SphereGeometry(0.06,12,8),new T.MeshBasicMaterial({color:0x63e6be})); ant.position.y=1.45; bot.add(ant);
const antS=new T.Mesh(new T.CylinderGeometry(0.015,0.015,0.12,8),mat(0x9aa0a6)); antS.position.y=1.38; bot.add(antS);
const arm=()=>{const a=new T.Group(); const m=new T.Mesh(new T.CylinderGeometry(0.06,0.06,0.62,12),mat(P,0.45)); m.position.y=-0.31; a.add(m); return a;};
const aL=arm(), aR=arm(); aL.position.set(-0.33,0.62,0.05); aR.position.set(0.33,0.62,0.05); bot.add(aL); bot.add(aR);
bot.rotation.y=-0.9;

// ---------- screen drawing ----------
const F='"IBM Plex Sans Thai",system-ui,sans-serif';
const col={bg:'#F7F7F9',ink:'#1d1e22',mut:'#6a6b73',line:'#e2e3e8',bot:'#7048E8',ai:'#12B886',hum:'#F08C00',red:'#E03131',ok:'#12B886'};
function rr(x,y,w,h,r,fill,stroke){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=3;g.stroke();}}
function tx(t,x,y,sz,c,w,al){g.font=(w||'500')+' '+sz+'px '+F;g.fillStyle=c||col.ink;g.textAlign=al||'left';g.fillText(t,x,y);}
const BILLS=[{no:'INV-2611',ven:'สวนบี (ตัวอย่าง)',date:'10/11/2569',amt:'12,450.00',po:'12,450.00',ok:true},
             {no:'INV-2612',ven:'ร้านวัสดุ (ตัวอย่าง)',date:'11/11/2569',amt:'8,600.00',po:'8,000.00',ok:false}];
const MAILS=['ใบแจ้งหนี้ค่าวัตถุดิบ · สวนบี','ใบแจ้งหนี้ค่าวัสดุ · ร้านวัสดุ','ประชุมทีมขายวันศุกร์','โปรโมชันจากซัพพลายเออร์'];
const LOOP=16;
function stepOf(t){ if(t<2.2) return 0; if(t<4.6) return 1; if(t<8) return 2; if(t<10.4) return 3; return 4; }
function draw(t){
  const bi=t<10.4?0:1, B=BILLS[bi], tt=t<10.4?t:2.2+(t-10.4)*1.6; // second bill replays faster
  g.fillStyle=col.bg; g.fillRect(0,0,1280,780);
  // title bar
  g.fillStyle='#1d1e22'; g.fillRect(0,0,1280,58);
  tx('บอต RPA + AI · กำลังทำงาน',28,38,26,'#fff','700');
  const st=bi===0?stepOf(t):(tt<8?stepOf(tt):4); const lab=['ดึงบิลจากอีเมล','AI อ่านบิล','กรอกลงโปรแกรมบัญชี','เทียบกับใบสั่งซื้อ','ยอดไม่ตรง · ส่งให้คนตรวจ'][st];
  const lc=[col.bot,col.ai,col.bot,col.bot,col.hum][st];
  rr(760,12,500,36,18,lc); tx('● '+lab,1010,38,22,'#fff','700','center');
  // inbox
  rr(20,76,360,684,18,'#fff',col.line); tx('กล่องอีเมล',40,116,24,col.ink,'700');
  const hi=bi; const pick=Math.min(1,Math.max(0,(t<10.4?t:t-10.4)/1.6));
  MAILS.forEach((m,i)=>{const y=136+i*96; const on=i===hi;
    rr(36,y,328,82,12,on?'#F3F0FF':'#fafafb',on?col.bot:null);
    tx(m,52,y+34,19,col.ink,on?'700':'500'); tx(i<2?'แนบไฟล์ PDF':'',52,y+62,16,col.mut);
    if(on&&pick<1){ g.fillStyle=col.bot; g.globalAlpha=0.25+0.5*Math.sin(t*8)**2; g.fillRect(36,y,328*pick,82); g.globalAlpha=1; } });
  // bill document
  const show=Math.min(1,Math.max(0,(tt-1.6)/0.6));
  g.globalAlpha=show; rr(400,76,420,684,18,'#fff',col.line);
  tx('ใบแจ้งหนี้',430,126,30,col.ink,'700'); tx(B.no,790,126,20,col.mut,'500','right');
  const rows=[['ผู้ขาย',B.ven],['วันที่',B.date],['รายการ','วัตถุดิบตามใบสั่งซื้อ'],['ยอดรวม',B.amt+' บาท']];
  rows.forEach((r,i)=>{const y=190+i*92; tx(r[0],430,y,19,col.mut); tx(r[1],430,y+34,24,col.ink,'600');
    if(tt>2.4){ const seen=tt>2.4+i*0.5; if(seen){ g.strokeStyle=col.ai; g.lineWidth=3; g.strokeRect(422,y-26,380,70);} } });
  for(let k=0;k<4;k++){ rr(430,560+k*40,360-k*60,14,7,'#eceef1'); }
  if(tt>2.2&&tt<4.6){ const sy=150+((tt-2.2)/2.4)*560; g.fillStyle='rgba(18,184,134,.18)'; g.fillRect(404,sy-30,412,30); g.fillStyle=col.ai; g.fillRect(404,sy,412,4);
    rr(640,90,160,40,20,col.ai); tx('AI กำลังอ่าน',720,118,18,'#fff','700','center'); }
  g.globalAlpha=1;
  // accounting form
  const showF=Math.min(1,Math.max(0,(tt-4.2)/0.5));
  g.globalAlpha=showF; rr(840,76,420,684,18,'#fff',col.line);
  tx('โปรแกรมบัญชี · บันทึกค่าใช้จ่าย',860,116,22,col.ink,'700');
  const flds=[['เลขที่บิล',B.no],['ผู้ขาย',B.ven],['วันที่',B.date],['ยอดเงิน (บาท)',B.amt]];
  flds.forEach((f,i)=>{const y=150+i*100; tx(f[0],860,y+20,18,col.mut); rr(860,y+30,380,52,10,'#fafafb',col.line);
    const t0=4.6+i*0.8, n=Math.max(0,Math.min(f[1].length,Math.floor((tt-t0)*16)));
    const s=f[1].slice(0,n); tx(s,876,y+66,22,col.ink,'600');
    if(tt>t0&&n<f[1].length&&Math.sin(t*14)>0){ g.fillStyle=col.bot; g.fillRect(878+g.measureText(s).width,y+42,3,30);} });
  // compare with PO
  if(tt>8){ const okb=B.ok;
    rr(860,560,380,170,14,okb?'#E6FCF5':'#FFF5F5',okb?col.ok:col.red);
    tx('เทียบใบสั่งซื้อ',880,598,20,col.mut,'600');
    tx('ใบสั่งซื้อ '+B.po,880,636,22,col.ink,'600'); tx('ใบแจ้งหนี้ '+B.amt,880,670,22,col.ink,'600');
    tx(okb?'✓ ตรงกัน · บันทึกแล้ว':'✗ ยอดไม่ตรง · ส่งให้คนตรวจ',880,712,24,okb?'#0B8A63':col.red,'800'); }
  g.globalAlpha=1;
  tx('ข้อมูลตัวอย่าง',1250,770,16,col.mut,'500','right');
  tex.needsUpdate=true;
  return st;
}
const items=[...document.querySelectorAll('.bsl li')];
const sec=host.closest('section');
let t0=performance.now(), last=-1;
function frame(now){
  const active=ALL||(sec&&sec.classList.contains('on'));
  if(active){
    const t=ALL?8.6:((now-t0)/1000)%LOOP;
    const st=draw(t);
    if(st!==last){ items.forEach((li,i)=>li.classList.toggle('cur',i===st)); items.forEach((li,i)=>li.classList.toggle('done',i<st)); last=st; }
    const k=Math.sin(now/120);
    aL.rotation.x=-0.9+(st===2?0.25*k:0); aR.rotation.x=-0.9-(st===2?0.25*k:0);
    head.rotation.y=st===1?0.25*Math.sin(now/500):0; ant.material.color.setHex(st===4?0xF08C00:0x63e6be);
    bot.position.y=0.03*Math.sin(now/400);
    R.render(S,C);
    if(ALL) return;
  } else { t0=now; }
  requestAnimationFrame(frame);
}
(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(()=>requestAnimationFrame(frame));
})();

/* Vision AI at the receiving table: phone photographs a crate, AI scans, fruits get pass/fail/unsure rings */
(function(){
const host=document.getElementById('visionscene'); if(!host||!window.THREE) return;
const T=THREE, ALL=/[?&](all|still)/.test(location.search);
const W=host.clientWidth||900, H=host.clientHeight||460;
const R=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:ALL});
R.setPixelRatio(Math.min(2,window.devicePixelRatio||1)); R.setSize(W,H); R.outputEncoding=T.sRGBEncoding;
R.domElement.style.display='block'; host.insertBefore(R.domElement,host.firstChild);
const S=new T.Scene();
const C=new T.PerspectiveCamera(34,W/H,0.1,100); C.position.set(3.4,3.9,6.9); C.lookAt(-0.35,1.15,0);
S.add(new T.HemisphereLight(0xffffff,0xdfe3ea,0.95));
const dl=new T.DirectionalLight(0xffffff,0.7); dl.position.set(4,8,5); S.add(dl);
const M=(c,r)=>new T.MeshStandardMaterial({color:c,roughness:r==null?0.6:r,metalness:0.02});
// table
const tb=new T.Mesh(new T.BoxGeometry(6.5,0.2,3.8),M(0xf1f1f3,0.9)); tb.position.y=-0.1; S.add(tb);
// crate (open box)
const cr=new T.Group(); S.add(cr); const wood=M(0xd9a066,0.8);
const bw=2.6,bd=1.9,bh=0.55,th=0.07;
const add=(w,h,d,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),wood); m.position.set(x,y,z); cr.add(m);};
add(bw,th,bd,0,th/2,0); add(bw,bh,th,0,bh/2,bd/2); add(bw,bh,th,0,bh/2,-bd/2); add(th,bh,bd,bw/2,bh/2,0); add(th,bh,bd,-bw/2,bh/2,0);
// fruits 4x3
const res=[0,0,0,0,0,1,0,0,0,2,0,0]; // 0 pass, 1 fail, 2 unsure
const fruits=[], rings=[], RC=[0x12B886,0xE03131,0xF08C00];
for(let k=0;k<12;k++){ const i=k%4, j=Math.floor(k/4);
  const x=-0.93+i*0.62, z=-0.6+j*0.6;
  const base=res[k]===1?0x9c7a2b:(k%3===0?0xf2c94c:0xa9cf54);
  const f=new T.Mesh(new T.SphereGeometry(0.25,24,18),M(base,0.5)); f.scale.y=0.85; f.position.set(x,0.32,z); cr.add(f); fruits.push(f);
  if(res[k]===1){ const sp=new T.Mesh(new T.SphereGeometry(0.08,12,8),M(0x4a3b1a,0.9)); sp.position.set(x+0.12,0.45,z+0.12); cr.add(sp); }
  const rg=new T.Mesh(new T.TorusGeometry(0.29,0.035,10,40),new T.MeshBasicMaterial({color:RC[res[k]]})); rg.rotation.x=Math.PI/2; rg.position.set(x,0.53,z); rg.scale.setScalar(0.001); cr.add(rg); rings.push(rg); }
// phone on a stand
const st=new T.Mesh(new T.CylinderGeometry(0.04,0.04,2.6,12),M(0x55565c)); st.position.set(-2.1,1.3,-0.9); S.add(st);
const arm=new T.Mesh(new T.CylinderGeometry(0.035,0.035,1.7,12),M(0x55565c)); arm.rotation.z=Math.PI/2; arm.position.set(-1.25,2.6,-0.9); S.add(arm);
const ph=new T.Group(); ph.position.set(-0.35,2.5,-0.55); ph.rotation.x=-1.05; S.add(ph);
ph.add(new T.Mesh(new T.BoxGeometry(0.62,1.2,0.07),M(0x1d1e22,0.3)));
const pc=document.createElement('canvas'); pc.width=256; pc.height=512; const pg=pc.getContext('2d');
const ptex=new T.CanvasTexture(pc); ptex.encoding=T.sRGBEncoding;
const pscr=new T.Mesh(new T.PlaneGeometry(0.54,1.1),new T.MeshBasicMaterial({map:ptex})); pscr.position.z=-0.04; pscr.rotation.y=Math.PI; ph.add(pscr);
const lens=new T.Mesh(new T.CylinderGeometry(0.06,0.06,0.03,16),M(0x111111,0.2)); lens.rotation.x=Math.PI/2; lens.position.set(0.15,0.42,0.05); ph.add(lens);
const flash=new T.PointLight(0xffffff,0,8); flash.position.set(-0.3,2.2,-0.3); S.add(flash);
// scan plane
const scan=new T.Mesh(new T.PlaneGeometry(0.08,2.1),new T.MeshBasicMaterial({color:0x12B886,transparent:true,opacity:0.0,side:T.DoubleSide}));
scan.rotation.x=-Math.PI/2; scan.position.y=0.62; cr.add(scan);
const glow=new T.Mesh(new T.PlaneGeometry(1,2.1),new T.MeshBasicMaterial({color:0x12B886,transparent:true,opacity:0.0,side:T.DoubleSide}));
glow.rotation.x=-Math.PI/2; glow.position.y=0.6; cr.add(glow);
const F='"IBM Plex Sans Thai",system-ui,sans-serif';
function phone(stage,t){ pg.fillStyle='#111214'; pg.fillRect(0,0,256,512);
  pg.fillStyle='#fff'; pg.textAlign='center'; pg.font='700 26px '+F;
  if(stage===0){ pg.fillText('ถ่ายรูป',128,240); pg.font='500 20px '+F; pg.fillText('ล็อตสวนบี',128,280); }
  else if(stage===1){ pg.fillStyle='#12B886'; pg.fillText('AI กำลังดู…',128,240); pg.fillRect(40,280,176*Math.min(1,t),10); }
  else { pg.font='700 24px '+F; pg.fillStyle='#12B886'; pg.fillText('ผ่าน 10',128,200); pg.fillStyle='#E03131'; pg.fillText('ไม่ผ่าน 1',128,250); pg.fillStyle='#F08C00'; pg.fillText('ไม่แน่ใจ 1',128,300);
    pg.fillStyle='#8a8b93'; pg.font='500 16px '+F; pg.fillText('ข้อมูลตัวอย่าง',128,360); }
  ptex.needsUpdate=true; }
const tags=[...host.querySelectorAll('[data-vz]')];
const sec=host.closest('section'); const LOOP=9; let t0=performance.now(), lastSt=-1;
function frame(now){
  const active=ALL||(sec&&sec.classList.contains('on'));
  if(active){
    const t=ALL?7:((now-t0)/1000)%LOOP;
    const stage=t<1.6?0:(t<4.4?1:2);
    flash.intensity=(t>1.0&&t<1.35)?3.5:0;
    const u=Math.min(1,Math.max(0,(t-1.6)/2.8));
    scan.material.opacity=stage===1?0.95:0; glow.material.opacity=stage===1?0.18:0;
    scan.position.x=-1.3+2.6*u; glow.position.x=scan.position.x-0.5; glow.visible=stage===1;
    rings.forEach((r,k)=>{ const tk=4.4+k*0.12; const v=t<tk?0.001:Math.min(1,(t-tk)/0.25); r.scale.setScalar(v); });
    fruits.forEach((f,k)=>{ f.position.y=0.32+(stage===2&&res[k]?0.06*Math.abs(Math.sin(now/220)):0); });
    phone(stage,u);
    if(stage!==lastSt){ tags.forEach((g,i)=>g.classList.toggle('cur',i===stage)); lastSt=stage; }
    R.render(S,C);
    if(ALL) return;
  } else t0=now;
  requestAnimationFrame(frame);
}
(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(()=>requestAnimationFrame(frame));
})();
