// Ton im Audio-Thread einsammeln: alle 100 ms ein Stück mit 16 kHz. Nur solange Agenten im Meeting zuhören
class Lauscher extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1600); this.n = 0; }
  process(inputs) {
    const c = inputs[0] && inputs[0][0]; if (c) for (let i = 0; i < c.length; i++) { this.b[this.n++] = c[i]; if (this.n === 1600) { this.port.postMessage(this.b.slice(0)); this.n = 0; } }
    return true;
  }
}
registerProcessor('lauscher', Lauscher);
