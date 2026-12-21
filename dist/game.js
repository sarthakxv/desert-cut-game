import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { advanceRide } from './simulation.js';
import { MAX_MULTIPLIER, newRide, createTraffic, advanceTraffic } from './traffic.js';
import { readControls } from './controls.js';
import { RideAudio } from './sound.js?v=2';
import { createFeedback } from './feedback.js';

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
let ride = {...newRide(), speed:0}, traffic = createTraffic();
const highwayChunks = [], cars = [];
const vehicles = new THREE.Group();
scene.add(vehicles);
const CHUNK_LENGTH = 935 * 0.45;
const ROUTE_ORIGIN = 40;
let bestChain = 0;
const BEST_CHAIN_KEY = 'desert-cut-best-chain';
const BEST_DISTANCE_KEY = 'desert-cut-best';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
try {
  bestChain = Number(localStorage.getItem(BEST_CHAIN_KEY)) || 0;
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
  for(const car of traffic.cars) {
    const model=carTemplate.clone(true);
    model.position.set(car.x,0,car.z);
    const signal = document.createElement('span');
    signal.className = 'signal';
    signal.hidden = true;
    signal.setAttribute('aria-hidden','true');
    $('game').append(signal);
    cars.push({model,signal});vehicles.add(model);
  }
  mode='menu'; $('start').disabled=false; $('start-label').textContent='HIT THE HIGHWAY';
  $('load-status').textContent='Ready when you are.';
  document.body.dataset.ready='true';
} catch(error) {
  console.error(error); $('load-status').textContent='The highway could not load. Check your connection and reload.';
  $('start-label').textContent='RELOAD';$('start').disabled=false;$('start').onclick=()=>location.reload();
  mode='error';
}

