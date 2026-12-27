// termdeck – Tonaufnahme für macOS: „mikro“ nimmt das Mikrofon auf, „system“ das, was der Mac gerade abspielt.
// „leiser“ gibt den Ton anderer Programme leiser weiter, solange ein Agent spricht. Dabei wird nichts gespeichert oder ausgegeben.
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

// ---------- Andere Programme leiser ----------
// Abgegriffen werden nur Programme, die gerade spielen, nie TermDeck selbst (alles unter seinem Hauptprozess) und nie Spotify oder Musik, die haben einen eigenen Regler.
// Stumm geschaltet wird das Original erst, wenn wirklich Ton ankommt: Ohne die Erlaubnis von macOS käme nur Stille, dann bleibt alles, wie es ist.
func parentOf(_ p: pid_t) -> pid_t { var i = proc_bsdinfo(); let n = Int32(MemoryLayout<proc_bsdinfo>.size); return proc_pidinfo(p, PROC_PIDTBSDINFO, 0, &i, n) == n ? pid_t(i.pbi_ppid) : 0 }
func objects(_ sel: AudioObjectPropertySelector) -> [AudioObjectID] {
  var a = AudioObjectPropertyAddress(mSelector: sel, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain), n: UInt32 = 0
  guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &n) == noErr, n > 0 else { return [] }
  var l = [AudioObjectID](repeating: 0, count: Int(n) / 4); return AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &n, &l) == noErr ? l : []
}
@available(macOS 14.4, *) final class Leiser {
  let root = getppid(); var goal: Float, hush: Bool, heard = false, open = false, ending = false, list: [AudioObjectID] = [], desc: CATapDescription?, out = AudioDeviceID(0), gain: Float = 1, rate: Float = 48000
  init(_ g: Float, _ h: Bool) { goal = g; hush = h }
  func own(_ p: pid_t) -> Bool { var x = p; for _ in 0..<12 { if x == root || x == getpid() { return true }; if x <= 1 { return false }; x = parentOf(x) }; return false }
  func playing() -> [AudioObjectID] {
    objects(kAudioHardwarePropertyProcessObjectList).filter { o in
      var on: UInt32 = 0, pid: pid_t = 0, mic: UInt32 = 0, b = "" as CFString
      guard get(o, kAudioProcessPropertyIsRunningOutput, &on) == noErr, on != 0, get(o, kAudioProcessPropertyPID, &pid) == noErr, !own(pid) else { return false }
      _ = get(o, kAudioProcessPropertyBundleID, &b); if ["com.spotify.client", "com.apple.Music"].contains(b as String) { return false }
      if hush { _ = get(o, kAudioProcessPropertyIsRunningInput, &mic); if mic != 0 { return false } } // du sprichst: ein Anruf bleibt, wie er ist
      return true
    }.sorted()
  }
  func close() {
    if agg != kAudioObjectUnknown { AudioDeviceStop(agg, proc); if let p = proc { AudioDeviceDestroyIOProcID(agg, p) }; AudioHardwareDestroyAggregateDevice(agg) }
    if tap != kAudioObjectUnknown { AudioHardwareDestroyProcessTap(tap) }
    agg = AudioObjectID(kAudioObjectUnknown); tap = agg; proc = nil; heard = false; open = false; desc = nil; list = []
  }
  func set(_ d: CATapDescription) -> Bool {
    var a = AudioObjectPropertyAddress(mSelector: kAudioTapPropertyDescription, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain), v = d
    return withUnsafePointer(to: &v) { AudioObjectSetPropertyData(tap, &a, 0, nil, UInt32(MemoryLayout<CATapDescription>.size), $0) } == noErr
  }
  func begin(_ l: [AudioObjectID], _ dev: AudioDeviceID) {
    let d = CATapDescription(stereoMixdownOfProcesses: l); d.uuid = UUID(); d.name = "TermDeck"; d.isPrivate = true; d.muteBehavior = .unmuted
    var st = AudioHardwareCreateProcessTap(d, &tap); if st != noErr { fail("Ton anderer Programme nicht verfügbar (\(st))") }
    var uid = "" as CFString; if get(dev, kAudioDevicePropertyDeviceUID, &uid) != noErr { close(); return }
    var hz: Float64 = 48000; _ = get(dev, kAudioDevicePropertyNominalSampleRate, &hz); rate = Float(hz)
    let x: [String: Any] = [kAudioAggregateDeviceNameKey: "TermDeck-Leiser", kAudioAggregateDeviceUIDKey: UUID().uuidString, kAudioAggregateDeviceMainSubDeviceKey: uid, kAudioAggregateDeviceIsPrivateKey: true, kAudioAggregateDeviceIsStackedKey: false, kAudioAggregateDeviceTapAutoStartKey: true,
      kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: uid]], kAudioAggregateDeviceTapListKey: [[kAudioSubTapDriftCompensationKey: true, kAudioSubTapUIDKey: d.uuid.uuidString]]]
    st = AudioHardwareCreateAggregateDevice(x as CFDictionary, &agg); if st != noErr { close(); fail("Leiser stellen nicht möglich (\(st))") }
    desc = d; list = l; out = dev; gain = 1
    st = AudioDeviceCreateIOProcIDWithBlock(&proc, agg, nil) { [unowned self] _, input, _, output, _ in self.render(input, output) }
    if st == noErr { st = AudioDeviceStart(agg, proc) }; if st != noErr { close(); fail("Leiser stellen startet nicht (\(st))") }
  }
  // Der Abgriff liegt hinter möglichen Eingängen des Geräts, deshalb zählt immer der letzte Puffer
  func render(_ input: UnsafePointer<AudioBufferList>, _ output: UnsafeMutablePointer<AudioBufferList>) {
    let i = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: input)), o = UnsafeMutableAudioBufferListPointer(output)
    for b in o { if let p = b.mData { memset(p, 0, Int(b.mDataByteSize)) } }
    guard let s = i.last, let sp = s.mData?.assumingMemoryBound(to: Float.self), s.mNumberChannels > 0 else { return }
    let sc = Int(s.mNumberChannels), n = Int(s.mDataByteSize) / 4 / sc
    if !heard { for k in 0..<(n * sc) where abs(sp[k]) > 1e-7 { heard = true; break } }
    guard open else { return }
    let step = 1 / (rate * (goal < gain ? 0.09 : 0.22)); var ch = 0
    var g = gain
    for b in o {
      guard let p = b.mData?.assumingMemoryBound(to: Float.self) else { continue }; let c = Int(b.mNumberChannels), m = min(n, Int(b.mDataByteSize) / 4 / max(c, 1)); g = gain
      for k in 0..<m { g += (goal - g) * step; for q in 0..<c where ch + q < 2 { p[k * c + q] = (sc > 1 ? sp[k * sc + ch + q] : sp[k * sc]) * g } }
      ch += c
    }
    gain = g
  }
  func tick() {
    if ending { if !open || gain > 0.97 { close(); exit(0) }; return }
    var dev = AudioDeviceID(0); _ = get(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, &dev); if dev == 0 { return }
    let l = playing()
    if tap != kAudioObjectUnknown, dev != out { close() }
    if l.isEmpty { if tap != kAudioObjectUnknown { close() }; return }
    if tap == kAudioObjectUnknown { begin(l, dev) } else if l != list, let d = desc { d.processes = l; if set(d) { list = l } else { close(); begin(l, dev) } }
    if heard, !open, let d = desc { d.muteBehavior = .mutedWhenTapped; if set(d) { open = true } else { close(); fail("Leiser stellen nicht möglich") } }
  }
}
var quiet: Any?, clock: DispatchSourceTimer?
@available(macOS 14.4, *) func leiser(_ g: Float, _ h: Bool) {
  let x = Leiser(g, h); quiet = x; var rest = ""
  let t = DispatchSource.makeTimerSource(queue: .main); t.schedule(deadline: .now(), repeating: 0.05); t.setEventHandler { x.tick() }; t.resume(); clock = t
  FileHandle.standardInput.readabilityHandler = { f in
    let d = f.availableData; DispatchQueue.main.async {
      if d.isEmpty { x.goal = 1; x.ending = true; f.readabilityHandler = nil; return }
      rest += String(decoding: d, as: UTF8.self); while let e = rest.firstIndex(of: "\n") { let w = rest[..<e].split(separator: " "); rest = String(rest[rest.index(after: e)...]); if w.first == "aus" { x.goal = 1; x.ending = true } else if let v = w.first.flatMap({ Float($0) }) { x.goal = min(1, max(0, v)); x.hush = w.last == "1" } }
    }
  }
}
var sources: [DispatchSourceSignal] = []
for s in [SIGTERM, SIGINT, SIGHUP] { signal(s, SIG_IGN); let x = DispatchSource.makeSignalSource(signal: s, queue: .main); x.setEventHandler { end() }; x.resume(); sources.append(x) }
let parent = getppid(); let watch = DispatchSource.makeTimerSource(queue: .main); watch.schedule(deadline: .now() + 2, repeating: 2); watch.setEventHandler { if getppid() != parent { end() } }; watch.resume()
switch CommandLine.arguments.dropFirst().first {
case "mikro": micro()
case "system": if #available(macOS 14.4, *) { system() } else { fail("Für die Stimmen der anderen braucht es macOS 14.4 oder neuer") }
case "leiser": let a = CommandLine.arguments; if #available(macOS 14.4, *) { leiser(a.count > 2 ? min(1, max(0, Float(a[2]) ?? 0.3)) : 0.3, a.count > 3 && a[3] == "1") } else { fail("Videos leiser stellen geht erst ab macOS 14.4") }
default: fail("Aufruf: termdeck-ton mikro|system")
}
RunLoop.main.run()
