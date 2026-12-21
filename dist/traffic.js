import { LANES, overlaps, BIKE_Z, CONTACT_LENGTH } from './simulation.js';

export const MAX_MULTIPLIER = 5;
const NEAR_MISS_GAP = 2.1;

export function newRide() {
  return { x:0, speed:18, stopped:false, distance:0, misses:0, passed:0, overtaken:0, combo:0, maxCombo:0, score:0 };
}

// Every group covers the four lane centers and the three dividers, in a new
// order. Only one vehicle reaches the player at a time, leaving room to dodge.
function nextTarget(traffic) {
  const { targets, random } = traffic;
  if (!targets.length) {
    targets.push(...LANES, -3.4, 0, 3.4);
    for (let i = targets.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [targets[i], targets[j]] = [targets[j], targets[i]];
    }
    if (traffic.last === undefined || targets.at(-1) === traffic.last) {
      const index = traffic.last === undefined ? targets.indexOf(0) : 0;
      [targets[index], targets[targets.length - 1]] = [targets[targets.length - 1], targets[index]];
    }
  }
  traffic.last = targets.pop();
  return traffic.last;
}

function spawn(traffic, z, distance) {
  const level = Math.min(1, distance / 3000);
  const target = nextTarget(traffic);
  const lane = LANES.indexOf(target);
  const { random } = traffic;
  let from = target;
  if (lane === -1) {
    from = target + (random() < 0.5 ? -1.7 : 1.7);
  } else if (random() < level * 0.7) {
    const startOnRight = lane === 0 || (lane < LANES.length - 1 && random() < 0.5);
    from = LANES[lane + (startOnRight ? 1 : -1)];
  }
  return {
    x:from, z, from, target, speed:13 + random() * 6, progress:0,
    spacing:54 - level * 24 + random() * 7, passed:false, closest:Infinity
  };
}

export function createTraffic(random = Math.random) {
  const traffic = { cars:[], targets:[], random };
  let z = -92;
  for (let i = 0; i < 10; i++) {
    const car = spawn(traffic, z, 0);
    traffic.cars.push(car);
    z -= car.spacing;
  }
  return traffic;
}

const rearClear = BIKE_Z + CONTACT_LENGTH;
const frontClear = BIKE_Z - CONTACT_LENGTH;

function moveToward(x, target, step) {
  return x + Math.max(-step, Math.min(step, target - x));
}

function passingLane(x, riderX) {
  let best = null;
  for (const lane of LANES) {
    if (Math.abs(lane - riderX) < 1.6) continue;
    if (best === null || Math.abs(lane - x) < Math.abs(best - x)) best = lane;
  }
  return best;
}

// Rotate a model out of the fog and back in behind the camera. This car must
// clear the front of the bike before it can ever count as a player pass.
function spawnBehind(traffic, ride) {
  const { cars, random } = traffic;
  // Alternate through traffic with drivers likely to merge after a pass.
  const merge = ride.overtaken % 2 === 0;
  const preferred = merge ? (random() < 0.5 ? -1.7 : 1.7) : LANES[Math.floor(random()*4)];
  const lane = passingLane(preferred, ride.x);
  const spacing = 35 + random()*10;
  cars.pop();
  cars.unshift({
    merge, from:lane, target:lane, x:lane, z:28, spacing, speed:15 + random()*5,
    progress:1, passed:true, closest:Infinity
  });
}

function driveBehind(car, ride, dt) {
  // Finish merging once clear. If the bike brakes on our line, follow at
  // a safe gap until we have moved far enough sideways to come alongside.
  if (car.z >= rearClear) {
    const lane = passingLane(car.x, ride.x);
    car.x = moveToward(car.x, lane, 2.8*dt);
  }
  if (car.z < rearClear && Math.abs(car.x - ride.x) < 1.25 && car.lastZ >= rearClear) {
    car.z = rearClear;
  }
  if (car.z <= frontClear) {
    ride.overtaken++;
    car.passed = false;
    car.closest = Infinity;
    car.from = car.x;
    car.target = passingLane(car.x, ride.x);
    car.progress = 1;
  }
}

function driveAhead(car, ride, dt) {
  // If the bike falls back, finish the maneuver in a lane instead of
  // straddling the divider indefinitely. A close pass stays predictable.
  if (car.merge && car.z < -55 && ride.speed > 21 && car.progress === 1) {
    car.merge = false;
    car.from = car.x;
    car.target = Math.abs(car.x) < 2 ? 0 : Math.sign(car.x)*3.4;
    car.progress = 0;
  }
  if (car.z < car.lastZ && car.z < frontClear && car.progress > 0 && !LANES.includes(car.target)) {
    // Continue in the indicated direction to the lane across the divider.
    const direction = Math.sign(car.target - car.from);
    car.target = LANES.find(lane => Math.abs(lane - car.target - direction*1.7) < 0.01);
    car.progress = 1;
  }
  if (car.progress === 1) {
    car.x = moveToward(car.x, car.target, 1.7*dt);
    return;
  }
  car.progress = Math.max(car.progress, Math.min(1, (car.z + 85) / 60));
  const t = car.progress;
  car.x = car.from + (car.target - car.from) * t * t * (3 - 2 * t);
}

function finishPass(car, ride) {
  car.passed = true;
  // A brake-and-repass of the same vehicle cannot farm points.
  if (car.counted) return;
  car.counted = true;
  ride.passed++;
  if (car.closest <= NEAR_MISS_GAP) {
    ride.misses++;
    ride.combo++;
    ride.maxCombo = Math.max(ride.maxCombo, ride.combo);
    ride.score += 100 * Math.min(MAX_MULTIPLIER, ride.combo);
  } else {
    ride.combo = 0;
  }
}

export function advanceTraffic(traffic, ride, dt) {
  const { cars } = traffic;
  for (let i = cars.length - 1; i >= 0; i--) {
    const car = cars[i];
    const leader = cars[i + 1];
    car.lastZ = car.z;
    car.z += (ride.speed - car.speed) * dt;
    if (leader) {
      const limit = leader.z + car.spacing;
      car.z = Math.max(limit, car.z);
      // Close a big gap gradually, never teleport to the next vehicle.
      if (car.z > limit + 10) car.z = Math.max(limit + 10, car.z - 3*dt);
    }
    if (car.passed) {
      driveBehind(car, ride, dt);
      if (!car.passed) traffic.lastOvertaker = car;
    } else {
      driveAhead(car, ride, dt);
      if (car.z >= rearClear) {
        finishPass(car, ride);
        traffic.lastPass = car;
      }
      else if (car.z > frontClear) car.closest = Math.min(car.closest, Math.abs(ride.x-car.x));
      else car.closest = Infinity;
    }
    if (overlaps(ride.x, car.x, car.z)) {
      traffic.collision = car;
      return true;
    }
  }

  if (ride.speed < 15 && cars[0].z < -20 && cars.at(-1).z < -260) {
    spawnBehind(traffic, ride);
  }
  while (cars[0].z > 42) {
    cars.shift();
    const tail = cars.at(-1);
    cars.push(spawn(traffic, tail.z - tail.spacing, ride.distance));
  }
  return false;
}
