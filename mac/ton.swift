// termdeck – Tonaufnahme für macOS: „mikro“ nimmt das Mikrofon auf, „system“ das, was der Mac gerade abspielt.
// Ausgabe wie bei pw-record: Float32, 16 kHz, mono, ohne Dateikopf auf stdout. Endet mit SIGTERM oder wenn niemand mehr liest.
import AVFoundation
import CoreAudio
import Foundation

func fail(_ s: String) -> Never { FileHandle.standardError.write((s + "\n").data(using: .utf8)!); exit(1) }
signal(SIGPIPE, SIG_IGN)
let target = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false)!
let writer = DispatchQueue(label: "ausgabe")

final class Out {
  let conv: AVAudioConverter, from: AVAudioFormat
  init(_ f: AVAudioFormat) { from = f; guard let c = AVAudioConverter(from: f, to: target) else { fail("Tonformat nicht lesbar") }; conv = c }
  func push(_ b: AVAudioPCMBuffer) {
    let cap = AVAudioFrameCount(Double(b.frameLength) * 16000 / from.sampleRate + 64)
    guard let o = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: cap) else { return }
    var used = false, err: NSError?
    conv.convert(to: o, error: &err) { _, st in if used { st.pointee = .noDataNow; return nil }; used = true; st.pointee = .haveData; return b }
    guard o.frameLength > 0, let p = o.floatChannelData?[0] else { return }
    var d = Data(bytes: p, count: Int(o.frameLength) * 4)
    d.withUnsafeMutableBytes { raw in var q = raw.baseAddress!, n = raw.count; while n > 0 { let w = write(1, q, n); if w <= 0 { exit(0) }; q += w; n -= w } }
  }
}
func copy(_ list: UnsafePointer<AudioBufferList>, _ f: AVAudioFormat) -> AVAudioPCMBuffer? {
  guard let src = AVAudioPCMBuffer(pcmFormat: f, bufferListNoCopy: list, deallocator: nil), src.frameLength > 0, let dst = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: src.frameLength) else { return nil }
  dst.frameLength = src.frameLength
  let a = UnsafeMutableAudioBufferListPointer(src.mutableAudioBufferList), b = UnsafeMutableAudioBufferListPointer(dst.mutableAudioBufferList)
  for i in 0..<min(a.count, b.count) { if let x = a[i].mData, let y = b[i].mData { memcpy(y, x, Int(min(a[i].mDataByteSize, b[i].mDataByteSize))) } }
  return dst
}

let engine = AVAudioEngine()
func micro() {
  let go = {
    let n = engine.inputNode, f = n.outputFormat(forBus: 0); if f.sampleRate == 0 { fail("Kein Mikrofon gefunden") }
    let out = Out(f)
    n.installTap(onBus: 0, bufferSize: 2048, format: f) { b, _ in if let c = copy(b.audioBufferList, f) { writer.async { out.push(c) } } }
    do { try engine.start() } catch { fail("Mikrofon: \(error.localizedDescription)") }
  }
  switch AVCaptureDevice.authorizationStatus(for: .audio) {
  case .authorized: go()
  case .notDetermined: AVCaptureDevice.requestAccess(for: .audio) { ok in DispatchQueue.main.async { if ok { go() } else { fail("Kein Zugriff aufs Mikrofon") } } }
  default: fail("Kein Zugriff aufs Mikrofon")
  }
}

func get<T>(_ id: AudioObjectID, _ sel: AudioObjectPropertySelector, _ v: inout T) -> OSStatus {
  var a = AudioObjectPropertyAddress(mSelector: sel, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain), n = UInt32(MemoryLayout<T>.size)
  return withUnsafeMutablePointer(to: &v) { AudioObjectGetPropertyData(id, &a, 0, nil, &n, $0) }
}
var tap = AudioObjectID(kAudioObjectUnknown), agg = AudioObjectID(kAudioObjectUnknown), proc: AudioDeviceIOProcID?
@available(macOS 14.4, *) func system() {
  let d = CATapDescription(monoGlobalTapButExcludeProcesses: []); d.uuid = UUID(); d.name = "TermDeck"; d.isPrivate = true; d.muteBehavior = .unmuted
  var st = AudioHardwareCreateProcessTap(d, &tap); if st != noErr { fail("Systemton nicht verfügbar (\(st))") }
  var dev = AudioDeviceID(0); _ = get(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, &dev)
  var uid = "" as CFString; if get(dev, kAudioDevicePropertyDeviceUID, &uid) != noErr { fail("Kein Ausgabegerät") }
  var asbd = AudioStreamBasicDescription(); if get(tap, kAudioTapPropertyFormat, &asbd) != noErr { fail("Tonformat unbekannt") }
  guard let f = AVAudioFormat(streamDescription: &asbd) else { fail("Tonformat nicht lesbar") }
  let desc: [String: Any] = [kAudioAggregateDeviceNameKey: "TermDeck-Mitschnitt", kAudioAggregateDeviceUIDKey: UUID().uuidString, kAudioAggregateDeviceMainSubDeviceKey: uid, kAudioAggregateDeviceIsPrivateKey: true, kAudioAggregateDeviceIsStackedKey: false, kAudioAggregateDeviceTapAutoStartKey: true,
    kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: uid]], kAudioAggregateDeviceTapListKey: [[kAudioSubTapDriftCompensationKey: true, kAudioSubTapUIDKey: d.uuid.uuidString]]]
  st = AudioHardwareCreateAggregateDevice(desc as CFDictionary, &agg); if st != noErr { fail("Mitschnitt nicht möglich (\(st))") }
  let out = Out(f)
  st = AudioDeviceCreateIOProcIDWithBlock(&proc, agg, nil) { _, input, _, _, _ in if let c = copy(input, f) { writer.async { out.push(c) } } }
  if st != noErr { fail("Mitschnitt nicht möglich (\(st))") }
  st = AudioDeviceStart(agg, proc); if st != noErr { fail("Mitschnitt startet nicht (\(st))") }
}
func end() {
  if agg != kAudioObjectUnknown { AudioDeviceStop(agg, proc); if let p = proc { AudioDeviceDestroyIOProcID(agg, p) }; AudioHardwareDestroyAggregateDevice(agg) }
  if tap != kAudioObjectUnknown, #available(macOS 14.4, *) { AudioHardwareDestroyProcessTap(tap) }
  exit(0)
}
var sources: [DispatchSourceSignal] = []
for s in [SIGTERM, SIGINT, SIGHUP] { signal(s, SIG_IGN); let x = DispatchSource.makeSignalSource(signal: s, queue: .main); x.setEventHandler { end() }; x.resume(); sources.append(x) }
let parent = getppid(); let watch = DispatchSource.makeTimerSource(queue: .main); watch.schedule(deadline: .now() + 2, repeating: 2); watch.setEventHandler { if getppid() != parent { end() } }; watch.resume()
switch CommandLine.arguments.dropFirst().first {
case "mikro": micro()
case "system": if #available(macOS 14.4, *) { system() } else { fail("Für die Stimmen der anderen braucht es macOS 14.4 oder neuer") }
default: fail("Aufruf: termdeck-ton mikro|system")
}
RunLoop.main.run()
