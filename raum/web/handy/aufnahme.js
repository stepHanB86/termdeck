// Mikrofon-Samples aus dem Audio-Thread an die Seite schicken
class Aufnahme extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0] && inputs[0][0]; if (c && c.length) this.port.postMessage(c.slice(0)); return true; }
}
registerProcessor('handy-aufnahme', Aufnahme);
