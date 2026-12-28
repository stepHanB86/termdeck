// termdeck – Schwärzen auf diesem Rechner: Bevor Text aus Belegen, Briefen oder E-Mails an ein KI-Modell geht, werden sensible Angaben durch
// Platzhalter wie [IBAN_1] ersetzt. Die Zuordnung bleibt hier. Nennt die Antwort einen Platzhalter, setzt termdeck den echten Wert wieder ein.
// Erkannt wird nach Regeln, nicht durch ein Modell. Das findet sehr viel, aber nicht jeden Namen; deshalb zeigt termdeck, was die KI zu sehen bekommt.
'use strict';
const kern = (s) => String(s).replace(/[\s.\-/]/g, '');
function iban(s) { const t = kern(s).toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(t)) return false; let r = 0; for (const c of t.slice(4) + t.slice(0, 4)) for (const d of String(parseInt(c, 36))) r = (r * 10 + +d) % 97; return r === 1; }
function karte(s) { const t = kern(s); if (!/^\d{13,19}$/.test(t)) return false; let n = 0; for (let i = 0; i < t.length; i++) { let d = +t[t.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } n += d; } return n % 10 === 0; }
const L = 'A-Za-zÄÖÜäöüßÀ-ÿ', NAME = `[A-ZÄÖÜ][${L}]+(?:-[A-ZÄÖÜ][${L}]+)?`, WORT = `(?:${NAME}|von|van|de|zu|der)`;
const STR = '(?:stra(?:ß|ss)e|str\\.?|weg|allee|platz|gasse|ring|damm|ufer|chaussee|steig|pfad|hof|markt|berg|feld)';
// Reihenfolge zählt: erst eindeutig Geprüftes, dann Angaben mit Beschriftung, dann Adressen und Namen. g: nur diese Gruppe wird ersetzt
const nach = (w) => `(?:${w})(?:\\s*(?:nummer|nr\\.?|no\\.?|-?nr\\.?|kennung|id))?\\s*[:#.]?\\s*`;
const REGELN = [
  ['GEHEIM', /-----BEGIN [^-]{3,40}-----[\s\S]*?-----END [^-]{3,40}-----/g],
  ['GEHEIM', /\b(?:sk|pk|rk|ghp|gho|xox[abp]|AKIA|glpat)[-_A-Za-z0-9]{16,}\b/g],
  ['GEHEIM', new RegExp(`(?:passwor[td]|kennwort|password|passcode|pin|puk|tan|zugangscode|sicherheitscode|bestätigungscode|einmalcode|verification code|code)(?:\\s+(?:lautet|ist|is))?\\s*[:=]?\\s+((?=\\S*\\d)[^\\s,;]{4,40})`, 'gi'), 1],
  ['LINK', /https?:\/\/\S*(?:token|reset|verify|confirm|login|auth|session|key|unsubscribe|abmelde)[^\s>)"']*/gi],
  ['EMAIL', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ['IBAN', /\b[A-Z]{2}\s?\d{2}(?:[\s.-]?[A-Z0-9]){11,30}/g, 0, (s) => { let t = s; while (kern(t).length >= 15) { if (iban(t)) return t; t = t.slice(0, -1); } return ''; }],
  ['IBAN', /\bIBAN\s*:?\s*([A-Z]{2}[\s\dA-Z]{13,34}\d)/g, 1],
  ['KARTE', /(?<![\d.,])\d(?:[ -]?\d){12,18}(?!\d|,\d)/g, 0, (s) => (karte(s) ? s : '')],
  ['KARTE', /(?:[*xX#•.]{2,}[\s-]?){1,4}\d{4}(?!\d)/g],
  ['BIC', /\b(?:BIC|SWIFT)(?:-?Code)?\s*:?\s*([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b/g, 1],
  ['STEUERNR', new RegExp(`${nach('steuer-?\\s?(?:id|ident\\w*|nummer|nr\\.?)|st\\.?-?\\s?nr\\.?|idnr\\.?|tin')}((?:\\d[\\s/]?){9,13}\\d)`, 'gi'), 1],
  ['VERSICHERUNG', new RegExp(`${nach('(?:renten|sozial|kranken)?versicherungs?-?|versicherten|kvnr|svnr|police|policen')}([A-Z]?\\d[\\dA-Z./ -]{4,20}\\d)`, 'gi'), 1],
  ['KUNDE', new RegExp(`${nach('kunden|mitglieds|patienten|vertrags|teilnehmer|mandats|mandatsreferenz|zähler|gläubiger-?id|personal|ausweis|pass|konto|depot|akten')}([A-Z0-9][A-Z0-9./-]{3,24})(?![a-zäöü])`, 'g'), 1, (s) => (/\d/.test(s) ? s : ''), 'i'],
  ['GEBURT', /(?:geb(?:oren|urtsdatum|\.)?(?:\s+am)?|geburtstag|\*)\s*:?\s*(\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4})/gi, 1],
  ['TELEFON', /(?:tel(?:efon)?|fon|mobil|handy|fax|phone|rückruf)\w*\.?\s*[:.]?\s*(\+?[\d(][\d\s()/.-]{5,20}\d)/gi, 1],
  ['TELEFON', /(?<![\w.,/-])(?:\+\d{2}|00\d{2})[\s()/-]?(?:\(0\))?\s?\d(?:[ ()/-]?\d){6,13}(?!\d|,\d)/g],
  ['TELEFON', /(?<![\w.,/-])0\d{2,5}\s?[/ -]\s?\d(?:[\s-]?\d){4,9}(?![\d,.]\d)/g],
  ['TELEFON', /(?<![\w.,/-])01[5-7]\d{8,9}(?!\d)/g],
  ['ADRESSE', new RegExp(`(?:(?:Am|Im|An der|An den|Auf der|Auf dem|In der|Zur|Zum|Unter den|Alte|Neue|Große|Kleine)[ ]+)?[A-ZÄÖÜ][${L}.-]*(?:[ ][A-ZÄÖÜ][${L}.-]*){0,2}${STR}[ ]*\\d{1,4}[ ]?[a-z]?(?:[ ]?-[ ]?\\d{1,4}[a-z]?)?(?![\\d${L}]|[,.]\\d)`, 'g')],
  ['ADRESSE', new RegExp(`(?:[A-ZÄÖÜ][${L}-]+[ ]){0,2}(?:Straße|Strasse|Str\\.|Weg|Allee|Platz|Gasse|Ring|Damm|Ufer|Markt|Hof|Berg)[ ]+\\d{1,4}[ ]?[a-z]?(?![\\d${L}]|[,.]\\d)`, 'g')],
  ['ADRESSE', /(?:Postfach\s+\d[\d ]{1,8})/g],
  ['ORT', new RegExp(`(?<![\\d.,-])(?:D-?\\s?)?\\d{5}[ ]+${NAME}(?:\\s(?:am|an der|im|bei|\\()\\s?${NAME}\\)?|\\s?/\\s?${NAME})?`, 'g')],
  ['NAME', new RegExp(`\\b(?:Herrn?|Frau|Fam(?:ilie|\\.)|Dr\\.|Prof\\.)\\s+((?:(?:Dr|Prof)\\.\\s*(?:med\\.\\s*)?)*${NAME}(?:[ ]${WORT}){0,3})`, 'g'), 1, (s) => s.replace(/\s(?:von|van|de|zu|der)$/, '')],
  ['NAME', new RegExp(`(?:Kontoinhaber(?:in)?|Karteninhaber(?:in)?|Rechnungsempfänger|Empfänger(?:in)?|Lieferadresse|Rechnungsadresse|Rechnung an|Versicherte[r]?|Patient(?:in)?|Ansprechpartner(?:in)?|Inhaber(?:in)?|Geschäftsführer(?:in)?|Bediener(?:in)?|Es bediente Sie|Sachbearbeiter(?:in)?)\\s*:?[ \\t]*\\n?[ \\t]*(${NAME}(?:[ ]${WORT}){1,3})`, 'g'), 1],
  ['NAME', new RegExp(`(?:^|\\n)[ \\t]*(?:Hallo|Hi|Hey|Lieber?|Moin|Guten (?:Tag|Morgen|Abend)|Servus)[ ,]+(?!zusammen|alle|Team|Herr|Frau|Kolleg|Kund)(${NAME}(?:[ ]${NAME})?)(?=\\s*[,!\\n])`, 'g'), 1],
  ['NAME', new RegExp(`(?:Mit freundlichen Grüßen|Freundliche Grüße|Viele Grüße|Beste Grüße|Liebe Grüße|Herzliche Grüße|Schöne Grüße|Besten Gruß|Viele Grüsse|MfG|LG|VG|Gruß)[ ,!]*\\n+[ \\t]*(?:i\\. ?[AV]\\.\\s*)?(${NAME}(?:[ ]${WORT}){0,3})(?=[ \\t]*(?:\\n|$))`, 'g'), 1],
];
const TITEL = { IBAN: 'Bankverbindung', BIC: 'Bankverbindung', KARTE: 'Kartennummer', GEHEIM: 'Passwort oder Code', LINK: 'Link mit Zugang', EMAIL: 'E-Mail-Adresse', STEUERNR: 'Steuernummer', VERSICHERUNG: 'Versicherungsnummer', KUNDE: 'Kunden- oder Vertragsnummer', GEBURT: 'Geburtsdatum', TELEFON: 'Telefonnummer', ADRESSE: 'Adresse', ORT: 'Ort', NAME: 'Name' };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), MARKE = /\[([A-Z]+)_(\d+)\]/g;

// Ein Schleier merkt sich, was wofür steht: Derselbe Wert bekommt immer denselben Platzhalter
function schleier({ namen = [], ohne = [], max = 4000, ab = 0 } = {}) { // ab: gemeinsamer Schleier zählt je Start woanders weiter, damit alte Platzhalter nie einen fremden Wert zeigen
  const hin = new Map(), her = new Map(), zahl = {}, eigene = () => (typeof namen === 'function' ? namen() : namen).map((x) => String(x || '').trim()).filter((x) => x.length > 2);
  const marke = (art, wert) => { const k = `${art}|${/^(IBAN|KARTE|TELEFON|STEUERNR)$/.test(art) ? kern(wert).toUpperCase() : wert.toLowerCase().replace(/\s+/g, ' ')}`; let m = hin.get(k); if (!m) { if (hin.size >= max) return `[${art}]`; zahl[art] = (zahl[art] || ab) + 1; m = `[${art}_${zahl[art]}]`; hin.set(k, m); her.set(m, wert); } return m; };
  function zu(text, dazu = []) {
    let t = String(text ?? ''); if (!t) return t; const lass = new Set([...ohne, ...dazu]);
    const satz = (art, re, gr = 0, pruef) => { re.lastIndex = 0; t = t.replace(re, (...a) => { const m = a[0], ganz = gr ? a[gr] : m; if (!ganz || /\[[A-Z]+_\d/.test(ganz)) return m; const w = pruef ? pruef(ganz) : ganz; if (!w || !w.trim()) return m; const kahl = w.trim(), i = gr ? m.lastIndexOf(ganz) : 0; return m.slice(0, i) + ganz.replace(kahl, () => marke(art, kahl)) + m.slice(i + ganz.length); }); };
    for (const [art, re, gr, pruef, i] of REGELN) if (!lass.has(art)) satz(art, i ? new RegExp(re.source, 'gi') : re, gr, pruef);
    if (!lass.has('NAME')) for (const n of eigene().sort((a, b) => b.length - a.length)) { const l = [n, ...(n.includes(' ') ? [n.split(/\s+/).reverse().join(' '), n.split(/\s+/).reverse().join(', ')] : [])]; satz('NAME', new RegExp(`(?<![${L}_\\[])(?:${l.map(esc).join('|')})(?![${L}])`, 'gi')); }
    return t;
  }
  const auf = (text) => String(text ?? '').replace(MARKE, (m) => her.get(m) ?? m);
  // Für die Anzeige auf diesem Rechner: echte Werte, und was von früher unbekannt ist, in Worten. Für die Sprachausgabe: Heikles wird nie vorgelesen
  const zeig = (x) => { if (typeof x === 'string') return x.includes('_') ? x.replace(MARKE, (m, a) => her.get(m) ?? (TITEL[a] ? `(${TITEL[a]}, geschwärzt)` : m)) : x; let j; try { j = JSON.stringify(x); } catch { return x; } if (!j || j.search(MARKE) < 0) return x; return JSON.parse(j.replace(MARKE, (m, a) => { const w = her.get(m) ?? (TITEL[a] ? `(${TITEL[a]}, geschwärzt)` : m); return JSON.stringify(w).slice(1, -1); })); };
  const laut = (t) => zu(auf(t), ['NAME', 'ORT', 'ADRESSE', 'TELEFON', 'EMAIL', 'GEBURT', 'LINK']).replace(MARKE, (m, a) => (TITEL[a] ? `${TITEL[a]}, steht im Text` : m));
  const tief = (f) => { const go = (x, d = 0) => (typeof x === 'string' ? f(x) : d > 12 || !x || typeof x !== 'object' || Buffer.isBuffer(x) ? x : Array.isArray(x) ? x.map((y) => go(y, d + 1)) : Object.fromEntries(Object.entries(x).map(([k, y]) => [k, go(y, d + 1)]))); return go; };
  const arten = () => { const o = {}; for (const m of her.keys()) { const t = TITEL[/\[([A-Z]+)/.exec(m)[1]]; o[t] = (o[t] || 0) + 1; } return Object.entries(o).map(([was, n]) => ({ was, n })); };
  return { zu, auf, zeig, laut, marke, zuTief: tief(zu), aufTief: tief(auf), arten, get n() { return her.size; } };
}
module.exports = { schleier, iban, karte, TITEL };

// ---------- Bilder: Wörter mit ihrem Platz (Ausgabe „tsv“ von tesseract, gleich gebaut vom Mac-Helfer) ----------
function ausTsv(t) { const o = []; for (const z of String(t || '').split('\n').slice(1)) { const s = z.split('\t'); if (s[0] !== '5' || !s[11]?.trim()) continue; o.push({ zeile: `${s[2]}.${s[3]}.${s[4]}`, x: +s[6], y: +s[7], b: +s[8], h: +s[9], t: s[11].trim() }); } return o; }
const zeilenVon = (w) => { const o = []; let alt = null; for (const x of w) { if (x.zeile !== alt) { o.push([]); alt = x.zeile; } o.at(-1).push(x); } return o; };
// Welche Wörter zu schwärzen sind: Der Text der Seite geht durch den Schleier, jeder ersetzte Wert wird auf der Seite wiedergesucht
function flecken(w, sl) {
  const text = zeilenVon(w).map((z) => z.map((x) => x.t).join(' ')).join('\n'), zu = sl.zu(text), da = new Set([...zu.matchAll(MARKE)].map((m) => m[0])); let kette = ''; const ort = []; for (const [i, x] of w.entries()) for (const c of x.t.toLowerCase()) { kette += c; ort.push(i); }
  const weg = new Set(); for (const m of da) { const v = sl.auf(m).toLowerCase().replace(/\s/g, ''); if (v.length < 2) continue; for (let i = kette.indexOf(v); i >= 0; i = kette.indexOf(v, i + 1)) { if (v.length < 6 && ((i && ort[i - 1] === ort[i]) || ort[i + v.length] === ort[i + v.length - 1])) continue; for (let j = i; j < i + v.length; j++) weg.add(ort[j]); } }
  return { text: zu, weg: [...weg].map((i) => w[i]) };
}
// Schwarze Flächen direkt in die Bildpunkte (vier Bytes je Punkt): Unter dem Balken bleibt nichts übrig
function brennen(punkte, breite, hoehe, l) { for (const r of l) { const p = Math.max(2, Math.round(r.h * 0.14)), x0 = Math.max(0, r.x - p), x1 = Math.min(breite, r.x + r.b + p), y0 = Math.max(0, r.y - p), y1 = Math.min(hoehe, r.y + r.h + p); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * breite + x) * 4; punkte[i] = punkte[i + 1] = punkte[i + 2] = 18; punkte[i + 3] = 255; } } return punkte; }
Object.assign(module.exports, { ausTsv, flecken, brennen });
