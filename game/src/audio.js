// All sound is synthesised with WebAudio — no audio files, no network.
// A puttering piston engine, wind rush, ring chimes and little fanfares.

export class PostAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.startEngine();
    this.startWind();
  }

  noiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  startEngine() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 55;
    const sub = ctx.createOscillator(); sub.type = 'square'; sub.frequency.value = 28;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = ctx.createGain(); gain.gain.value = 0.0;
    const putter = ctx.createOscillator(); putter.type = 'sine'; putter.frequency.value = 11;
    const putterGain = ctx.createGain(); putterGain.gain.value = 0.012;
    putter.connect(putterGain); putterGain.connect(gain.gain);
    osc.connect(filter); sub.connect(filter); filter.connect(gain); gain.connect(this.master);
    osc.start(); sub.start(); putter.start();
    this.engine = { osc, sub, filter, gain, putter };
  }

  startWind() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer(); src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass';
    filter.frequency.value = 700; filter.Q.value = 0.6;
    const gain = ctx.createGain(); gain.gain.value = 0.0;
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start();
    this.wind = { filter, gain };
  }

  // Called every frame with throttle 0..1 and airspeed m/s.
  update(throttle, speed, flying) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const on = flying ? 1 : 0;
    this.engine.osc.frequency.setTargetAtTime(48 + throttle * 95, t, 0.08);
    this.engine.sub.frequency.setTargetAtTime(24 + throttle * 48, t, 0.08);
    this.engine.putter.frequency.setTargetAtTime(9 + throttle * 22, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(320 + throttle * 900, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(on * (0.016 + throttle * 0.05), t, 0.12);
    this.wind.gain.gain.setTargetAtTime(on * Math.min(0.09, speed / 900), t, 0.2);
    this.wind.filter.frequency.setTargetAtTime(450 + speed * 9, t, 0.2);
  }

  tone(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(at); osc.stop(at + dur + 0.05);
  }

  ringChime(n) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 659.25 * Math.pow(2, Math.min(n, 7) / 12);
    this.tone(base, t, 0.5, 'sine', 0.18);
    this.tone(base * 1.5, t + 0.07, 0.55, 'sine', 0.15);
    this.tone(base * 2, t + 0.14, 0.7, 'triangle', 0.12);
  }

  click() { if (this.ctx) this.tone(880, this.ctx.currentTime, 0.08, 'triangle', 0.08); }

  thud() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer();
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 160;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t); src.stop(t + 0.8);
    this.tone(52, t, 0.8, 'sine', 0.4);
  }

  splash() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer();
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t); src.stop(t + 1.2);
  }

  fanfare() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, t + i * 0.14, 0.55, 'triangle', 0.16);
      this.tone(f / 2, t + i * 0.14, 0.55, 'sine', 0.07);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }
}
