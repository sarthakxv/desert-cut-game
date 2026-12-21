import * as THREE from './vendor/three.module.js';
import { BIKE_Z } from './simulation.js';

const { damp, clamp, lerp } = THREE.MathUtils;

// One reusable burst. Each short line follows the same arc as its leading tip.
function createSparks(scene) {
  const positions = new THREE.BufferAttribute(new Float32Array(38 * 6), 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  const sparks = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color:0xffcd72, transparent:true, depthWrite:false, toneMapped:false
  }));
  sparks.visible = false;
  sparks.frustumCulled = false;
  scene.add(sparks);
  return (x, side, time, force) => {
    sparks.visible = time > 0 && time < 0.5;
    if (!sparks.visible) return;
    sparks.material.opacity = 1 - (time / 0.5) ** 2;
    for (let i=0; i<positions.count; i++) {
      const n = Math.floor(i/2);
      const t = Math.max(0, time - (i%2) * 0.034);
      const vx = force * (Math.cos(n * 2.4) * 8 + side * 1.5);
      const vy = force * (1 + n % 7);
      positions.setXYZ(i, x + vx*t, Math.max(0.03, 0.48 + vy*t - 17*t*t),
        BIKE_Z - 0.75 + force * (2 + n%11)*t);
    }
    positions.needsUpdate = true;
  };
}

function contactShadow(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, '#160f09c0');
  shade.addColorStop(0.56, '#160f0988');
  shade.addColorStop(1, '#160f0900');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.3),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas), transparent:true, depthWrite:false}));
  shadow.rotation.x = -Math.PI/2;
  shadow.position.set(0, 0.025, BIKE_Z);
  scene.add(shadow);
  return shadow;
}

export function createFeedback(scene, camera, bike, vehicles, reduced) {
  const shadow = contactShadow(scene);
  const sparks = createSparks(scene);
  const edge = document.getElementById('pass-edge');
  const meter = document.getElementById('speed-fill');
  let lean, follow, load, surge, pass, impact;

  function lens(fov) {
    if (Math.abs(camera.fov - fov) < 0.01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  function reset() {
    lean = follow = load = surge = pass = 0;
    impact = null;
    vehicles.position.z = 0;
    shadow.position.set(0, 0.025, BIKE_Z);
    shadow.rotation.z = 0;
    shadow.scale.x = 1;
    bike.position.set(0, 0, BIKE_Z);
    bike.rotation.set(0, 0, 0);
    camera.position.set(0, 4.1, 11);
    camera.lookAt(0, 1.3, -17);
    lens(52);
    edge.style.opacity = 0;
    sparks(0, 0, 0, 0);
  }

  function overtake(side, close) {
    pass = close ? 1 : 0.32;
    edge.dataset.side = side < 0 ? 'left' : 'right';
  }

  function chase(ride, input, previousX, dt) {
    const speed = clamp((ride.speed - 22) / 40, 0, 1);
    const accel = input.brake ? -Math.min(1,ride.speed/15) : input.accelerate ? 1 : 0;
    // Use lateral travel so holding the key at the guardrail straightens the bike.
    const lateral = (ride.x - previousX) / Math.max(0.001, dt);
    lean = damp(lean, clamp(lateral / 8.8, -1, 1), 11, dt);
    follow = damp(follow, ride.x, 10, dt);
    load = damp(load, accel, 12, dt);
    surge = damp(surge, speed, 5, dt);
    shadow.position.x = bike.position.x = ride.x;
    bike.rotation.z = -lean * 0.32;
    bike.rotation.y = -lean * 0.085;
    bike.rotation.x = reduced ? 0 : load * (1 - speed) * 0.026;
    meter.style.transform = 'scaleX(' + ride.speed / 62 + ')';
    const drive = accel > 0 ? 'on' : 'off';
    if (meter.dataset.drive !== drive) meter.dataset.drive = drive;
    if (reduced) {
      camera.position.set(ride.x * 0.95, 4.1, 11);
      camera.lookAt(ride.x * 0.95, 1.3, -17);
      return;
    }
    const kick = load * (1 - surge * 0.8);
    lens(52 + 6.5*surge + 2*kick + 1.35*pass);
    camera.position.set(follow * 0.96, 4.1 - surge*0.62 - kick*0.12, 11 - surge*0.65 + kick*0.22);
    camera.lookAt(ride.x * 0.96 + lean*0.95, 1.3 - surge*0.25, -17);
    camera.rotation.z += lean * 0.033;
    edge.style.opacity = pass * 0.78;
    pass = damp(pass, 0, 8, dt);
  }

  function collide(ride, car) {
    edge.style.opacity = 0;
    const side = Math.sign(ride.x - car.x) || (ride.x > 0 ? -1 : 1);
    impact = {
      age:0, side, force:clamp((ride.speed - car.speed)/43, 0.45, 1),
      x:ride.x, roll:bike.rotation.z, yaw:bike.rotation.y,
      origin:camera.position.clone(), fov:camera.fov, bank:camera.rotation.z
    };
    if (reduced) bike.rotation.z = -side * 0.45;
  }

  function crashFrame(dt) {
    if (reduced) return true;
    impact.age += dt;
    // Brief contact hold, then skid to rest. Never advance score or traffic here.
    const t = Math.max(0, impact.age - 0.075);
    if (!t) return false;
    const { x, side, force, roll, yaw, origin, fov, bank } = impact;
    const p = Math.min(1, t/0.64);
    const slide = 1 - (1-p)**2;
    const fall = Math.min(1, t/0.38);
    const shake = force * Math.exp(-10*t);
    const turn = side * slide;
    bike.position.set(clamp(x + turn*force*1.18, -6.35, 6.35),
      0.32*fall + 0.18*force*Math.sin(Math.PI*fall), BIKE_Z - slide*force*1.25);
    bike.rotation.set(0.12*force*Math.sin(Math.PI*fall),
      lerp(yaw, -side*0.78, slide), lerp(roll, -side*1.32, fall*fall*(3-2*fall)));
    shadow.position.set(bike.position.x + turn*0.4, 0.025, bike.position.z);
    shadow.rotation.z = bike.rotation.y;
    shadow.scale.x = 1 + fall*0.75;
    vehicles.position.z = -slide * 3.5;
    camera.position.set(lerp(origin.x, bike.position.x, slide) + shake*Math.sin(t*82)*0.16,
      origin.y - slide*0.7 + shake*Math.sin(t*58)*0.14, origin.z - slide*1.85);
    // Leave the left of the frame clear for the desktop results panel.
    const offset = clamp((camera.aspect - 1) * 3.9, 0, 3.4);
    camera.lookAt(bike.position.x + turn*0.55 - offset*slide*slide, 0.95, -12 + slide*9);
    camera.rotation.z += bank*(1-p) + side*shake*0.065;
    lens(fov - slide*6);
    sparks(x - side*0.3, side, t, force);
    return p >= 1;
  }

  return { reset, chase, overtake, collide, crashFrame };
}
