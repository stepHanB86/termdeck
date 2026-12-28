// termdeck – Belege und Dokumente auf dem Mac lesen, ohne Zusatzprogramme: PDFKit für Text und Seitenbilder, Vision für die Texterkennung. Alles bleibt auf dem Rechner
// termdeck-lesen text DATEI            schreibt den Text auf die Standardausgabe (PDF mit Text direkt, Scans und Fotos über Texterkennung)
// termdeck-lesen worte BILD             jedes Wort mit seinem Platz, für die geschwärzte Ansicht
// termdeck-lesen seiten DATEI ORDNER   legt s-1.jpg, s-2.jpg … an, höchstens sechs
import AppKit
import ImageIO
import PDFKit
import Vision

let a = CommandLine.arguments
func aus(_ c: Int32) -> Never { exit(c) }
guard a.count >= 3 else { aus(2) }
let url = URL(fileURLWithPath: a[2])

func seite(_ p: PDFPage, _ gross: CGFloat) -> CGImage? {
  var b = p.bounds(for: .cropBox).size; if p.rotation % 180 != 0 { b = CGSize(width: b.height, height: b.width) }
  guard b.width > 0, b.height > 0 else { return nil }
  let k = gross / max(b.width, b.height), w = Int(b.width * k), h = Int(b.height * k)
  guard w > 0, h > 0, let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
  c.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: w, height: h)); c.interpolationQuality = .high; c.scaleBy(x: k, y: k)
  p.draw(with: .cropBox, to: c); return c.makeImage()
}
func foto(_ gross: Int) -> CGImage? {
  guard let s = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
  return CGImageSourceCreateThumbnailAtIndex(s, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: gross] as CFDictionary)
}
// Wörter, die auf einer Höhe stehen, gehören in eine Zeile: „Summe        23,80“
func erkennen(_ i: CGImage) -> String {
  let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate; r.usesLanguageCorrection = false
  let kann = (try? r.supportedRecognitionLanguages()) ?? [], will = ["de-DE", "en-US"].filter { kann.contains($0) }; if !will.isEmpty { r.recognitionLanguages = will }
  guard (try? VNImageRequestHandler(cgImage: i, options: [:]).perform([r])) != nil else { return "" }
  var zeilen: [(y: CGFloat, h: CGFloat, t: [(x: CGFloat, s: String)])] = []
  for o in (r.results ?? []).sorted(by: { $0.boundingBox.midY > $1.boundingBox.midY }) {
    guard let s = o.topCandidates(1).first?.string else { continue }; let b = o.boundingBox
    if let n = zeilen.lastIndex(where: { abs($0.y - b.midY) < min($0.h, b.height) * 0.7 }) { zeilen[n].t.append((b.minX, s)) } else { zeilen.append((b.midY, b.height, [(b.minX, s)])) }
  }
  return zeilen.map { $0.t.sorted { $0.x < $1.x }.map { $0.s }.joined(separator: "   ") }.joined(separator: "\n")
}
// Jedes Wort mit seinem Platz in Bildpunkten, gebaut wie die Ausgabe „tsv“ von tesseract; damit deckt termdeck Sensibles ab
func worte(_ i: CGImage) -> String {
  let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate; r.usesLanguageCorrection = false
  let kann = (try? r.supportedRecognitionLanguages()) ?? [], will = ["de-DE", "en-US"].filter { kann.contains($0) }; if !will.isEmpty { r.recognitionLanguages = will }
  var o = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext"
  guard (try? VNImageRequestHandler(cgImage: i, options: [:]).perform([r])) != nil else { return o }
  let w = CGFloat(i.width), h = CGFloat(i.height); var z = 0
  for x in (r.results ?? []).sorted(by: { $0.boundingBox.midY > $1.boundingBox.midY }) {
    guard let c = x.topCandidates(1).first else { continue }; z += 1; var n = 0; let s = c.string
    for t in s.split(separator: " ") {
      n += 1; let b = ((try? c.boundingBox(for: t.startIndex..<t.endIndex)) ?? nil)?.boundingBox ?? x.boundingBox
      o += "\n5\t1\t1\t1\t\(z)\t\(n)\t\(Int(b.minX * w))\t\(Int((1 - b.maxY) * h))\t\(Int(b.width * w))\t\(Int(b.height * h))\t95\t\(t.replacingOccurrences(of: "\t", with: " "))"
    }
  }
  return o
}
func schreiben(_ i: CGImage, _ n: Int) -> Bool {
  guard let d = NSBitmapImageRep(cgImage: i).representation(using: .jpeg, properties: [.compressionFactor: 0.82]) else { return false }
  return (try? d.write(to: URL(fileURLWithPath: a[3]).appendingPathComponent("s-\(n).jpg"))) != nil
}

let pdf = PDFDocument(url: url)
if a[1] == "text" {
  if let p = pdf {
    let t = (0..<min(p.pageCount, 20)).compactMap { p.page(at: $0)?.string }.joined(separator: "\n\n")
    if t.filter({ !$0.isWhitespace }).count > 60 { print(t); aus(0) }
    print((0..<min(p.pageCount, 4)).compactMap { p.page(at: $0).flatMap { seite($0, 2600) }.map(erkennen) }.joined(separator: "\n\n")); aus(0)
  }
  guard let i = foto(3000) else { aus(1) }; print(erkennen(i)); aus(0)
}
if a[1] == "worte" { guard let i = foto(6000) else { aus(1) }; print(worte(i)); aus(0) }
if a[1] == "seiten", a.count > 3 {
  if let p = pdf { var n = 0; for i in 0..<min(p.pageCount, 6) { if let b = p.page(at: i).flatMap({ seite($0, 1500) }), schreiben(b, i + 1) { n += 1 } }; aus(n > 0 ? 0 : 1) }
  guard let i = foto(1500), schreiben(i, 1) else { aus(1) }; aus(0)
}
aus(2)
