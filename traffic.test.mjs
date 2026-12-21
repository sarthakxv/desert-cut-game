import assert from 'node:assert/strict';
import { advanceRide } from './dist/simulation.js';
import { advanceTraffic, createTraffic, newRide } from './dist/traffic.js';

function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2**32;
}

const dt = 1/120;
function tick(traffic, ride, steer = 0, accelerate = true, brake = false) {
  advanceRide(ride, { steer, accelerate, brake }, dt);
  return advanceTraffic(traffic, ride, dt);
}

for (let seed = 1; seed <= 20; seed++) {
  for (const x of [-6, -5.1, -3.4, -1.7, 0, 1.7, 3.4, 5.1, 6]) {
    const traffic = createTraffic(seeded(seed));
    const ride = {...newRide(), x};
    let hit = false;
    for (let i = 0; i < 15 / dt && !hit; i++) hit = tick(traffic, ride);
    assert(hit, 'Safe line at ' + x + ' seed ' + seed);
    if (!x) assert.equal(ride.score, 0);
  }

  // Check continuous coverage, including off-center positions between lanes.
  const traffic = createTraffic(seeded(seed));
  const targets = traffic.cars.slice(0,7).map(c => c.target);
  for (let x = -6; x <= 6; x += 0.01) {
    assert(targets.some(t => Math.abs(x-t) < 1.25));
  }
  const ride = newRide();
  for (let i=0; i<30/dt; i++) assert(!tick(traffic, ride, 0, false, true));
  assert.equal(ride.speed, 0);
  assert(ride.overtaken >= 5, 'Stopped bike must see passing traffic');
  assert.equal(ride.passed, 0);
  assert.equal(ride.score, 0);
  assert(traffic.cars.every((car,i,cars) => !i || cars[i-1].z - car.z >= 29.99));
  let hit = false;
  for (let i=0; i<8/dt && !hit; i++) hit = tick(traffic, ride);
  assert(hit, 'Traffic must return after braking');

  // Steer using ordinary inputs. Choose the closest safe side of the next
  // obstacle, moving only after the previous vehicle is clear.
  const run = newRide(), road = createTraffic(seeded(seed));
  let goal = 0;
  while (run.distance < 5000) {
    const car = road.cars.find(c => !c.passed);
    if (car.z >= -25 && car.z < -19 && Math.abs(car.x - goal) < 1.4) {
      goal = car.x + (car.x > 0 ? -1.7 : 1.7);
    }
    const steer = Math.abs(goal-run.x) > 0.05 ? Math.sign(goal-run.x) : 0;
    assert(!tick(road, run, steer), 'Unreachable dodge for seed ' + seed);
  }
  assert(road.cars.every(c => c.spacing <= 37));
  assert(run.passed > 70 && run.misses > 0);
}

// Put one car alongside the bike to test pass lifecycle independently of RNG.
const run = {...newRide(), speed:62};
function alongside(x) {
  const traffic = createTraffic(seeded(3));
  traffic.cars.length = 1;
  traffic.cars[0].z = 2;
  run.x = x;
  return traffic;
}
for (let i=1; i<=6; i++) {
  const traffic = alongside(1.6);
  assert(!advanceTraffic(traffic, run, dt));
  run.x = 3;
  for(let j=0; j<20; j++) assert(!advanceTraffic(traffic, run, dt));
  assert.equal(run.combo, i);
}
assert.equal(run.score, 2000);
const wide = alongside(3);
for(let j=0; j<12; j++) advanceTraffic(wide,run,dt);
run.x = 1.6;
advanceTraffic(wide, run, dt);
assert.equal(run.combo, 0);
assert.equal(run.maxCombo, 6);
assert.equal(run.misses, 6);
assert.equal(run.passed, 7);
const collision = alongside(1.6);
advanceTraffic(collision, run, dt);
run.x = 1;
assert(advanceTraffic(collision, run, dt));
assert.equal(run.score, 2000);
assert.equal(run.passed, 7);
// A stopped motorcycle cannot strafe. Rear traffic must avoid every lane,
// including the edges of the road, and should never award player points.
for (const x of [-6, -5.1, -3.4, -1.7, 0, 1.7, 3.4, 5.1, 6]) {
  const parked = {...newRide(), speed:0, x};
  const road = createTraffic(seeded(17));
  for (let i=0; i<60/dt; i++) assert(!tick(road, parked, 1, false, true));
  assert.equal(parked.x, x);
  assert.equal(parked.distance, 0);
  for (let i=0; i<120; i++) assert(!tick(road, parked, -1, false, false));
  assert.equal(parked.distance, 0, 'Releasing the brake at rest must not engage throttle');
  assert.equal(parked.x, x);
  tick(road, parked);
  assert(parked.speed > 0 && !parked.stopped);
  assert.equal(parked.score, 0);
  assert(parked.overtaken > 10);
}

// Pass at low relative speed, then brake and let that same sedan pass back.
const reversal = createTraffic(seeded(4));
const bike = {...newRide(), speed:22, x:1.7};
const sedan = reversal.cars[0];
for (const car of reversal.cars) car.z += 94;
sedan.speed = 17;
for (let i=0; i<90; i++) assert(!advanceTraffic(reversal, bike, dt));
assert.equal(bike.score, 100);
for (let i=0; i<300; i++) assert(!tick(reversal, bike, 0, false, true));
assert.equal(reversal.lastOvertaker, sedan);
assert.equal(bike.overtaken, 1);
assert.equal(bike.score, 100);
bike.speed = 50;
for (let i=0; i<100; i++) assert(!advanceTraffic(reversal, bike, dt));
assert(sedan.passed);
assert.equal(bike.score, 100, 'Repassing the same car must not farm points');
console.log('Traffic checks passed: fixed lines, braking, 20 × 5 km, difficulty, close passes and combos.');
