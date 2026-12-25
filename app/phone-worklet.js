// Mikrofon für Telefongespräche: Mono, 16 Bit, 8 kHz, Pakete zu 20 ms
class Phone extends AudioWorkletProcessor {
  constructor() { super(); this.ph = this.sum = this.n = this.i = 0; this.v = new DataView(new ArrayBuffer(320)); this.mute = false; this.port.onmessage = (e) => { this.mute = !!e.data.mute; }; }
  process(inputs) {
    for (const s of inputs[0]?.[0] || []) {
      this.sum += s; this.n++; this.ph += 8000 / sampleRate; if (this.ph < 1) continue; this.ph -= 1;
      const x = this.mute ? 0 : Math.max(-1, Math.min(1, this.sum / this.n)); this.v.setInt16(this.i, Math.round(x * (x < 0 ? 32768 : 32767)), true); this.sum = this.n = 0; this.i += 2;
      if (this.i === 320) { this.port.postMessage(this.v.buffer, [this.v.buffer]); this.v = new DataView(new ArrayBuffer(320)); this.i = 0; }
    }
    return true;
  }
}
registerProcessor('termdeck-phone', Phone);
