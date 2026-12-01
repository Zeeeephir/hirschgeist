import * as THREE from 'three';

// ---------- Utilitaires ----------
const $ = id => document.getElementById(id);
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
let rand = mulberry32(1516);
const WORLD = 400;          // taille du monde
const HERB_TOTAL = 56;

// bruit de valeur simple pour le relief
const perm = Array.from({length:256},()=>Math.floor(mulberry32(42)()*256));
const rr = mulberry32(7); const grid = []; for(let i=0;i<64*64;i++) grid.push(rr());
function gridAt(x,y){return grid[((y%64+64)%64)*64+((x%64+64)%64)]}
function smooth(t){return t*t*(3-2*t)}
function noise(x,y){
  const xi=Math.floor(x), yi=Math.floor(y), xf=x-xi, yf=y-yi;
  const a=gridAt(xi,yi), b=gridAt(xi+1,yi), c=gridAt(xi,yi+1), d=gridAt(xi+1,yi+1);
  const u=smooth(xf), v=smooth(yf);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
function heightAt(x,z){
  let h = noise(x*0.012+10,z*0.012+10)*30 + noise(x*0.03,z*0.03)*8 + noise(x*0.08,z*0.08)*2;
  const d = Math.hypot(x,z);
  h *= Math.min(1, d/40);          // plateau plat autour de la distillerie
  return h - 12;
}
const WATER_LEVEL = -6;

// ---------- Rendu ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9fb8a0, 0.012);
const camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, 0.1, 800);

addEventListener('resize', ()=>{
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
});

// Lumières
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x3a4a2a, 0.6); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0cc, 1.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
const sc = sun.shadow.camera; sc.left=-60; sc.right=60; sc.top=60; sc.bottom=-60; sc.near=1; sc.far=400;
scene.add(sun); scene.add(sun.target);

// Ciel / étoiles
const starGeo = new THREE.BufferGeometry();
const sp = []; for(let i=0;i<1500;i++){const v=new THREE.Vector3(rand()-.5,rand()*.5+.05,rand()-.5).normalize().multiplyScalar(600);sp.push(v.x,v.y,v.z)}
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp,3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({color:0xffffff,size:1.6,fog:false,transparent:true,opacity:0}));
scene.add(stars);

// Texture d'herbe générée
function makeTexture(base, var_, size=128){
  const c=document.createElement('canvas'); c.width=c.height=size; const g=c.getContext('2d');
  g.fillStyle=base; g.fillRect(0,0,size,size);
  for(let i=0;i<2500;i++){g.fillStyle=`rgba(${var_[0]+Math.random()*30|0},${var_[1]+Math.random()*40|0},${var_[2]+Math.random()*20|0},.5)`;g.fillRect(Math.random()*size,Math.random()*size,2,2)}
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.colorSpace=THREE.SRGBColorSpace; return t;
}

// Terrain
const SEG = 200;
const tGeo = new THREE.PlaneGeometry(WORLD*2, WORLD*2, SEG, SEG);
tGeo.rotateX(-Math.PI/2);
const tp = tGeo.attributes.position; const colors=[];
for(let i=0;i<tp.count;i++){
  const x=tp.getX(i), z=tp.getZ(i), h=heightAt(x,z); tp.setY(i,h);
  const col = h<WATER_LEVEL+1.2 ? [0.55,0.5,0.35] : h>12 ? [0.5,0.5,0.5] : [0.2+Math.random()*.06,0.4+Math.random()*.1,0.15];
  colors.push(...col);
}
tGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
tGeo.computeVertexNormals();
const grassTex = makeTexture('#3d6b2a',[20,50,10]); grassTex.repeat.set(120,120);
const terrain = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({map:grassTex, vertexColors:true, roughness:1}));
terrain.receiveShadow = true; scene.add(terrain);

