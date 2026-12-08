export class AudioBus {
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private wind: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  toggle(): boolean {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.72;
    return this.muted;
  }

  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  startWind(): void {
    this.unlock();
    if (!this.ctx || !this.master || this.wind) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    this.wind = gain;
  }

  shoot(): void {
    this.blip(880, 220, 0.09, "triangle", 0.07);
    this.hiss(0.06, 1800, 0.05);
  }

  chip(): void {
    this.blip(1480, 640, 0.07, "sine", 0.05);
  }

  shatter(combo: number): void {
    const base = 520 + Math.min(combo, 8) * 40;
    this.blip(base, 180, 0.16, "triangle", 0.08);
    this.hiss(0.12, 900, 0.05);
  }

  hurt(): void {
    this.blip(180, 70, 0.2, "sawtooth", 0.07);
  }

  dash(): void {
    this.hiss(0.12, 2400, 0.06);
    this.blip(300, 620, 0.1, "sine", 0.04);
  }

  click(): void {
    this.blip(1400, 900, 0.04, "square", 0.03);
  }

  lift(): void {
    this.blip(420, 760, 0.12, "sine", 0.05);
    this.hiss(0.08, 1600, 0.04);
  }

  nova(): void {
    this.blip(523, 880, 0.28, "sine", 0.06);
    this.blip(784, 1174, 0.32, "triangle", 0.04);
  }

  wave(): void {
    this.blip(523, 523, 0.12, "sine", 0.05);
    window.setTimeout(() => this.blip(659, 659, 0.12, "sine", 0.05), 90);
    window.setTimeout(() => this.blip(784, 784, 0.18, "sine", 0.05), 180);
  }

  boss(): void {
    this.blip(90, 40, 0.4, "sawtooth", 0.08);
  }

  volley(): void {
    this.blip(160, 90, 0.12, "square", 0.03);
  }

  pickup(): void {
    this.blip(660, 990, 0.12, "sine", 0.06);
  }

  deny(): void {
    this.blip(180, 140, 0.06, "sine", 0.03);
  }

  fall(): void {
    this.blip(220, 50, 0.45, "triangle", 0.08);
    this.hiss(0.3, 600, 0.05);
  }

  private blip(
    from: number,
    to: number,
    dur: number,
    type: OscillatorType,
    vol: number,
  ): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, from), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private hiss(dur: number, freq: number, vol: number): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private noiseBuffer(): AudioBuffer {
    if (this.noise) return this.noise;
    const ctx = this.ctx;
    if (!ctx) throw new Error("audio");
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.02 * white) / 1.02;
      data[i] = brown * 3.2;
    }
    this.noise = buf;
    return buf;
  }
}
