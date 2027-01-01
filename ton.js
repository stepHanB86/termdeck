// TARVI – Tonaufnahme als Datenstrom (Float32, 16 kHz, mono): unter Linux pw-record, auf dem Mac der Helfer mac/ton.swift
const { spawn } = require('child_process'), fs = require('fs'), path = require('./pfad.js');
const MAC = process.platform === 'darwin', HELP = path.join(__dirname, 'mac', 'bin', 'termdeck-ton');
const MISSING = MAC ? 'Der Ton-Helfer für den Mac fehlt (sh mac/helfer.sh)' : 'Dafür braucht es pw-record (PipeWire)';
const WIN = process.platform === 'win32';
const ready = (which) => (WIN ? true : MAC ? fs.existsSync(HELP) : !!which('pw-record'));
// system: was aus dem Lautsprecher kommt; sonst das Mikrofon. „props“ beschreibt den Strom für PipeWire
function record(system, props) {
  if (WIN) return require('./ton-win.js').record(system);
  const p = MAC ? spawn(HELP, [system ? 'system' : 'mikro'], { stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn('pw-record', ['--raw', '-P', props, '--rate', '16000', '--channels', '1', '--format', 'f32', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
  p.why = ''; p.stderr?.on('data', (d) => { p.why = (p.why + d).slice(-300); }); return p;
}
module.exports = { record, ready, MISSING };