// Eau
const water = new THREE.Mesh(new THREE.PlaneGeometry(WORLD*2,WORLD*2), new THREE.MeshStandardMaterial({color:0x2a5f7a,transparent:true,opacity:.75,roughness:.1,metalness:.3}));
water.rotation.x=-Math.PI/2; water.position.y=WATER_LEVEL; scene.add(water);

// ---------- Végétation ----------
const trunkMat = new THREE.MeshStandardMaterial({color:0x4a3320,roughness:1});
const leafMat = new THREE.MeshStandardMaterial({color:0x1f4d2a,roughness:.9});
const leafMat2 = new THREE.MeshStandardMaterial({color:0x2d6a35,roughness:.9});
const rockMat = new THREE.MeshStandardMaterial({color:0x777777,roughness:1,flatShading:true});
const colliders = []; // {x,z,r}

const TREES = 1800;
const trunkIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3,0.5,4,6), trunkMat, TREES);
const leaf1IM = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6,5,7), leafMat, TREES);
const leaf2IM = new THREE.InstancedMesh(new THREE.ConeGeometry(2,4,7), leafMat2, TREES);
[trunkIM,leaf1IM,leaf2IM].forEach(m=>{m.castShadow=true;m.receiveShadow=true;scene.add(m)});
const dummy = new THREE.Object3D(); let ti=0;
for(let tries=0; tries<8000 && ti<TREES; tries++){
  const x=(rand()-.5)*WORLD*1.9, z=(rand()-.5)*WORLD*1.9, h=heightAt(x,z);
  if(h<WATER_LEVEL+1.5 || h>14 || Math.hypot(x,z)<28) continue;
  const s=0.8+rand()*0.9;
  dummy.rotation.set(0,rand()*6,0); dummy.scale.set(s,s,s);
  dummy.position.set(x,h+2*s,z); dummy.updateMatrix(); trunkIM.setMatrixAt(ti,dummy.matrix);
  dummy.position.set(x,h+6*s,z); dummy.updateMatrix(); leaf1IM.setMatrixAt(ti,dummy.matrix);
  dummy.position.set(x,h+9*s,z); dummy.updateMatrix(); leaf2IM.setMatrixAt(ti,dummy.matrix);
  colliders.push({x,z,r:0.7*s}); ti++;
}
trunkIM.count=leaf1IM.count=leaf2IM.count=ti;

// Rochers
for(let i=0;i<150;i++){
  const x=(rand()-.5)*WORLD*1.8, z=(rand()-.5)*WORLD*1.8, h=heightAt(x,z);
  if(h<WATER_LEVEL||Math.hypot(x,z)<28) continue;
  const s=1+rand()*3;
  const r=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0), rockMat);
  r.position.set(x,h+s*.3,z); r.rotation.set(rand()*3,rand()*3,rand()*3); r.castShadow=r.receiveShadow=true; scene.add(r);
  colliders.push({x,z,r:s*.9});
}

// ---------- Distillerie ----------
const dist = new THREE.Group();
const wallMat = new THREE.MeshStandardMaterial({color:0x8a6a45,roughness:.9});
const roofMat = new THREE.MeshStandardMaterial({color:0x5a2a1a,roughness:.8});
const base = new THREE.Mesh(new THREE.BoxGeometry(14,7,10), wallMat); base.position.y=3.5; base.castShadow=base.receiveShadow=true; dist.add(base);
const roof = new THREE.Mesh(new THREE.ConeGeometry(11,5,4), roofMat); roof.position.y=9.5; roof.rotation.y=Math.PI/4; roof.castShadow=true; dist.add(roof);
const chim = new THREE.Mesh(new THREE.CylinderGeometry(.8,1,6,8), new THREE.MeshStandardMaterial({color:0x6a4a3a})); chim.position.set(4,10,0); dist.add(chim);
const door = new THREE.Mesh(new THREE.BoxGeometry(2.4,4,.3), new THREE.MeshStandardMaterial({color:0x2a1a10})); door.position.set(0,2,5.1); dist.add(door);
const lamp = new THREE.PointLight(0xffaa44, 2, 30); lamp.position.set(0,5,7); dist.add(lamp);
const dh = heightAt(0,0); dist.position.set(0,dh,-20); scene.add(dist);
// zone de dépôt devant la porte
const DEPOT = new THREE.Vector3(0, dh, -20+8);
const altar = new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.4,1,12), new THREE.MeshStandardMaterial({color:0x555555}));
altar.position.set(0,dh+.5,-10); scene.add(altar);
const altarGlow = new THREE.PointLight(0xe0a526, 1.5, 14); altarGlow.position.set(0,dh+3,-10); scene.add(altarGlow);
colliders.push({x:0,z:-20,r:9});

