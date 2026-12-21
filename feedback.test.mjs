import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Scene } from './dist/vendor/three.module.js';
import { createFeedback } from './dist/feedback.js';

const edge = { style:{}, dataset:{} };
const meter = { style:{}, dataset:{} };
globalThis.document = {
  getElementById(id) { return id === 'pass-edge' ? edge : meter; },
  createElement() {
    return { getContext:() => ({
      createRadialGradient:() => ({addColorStop(){}}), fillRect(){}
    }) };
  }
};

function setup(reduced) {
  const scene = new Scene(), camera = new PerspectiveCamera(52, 16/9);
  const bike = new Group(), vehicles = new Group();
  const feedback = createFeedback(scene, camera, bike, vehicles, reduced);
  feedback.reset();
  return { feedback, camera, bike, vehicles };
}
const ride = { x:1, speed:62 };
const throttle = {accelerate:true};
const car = { x:0.7, speed:16 };
for (const fps of [30,60,120]) {
  const {feedback, camera, bike, vehicles} = setup(false);
  const dt = 1/fps;
  feedback.chase({ ...ride, x:8*dt }, throttle, 0, dt);
  assert(bike.rotation.z < 0 && camera.rotation.z > 0);
  for (let i=0; i<fps; i++) feedback.chase(ride, throttle, 1, dt);
  assert(camera.fov > 58 && camera.fov < 60);
  assert(Math.abs(bike.rotation.z) < 0.001, 'Bike should straighten when lateral travel stops');
  feedback.overtake(-1, true);
  feedback.chase(ride, throttle, 1, dt);
  assert.equal(edge.dataset.side, 'left');
  assert(edge.style.opacity > 0.5);
  feedback.collide(ride, car);
  assert(!feedback.crashFrame(0.06));
  assert.equal(bike.position.x, 1, 'Hold contact before sliding');
  let elapsed = 0.06;
  while (!feedback.crashFrame(dt)) {
    elapsed += dt;
    assert(elapsed < 0.75);
  }
  assert(elapsed + dt >= 0.715);
  assert(bike.position.x > ride.x && vehicles.position.z < 0);
  feedback.reset();
  assert.equal(vehicles.position.z, 0);
  assert.equal(camera.fov, 52);
  assert.equal(bike.position.z, 2);
  assert.equal(bike.rotation.z, 0);
}
const { feedback, camera } = setup(true);
feedback.overtake(1,true);
feedback.chase(ride, throttle, 0.9, 1/60);
assert.equal(camera.fov, 52);
assert.equal(Number(edge.style.opacity), 0);
feedback.collide(ride, car);
assert(feedback.crashFrame(0), 'Reduced motion skips the crash sequence');
delete globalThis.document;
console.log('Feedback checks passed: camera, lean, overtake, crash timing, reset and reduced motion.');
