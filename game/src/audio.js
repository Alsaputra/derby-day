// Derby Day — synthesized sound effects.
// Everything is made with WebAudio oscillators and noise; there are no
// audio files and no network requests. Mute silences it all.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Create the audio context on the first user gesture. */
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

  _tone(freq, dur, type, gainPeak, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(gainPeak, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise(dur, gainPeak, filterFreq) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t0);
  }

  /** A low thump for a kick or a shot. */
  kick() {
    this._tone(150, 0.12, 'sine', 0.5, 55);
    this._noise(0.06, 0.18, 900);
  }

  /** A short tick for a pass. */
  pass() {
    this._tone(620, 0.06, 'square', 0.12, 420);
  }

  /** A rising chime for a goal. */
  goal() {
    if (!this.ctx || this.muted) return;
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.22, 'triangle', 0.28), i * 95);
    });
  }

  /** The referee's whistle: two blasts. */
  whistle(long = false) {
    if (!this.ctx || this.muted) return;
    const blast = (delay, dur) => {
      setTimeout(() => {
        this._tone(2350, dur, 'square', 0.1);
        this._tone(2480, dur, 'square', 0.07);
      }, delay);
    };
    blast(0, long ? 0.7 : 0.28);
    if (long) blast(750, 0.7);
    else blast(320, 0.2);
  }

  /** A UI click for starting and restarting. */
  click() {
    this._tone(880, 0.05, 'sine', 0.2, 660);
  }
}
