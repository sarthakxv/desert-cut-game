import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LANES, overlaps, advanceRide } from './simulation.js?v=2';
import { readControls } from './controls.js';
import { RideAudio } from './sound.js';

const $ = id => document.getElementById(id);
const canvas = $('road');
const audio = new RideAudio();
const scene = new THREE.Scene();
scene.background = new THREE.Color('#d7dece');
scene.fog = new THREE.Fog('#d7dece', 85, 250);
// Keep depth precision inside the visible range; fog ends at 250 meters.
const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 350);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
} catch {
  $('load-status').textContent = 'This browser could not start WebGL. Try a browser with hardware acceleration enabled.';
  throw new Error('WebGL unavailable');
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
scene.add(new THREE.HemisphereLight(0xfff3db, 0x68705a, 2.5));
const sun = new THREE.DirectionalLight(0xfff0d7, 3.1);
sun.position.set(-20, 60, 35);
scene.add(sun);

const keys = new Set();
const touch = {left:false,right:false,brake:false,accelerate:false};
let mode = 'loading', bike, carTemplate, toastTimer = 0, best = 0, renderClock = 0;
let ride = {x:0, speed:0, distance:0, misses:0, passed:0};
const highwayChunks = [], cars = [];
const CHUNK_LENGTH = 935 * 0.45;
const ROUTE_ORIGIN = 40;
const BEST_DISTANCE_KEY = 'desert-cut-best';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
try {
  // Existing players may still have their best distance under the previous name.
  best = Number(localStorage.getItem(BEST_DISTANCE_KEY) ?? localStorage.getItem('open-road-best')) || 0;
} catch {}
function setBest() { $('best').innerHTML = `${Math.floor(best).toLocaleString()}<span>m</span>`; }
setBest();

function resize() {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

function normalizeCar(model) {
  model.scale.setScalar(0.18);
  model.rotation.y = Math.PI;
  return model;
}
const loader = new GLTFLoader();
try {
  const loaded = await Promise.all(['motorcycle','sedan','desert-highway'].map(name => loader.loadAsync(`assets/${name}.glb?v=3`)));
  bike = loaded[0].scene;
  const bikeVisual = new THREE.Group();
  bikeVisual.add(bike);
  bike.scale.setScalar(0.85);
  bike.position.set(0.038,0.595,-0.354);
  bike = bikeVisual;
  bike.position.z = 2;
  scene.add(bike);
  carTemplate = normalizeCar(loaded[1].scene);
  // The exported highway has a single asphalt layer. Filter its texture at
  // grazing angles so distant lane markings don't shimmer during movement.
  const anisotropy = Math.max(1, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  loaded[2].scene.traverse(node => {
    if(!node.isMesh)return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for(const material of materials) {
      if(material.name==='Road' && material.map) {
        material.map.anisotropy=anisotropy;
        material.map.minFilter=THREE.LinearMipmapLinearFilter;
      }
    }
  });
  for (let i=0;i<3;i++) {
    const chunk = loaded[2].scene.clone(true);
    chunk.scale.setScalar(0.45); chunk.rotation.y=Math.PI;
    chunk.position.set(0, 4.998*0.45, ROUTE_ORIGIN-i*CHUNK_LENGTH);
    highwayChunks.push(chunk); scene.add(chunk);
  }
  for(let i=0;i<9;i++) {
    const model=carTemplate.clone(true);
    model.position.set(LANES[i%4],0,-45-i*30);
    cars.push({model,velocity:15+(i%3)*3,passed:false});scene.add(model);
  }
  mode='menu'; $('start').disabled=false; $('start-label').textContent='HIT THE HIGHWAY';
  $('load-status').textContent='Ready when you are.';
  document.body.dataset.ready='true';
} catch(error) {
  console.error(error); $('load-status').textContent='The highway could not load. Check your connection and reload.';
  $('start-label').textContent='RELOAD';$('start').disabled=false;$('start').onclick=()=>location.reload();
  mode='error';
}

function clearInput() {keys.clear();Object.keys(touch).forEach(k=>touch[k]=false);}
function startRide() {
  if(!bike || mode==='loading') return;
  clearInput();ride={x:0,speed:18,distance:0,misses:0,passed:0};bike.position.x=0;bike.rotation.z=0;
  $('toast').textContent='';toastTimer=0;
  highwayChunks.forEach((c,i)=>c.position.z=ROUTE_ORIGIN-i*CHUNK_LENGTH);
  cars.forEach((c,i)=>{c.model.position.set(LANES[i%4],0,-45-i*30);c.passed=false;});
  mode='playing';document.body.classList.add('riding');
  audio.stop();audio.start();
  $('menu').hidden=true;$('pause-menu').hidden=true;$('hud').hidden=false;$('speedometer').hidden=false;
  $('touch-controls').hidden=false;$('pause').disabled=false;$('pause').textContent='Ⅱ';$('pause').setAttribute('aria-label','Pause game');
  canvas.focus(); updateHud();
}
function pauseRide() {
  if(mode!=='playing' && mode!=='paused') return;
  mode=mode==='playing'?'paused':'playing';clearInput();
  if(mode==='paused')audio.stop();else audio.start(false);
  $('pause-menu').hidden=mode!=='paused';$('touch-controls').hidden=mode!=='playing';
  $('pause').textContent=mode==='paused'?'▶':'Ⅱ';$('pause').setAttribute('aria-label',mode==='paused'?'Resume game':'Pause game');
  if(mode==='paused') $('resume').focus();else canvas.focus();
}
function crash() {
  mode='crashed';clearInput();bike.rotation.z=0.45;
  audio.stop();audio.play('crash',0.5);
  updateHud();
  document.body.classList.remove('riding');
  best = Math.max(best, ride.distance);
  try { localStorage.setItem(BEST_DISTANCE_KEY, String(best)); } catch {}
  setBest();$('touch-controls').hidden=true;$('pause').disabled=true;
  $('menu-title').innerHTML='CLOSE CALL.<br>GO <em>AGAIN.</em>';
  $('menu-description').textContent=`${Math.floor(ride.distance).toLocaleString()} meters. ${ride.misses} near misses. There’s always another stretch of road.`;
  $('start-label').textContent='RIDE AGAIN';$('load-status').textContent='A new run. A little more nerve.';
  $('menu').hidden=false;$('start').focus();
}
function updateHud() {
  $('distance').innerHTML=`${Math.floor(ride.distance).toLocaleString()}<span>m</span>`;
  $('speed').textContent=Math.round(ride.speed*3.6);
  $('misses').textContent=String(ride.misses).padStart(2,'0');
  const input = readControls(keys,touch);
  for(const button of document.querySelectorAll('[data-control="accelerate"], [data-control="brake"]')) {
    button.setAttribute('aria-pressed',String(mode==='playing' && input[button.dataset.control]));
  }
}
function notify(text) {$('toast').textContent=text;toastTimer=1.5;}
$('start').addEventListener('click',()=>{if(mode!=='error')startRide();});
$('pause').addEventListener('click',pauseRide);$('resume').addEventListener('click',pauseRide);
$('sound').addEventListener('click',()=>{
  const enabled=audio.toggle();
  $('sound').textContent=enabled?'SOUND ON':'SOUND OFF';
  $('sound').setAttribute('aria-pressed',String(!enabled));
  $('sound').setAttribute('aria-label',enabled?'Mute sound':'Unmute sound');
});
addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code) && mode==='playing')e.preventDefault();
  if((e.code==='KeyP'||e.code==='Escape')&&!e.repeat)pauseRide();
  if(e.code==='KeyR'&&mode==='crashed')startRide();
  if(mode==='playing')keys.add(e.code);
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{clearInput();if(mode==='playing')pauseRide();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing')pauseRide();});
for(const button of document.querySelectorAll('[data-control]')) {
  const name=button.dataset.control;
  button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);touch[name]=true;});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,()=>touch[name]=false);
}

