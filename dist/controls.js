export function readControls(keys, touch) {
  const held = (...codes) => codes.some(code => keys.has(code));
  return {
    steer: Number(held('ArrowRight', 'KeyD') || touch.right) - Number(held('ArrowLeft', 'KeyA') || touch.left),
    brake: held('Space', 'ArrowDown', 'KeyS') || !!touch.brake,
    accelerate: held('ArrowUp', 'KeyW') || !!touch.accelerate,
  };
}
