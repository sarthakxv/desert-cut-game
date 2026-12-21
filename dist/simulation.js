export const LANES = [-5.1, -1.7, 1.7, 5.1];
export const BIKE_Z = 2, CONTACT_LENGTH = 2.9;
export function overlaps(playerX, carX, carZ) {
  return Math.abs(playerX - carX) < 1.25 && Math.abs(carZ - BIKE_Z) < CONTACT_LENGTH;
}
export function advanceRide(state, input, dt) {
  const targetSpeed = input.brake ? 0 : input.accelerate ? 62 : 24;
  const response = input.brake ? 2.7 : input.accelerate ? 0.8 : 0.28;
  state.speed += (targetSpeed - state.speed) * (1 - Math.exp(-dt * response));
  state.x = Math.max(-6, Math.min(6, state.x + input.steer * dt * (4.5 + state.speed * 0.07)));
  state.distance += state.speed * dt;
}
