import { LANES, overlaps, BIKE_Z, CONTACT_LENGTH } from './simulation.js';

export const MAX_MULTIPLIER = 5;
const NEAR_MISS_GAP = 2.1;

export function newRide() {
  return { x:0, speed:18, distance:0, misses:0, passed:0, combo:0, maxCombo:0, score:0 };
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

export function advanceTraffic(traffic, ride, dt) {
  const { cars } = traffic;
  // Front to back, so quicker cars can follow without piling up. Once clear
  // of the bike, retire each car behind the camera even if the rider brakes.
  for (let i = cars.length - 1; i >= 0; i--) {
    const car = cars[i];
    if (car.passed) {
      car.z += Math.max(10, ride.speed - car.speed) * dt;
      continue;
    }
    car.z += (ride.speed - car.speed) * dt;
    const leader = cars[i + 1];
    if (leader) {
      const limit = leader.z + car.spacing;
      car.z = Math.max(limit, Math.min(limit + 10, car.z));
    }

    // Commit early and hold a predictable line for the last 25 meters.
    // Braking must never rewind a lane change.
    car.progress = Math.max(car.progress, Math.min(1, (car.z + 85) / 60));
    const t = car.progress;
    car.x = car.from + (car.target - car.from) * t * t * (3 - 2 * t);

    if (overlaps(ride.x, car.x, car.z)) return true;
    if (Math.abs(car.z - BIKE_Z) < CONTACT_LENGTH) {
      car.closest = Math.min(car.closest, Math.abs(ride.x - car.x));
    } else if (car.z >= BIKE_Z + CONTACT_LENGTH) {
      car.passed = true;
      ride.passed++;
      if (car.closest <= NEAR_MISS_GAP) {
        ride.misses++;
        ride.combo++;
        ride.maxCombo = Math.max(ride.maxCombo, ride.combo);
        ride.score += 100 * Math.min(MAX_MULTIPLIER, ride.combo);
      } else {
        ride.combo = 0;
      }
    } else {
      car.closest = Infinity;
    }
  }

  // After a long stop, keep the queue just beyond the fog until the rider catches up.
  if (cars[0].z < -260) {
    const offset = -255 - cars[0].z;
    for (const car of cars) car.z += offset;
  }
  while (cars[0].z > 22) {
    cars.shift();
    const tail = cars.at(-1);
    cars.push(spawn(traffic, tail.z - tail.spacing, ride.distance));
  }
  return false;
}