// ---------- Herbes ----------
const herbs = [];
const herbGeo = new THREE.ConeGeometry(.35,1,5);
const herbMat = new THREE.MeshStandardMaterial({color:0x66ff88, emissive:0x22aa44, emissiveIntensity:.9});
for(let i=0;i<HERB_TOTAL;i++){
  let x,z,h,t=0;
  do{ x=(rand()-.5)*WORLD*1.6; z=(rand()-.5)*WORLD*1.6; h=heightAt(x,z); t++; }while((h<WATER_LEVEL+1||Math.hypot(x,z)<35)&&t<200);
  const g=new THREE.Group();
  for(let k=0;k<4;k++){const m=new THREE.Mesh(herbGeo,herbMat); m.position.set((rand()-.5)*.6,.5,(rand()-.5)*.6); m.rotation.z=(rand()-.5)*.5; g.add(m)}
  const l=new THREE.PointLight(0x66ff88,.8,6); l.position.y=1; g.add(l);
  g.position.set(x,h,z); scene.add(g); herbs.push({mesh:g,x,z,taken:false});
}

// ---------- Cerf mystique ----------
const deer = new THREE.Group();
const bodyM = new THREE.MeshStandardMaterial({color:0x8a5a2b,roughness:.8});
const body = new THREE.Mesh(new THREE.BoxGeometry(3,1.6,1.2), bodyM); body.position.y=2.2; deer.add(body);
const neck = new THREE.Mesh(new THREE.BoxGeometry(.7,1.6,.7), bodyM); neck.position.set(1.6,3.1,0); neck.rotation.z=-.4; deer.add(neck);
const head = new THREE.Mesh(new THREE.BoxGeometry(1,.7,.6), bodyM); head.position.set(2.2,3.8,0); deer.add(head);
for(const [lx,lz] of [[-1.1,-.4],[-1.1,.4],[1.1,-.4],[1.1,.4]]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.28,1.8,.28),bodyM); leg.position.set(lx,.9,lz); deer.add(leg)}
const antM = new THREE.MeshStandardMaterial({color:0xddccaa});
for(const s of [-1,1]){
  for(let k=0;k<3;k++){const a=new THREE.Mesh(new THREE.CylinderGeometry(.04,.06,1.1,5),antM); a.position.set(2.1-k*.1,4.5+k*.3,s*(.3+k*.35)); a.rotation.x=s*(.5+k*.2); deer.add(a)}
}
// croix lumineuse entre les bois
const crossMat = new THREE.MeshBasicMaterial({color:0xffd060});
const c1 = new THREE.Mesh(new THREE.BoxGeometry(.1,.9,.1), crossMat), c2 = new THREE.Mesh(new THREE.BoxGeometry(.5,.1,.1), crossMat);
c1.position.set(2.1,5.3,0); c2.position.set(2.1,5.4,0); deer.add(c1,c2);
const deerLight = new THREE.PointLight(0xffd060,2.5,25); deerLight.position.set(2.1,5.3,0); deer.add(deerLight);
scene.add(deer);
let deerAngle = 0;

// ---------- Joueur ----------
const player = { pos:new THREE.Vector3(0,0,10), vel:new THREE.Vector3(), yaw:0, pitch:0, onGround:false, stamina:100 };
player.pos.y = heightAt(0,10)+1.7;
const keys = {};
let sens = 0.5, state = 'menu', collected = 0, delivered = false, startTime = 0, elapsed = 0;

