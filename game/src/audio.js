// audio.js — every sound is synthesized with WebAudio: a puttering survey
// engine, wind rush, ring chimes, stall beeper, crash thud, victory phrase.
// No audio files, nothing fetched. Starts only after a user gesture.

export class SoundEngine {
  constructor() {
    this.ctx = null; this.muted = false;
    this.engineOsc = null; this.engineGain = null;
    this.windGain = null; this.lastBeep = 0;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);
    // Engine: sawtooth through a low-pass, pitch follows throttle and speed.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth"; this.engineOsc.frequency.value = 55;
    const sub = ctx.createOscillator();
    sub.type = "square"; sub.frequency.value = 28;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 420; lp.Q.value = 2;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(lp); sub.connect(lp);
    lp.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); sub.start(); this.subOsc = sub;
    // Wind: looped filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master);
    src.start();
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }
  updateEngine(throttle, speed, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = running ? 42 + throttle * 95 + speed * 0.55 : 0;
    this.engineOsc.frequency.setTargetAtTime(Math.max(30, rpm), t, 0.08);
    this.subOsc.frequency.setTargetAtTime(Math.max(15, rpm / 2), t, 0.08);
    this.engineGain.gain.setTargetAtTime(running ? 0.035 + throttle * 0.075 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.14, speed * 0.0016), t, 0.15);
  }
  tone(freq, dur, type = "sine", vol = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  click() { this.tone(880, 0.07, "triangle", 0.1); }
  ringChime(combo) {
    const base = 660 * Math.pow(1.122, Math.min(combo, 8));
    this.tone(base, 0.35, "sine", 0.2);
    this.tone(base * 1.5, 0.45, "sine", 0.16, 0.07);
    this.tone(base * 2, 0.5, "triangle", 0.1, 0.14);
  }
  stallBeep(now) {
    if (now - this.lastBeep < 0.42) return;
    this.lastBeep = now;
    this.tone(1180, 0.13, "square", 0.055);
  }
  touchdown() { this.tone(120, 0.22, "sine", 0.22, 0, 55); }
  crash() {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass";
    lp.frequency.setValueAtTime(900, t0);
    lp.frequency.exponentialRampToValueAtTime(70, t0 + 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.0);
    src.connect(lp); lp.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + 1.05);
    this.tone(70, 0.9, "sine", 0.3, 0, 34);
  }
  victory() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.42, "triangle", 0.17, i * 0.16));
  }
  defeat() {
    [392, 330, 262, 196].forEach((f, i) =>
      this.tone(f, 0.5, "triangle", 0.15, i * 0.22));
  }
}
