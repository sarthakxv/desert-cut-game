export class RideAudio {
  constructor() {
    this.enabled = true;
    this.playing = false;
    this.lastBrake = false;
    this.sounds = Object.fromEntries(['engine','start','near-miss','brake','crash'].map(name => {
      const audio = document.getElementById(`audio-${name}`);
      audio.preload = 'auto';
      audio.preservesPitch = false;
      return [name, audio];
    }));
    this.sounds.engine.loop = true;
    this.sounds.engine.volume = 0.5;
    this.sounds.brake.loop = true;
  }
  play(name, volume = 0.45) {
    if (!this.enabled) return;
    const audio = this.sounds[name];
    audio.volume = volume;
    if (!audio.loop) audio.currentTime = 0;
    audio.play().catch(() => {
      document.getElementById('sound').dataset.blocked = 'true';
      document.getElementById('sound').title = 'Sound could not start. Press to retry.';
    });
  }
  start(rev = true) {
    this.playing = true;
    this.play('engine', 0.5);
    if (rev) this.play('start', 0.45);
  }
  stop() {
    this.playing = false;
    this.lastBrake = false;
    for (const audio of Object.values(this.sounds)) audio.pause();
  }
  update(speed, input) {
    const engine = this.sounds.engine;
    const revs = Math.min(speed / 62, 1);
    const gear = Math.min(4, Math.floor(speed / 13));
    engine.playbackRate = 0.75 + (speed - gear * 13) / 13 * 0.55 + revs * 0.3 + (input.accelerate ? 0.16 : 0);
    engine.volume = 0.4 + revs * 0.18 + (input.accelerate ? 0.08 : 0);
    const braking = input.brake && speed > 5;
    if (braking && !this.lastBrake) this.play('brake', 0.28);
    if (!braking) this.sounds.brake.pause();
    this.lastBrake = braking;
  }
  toggle() {
    this.enabled = !this.enabled;
    this.lastBrake = false;
    if (!this.enabled) for (const audio of Object.values(this.sounds)) audio.pause();
    else if (this.playing) this.play('engine', 0.5);
    return this.enabled;
  }
}