addEventListener('keydown', e=>{
  keys[e.code]=true;
  if(e.code==='KeyE' && state==='play') interact();
});
addEventListener('keyup', e=>keys[e.code]=false);
addEventListener('mousemove', e=>{
  if(state!=='play' || document.pointerLockElement!==canvas) return;
  player.yaw -= e.movementX*0.0006*sens*2; player.pitch -= e.movementY*0.0006*sens*2;
  player.pitch = Math.max(-1.5,Math.min(1.5,player.pitch));
});
document.addEventListener('pointerlockchange', ()=>{
  if(document.pointerLockElement!==canvas && state==='play') showScreen('pauseScreen','pause');
});

// ---------- Audio simple ----------
let actx=null, masterVol=.5;
function beep(freq,dur=.15,type='sine'){
  if(!actx) return; const o=actx.createOscillator(), g=actx.createGain();
  o.type=type;o.frequency.value=freq;g.gain.value=.15*masterVol;o.connect(g);g.connect(actx.destination);
  g.gain.exponentialRampToValueAtTime(.0001,actx.currentTime+dur);o.start();o.stop(actx.currentTime+dur);
}
function startAmbience(){
  if(!actx) return;
  const buf=actx.createBuffer(1,actx.sampleRate*2,actx.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*.3;
  const src=actx.createBufferSource(); src.buffer=buf; src.loop=true;
  const f=actx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=400;
  const g=actx.createGain(); g.gain.value=.08; src.connect(f);f.connect(g);g.connect(actx.destination); src.start();
}

// ---------- Interface ----------
function showScreen(id, newState){
  document.querySelectorAll('.screen').forEach(s=>s.classList.add('hidden'));
  if(id) $(id).classList.remove('hidden');
  if(newState) state=newState;
  $('hud').classList.toggle('hidden', state!=='play' && state!=='pause');
}
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.remove('hidden');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.add('hidden'),2500)}
function fmt(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0')}

function startGame(){
  if(!actx){ try{actx=new (window.AudioContext||window.webkitAudioContext)(); startAmbience();}catch(e){} }
  collected=0; delivered=false;
  herbs.forEach(h=>{h.taken=false;h.mesh.visible=true});
  player.pos.set(0,heightAt(0,10)+1.7,10); player.vel.set(0,0,0); player.yaw=0; player.pitch=0; player.stamina=100;
  startTime=performance.now(); elapsed=0;
  $('herbCount').textContent=0; $('herbTotal').textContent=HERB_TOTAL;
  $('objective').textContent='Récolte les herbes rares (suis le cerf doré)';
  showScreen(null,'play'); canvas.requestPointerLock();
  toast('Bienvenue dans la forêt…');
}
function resume(){ showScreen(null,'play'); canvas.requestPointerLock(); }

$('btnPlay').onclick=startGame;
$('btnControls').onclick=()=>showScreen('controlsScreen','menu');
$('btnOptions').onclick=()=>showScreen('optionsScreen','menu');
$('btnCredits').onclick=()=>showScreen('creditsScreen','menu');
document.querySelectorAll('.back').forEach(b=>b.onclick=()=>showScreen('mainMenu','menu'));
$('btnResume').onclick=resume;
$('btnQuit').onclick=()=>showScreen('mainMenu','menu');
$('btnReplay').onclick=startGame;
$('optSens').oninput=e=>sens=e.target.value/10;
$('optFog').oninput=e=>scene.fog.density=0.03-e.target.value*0.0026;
$('optVol').oninput=e=>masterVol=e.target.value/10;

// ---------- Interaction ----------
function nearestHerb(){
  let best=null,bd=3.2;
  for(const h of herbs){ if(h.taken) continue; const d=Math.hypot(h.x-player.pos.x,h.mesh.position.z-player.pos.z); if(d<bd){bd=d;best=h} }
  return best;
}
function nearDepot(){ return Math.hypot(player.pos.x-0, player.pos.z-(-10)) < 4; }
function interact(){
  const h=nearestHerb();
  if(h){ h.taken=true; h.mesh.visible=false; collected++; $('herbCount').textContent=collected; beep(660,.2); beep(880,.25,'triangle');
    toast(`Herbe récoltée (${collected}/${HERB_TOTAL})`);
    if(collected===HERB_TOTAL) $('objective').textContent='Rapporte les herbes à la distillerie !';
    return; }
  if(nearDepot()){
    if(collected>=HERB_TOTAL){ win(); } else toast(`Il manque ${HERB_TOTAL-collected} herbes pour la recette`);
  }
}
function win(){
  state='win'; document.exitPointerLock();
  $('winText').textContent=`Tu as reconstitué la recette des 56 herbes en ${fmt(elapsed)}. L'esprit du cerf veille sur toi.`;
  showScreen('winScreen','win'); beep(523,.4);beep(659,.5);beep(784,.7);
}

// ---------- Mise à jour ----------
function collide(p){
  for(const c of colliders){
    const dx=p.x-c.x, dz=p.z-c.z, d=Math.hypot(dx,dz), min=c.r+.5;
    if(d<min && d>0){ p.x=c.x+dx/d*min; p.z=c.z+dz/d*min; }
  }
}
let stepT=0;
function update(dt){
  // déplacement
  const fwd=(keys.KeyW||keys.KeyZ||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
  const str=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.KeyQ||keys.ArrowLeft?1:0);
  const sprint=keys.ShiftLeft&&player.stamina>1&&(fwd||str);
  const speed=sprint?11:6;
  player.stamina=Math.max(0,Math.min(100,player.stamina+(sprint?-25:15)*dt));
  const sin=Math.sin(player.yaw), cos=Math.cos(player.yaw);
  let mx=(-sin*fwd+cos*str), mz=(-cos*fwd-sin*str);
  const len=Math.hypot(mx,mz)||1;
  player.pos.x+=mx/len*speed*dt*(fwd||str?1:0); player.pos.z+=mz/len*speed*dt*(fwd||str?1:0);
  collide(player.pos);
  const lim=WORLD-5; player.pos.x=Math.max(-lim,Math.min(lim,player.pos.x)); player.pos.z=Math.max(-lim,Math.min(lim,player.pos.z));
  // gravité / saut
  const gh=heightAt(player.pos.x,player.pos.z)+1.7;
  player.vel.y-=28*dt; player.pos.y+=player.vel.y*dt;
  if(player.pos.y<=gh){player.pos.y=gh;player.vel.y=0;player.onGround=true}else player.onGround=false;
  if(keys.Space&&player.onGround){player.vel.y=9}
  // bruit de pas
  if(player.onGround&&(fwd||str)){stepT+=dt*(sprint?1.6:1); if(stepT>.4){stepT=0;beep(90+Math.random()*30,.06,'square')}}
  // caméra
  camera.position.copy(player.pos);
  camera.rotation.order='YXZ'; camera.rotation.y=player.yaw; camera.rotation.x=player.pitch;

  // cycle jour/nuit (cycle complet ~ 6 minutes)
  const t=(performance.now()/1000/360)%1, ang=t*Math.PI*2;
  const sunY=Math.sin(ang), day=Math.max(0,Math.min(1,sunY*1.6+.3));
  sun.position.set(player.pos.x+Math.cos(ang)*150, sunY*150+20, player.pos.z+60);
  sun.target.position.copy(player.pos); sun.intensity=.15+day*1.2;
  hemi.intensity=.15+day*.55;
  const skyDay=new THREE.Color(0x9fc4e8), skyNight=new THREE.Color(0x070b18), dusk=new THREE.Color(0xd9824a);
  const sky=skyNight.clone().lerp(skyDay,day); if(sunY>-.1&&sunY<.25) sky.lerp(dusk,.5);
  scene.background=sky; scene.fog.color.copy(sky);
  stars.material.opacity=1-day; stars.position.copy(player.pos);

  // herbes animées
  const now=performance.now()/1000;
  herbs.forEach((h,i)=>{ if(!h.taken){h.mesh.rotation.y=now+i; h.mesh.position.y=heightAt(h.x,h.z)+Math.sin(now*2+i)*.08} });

  // cerf : se promène en cercle et s'approche de la prochaine herbe
  deerAngle+=dt*.05;
  const target=herbs.find(h=>!h.taken);
  let tx=Math.cos(deerAngle)*60, tz=Math.sin(deerAngle)*60-20;
  if(target){ tx=target.x+8; tz=target.z+8; }
  const dx=tx-deer.position.x, dz=tz-deer.position.z, dd=Math.hypot(dx,dz);
  if(dd>3){ deer.position.x+=dx/dd*3.5*dt; deer.position.z+=dz/dd*3.5*dt; deer.rotation.y=-Math.atan2(dz,dx); }
  deer.position.y=Math.max(heightAt(deer.position.x,deer.position.z),WATER_LEVEL);

  // HUD
  elapsed=(performance.now()-startTime)/1000; $('timer').textContent=fmt(elapsed);
  $('staminaBar').style.width=player.stamina+'%';
  const dirs=['N','NE','E','SE','S','SO','O','NO'];
  let deg=((-player.yaw*180/Math.PI)%360+360)%360; $('compass').textContent=dirs[Math.round(deg/45)%8]+' '+Math.round(deg)+'°';
  const pr=$('prompt');
  if(nearestHerb()){pr.textContent='[E] Récolter l\'herbe';pr.classList.remove('hidden')}
  else if(nearDepot()){pr.textContent=collected>=HERB_TOTAL?'[E] Reconstituer la recette':'[E] Autel de la distillerie ('+collected+'/'+HERB_TOTAL+')';pr.classList.remove('hidden')}
  else pr.classList.add('hidden');
  drawMinimap();
}

const mm=$('minimap'), mg=mm.getContext('2d');
function drawMinimap(){
  const S=160, scale=S/220;
  mg.clearRect(0,0,S,S); mg.save(); mg.translate(S/2,S/2); mg.rotate(player.yaw);
  const w=(x,z)=>[(x-player.pos.x)*scale,(z-player.pos.z)*scale];
  mg.fillStyle='#e0a526'; let p=w(0,-10); mg.fillRect(p[0]-4,p[1]-4,8,8);
  mg.fillStyle='#66ff88'; for(const h of herbs){ if(h.taken) continue; p=w(h.x,h.z); if(Math.hypot(p[0],p[1])<S/2-3){mg.beginPath();mg.arc(p[0],p[1],2,0,7);mg.fill()} }
  mg.fillStyle='#ffd060'; p=w(deer.position.x,deer.position.z); if(Math.hypot(p[0],p[1])<S/2-3){mg.fillRect(p[0]-3,p[1]-3,6,6)}
  mg.restore();
  mg.fillStyle='#fff'; mg.beginPath(); mg.moveTo(S/2,S/2-6); mg.lineTo(S/2-4,S/2+4); mg.lineTo(S/2+4,S/2+4); mg.fill();
}

// ---------- Boucle ----------
let last=performance.now();
function loop(){
  requestAnimationFrame(loop);
  const n=performance.now(), dt=Math.min(.05,(n-last)/1000); last=n;
  if(state==='play') update(dt);
  else if(state==='menu'){ // caméra cinématique en fond de menu
    const a=n/12000; camera.position.set(Math.cos(a)*45,heightAt(0,0)+20,Math.sin(a)*45-20); camera.lookAt(0,heightAt(0,0)+5,-20);
    scene.background=new THREE.Color(0x9fc4e8); scene.fog.color.set(0x9fc4e8);
    sun.position.set(100,120,60); sun.target.position.set(0,0,-20);
  }
  renderer.render(scene,camera);
}
scene.background=new THREE.Color(0x9fc4e8);
loop();
