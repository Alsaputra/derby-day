// Derby Day — synthesized sound, no audio files: a kick thump, the
// referee's whistle, a goal cheer and a full-time whistle, all WebAudio.
// M mutes; everything is created lazily on the first user gesture.
export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type, gain, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, gain, when = 0, filterFreq = 1200) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t0);
  }

  kick() {
    this.tone(140, 0.12, 'sine', 0.5, 0, 55);
    this.noise(0.06, 0.25, 0, 900);
  }

  whistle(blasts = 1) {
    for (let i = 0; i < blasts; i += 1) {
      this.tone(2350, 0.28, 'square', 0.12, i * 0.35);
      this.tone(2480, 0.28, 'square', 0.07, i * 0.35);
    }
  }

  goalCheer() {
    // A rising crowd roar, then the horn.
    this.noise(1.6, 0.5, 0, 900);
    this.noise(1.2, 0.35, 0.1, 1600);
    this.tone(220, 0.9, 'sawtooth', 0.16, 0.05, 440);
    this.tone(277, 0.9, 'sawtooth', 0.12, 0.05, 554);
  }

  fullTime() {
    this.whistle(3);
  }
}