let previous=performance.now(), hudClock=0;
function frame(now) {
  const dt=Math.min((now-previous)/1000,0.05);previous=now;renderClock+=dt;
  if(mode==='playing') {
    const input=readControls(keys,touch);
    advanceRide(ride,input,dt);
    audio.update(ride.speed,input);
    bike.position.x=ride.x;
    bike.rotation.z=THREE.MathUtils.damp(bike.rotation.z,-input.steer*0.19,8,dt);
    for(const chunk of highwayChunks) {
      chunk.position.z+=ride.speed*dt;
      if(chunk.position.z>CHUNK_LENGTH+ROUTE_ORIGIN)chunk.position.z-=CHUNK_LENGTH*3;
    }
    for(const car of cars) {
      car.model.position.z+=(ride.speed-car.velocity)*dt;
      if(overlaps(ride.x,car.model.position.x,car.model.position.z)){crash();break;}
      if(car.model.position.z>6&&!car.passed) {
        car.passed=true;ride.passed++;
        const gap=Math.abs(ride.x-car.model.position.x);
        if(gap<2.65){ride.misses++;notify('NEAR MISS +1');audio.play('near-miss',0.3);}
      }
      if(car.model.position.z>28) {
        // Spawn beyond the furthest car, keeping every lane's next obstacle visible.
        const farthest=Math.min(...cars.map(c=>c.model.position.z));
        car.model.position.z=Math.min(-160,farthest-24-Math.random()*30);
        car.model.position.x=LANES[Math.floor(Math.random()*LANES.length)];car.passed=false;
      } else if(car.model.position.z < -380) {car.model.position.z=-350;}
    }
    hudClock+=dt;if(hudClock>0.08){updateHud();hudClock=0;}
    const target=new THREE.Vector3(ride.x*0.95,4.1,11);
    camera.position.lerp(target,1-Math.exp(-dt*8));
    camera.lookAt(ride.x*0.95,1.3,-17);
  } else if(mode==='menu'||mode==='loading'||mode==='error') {
    camera.position.set(-9,5.0,10.0);camera.lookAt(2.8,0.5,-4);
    if(bike&&!reducedMotion)bike.rotation.z=Math.sin(renderClock*0.6)*0.012;
  }
  if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('toast').textContent='';}
  renderer.render(scene,camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// Read-only state for repeatable browser smoke tests and future tuning.
window.desertCut={getState:()=>({mode,...ride,best,carCount:cars.length,assetsReady:!!bike}),pause:pauseRide};
