export class RideAudio {
  constructor() {
    this.enabled = true;
    this.levels = {master:100, engine:100, effects:100};
    this.gain = {};
    try {
      const saved = JSON.parse(localStorage.getItem('desert-cut-audio'));
      this.enabled = saved?.enabled !== false;
      for (const channel in this.levels) {
        const value = saved?.[channel];
        if (Number.isFinite(value)) this.levels[channel] = Math.max(0, Math.min(100, value));
      }
    } catch {}
    this.playing = false;
    this.lastBrake = false;
    this.sounds = Object.fromEntries(['engine','start','near-miss','brake','crash','tick','go','finish'].map(name => {
      const audio = document.getElementById(`audio-${name}`);
      audio.preload = 'auto';
      audio.preservesPitch = false;
      return [name, audio];
    }));
    this.sounds.engine.loop = true;
    this.sounds.engine.volume = 0.5;
    this.sounds.brake.loop = true;
  }
  setGain(name, gain) {
    this.gain[name] = gain;
    const channel = name === 'engine' || name === 'start' ? 'engine' : 'effects';
    this.sounds[name].volume = gain * this.levels.master * this.levels[channel] / 10000;
  }
  save() {
    try { localStorage.setItem('desert-cut-audio', JSON.stringify({...this.levels, enabled:this.enabled})); } catch {}
  }
  setLevel(channel, value) {
    this.levels[channel] = value;
    for (const name in this.gain) this.setGain(name, this.gain[name]);
    this.save();
  }
  play(name, volume = 0.45) {
    if (!this.enabled) return;
    const audio = this.sounds[name];
    this.setGain(name, volume);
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
  overtake(combo, relativeSpeed) {
    const rush = Math.min(1, Math.max(0, relativeSpeed / 45));
    const sound = this.sounds['near-miss'];
    sound.playbackRate = 0.98 + rush * 0.24 + Math.min(combo, 5) * 0.075;
    this.play('near-miss', combo ? 0.26 + rush * 0.17 : 0.06 + rush * 0.08);
  }
  update(speed, input) {
    const engine = this.sounds.engine;
    const revs = Math.min(speed / 62, 1);
    const throttle = input.accelerate && !input.brake;
    const gear = Math.min(4, Math.floor(speed / 13));
    engine.playbackRate = 0.75 + (speed - gear * 13) / 13 * 0.55 + revs * 0.3 + (throttle ? 0.21 : 0);
    this.setGain('engine', 0.32 + revs * 0.2 + (throttle ? 0.16 : 0));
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
    this.save();
    return this.enabled;
  }
}
