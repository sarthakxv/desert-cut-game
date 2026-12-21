export const LANES = [-5.1, -1.7, 1.7, 5.1];
export const BIKE_Z = 2, CONTACT_LENGTH = 2.9;
export function overlaps(playerX, carX, carZ) {
  return Math.abs(playerX - carX) < 1.25 && Math.abs(carZ - BIKE_Z) < CONTACT_LENGTH;
}
export function advanceRide(state, input, dt) {
  if (input.accelerate && !input.brake) state.stopped = false;
  const targetSpeed = input.brake || state.stopped ? 0 : input.accelerate ? 62 : 24;
  const response = input.brake ? 2.7 : input.accelerate ? 0.8 : 0.28;
  const change = (targetSpeed - state.speed) * (1 - Math.exp(-dt * response));
  state.speed += Math.max(-14*dt, Math.min(12*dt, change));
  if (input.brake && state.speed < 0.25) {
    state.speed = 0;
    state.stopped = true;
  }
  const steeringSpeed = Math.min(state.speed * 0.65, 4.5 + state.speed * 0.07);
  state.x = Math.max(-6, Math.min(6, state.x + input.steer * dt * steeringSpeed));
  state.distance += state.speed * dt;
}