const feedback = createFeedback(scene, camera, bike, vehicles, reducedMotion);
const marker = new THREE.Vector3();
function drawTraffic() {
  cars.forEach(({model, signal}, i) => {
    const car = traffic.cars[i];
    model.position.set(car.x, 0, car.z);
    signal.hidden = mode !== 'playing' || car.from === car.target || car.z < -120 || car.progress >= 1;
    if (signal.hidden) return;
    marker.set(car.x, 2.6, car.z).project(camera);
    signal.textContent = car.target > car.from ? '»' : '«';
    signal.style.left = (marker.x + 1) * 50 + '%';
    signal.style.top = (1 - marker.y) * 50 + '%';
  });
}
function clearInput() {keys.clear();Object.keys(touch).forEach(k=>touch[k]=false);}
function startRide() {
  if(!bike || mode==='loading') return;
  clearInput();ride=newRide();traffic=createTraffic();feedback.reset();
  $('toast').textContent='';toastTimer=0;
  highwayChunks.forEach((c,i)=>c.position.z=ROUTE_ORIGIN-i*CHUNK_LENGTH);
  drawTraffic();
  mode='playing';document.body.classList.add('riding');
  audio.stop();audio.start();
  $('menu').hidden=true;$('pause-menu').hidden=true;$('hud').hidden=false;$('speedometer').hidden=false;
  $('touch-controls').hidden=false;$('pause').disabled=false;$('pause').textContent='Ⅱ';$('pause').setAttribute('aria-label','Pause game');
  canvas.focus(); updateHud();
}
function pauseRide() {
  if(mode!=='playing' && mode!=='paused') return;
  mode=mode==='playing'?'paused':'playing';clearInput();
  drawTraffic();
  if(mode==='paused')audio.stop();else audio.start(false);
  $('pause-menu').hidden=mode!=='paused';$('touch-controls').hidden=mode!=='playing';
  $('pause').textContent=mode==='paused'?'▶':'Ⅱ';$('pause').setAttribute('aria-label',mode==='paused'?'Resume game':'Pause game');
  if(mode==='paused') $('resume').focus();else canvas.focus();
}
function crash() {
  mode='impact';clearInput();
  feedback.collide(ride, traffic.cars.find(car => !car.passed));
  audio.stop();audio.play('crash',0.5);
  $('hud').hidden=true;$('speedometer').hidden=true;
  $('toast').textContent='';
  best = Math.max(best, ride.distance);
  bestChain = Math.max(bestChain, ride.maxCombo);
  try {
    localStorage.setItem(BEST_DISTANCE_KEY, String(best));
    localStorage.setItem(BEST_CHAIN_KEY, String(bestChain));
  } catch {}
  setBest();$('touch-controls').hidden=true;$('pause').disabled=true;
}
function showResults() {
  mode='crashed';
  document.body.classList.remove('riding');
  $('menu-title').innerHTML='RIDE OVER.<br>GO <em>AGAIN.</em>';
  $('menu-description').textContent=`${Math.floor(ride.distance).toLocaleString()} m · ${ride.score.toLocaleString()} points · ${ride.misses} near misses · Best chain ${ride.maxCombo}`;
  $('start-label').textContent='RIDE AGAIN';
  $('load-status').textContent=`Best distance ${Math.floor(best).toLocaleString()} m · Record chain ${bestChain} · R to retry`;
  $('menu').hidden=false;$('start').focus();
}
function updateHud() {
  $('distance').innerHTML=`${Math.floor(ride.distance).toLocaleString()}<span>m</span>`;
  $('speed').textContent=Math.round(ride.speed*3.6);
  $('misses').textContent=String(ride.misses).padStart(2,'0');
  $('score').textContent=ride.score.toLocaleString();
  $('combo').textContent=ride.combo ? '×' + Math.min(MAX_MULTIPLIER, ride.combo) : '';
  const input = readControls(keys,touch);
  for(const button of document.querySelectorAll('[data-control="accelerate"], [data-control="brake"]')) {
    button.setAttribute('aria-pressed',String(mode==='playing' && input[button.dataset.control]));
  }
}
function passedCar(points) {
  // A completed pass remains behind the bike until it leaves the camera.
  const car = traffic.cars[0];
  feedback.overtake(car.x - ride.x, points > 0);
  audio.overtake(ride.combo, ride.speed - car.speed);
  const toast = $('toast');
  if (!points) {
    toast.textContent='';
    toastTimer=0;
    return;
  }
  toast.textContent = (ride.combo === 1 ? 'NEAR MISS' : ride.combo + ' IN A ROW') + '  +' + points;
  toastTimer = 1.2;
  if (!reducedMotion) {
    toast.animate([
      {transform:'translate(-50%, 9px) scale(.88)',opacity:0.4},
      {transform:'translate(-50%, 0) scale(1.08)',opacity:1,offset:0.42},
      {transform:'translate(-50%, 0) scale(1)'}
    ], {duration:270,easing:'ease-out'});
  }
}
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
  if(e.code==='KeyR'&&!e.repeat&&(mode==='crashed'||mode==='impact'))startRide();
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
    const lastScore = ride.score, passed = ride.passed, distance = ride.distance, previousX = ride.x;
    let hit = false;
    const steps = Math.ceil(dt * 120);
    for(let i=0; i<steps && !hit; i++) {
      advanceRide(ride,input,dt/steps);
      hit = advanceTraffic(traffic,ride,dt/steps);
    }
    audio.update(ride.speed,input);
    if (ride.passed > passed) passedCar(ride.score - lastScore);
    feedback.chase(ride, input, previousX, dt);
    for(const chunk of highwayChunks) {
      chunk.position.z+=ride.distance-distance;
      if(chunk.position.z>CHUNK_LENGTH+ROUTE_ORIGIN)chunk.position.z-=CHUNK_LENGTH*3;
    }
    if(hit) crash();
    hudClock+=dt;
    if(hudClock>0.08 || ride.passed > passed){updateHud();hudClock=0;}
    camera.updateMatrixWorld();
    drawTraffic();
  } else if(mode==='impact') {
    if(feedback.crashFrame(dt)) showResults();
  } else if(mode==='menu'||mode==='loading'||mode==='error') {
    camera.position.set(-9,5.0,10.0);camera.lookAt(2.8,0.5,-4);
    if(bike&&!reducedMotion)bike.rotation.z=Math.sin(renderClock*0.6)*0.012;
  }
  if(mode==='playing' && toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('toast').textContent='';}
  renderer.render(scene,camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// Read-only state for repeatable browser smoke tests and future tuning.
window.desertCut={getState:()=>({mode,...ride,best,bestChain,carCount:cars.length,assetsReady:!!bike}),pause:pauseRide};
