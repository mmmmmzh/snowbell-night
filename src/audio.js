// Original 6/8 music box loop. Web Audio creates every sound offline.
const midi = n => 440 * 2 ** ((n - 69) / 12);
const progress = [
  [50, 57, 62, 66],
  [47, 54, 59, 62],
  [43, 50, 55, 59],
  [45, 52, 57, 61],
  [50, 57, 62, 66],
  [42, 49, 54, 57],
  [43, 50, 55, 59],
  [45, 52, 57, 61],
  [47, 54, 59, 62],
  [42, 49, 54, 57],
  [43, 50, 55, 59],
  [50, 57, 62, 66],
  [40, 47, 52, 55],
  [45, 52, 57, 62],
  [45, 52, 57, 61],
  [38, 45, 50, 54],
];
const tune = [
  [78, 0, 81, 86, 0, 81],
  [83, 0, 78, 74, 0, 0],
  [79, 0, 81, 83, 0, 86],
  [81, 0, 0, 76, 0, 0],
  [78, 0, 81, 74, 0, 78],
  [76, 0, 74, 73, 0, 69],
  [71, 0, 74, 79, 0, 78],
  [76, 0, 0, 0, 0, 0],
  [86, 0, 83, 81, 0, 78],
  [81, 0, 0, 78, 0, 76],
  [79, 0, 78, 76, 0, 74],
  [78, 0, 0, 81, 0, 0],
  [83, 0, 81, 79, 0, 78],
  [76, 0, 78, 81, 0, 86],
  [85, 0, 81, 76, 0, 73],
  [74, 0, 0, 0, 0, 0],
];
const chimes = [62, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88, 90, 93];
export class AudioScene {
  constructor(prefs) {
    this.prefs = prefs;
    this.ctx = null;
    this.silent = false;
    this.lastHit = 0;
    this.beat = 0;
    this.nextBeat = 0;
    this.paused = false;
  }
  start() {
    if (this.silent || !this.prefs.sound) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) {
          this.silent = true;
          return;
        }
        this.ctx = new AC();
        const c = this.ctx;
        this.out = c.createGain();
        this.out.gain.value = 0.66;
        const compressor = c.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 12;
        compressor.ratio.value = 5;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.1;
        this.out.connect(compressor);
        compressor.connect(c.destination);
        this.music = c.createGain();
        this.music.connect(this.out);
        this.fx = c.createGain();
        this.fx.connect(this.out);
        this.noise = c.createBuffer(1, c.sampleRate * 0.65, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.sync();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      this.silent = true;
    }
  }
  sync() {
    if (!this.ctx || this.silent) return;
    const c = this.ctx;
    this.out.gain.setTargetAtTime(this.prefs.sound ? 0.67 : 0, c.currentTime, 0.035);
    this.music.gain.setTargetAtTime(this.prefs.music && !this.paused ? 0.43 : 0, c.currentTime, 0.04);
    this.fx.gain.setTargetAtTime(this.prefs.effects ? 0.82 : 0, c.currentTime, 0.022);
  }
  pause(flag) {
    this.paused = flag;
    this.sync();
  }
  tone(frequency, start, duration, volume, wave = 'sine', bus = this.fx, end = null, attack = 0.005) {
    const c = this.ctx;
    const osc = c.createOscillator(),
      gain = c.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(frequency, start);
    if (end !== null) osc.frequency.exponentialRampToValueAtTime(end, start + duration * 0.75);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(start);
    osc.stop(start + duration + 0.01);
  }
  air(freq, delay, duration, vol, band = 'bandpass') {
    const c = this.ctx,
      time = c.currentTime + delay;
    const buffer = c.createBufferSource();
    buffer.buffer = this.noise;
    const filter = c.createBiquadFilter();
    filter.type = band;
    filter.frequency.value = freq;
    filter.Q.value = 0.75;
    const envelope = c.createGain();
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(vol, time + duration * 0.08);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    buffer.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.fx);
    buffer.start(time);
    buffer.stop(time + duration + 0.002);
  }
  ring(note, time, volume = 0.16, duration = 0.5, bus = this.fx) {
    const freq = midi(note);
    this.tone(freq, time, duration, volume, 'sine', bus);
    this.tone(freq * 2.01, time, duration * 0.55, volume * 0.32, 'sine', bus);
    this.tone(freq * 3.99, time, duration * 0.22, volume * 0.085, 'sine', bus);
  }
  arpeggio(notes, step = 0.098) {
    notes.forEach((n, i) =>
      this.ring(n, this.ctx.currentTime + step * i, 0.128, i === notes.length - 1 ? 1.6 : 0.74),
    );
  }
  sound(event) {
    if (!this.ctx || this.silent || !this.prefs.sound || !this.prefs.effects) return;
    const t = this.ctx.currentTime;
    switch (event.type) {
      case 'ui':
        this.tone(821, t, 0.098, 0.085, 'sine', this.fx, 596);
        break;
      case 'launch':
        this.air(1800, 0, 0.21, 0.21);
        this.tone(235, t, 0.16, 0.22, 'sine', this.fx, 550);
        break;
      case 'hit': {
        if (event.secondary || t - this.lastHit < 0.048) break;
        this.lastHit = t;
        const n = chimes[(event.combo - 1) % chimes.length];
        if (event.p.kind === 's') this.arpeggio([81, 86, 93], 0.061);
        else if (!'lm'.includes(event.p.kind)) {
          this.ring(n, t, 0.135, 0.34);
          this.tone(180, t, 0.087, 0.11, 'sine', this.fx, 87);
        }
        break;
      }
      case 'bell':
        this.arpeggio([74, 78, 81, 86], 0.059);
        this.air(6000, 0, 0.35, 0.065, 'highpass');
        break;
      case 'split':
        this.arpeggio([71, 83, 90], 0.044);
        break;
      case 'wind':
        this.air(1210, 0, 0.48, 0.23);
        this.tone(675, t, 0.31, 0.039, 'sine', this.fx, 1223);
        break;
      case 'catch':
        this.arpeggio([78, 83, 86, 90], 0.067);
        break;
      case 'miss':
        this.air(830, 0, 0.22, 0.19);
        this.tone(182, t, 0.2, 0.129, 'sine', this.fx, 88);
        break;
      case 'target':
        this.arpeggio([74, 78, 81, 86, 90, 93], 0.076);
        break;
      case 'level':
        this.arpeggio([69, 74, 78, 81], 0.065);
        break;
      case 'turn':
        if (event.phase === 'won') this.arpeggio([62, 66, 69, 74, 78, 81, 86, 90, 93, 98], 0.115);
        else if (event.phase === 'lost') this.arpeggio([71, 69, 66, 62], 0.178);
        else if (event.phase === 'draft') this.arpeggio([66, 71, 74, 78, 86], 0.082);
        break;
    }
  }
  update() {
    if (!this.ctx || this.silent || !this.prefs.sound || !this.prefs.music || this.paused) return;
    const t = this.ctx.currentTime;
    if (this.nextBeat < t - 0.05) this.nextBeat = t + 0.025;
    while (this.nextBeat < t + 0.112) {
      const bar = Math.floor(this.beat / 6) % progress.length;
      const unit = this.beat % 6;
      const chord = progress[bar];
      const melody = tune[bar][unit];
      const start = this.nextBeat;
      if (unit === 0) {
        this.tone(midi(chord[0] - 12), start, 1.6, 0.14, 'sine', this.music, null, 0.065);
        this.tone(midi(chord[1] - 12), start, 1.3, 0.06, 'triangle', this.music, null, 0.09);
      }
      const n = chord[[0, 1, 2, 3, 2, 1][unit]];
      this.tone(midi(n), start, 0.7, unit === 0 ? 0.09 : 0.068, 'sine', this.music, null, 0.015);
      if (melody) {
        this.ring(melody, start, 0.082, unit === 0 ? 1.1 : 0.77, this.music);
        if (unit === 3) this.ring(melody - 12, start, 0.038, 0.74, this.music);
      }
      this.beat++;
      this.nextBeat += 0.242;
    }
  }
}
