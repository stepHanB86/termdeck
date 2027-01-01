// TARVI – versteht einfache gesprochene Befehle sofort und ohne Netz. Alles andere beantwortet die Zentrale.
const TeamIntent = (() => {
  const norm = (s) => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
    return p[b.length];
  }
  // Namen auch bei kleinen Hörfehlern finden (kurze Namen müssen genau stimmen)
  function findAgent(word, agents) {
    const w = norm(word); if (!w) return null; agents = agents.filter((a) => !a.desk); // die Zentrale selbst ist kein Ziel für Aufträge
    const exact = agents.find((a) => norm(a.name) === w); if (exact) return exact;
    if (w.length < 4) return null;
    const near = agents.filter((a) => norm(a.name).length >= 4 && dist(norm(a.name), w) <= 1);
    return near.length === 1 ? near[0] : null;
  }
  // Von einem Bereich bis hinauf zur Abteilung. Derselbe Name darf in verschiedenen Abteilungen vorkommen
  const chain = (d, depts) => { const o = []; for (let x = d; x && !o.includes(x); x = depts.find((y) => y.id === x.parent)) o.push(x); return o; };
  // Wer keiner Abteilung angehört, ist für alle da. Fester Kennwert statt „leer“, damit es eine bewusste Zuordnung bleibt
  const ALL = Object.freeze({ id: '*', name: 'Für alle Abteilungen', color: '#a9b8cc', parent: null, folders: [], projects: [], keywords: [] });
  const isAll = (v) => /^\*$/.test(String(v ?? '').trim()) || /^(?:(?:fuer |in |zu )?(?:alle|allen|saemtliche|saemtlichen|jede|keine|keiner)(?: (?:abteilung|abteilungen|bereiche|bereichen))?(?: da| zustaendig)?|ohne(?: feste| eigene)? abteilung|(?:abteilungs)?uebergreifend)$/.test(norm(v));
  const homeBy = (v, depts) => deptBy(v, depts) || (isAll(v) ? ALL : null), findHome = (v, depts) => (isAll(v) ? ALL : findDept(v, depts));
  const twins = (d, depts) => depts.filter((x) => norm(x.name) === norm(d.name));
  const deptLabel = (d, depts) => { if (!d) return ''; const up = depts.find((x) => x.id === d.parent); return up && twins(d, depts).length > 1 ? `${d.name} (${up.name})` : d.name; };
  const deptPath = (d, depts) => chain(d, depts).reverse().map((x) => x.name).join(' › ');
  // Genaue Angabe: ID, eindeutiger Name, „nordwerk › Marketing“ oder „Marketing (nordwerk)“
  function deptBy(v, depts) {
    const s = String(v ?? '').trim(); if (!s) return null; const id = depts.find((d) => d.id === s); if (id) return id;
    const n = norm(s).replace(/^(?:(?:der|die|den|dem) )?(?:(?:unter)?abteilung|bereich) (?=.)/, ''), l = depts.filter((d) => norm(d.name) === n); if (l.length) return l.length === 1 ? l[0] : null;
    const p = /^(.+?)\s*\((.+)\)$/.exec(s), parts = p ? [...p[2].split(/\s*[›>/]\s*/), p[1]] : s.split(/\s*[›>:/]\s*/); if (parts.length < 2) return null;
    const want = parts.map(norm), hit = depts.filter((d) => { const c = chain(d, depts).map((x) => norm(x.name)); return c[0] === want.at(-1) && want.slice(0, -1).every((w) => c.slice(1).includes(w)); }); return hit.length === 1 ? hit[0] : null;
  }
  const deptMiss = (v, depts) => { const l = depts.filter((d) => norm(d.name) === norm(v)); return l.length > 1 ? `„${l[0].name}“ gibt es mehrfach: ${l.map((d) => deptPath(d, depts)).join(', ')}. Welcher Bereich ist gemeint?` : `„${v}“ gibt es nicht.`; };
  // Frei gesprochen: „Marketing in nordwerk“ meint den Bereich dort. Bleibt es mehrdeutig, entscheidet nicht der Zufall
  function findDept(text, depts) {
    const t = norm(text).replace(/ /g, ''), l = depts.filter((d) => { const n = norm(d.name).replace(/ /g, ''); return n && t.includes(n); }); if (l.length < 2) return l[0] || null;
    const deep = l.map((d) => [d, chain(d, depts).slice(1).filter((x) => l.includes(x)).length]), max = Math.max(...deep.map((x) => x[1])), best = deep.filter((x) => x[1] === max).map((x) => x[0]);
    return best.length > 1 && twins(best[0], depts).length > 1 ? null : best[0];
  }
  const YES = /^(ja|jo|jawohl|ja bitte|ja gerne|(ja )?(bitte )?macht? (das|es)( so)?( bitte)?|genau|okay|ok|machen wir|passt|einverstanden|los|bestaetigt|bestaetigen|ausfuehren|abschicken|senden|in ordnung|ja genau|ja passt|ja los)$/;
  const NO = /^(nein|nee|ne|nein danke|abbrechen|verwerfen|lass es|lieber nicht|doch nicht|stopp|stop|halt|vergiss es|nicht)$/;

  // Liegt eine Nachricht zum Senden bereit, genügt jedes klare „Senden“, wie man es eben sagt: „Kannst du abschicken“, „Ja, schick
  // sie ab“, „Nein, kannst du so senden“ (kein anderer Text gewünscht). Jedes Wort muss dazu passen, sonst ist es kein Ja
  const SENDING = new Set('abschicken absenden senden schicken losschicken rausschicken verschicken send sende schick schicke raus los'.split(' ')), SENDFILL = new Set('ja jo jawohl nein nee ne passt klar okay ok gut gerne gern genau super prima alles bitte du kannst darfst sollst kann darf ich wir soll sie die das es den nachricht whatsapp whats app wurzelt text test testnachricht jetzt sofort gleich direkt so einfach ruhig mal doch schon ab raus los und dann an ihn ihr ihm mich selbst selber freigegeben bestaetigt in ordnung geht wie ist hab habe gesagt endlich nun'.split(' '));
  function sendIt(text) {
    const l = norm(text).split(' ').filter(Boolean); if (!l.length || l.length > 14 || !l.some((x) => SENDING.has(x)) || !l.every((x) => SENDING.has(x) || SENDFILL.has(x))) return false;
    const no = l.some((x) => ['nein', 'nee', 'ne'].includes(x)); return !no || l.some((x) => ['kannst', 'darfst', 'kann', 'darf', 'sollst', 'passt', 'einfach', 'ruhig', 'so', 'ja'].includes(x));
  }
  const NODYES = /^(ja )?(klar|gern|gerne|passt so|passt schon|alles klar|sehr gut|perfekt|super|natuerlich|sicher|gut|von mir aus|mach mal|mach)( bitte)?$/;
  // „Ava, zeig mir die Aufgaben“: Die Anrede der Zentrale gehört nicht zum Befehl
  function unname(text, name) {
    const raw = String(text || '').trim(); if (!name) return raw;
    const w = raw.split(/\s+/), k = name.trim().split(/\s+/).length, hey = /^(hey|hallo|hi|ok|okay|du)[,.!]?$/i.test(w[0] || '') ? 1 : 0;
    const head = norm(w.slice(hey, hey + k).join(' ')), me = norm(name); if (!me || w.length <= hey + k) return raw;
    return head === me || (me.length >= 4 && dist(head, me) <= 1) ? w.slice(hey + k).join(' ').replace(/^[\s,.:;!–-]+/, '') : raw;
  }
  function parse(text, { agents = [], depts = [], pending = false, name = '' } = {}) {
    const said = String(text || '').trim(), raw = agents.some((a) => norm(a.name) === norm(said.split(/[\s,.:;!?]+/)[0])) ? said : unname(said, name), n = norm(raw);
    if (!n) return null;
    if (pending) { if (YES.test(n) || NODYES.test(n) || (pending === 'wa' && sendIt(raw))) return { kind: 'yes' }; if (NO.test(n)) return { kind: 'no' }; }
    { const q = /^(?:du heißt|du heisst|ich nenne dich|nenn dich|dein name ist|dein neuer name ist|du bist)(?:\s+(?:jetzt|ab jetzt|ab sofort|künftig|von jetzt an|nun))*\s+([\p{L}-]{2,20})\s*[.!]?$/iu.exec(raw); if (q && (!/^du bist/i.test(raw) || /jetzt|sofort|künftig|nun/i.test(raw))) return { kind: 'name', name: q[1][0].toUpperCase() + q[1].slice(1) }; }
    if (/^(bitte )?((schalte?|stelle?|mache?) )?(jetzt )?((alle( agenten)?|alles|(das )?(ganze )?(termdeck|tarvi)|euch|dich) )?(bitte )?(jetzt )?(auf )?(stumm|stumm ?schalten|stummschaltung( an| ein)?)( bitte)?$|^((schalte?|mache?) )?(den )?ton (aus|ab)( ?schalten)?( bitte)?$/.test(n)) return { kind: 'mute', on: true };
    if (/^(bitte )?((schalte?|stelle?|mache?) )?(jetzt )?(den )?ton (bitte )?(wieder )?(an|ein)( ?schalten)?( bitte)?$|^((schalte?|hebe?) )?(die )?stummschaltung (wieder )?(aus|auf|aufheben|ausschalten)( bitte)?$|^(schalte? )?(alle |alles |(termdeck|tarvi) |dich |euch )?(wieder )?laut( ?schalten)?$|^(ihr|du) (duerft|darfst) wieder (sprechen|reden)$/.test(n)) return { kind: 'mute', on: false };
    { const m = /^(?:bitte )?(?:schalte?|stelle?|mache?)?(?: ?bitte)? ?(\w+) (?:bitte )?(?:jetzt )?(?:auf )?(?:stumm|stummschalten)(?: schalten)?(?: bitte)?$/.exec(n), l = /^(?:bitte )?(?:schalte?|stelle?|mache?)?(?: ?bitte)? ?(\w+) (?:bitte )?(?:(?:jetzt )?wieder )?laut(?: schalten)?(?: bitte)?$|^(\w+) darf wieder (?:sprechen|reden)$/.exec(n), a = (m || l) && findAgent((m || l)[1] || l?.[2], agents); if (a) return { kind: 'mute', on: !!m, key: a.key }; }
    if (/^(sei )?(still|leise|ruhe|stumm)( bitte)?$/.test(n)) return { kind: 'quiet' };
    if (/^(bitte )?(mach(e)? |nimm )?(das |es |den auftrag |die letzte aktion )?(wieder )?(rueckgaengig|zurueck)( machen| nehmen)?( bitte)?$/.test(n)) return { kind: 'undo' };
    { const m = /^(?:bitte )?(?:zeige?|oeffne|mach|geh zu|geh in)(?: mir)?(?: bitte)?(?: mal)?(?: die| das| den| zu den| zur)? ?(?:einstellungen? (?:fuer |der |zu |von )?(?:die |das |den )?)?(freigaben|erlaubnisse|ruhezeiten|stimmen|anschluesse|vorlagen|postfaecher|einfuehrung|designs?)(?: auf| an| ein)?(?: bitte)?$/.exec(n); if (m) return { kind: 'set', to: { erlaubnisse: 'freigaben', designs: 'design' }[m[1]] || m[1] }; } // Fenster von TARVI gehen ohne Sprachmodell auf
    if (/^(zeig(e)?|oeffne|wechsle zu|geh zu)( mir)?( bitte)? (die |den |das )?(kacheln|terminals|terminal ansicht)$/.test(n)) return { kind: 'tiles' };
    if (/^(zeig(e)?|oeffne)( mir)?( bitte)? (die |meine |alle )?(aufgaben|aufgabenliste)$|^(welche|was fuer) aufgaben (stehen an|sind offen|habe ich|gibt es)$/.test(n)) return { kind: 'tasks' };
    if (/^(wer (wartet|braucht mich|fragt)( gerade)?( auf (mich|eine antwort|eine freigabe))?|(welche|was fuer) (freigaben|rueckfragen|fragen) (gibt es|sind offen|warten|stehen an)|(gibt es|habe ich) (offene )?(freigaben|rueckfragen)|(zeig|lies)( mir)?( bitte)?( die)?( offenen)? (freigaben|rueckfragen)( vor)?)$/.test(n)) return { kind: 'needs' };
    const words = raw.split(/[\s,.:;!?]+/).filter(Boolean);
    const agentAt = (i) => (words[i] ? findAgent(words[i], agents) : null);
    let m;
    if ((m = /^(?:zeig(?:e)?|oeffne)(?: mir)?(?: bitte)?(?: das| den)? terminal von (\w+)$/.exec(n))) { const a = findAgent(m[1], agents); if (a) return { kind: 'terminal', key: a.key }; }
    if ((m = /^(?:zeig(?:e)?|oeffne)(?: mir)?(?: bitte)? (\w+)$/.exec(n))) { const a = findAgent(m[1], agents); if (a) return { kind: 'show', key: a.key }; }
    if (/^(?:stoppe?|halte?) /.test(n)) { const a = agentAt(1), rest = norm(words.slice(2).join(' ')); if (a && /^(an|bitte|sofort|bitte an)?$/.test(rest)) return { kind: 'stop', key: a.key }; }
    if (/^(bitte )?(stopp?e? (alles|alle)|alles? (stopp?e?n?|anhalten|abbrechen)|halt(e)? (alles|alle)( bitte)?( an)?|not ?(stopp?|aus))( bitte)?( sofort)?$/.test(n)) return { kind: 'halt' };
    if (/^(bitte )?(alle(s)? )?(weiter ?machen|macht( alle)? weiter|weiter gehts|es geht weiter|alle weiter)$/.test(n)) return { kind: 'goon' };
    if ((m = /^(?:bitte\s+)?(?:leg(?:e)?|stelle?|öffne|erstelle?|füge?)\s+(?:mir\s+)?(?:bitte\s+)?für jedes projekt\s+(?:(?:in|bei|von)\s+(?:der\s+abteilung\s+)?(.{2,40}?)\s+)?(?:einen?|je einen?)\s+(?:neuen?\s+)?(?:agenten|agent|mitarbeiter|kraft)(?:\s+(?:in|bei|von)\s+(.{2,40}?))?(?:\s+(?:an|ein|hinzu|auf))?[.!]?$/iu.exec(raw))) { const w = m[1] || m[2], d = w && findDept(w, depts); if (!w || d) return { kind: 'staff', dept: d?.id || null }; }
    if ((m = /^(?:bitte\s+)?(?:mach(?:e)?\s+)?([\p{L}-]{2,24})\s+(?:(?:soll|ist|arbeitet)\s+)?(?:bitte\s+|jetzt\s+|ab jetzt\s+|ab sofort\s+|künftig\s+)*(?:für alle(?: abteilungen)?|abteilungsübergreifend|übergreifend)\s+(?:da|zuständig|arbeiten)(?:\s+sein)?[.!]?$/iu.exec(raw))) { const w = findAgent(m[1], agents); if (w) return { kind: 'move', key: w.key, dept: ALL.id }; }
    if ((m = /^(?:bitte\s+)?(?:verschiebe?|versetze?|setze?|steck(?:e)?)\s+(.{2,24}?)\s+(?:in|nach|zu|zur|zum)\s+(?:die\s+|der\s+)?(?:abteilung\s+)?(.{2,40}?)[.!]?$/iu.exec(raw))) { const w = findAgent(m[1], agents), d = findHome(m[2], depts); if (w && d) return { kind: 'move', key: w.key, dept: d.id }; }
    // Abteilungen und Kräfte per Zuruf; zusammengesetzte Wünsche („… und …“) übernimmt die Zentrale
    if (!/\s(und|sowie|dann|außerdem)\s/i.test(raw)) {
      const t = raw.replace(/[.!?]+$/, '').replace(/^bitte\s+/i, ''), nice = (s) => cap(s.trim().replace(/^["„“']+|["„“']+$/g, ''));
      if ((m = /^(?:füge?|leg(?:e)?|erstelle?|mach(?:e)?|gründe)\s+(?:mir\s+|uns\s+)?(?:bitte\s+)?(?:einen?\s+|die\s+|den\s+)?(?:neuen?\s+)?(?:(unterabteilung|bereich)|abteilung)\s+(?:namens\s+|mit dem namen\s+)?(.{2,40}?)(?:\s+(?:in|unter|bei)\s+(?:(?:der\s+(?:unter)?abteilung|dem\s+bereich)\s+)?(.{2,40}?))?(?:\s+(?:hinzu|an|auf))?$/iu.exec(t))) { const up = m[3] && findDept(m[3], depts); if (!m[3] || up) { if (!m[1] || up) return { kind: 'dept', name: nice(m[2]), parent: up ? up.id : null }; } }
      const R = '(?:(?:einen|den|eine|die)\\s+)?(?:neuen?\\s+)?(?:agent(?:en|in)?|mitarbeiter(?:in)?|kraft|kollegen|kollegin)\\s*(?:namens\\s+|mit dem namen\\s+)?';
      let who, where;
      if ((m = new RegExp(`^füge?\\s+(?:der\\s+)?(?:abteilung\\s+)(.{2,40}?)\\s+${R}(.{0,24}?)\\s*hinzu$`, 'iu').exec(t))) { where = m[1]; who = m[2]; }
      else if ((m = new RegExp(`^(?:füge?|stelle?)\\s+(?:bitte\\s+)?${R}(.{0,24}?)\\s*(?:zu|zur|in|für|bei)\\s+(?:der\\s+)?(?:abteilung\\s+)?(.{2,40}?)\\s+(?:hinzu|ein)$`, 'iu').exec(t))) { who = m[1]; where = m[2]; }
      const d = where && findHome(where, depts); if (d && (!who || /^[\p{L}-]+$/u.test(who.trim()))) { const a = who && findAgent(who, agents); return a ? { kind: 'move', key: a.key, dept: d.id } : { kind: 'hire', dept: d.id, name: who ? nice(who) : '' }; }
    }
    // „Merk dir für LindenHof: …“ / „Merk dir, dass …“ geht ins Firmenwissen
    if ((m = /^\s*(?:bitte\s+)?(?:merke?\s+dir|merken|wissen)(?:\s+(?:bitte|mal|folgendes))*(?:\s+(?:für|bei|in)\s+(?:die\s+|der\s+|alle\s+)?([\p{L}&-]+(?:\s+[\p{L}&-]+)?))?\s*(?:[,:.]\s*(?:dass\s+)?|\s+dass\s+)([\s\S]{4,})$/iu.exec(raw))) { const d = m[1] && findDept(m[1], depts), all = /^(alle|firma|ganze firma|jeden)$/i.test(m[1] || ''); if (!m[1] || d || all) return { kind: 'learn', dept: d ? d.id : all ? '*' : null, text: cap(m[2].trim()) }; }
    if (/^(zeig(e)?|oeffne)( mir)?( bitte)?( das| unser)? (firmen)?wissen$/.test(n)) return { kind: 'know' };
    if (/^(zeig(e)?|oeffne)( mir)?( bitte)?( die)? (anschluesse|modelle|verbindungen)$/.test(n)) return { kind: 'links' };
    // Wiederkehrendes ist ein Ablauf: Den plant die Zentrale, niemand bekommt es als einmaligen Auftrag
    if (/^(zeig(e)?|oeffne)( mir)?( bitte)?( die| meine)? (ablaeufe|workflows?|regelmaessigen aufgaben)$/.test(n)) return { kind: 'flows' };
    if (/(^| )(taeglich|stuendlich|woechentlich|monatlich|werktags|regelmaessig|jede[nrs]? (tag|morgen|abend|mittag|nacht|werktag|stunde|halbe stunde|viertelstunde|woche|monat|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|alle \w+ (minuten|stunden|tage|wochen)|immer wenn|jedes mal wenn|sobald)( |$)/.test(n)) return null;
    // Austausch: „Mia soll sich bei Nora erkundigen, wie …“, „Mia, frag mal in der Abteilung Video, wie …“
    if ((m = /^\s*([\p{L}-]+)\s+soll\s+(?:sich\s+)?(?:bitte\s+|mal\s+|dazu\s+|darüber\s+)*(?:bei|in)\s+(?:der\s+|dem\s+)?(?:abteilung\s+)?([\p{L}\d& -]{2,40}?)\s+(?:mal\s+)?(?:informieren|erkundigen|nachfragen|schlau\s?machen|fragen)\s*[,:]?\s*([\s\S]{4,})$/iu.exec(raw)) || (m = /^\s*([\p{L}-]+)\s*[,:]?\s+(?:informier(?:e)?\s+dich|erkundige?\s+dich|frag(?:e)?|mach\s+dich\s+schlau)\s+(?:bitte\s+|mal\s+|darüber\s+)*(?:bei|in)\s+(?:der\s+|dem\s+)?(?:abteilung\s+)?([\p{L}\d& -]{2,40}?)(?:\s+nach)?\s*[,:]\s*([\s\S]{4,})$/iu.exec(raw))) { const a = findAgent(m[1], agents), b = findAgent(m[2], agents), d = !b && findDept(m[2], depts); if (a && (b || d) && a !== b) return { kind: 'consult', key: a.key, from: b ? b.name : d.id, text: tidy(m[3]) }; }
    // Rechner: Musik, Videos, Lautstärke
    if (!/\s(und dann|danach|außerdem)\s/i.test(raw)) {
      const t = raw.replace(/[.!?]+$/, '').replace(/^(?:bitte|kannst du(?: mir)?(?: bitte)?|könntest du(?: mir)?(?: bitte)?)\s+/i, '').replace(/\s+(?:bitte|abspielen|ab|öffnen|spielen)$/i, ''), V = '(?:spiel(?:e)?|öffne|starte?|mach(?:e)?|zeig(?:e)?|such(?:e)?)', W = '(spotify|you\\s?tube)', drop = (x) => x.replace(/^(?:mir\s+|mal\s+|bitte\s+|den\s+|das\s+|die\s+|ein(?:en)?\s+)*(?:(?:song|titel|lied|video|musik)\s+)?(?:von\s+(?=\S+$))?/i, '').replace(/^["„“']+|["„“']+$/g, '').replace(/\s+(?:an|ab)$/i, '').trim();
      // Fernseher: „Spiel Markus Lanz auf dem Fernseher“, „Fernseher lauter“
      const TVN = '(?:(?:de[mnr]|meine[mn]?|unsere[mn]?|das)\\s+)?(?:fernseher|fernsehen|tv)', tvAt = new RegExp(`\\s+(?:auf|über|im|am)\\s+${TVN}(?=\\s|$)`, 'iu');
      if (new RegExp(`(?:^|\\s)${TVN}(?=\\s|$)`, 'iu').test(t)) {
        const w = norm(raw).replace(/\b(bitte|mal|mach|mache|schalt|schalte|dreh|stell|auf|am|im|de[mnr]|das|mein|meine[mn]|unsere[mn]|fernseher|fernsehen|tv|video|ton)\b/g, ' ').replace(/\s+/g, ' ').trim();
        const act = { pause: 'pause', pausiere: 'pause', pausieren: 'pause', anhalten: 'pause', 'halte an': 'pause', weiter: 'play', stopp: 'stop', stoppe: 'stop', stop: 'stop', lauter: 'louder', leiser: 'quieter', stumm: 'mute', aus: /\bton\b/.test(norm(raw)) ? 'mute' : 'off', ab: 'off', an: /\bton\b/.test(norm(raw)) ? 'unmute' : 'on', ein: 'on' }[w];
        if (act) return { kind: 'media', do: act, where: 'fernseher' };
        if (tvAt.test(t) && !/\s(und|dann)\s+(spiel|mach|start|zeig)/i.test(t)) { const src = /\s+(?:auf|in|bei|aus|von)\s+(?:der\s+|dem\s+)?(you\s?tube|(?:(?:ard|zdf|arte)[ -]?)?mediathek)(?=\s|$)/iu, r = t.replace(tvAt, ''), s = src.exec(r), v = new RegExp(`^${V}\\s+(.{2,140})$`, 'iu').exec(r.replace(src, '').trim()), f = v && drop(v[1]); if (f && f.length > 1) return { kind: 'play', where: !s ? 'fernseher' : /you/i.test(s[1]) ? 'fernseher youtube' : 'fernseher mediathek', query: f }; }
        if (new RegExp(`^${V}\\s`, 'iu').test(t)) return null; // die Zentrale versteht den Rest
      }
      let q; if ((q = new RegExp(`^${V}\\s+(?:mir\\s+|mal\\s+|bitte\\s+)*(?:auf|in|bei|über)\\s+${W}\\s*[,:]?\\s+(.{2,140})$`, 'iu').exec(t))) q = [q[1], q[2]]; else if ((q = new RegExp(`^${V}\\s+(.{2,140}?)\\s+(?:auf|in|bei|über)\\s+${W}(?:\\s+(?:an|ab))?$`, 'iu').exec(t))) q = [q[2], q[1]];
      if (q && drop(q[1]).length > 1) return { kind: 'play', where: /you/i.test(q[0]) ? 'youtube' : 'spotify', query: drop(q[1]) };
      if (/^(?:spiel(?:e)?)\s/i.test(t) && drop(t.replace(/^spiele?\s+/i, '')).length > 2 && !/\bab\b.*\bdurch\b/i.test(t)) return { kind: 'play', where: 'spotify', query: drop(t.replace(/^spiele?\s+/i, '')) };
      const k = norm(t).replace(/^(mach|mache|dreh|stell) /, ''); const med = /^(musik |die musik |das video |wiedergabe )?(pause|pausieren|pausiere|anhalten|stoppen|aus)$/.test(k) && k !== 'aus' && k !== 'anhalten' && k !== 'stoppen' || /^(pausiere?|stoppe?|halte?) (die )?(musik|wiedergabe|das video)( an)?$/.test(k) ? 'pause' : /^(die )?(musik|wiedergabe|video) (weiter|an|fortsetzen|weiterspielen)$/.test(k) ? 'play' : /^(naechste[rs]?|ueberspringe?) ?(song|titel|lied|den titel|den song|das lied)?$/.test(k) && k !== 'naechster' ? 'next' : /^(vorige[rs]?|vorherige[rs]?) (song|titel|lied)$/.test(k) ? 'previous' : /^((die )?musik )?lauter$/.test(k) ? 'louder' : /^((die )?musik )?leiser$/.test(k) ? 'quieter' : '';
      if (med) return { kind: 'media', do: med };
    }
    // „Sag Mia, …“ / „Mia, bitte …“ wörtlich weitergeben
    if ((m = /^\s*(?:sag(?:e)?|richte|schreib(?:e)?)\s+(?:bitte\s+)?([\p{L}-]+)(?:\s+aus)?\s*[,:]?\s+(?:dass\s+)?([\s\S]{4,})$/iu.exec(raw))) { const a = findAgent(m[1], agents); if (a && !/^(mir|uns)$/i.test(m[1])) return { kind: 'send', key: a.key, text: tidy(m[2]) }; }
    if ((m = /^\s*([\p{L}-]+)\s*[,:]\s+([\s\S]{6,})$/u.exec(raw))) { const a = findAgent(m[1], agents); if (a && !/\?\s*$/.test(m[2])) return { kind: 'send', key: a.key, text: tidy(m[2]) }; }
    // „Leg eine Aufgabe an: …“ ohne Namen und Termin geht sofort. Wer, mit wem und bis wann liest die Zentrale
    if ((m = /^\s*(?:bitte\s+)?(?:leg|lege|erstell|erstelle|mach|mache)\s+(?:(?:mir|bitte|noch|mal)\s+)*(?:eine\s+)?(?:neue\s+)?aufgabe(?:\s+an)?\s*[,:]\s*([\s\S]{3,})$/iu.exec(raw)) && m[1].length < 160 && !agents.some((a) => ` ${norm(m[1])} `.includes(` ${norm(a.name)} `)) && !/\b(bis|am|um|morgen|heute|uhr|woche|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|ich|absprechen|absprache)\b/i.test(m[1])) return { kind: 'task', dept: null, title: cap(m[1].trim()) };
    if ((m = /^\s*(?:neue aufgabe|aufgabe|notiere?|notier dir)(?:\s+(?:für|in|bei)\s+([\p{L}& -]{3,24}?))?\s*[,:]\s*([\s\S]{3,})$/iu.exec(raw))) return { kind: 'task', dept: m[1] ? findDept(m[1], depts)?.id || null : null, title: cap(m[2].trim()) };
    // Programme und Webseiten; was es nicht gibt, geht an die Zentrale
    // WhatsApp vorlesen oder zeigen geht ohne Sprachmodell („Wurzelt“, „Whats App“: so versteht es die Spracherkennung)
    { const w = '(?:whats ?apps?|wh?ats ?ap|wurzelt?|wotsap+|watsap+)(?: ?nachrichten| ?chats?| ?mitteilungen)?';
      if (new RegExp(`^(?:bitte )?(?:oeffne|zeige?|starte)(?: mir)?(?: bitte)?(?: (?:mal|meine?n?|die|den|das))?(?: neuen?)? ${w}(?: an| bitte)?$`).test(n)) return { kind: 'wa-show' };
      if (new RegExp(`^(?:(?:habe ich|gibt es|hab ich|sind)(?: (?:da|noch|irgendwelche))? (?:neue |ungelesene )${w}(?: (?:da|gekommen|bekommen))?(?: (?:und )?(?:wenn ja )?lies? (?:sie )?(?:mir )?(?:bitte )?(?:sie )?vor)?|(?:bitte )?lies(?: mir)?(?: bitte)?(?: (?:mal|meine|die))?(?: (?:neuen?|ungelesenen))? ${w}(?: bitte)? vor|was gibt es neues (?:bei|auf|in) ${w})$`).test(n)) return { kind: 'wa-read' };
      if (/^(?:bitte )?(?:oeffne|zeige?)(?: mir)?(?: (?:das|den))? telefon(?: an)?$/.test(n)) return { kind: 'phone' }; }
    if ((m = /^(?:bitte\s+)?(?:öffne|starte?)\s+(?:mir\s+)?(?:bitte\s+)?([\p{L}\d][\p{L}\d .:/_-]{1,40}?)[!.]?$/iu.exec(raw)) && !/\s(und|in|auf|mit|für|bei|von)\s/i.test(m[1]) && !findAgent(m[1], agents) && !findDept(m[1], depts)) return { kind: 'open', name: m[1].trim() };
    return null;
  }
  // Freigaben und Rückfragen per Sprache. waits: [{ key, name, perm, multi, options: [{ n, label }] }]
  // Nur wenn jedes Wort zu einer Freigabe passt, gilt der Satz als solche. Alles andere geht den normalen Weg.
  const W = (s) => new Set(s.split(' '));
  const ALLOW = W('ja jo jawohl ok okay genau passt einverstanden erlauben erlaube erlaubt erlaubnis freigeben freigabe freigegeben frei genehmigen genehmige genehmigt genehmigung zulassen darf duerfen zustimmen zugestimmt bestaetigen bestaetige bestaetigt ordnung'), DENY = W('nein nee nicht nie ablehnen abgelehnt lehne lehn verbieten verbiete verboten verweigern verweigert kein keine keinen'), EVER = W('immer dauerhaft kuenftig staendig');
  const FILL = W('das es bitte ihm ihr die der den dem mal fuer von gib geben erteile erteilen erteilt machen mach tun ausfuehren weitermachen weiter so sie er ich ab in gerne gern und befehl anfrage zu mit kann soll wird hat meine meinetwegen auch dann also hier'), PICK = W('option antwort nummer moeglichkeit nimm nehme nehmen waehle auswahl variante punkt'), NUM = { 1: 'eins erste ersten erster 1', 2: 'zwei zweite zweiten zweiter 2', 3: 'drei dritte dritten dritter 3', 4: 'vier vierte vierten vierter 4', 5: 'fuenf fuenfte fuenften fuenfter 5' };
  const GO = W('weitermachen weiter fortsetzen fortfahren nochmal noch einmal erneut versuchen versuch probieren probier zustellen anstossen');
  const always = (l) => /immer|switch to auto|nicht (mehr|erneut|noch ?mal)|don.?t ask|do not ask|always|allow all|during this session|for this session/i.test(l), yesLike = (l) => /^(ja|yes|allow|erlauben|proceed|approve)\b/i.test(l), noLike = (l) => /^(nein|no|deny|reject|ablehnen|abbrechen|cancel)\b/i.test(l), freeText = (l) => /^(type something|chat about|other|etwas anderes)/i.test(l);
  function grant(text, waits, agents = waits) {
    const words = String(text || '').split(/[\s,.:;!?„“"]+/).filter(Boolean); if (!words.length || !waits.length || words.length > 14 || /\?\s*$/.test(text)) return null;
    let who = null; const rest = []; for (const w of words) { const n = norm(w), a = ALLOW.has(n) || DENY.has(n) || FILL.has(n) ? null : findAgent(w, agents); if (a && !who) who = a; else rest.push(...n.split(' ').filter(Boolean)); }
    const w = who ? waits.find((x) => x.key === who.key) : waits.length === 1 ? waits[0] : null; if (who && !w) return null;
    const num = Object.keys(NUM).find((k) => rest.some((x) => NUM[k].split(' ').includes(x))), isNum = (x) => num && NUM[num].split(' ').includes(x);
    const yes = rest.some((x) => ALLOW.has(x)), no = rest.some((x) => DENY.has(x)), ever = rest.some((x) => EVER.has(x)), known = rest.length && rest.every((x) => ALLOW.has(x) || DENY.has(x) || EVER.has(x) || FILL.has(x) || PICK.has(x) || isNum(x));
    const names = waits.map((x) => x.name).join(' oder '), multi = { say: `Wen meinst du, ${names}?` };
    // Mehrere Antworten auf einmal: „Montag und Freitag“ oder „eins und drei“
    if (w?.multi && w.dlg && !no) { const all = rest.filter((x) => !FILL.has(x) && !PICK.has(x)), set = (w.options || []).filter((o) => { const l = norm(o.label).split(' '); return l.every((x) => all.includes(x)) || all.some((x) => NUM[o.n]?.split(' ').includes(x)); }), used = new Set(set.flatMap((o) => [...norm(o.label).split(' '), ...(NUM[o.n] || '').split(' ')])); if (set.length && all.every((x) => used.has(x))) return { key: w.key, set: set.map((o) => o.n) }; }
    if (known && (yes || no || (num && (rest.some((x) => PICK.has(x)) || rest.length <= 2)))) {
      if (!w) return multi; if (no && (ever || num)) return { key: w.key, say: 'Das war nicht eindeutig. Sag nur erlauben oder ablehnen.' };
      if (w.multi) return { key: w.key, open: true, say: `Bei ${w.name} sind mehrere Antworten möglich: ${(w.options || []).map((o) => o.label).join(', ')}. Nenne sie einfach, oder klicke sie an.` };
      const o = w.options || [], hit = (f) => o.find((x) => f(x.label));
      if (num) { const x = o.find((y) => y.n === +num); return x ? { key: w.key, n: x.n, label: x.label } : { key: w.key, say: `So viele Antworten gibt es bei ${w.name} nicht.` }; }
      if (no) { const x = hit(noLike); return w.perm ? { key: w.key, n: 'esc', no: true } : x ? { key: w.key, n: x.n, label: x.label, no: true } : pickOne(w); }
      if (ever) { const x = hit(always); return x ? { key: w.key, n: x.n, label: x.label, ever: true } : { key: w.key, say: 'Dauerhaft lässt sich das hier nicht erlauben.' }; }
      const x = hit((l) => yesLike(l) && !always(l)); return x ? { key: w.key, n: x.n, label: x.label } : pickOne(w);
    }
    // Eine angebotene Antwort beim Namen genannt
    if (w && !w.multi && !w.perm && rest.length) { const t = rest.filter((x) => !FILL.has(x) && !PICK.has(x)).join(' '), l = t.length < 3 ? [] : (w.options || []).filter((x) => !freeText(x.label)).filter((x) => { const n = norm(x.label); return n === t || ((n.startsWith(t + ' ') || n.includes(' ' + t)) && t.length >= 4); }); if (l.length === 1) return { key: w.key, n: l[0].n, label: l[0].label }; }
    return null;
  }
  const pickOne = (w) => { const l = (w.options || []).filter((x) => !freeText(x.label)); return { key: w.key, open: !l.length, say: l.length ? `Welche Antwort für ${w.name}: ${l.map((x) => `${x.n}, ${x.label}`).join('; ')}?` : `Bitte im Terminal von ${w.name} antworten.` }; };
  // Endet eine Antwort mit einer Frage an die Leitung? Dann wartet jemand, auch ohne Rückfrage-Fenster
  function question(text) {
    const t = String(text || '').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|`)/g, '').trim(), p = t.split(/\n\s*\n/).at(-1)?.split('\n').filter((x) => x.trim()).map((x) => x.replace(/^\s*(?:[-*>#]+|\d+\.)\s+/, '').trim()) || [], last = p.at(-1) || '';
    if (!/\?["“”)\s]*$/.test(last)) { // Die Frage steht weiter oben, danach kommt noch eine Erklärung
      for (const q of t.split(/\n\s*\n/).slice(-4).reverse()) { const x = q.replace(/^\s*(?:[-*>#]+|\d+\.)\s+/gm, '').replace(/\s+/g, ' ').trim(), s = x.split(/(?<=[.!?:])\s+/).filter((y) => /^(?:(?:und|oder|also),? )?(?:(?:soll|darf|sollen|dürfen) (?:ich|wir)|(?:möchtest|willst|magst) du|(?:ist|wäre) (?:das|es|dir das) (?:für dich |so )?(?:ok|okay|in ordnung|recht)|passt (?:das|dir das)|bist du (?:damit )?einverstanden|gibst du)\b[^“”„]*\?$/i.test(y)).at(-1); if (s) return { text: x.length > 420 ? s : x, ask: s.replace(/^[^:.!?]{0,60}:\s+/, ''), yes: !/^(?:und|oder|also)?,? ?\S+ (?:ich|wir|du)\b.*\s(?:oder|or)\s/i.test(s) }; }
      return null;
    } const all = p.join(' ').replace(/\s+/g, ' '), s = all.split(/(?<=[.!?:])\s+/).at(-1);
    return { text: all.length > 600 ? s.slice(-600) : all, ask: s.slice(-600), yes: /^(soll|sollen|darf|dürfen|möchtest|magst|willst|wollen|kann|können|passt|ist|sind|hast|gibst|nehmen|machen|lassen|starten|bleibt|bleiben|reicht|gefällt|stimmt|geht|wäre|should|shall|may|can|do|does|is|are|want|would)\b/i.test(s) && !/\s(oder|or)\s/i.test(s) };
  }
  // Bittet jemand um eine Antwort (und nicht darum, etwas zu tun)? Dann passt „Habe ich gemacht“ nicht
  const tell = (t) => /\?["“”)\s]*$/.test(String(t || '')) || /(?:^|[.!:]\s+)(?:bitte )?(?:gib|sag|nenn|entscheide|wähle?|schreib|antworte|teil|beschreib|such dir|überleg)\b/i.test(String(t || ''));
  const asksLeave = (t) => /(?:^|[.!:,]\s+)(?:(?:und|oder|also),? )?(?:soll|sollen|darf|dürfen|kann|können) (?:ich|wir)\b/i.test(String(t || ''));
  // Die Auflistung am Ende einer Antwort: Was die Leitung selbst tun muss, mit fertigem Text und Links
  const NEXT = /^\s*(?:#{1,4}\s+)?[*_]*(?:Das machst du (?:jetzt|als Nächstes)|Das ist für dich zu tun|Für dich zu tun)[*_:\s]*$/i;
  function next(text) {
    const l = String(text || '').split('\n'), i = l.findLastIndex((x) => NEXT.test(x)); if (i < 0) return null; const out = []; let code = false; for (const x of l.slice(i + 1)) { if (/^\s*```/.test(x)) code = !code; if (!code && /^(#{1,4}\s|[\s*]*(?:AUFTRAG|(?:RÜCK)?FRAGE) AN )/.test(x)) break; out.push(x); }
    const body = out.join('\n').trim(), step = body.replace(/```[\s\S]*?(```|$)/g, '').split('\n').map((x) => x.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/:?\s*https?:\/\/\S+/g, '').replace(/(\*\*|__|`)/g, '').trim()).find(Boolean); return step ? { text: `${l[i].trim()}\n\n${body}`, step } : null;
  }
  // Worum es bei einer Frage geht: der Teil der Nachricht rund um die Frage, samt Tabelle oder Liste davor oder danach. all: gibt es mehr zu lesen?
  function near(ctx, ask, max = 1100) {
    const src = String(ctx || '').trim(), key = norm(ask).slice(0, 70); if (!src || !key) return null; const B = src.split(/\n\s*\n/).map((x) => x.replace(/\s+$/, '')).filter((x) => x.trim()), list = (x) => /^\s*(?:[-*]|\d+[.)]|\|)/m.test(x), W = new Set(norm(ask).split(' ').filter((w) => w.length > 4)), hits = (x) => norm(x).split(' ').filter((w) => W.has(w)).length;
    let at = B.findLastIndex((x) => norm(x).includes(key)); const exact = at >= 0; if (!exact) { const n = B.map(hits), top = Math.max(...n); at = top >= 2 ? n.lastIndexOf(top) : B.length - 1; }
    // Die Frage selbst steht schon darüber und wird nicht wiederholt
    const own = B[at].split('\n').map((l) => { if (/\?[*_\s]*$/.test(l) && W.size > 1 && hits(l) >= 0.8 * W.size && norm(l).length < norm(ask).length * 1.3) return ''; if (!exact) return l; const s = l.split(/(?<=[.!?:])\s+/), r = s.filter((x) => !norm(x) || !(key.includes(norm(x).slice(0, 70)) || norm(x).includes(key))); return r.length === s.length ? l : r.join(' ').replace(/^\s*(?:[-*>]+|\d+[.)])\s*$/, ''); }).filter((l) => l.replace(/[*_\s]/g, '')).join('\n');
    const out = own ? [own] : []; let n = own.length, i = at + 1, j = at - 1; for (; i < B.length && n + B[i].length <= max && (list(B[i]) || i === at + 1 && /:\s*\**$/.test(own)); i++) { out.push(B[i]); n += B[i].length; }
    for (; j >= 0 && n + B[j].length <= max && (n < 260 || list(B[j]) || list(B[j + 1])) && at - j < 5; j--) { out.unshift(B[j]); n += B[j].length; if (n > 260 && !list(B[j])) { j--; break; } }
    if (!out.length) out.push(B[Math.max(0, at - 1)].slice(0, max)); const text = out.join('\n\n'); return { text: norm(text) === key ? '' : text, all: src.length > text.length + String(ask).length + 60 };
  }
  // Urteil des kleinen Modells über eine alte Frage. Nur ein klares „erledigt“ ohne Widerspruch zählt; Rückgabe: wodurch, sonst ''
  function settled(out) { return judged(out).replace(/^(?:Die )?Leitung hat\b/i, 'Du hast').replace(/\bvon der Leitung\b/gi, 'von dir').replace(/\bdurch die Leitung\b/gi, 'durch dich'); }
  function judged(out) {
    const l = String(out || '').split('\n').map((x) => x.replace(/[*_"„“”]+/g, '').trim()).filter(Boolean), m = /^ERLEDIGT\b[\s:–-]*(.*)/i.exec(l.at(-1) || ''); if (!m || /\b(?:unbeantwortet|weiter offen|bleibt offen|noch offen|nicht beantwortet)\b/i.test(l.join(' '))) return ''; return m[1].trim() || 'Inzwischen überholt';
  }
  // Deine Antwort auf eine Frage: Der Agent bekommt die Frage im Wortlaut mit, angezeigt werden nur Fragesatz und Antwort
  function reply(text) { const m = /^([\s\S]+?)\n\n\(Antwort auf deine Frage: „([\s\S]*)“\)\s*$/.exec(String(text || '')); if (!m) return null; const a = m[1].trim(); return { q: question(m[2])?.ask || m[2], a: a.length < 60 && !/[.!?].*\.$/.test(a) ? a.replace(/\.$/, '') : a }; }
  // Woran arbeitet jemand? Überschrift aus dem letzten Auftrag. Rückfragen nach dem Stand, Befehle und Dank sind keiner (null)
  const NOD = W('ja jo jawohl ok okay genau passt gut super danke prima perfekt einverstanden bitte mach mache das so es weiter weitermachen los gerne gern klar in ordnung ist sehr und dann auch alles meinte ich nein nee stimmt richtig jetzt du kannst machen tun fang an leg');
  const LEAD = /^(?:(?:ja|nein|ok|okay|also|so|gut|super|und|außerdem|dann|jetzt|bitte|noch|mal|ach|hey|hallo|danke|genau)[\s,.!:]+)+/i, POLITE = /^(?:(?:du )?(?:kannst|könntest|sollst|musst|solltest) (?:du )?|(?:ich )?(?:möchte|will|würde gern|hätte gern)(?: ich)?,? dass (?:du )?|(?:soll|darf|kann|möchtest du, dass) ich (?:dafür |dazu |dir )?|(?:\p{L}{2,20}|die leitung) (?:beauftragt dich|möchte)\s*:?\s*|neuer auftrag(?: von [\p{L}]+)?\s*:?\s*|auftrag\s*:\s*)/iu;
  function order(text, re = '', names = []) {
    let t = String(text || '').replace(/```[\s\S]*?(```|$)/g, ' ').replace(/\n\(Antwort auf deine Frage: [\s\S]*$/, '').trim(); const n = norm(t).split(' ').filter(Boolean); if (!n.length) return null;
    if (/^\/\w/.test(t) || /^(Frage der Leitung, gestellt|FRAGE (VON|AN) |Antwort von |Auskunft von |Das Gespräch mit |Rückfrage von |Kurze Frage von )/i.test(t)) return null;
    if (n.length <= 9 && n.every((x) => NOD.has(x))) { if (NO.test(norm(t)) || /^(nein|nee)\b/i.test(t)) return null; const q = question(re); if (!q) return null; t = q.text.split(/(?<=[.!?])\s+/).at(-1).replace(/\?\s*$/, ''); }
    const parts = t.replace(/(\*\*|__|`|^#+\s*|^[-*]\s+)/gm, '').replace(/https?:\/\/\S+/g, (u) => u.split('/')[2] || '').split(/(?<=[.!?:])\s+|\n+/).map((x) => { let y = x.trim(); for (let i = 0; i < 3; i++) y = y.replace(LEAD, '').replace(POLITE, '').trim(); return y; }).filter((x) => norm(x).split(' ').length >= 2);
    const main = parts.filter((x) => !/^(achte |denk daran|beachte |melde dich|sag mir bescheid|pr[üu]fe? (es|das|alles)|teste? (es|das|alles))/i.test(x)); let s = main.find((x) => norm(x).split(' ').length >= 4) || main[0] || parts[0] || t; s = s.replace(/[\s.,:;!?]+$/, ''); if (s.length > 90) s = s.slice(0, 90).replace(/\s+\S*$/, '') + ' …';
    return cap(s);
  }
  // Was sofort laufen darf, weil es nichts nach außen gibt, nichts löscht und kein Geld kostet
  const RISK = '(?:ver[oö]ffentlich|publi[sz]|hochlad|hochgeladen|lad\\w* \\S+(?: \\S+){0,4} hoch|upload|hochstell|online|live|versend|verschick|abschick|absend|schick|send|mail|post|kommentier|antworte auf|l[oö]sch|entfern|wegwerf|vernicht|[uü]berschreib|zur[uü]cksetz|format|bezahl|kauf|bestell|buch|[uü]berweis|k[uü]ndig|deploy|push|ausroll|einspiel|freigeb|freigabe|gib [^.;:!?]{1,40} frei|passwor|zugangsdat|installier|deinstallier|neu ?start)';
  function risky(text) {
    const t = String(text || '').toLowerCase().replace(new RegExp(`\\b(?:nichts|nie|niemals|nicht(?! nur)|ohne|kein\\w*)\\b[^.,;:!?]{0,40}?${RISK}\\w*(?: oder ${RISK}\\w*)*`, 'g'), ' ').replace(new RegExp(`${RISK}\\w*\\s+(?:sollst du |bitte )?(?:nichts|nicht(?! nur))\\b`, 'g'), ' '); return new RegExp(`(?<![a-zäöüß])(?:ver|ab|auf|aus|ein|be|ge|zu|an)?${RISK}`).test(t);
  }
  const EASY = W('theme setting setting-show show rename move task task-set learn sleep stop assign done consult dialog heard send handover folders');
  function harmless(s, said, agents = []) {
    if (!s || !EASY.has(s.op) || s.guest) return false; if ([s.text, s.goal, s.title].some((x) => x && risky(x))) return false;
    if (/^task(-set)?$/.test(s.op) && s.start && (risky(said) || risky(s.note) || findAgent(s.to || '', agents)?.human)) return false; // liegt nicht nur bereit, sondern startet von selbst
    if (['send', 'handover', 'consult', 'dialog', 'assign'].includes(s.op)) { if (risky(said)) return false; const who = [s.to, s.from, s.with].filter(Boolean).map((x) => findAgent(x, agents)); if (who.some((a) => a?.human) || (s.op !== 'consult' && who.some((a) => !a))) return false; }
    return true;
  }
  // Passt der Schritt zu dem, was gesagt wurde? Genannt sein muss die Person oder ein Teil des Inhalts. Sonst könnte er aus einem fremden Text stammen
  function tied(s, said, agents = []) {
    if (/^setting/.test(s.op)) return true; // nur Lautstärke, Ruhezeit oder ein Fenster öffnen: jederzeit umkehrbar
    if (s.op === 'folders') return /ordner|ordnung|projekt|struktur|aufr[aä]um|^\s*(ja|gern|mach|bitte)\b/i.test(said); // legt nur leere Ordner an, Vorhandenes bleibt
    const words = (t) => norm(t).split(' ').filter((w) => w.length > 3), have = norm(said).split(' ').filter(Boolean), near = (a, b) => a === b || (Math.min(a.length, b.length) > 4 && a.slice(0, 5) === b.slice(0, 5));
    const names = [s.to, s.from, s.with, s.name, s.dept].filter((x) => typeof x === 'string' && x); if (names.some((n) => { const w = norm(n).split(' '); return w.some((x) => x.length > 1 && have.includes(x)) || (sound(n).length > 1 && have.some((h) => h.length > 2 && sound(h) === sound(n))); })) return true;
    const own = words([s.text, s.title, s.goal, s.q].filter((x) => typeof x === 'string').join(' ')); if (!own.length) return true; const hit = own.filter((w) => have.some((h) => near(w, h))).length; return hit >= Math.min(3, Math.ceil(own.length / 4));
  }
  // Hörfehler: Gelerntes ersetzen und Namen finden, die gleich klingen (Kölner Phonetik)
  function sound(w) {
    const s = norm(w).replace(/ae/g, 'e').replace(/oe/g, 'o').replace(/ue/g, 'u').replace(/ph/g, 'f').replace(/[^a-z]/g, ''); let o = '';
    for (let i = 0; i < s.length; i++) { const c = s[i], p = s[i - 1] || '', q = s[i + 1] || ''; o += /[aeiouyj]/.test(c) ? '0' : c === 'h' ? '' : c === 'b' || c === 'p' ? '1' : c === 'd' || c === 't' ? (/[csz]/.test(q) ? '8' : '2') : /[fvw]/.test(c) ? '3' : /[gkq]/.test(c) ? '4' : c === 'x' ? '48' : c === 'l' ? '5' : /[mn]/.test(c) ? '6' : c === 'r' ? '7' : c === 'c' ? (/[ahkloqrux]/.test(q) && !/[sz]/.test(p) ? '4' : '8') : '8'; }
    return o.replace(/(.)\1+/g, '$1').replace(/(?!^)0/g, '');
  }
  const CUE = W('frag frage fragt sag sage sagt an mit von fuer bei kannst dass soll und zu bitte mal hat ist zeig oeffne gib ruf wecke stoppe projekt');
  const PLAIN = W('voller folge folgen volle voll meine mein meiner linder linde marken markt marke wand wende wander mir mal timer team thema themen teile hugel berta emmer immer felsen');
  function mend(text, names = [], heard = {}) {
    let t = String(text || ''); for (const [w, r] of Object.entries(heard)) if (w) t = t.replace(new RegExp(`(?<![\\p{L}\\d])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\d])`, 'giu'), r);
    const list = [...new Set(names)].filter((x) => x && norm(x).length >= 4).map((x) => ({ x, n: norm(x).replace(/ /g, ''), s: sound(x) })), known = new Set(list.map((x) => x.n)); if (!list.length) return t;
    const tok = t.split(/([^\p{L}\d-]+)/u); // Wörter an geraden Stellen
    for (let i = 0; i < tok.length; i += 2) {
      for (const k of [2, 1]) { const last = i + (k - 1) * 2; if (last >= tok.length || !tok[last] || !tok[i] || (k === 2 && !/^[\s-]+$/.test(tok[i + 1]))) continue;
        const w = k === 2 ? tok[i] + tok[last] : tok[i], n = norm(w).replace(/ /g, ''); if (n.length < 4 || known.has(n) || (k === 1 && PLAIN.has(n)) || (k === 2 && (known.has(norm(tok[i])) || known.has(norm(tok[last]))))) continue;
        const cue = i === 0 || CUE.has(norm(tok[i - 2] || '')), s = sound(w), near = (y) => y.s === s || (y.n.length >= 8 && y.s.length === s.length && y.s.length >= 4 && dist(y.s, s) === 1 && dist(y.n, n) <= 2 && /^\p{Lu}/u.test(w)), hit = list.filter((y) => near(y) && Math.abs(y.n.length - n.length) <= 2 && dist(y.n, n) <= (y.n.length >= 8 ? 4 : 2) && (y.n.length >= 8 && y.s.length >= 4 ? true : cue && k === 1 && y.s.length >= 3 && y.n.length >= 5 && /^\p{Lu}/u.test(w)));
        if (hit.length === 1) { tok[i] = hit[0].x; if (k === 2) tok.splice(i + 1, 2); break; } }
    }
    return tok.join('');
  }
  // Braucht jemand noch etwas, ohne es als Frage zu schreiben? hint: lohnt genaueres Hinsehen; plea: der Satz, der es eindeutig sagt
  const HINT = /\b(brauche?|bräuchte|fehl(?:t|en)|wart(?:e|et)|entscheid|bestätig|sobald du|von dir|bitte (?:gib|sag|schick|prüf|melde|öffne|starte|schau|trag|lade|leg)|nicht weiter|blockier|gescheitert|nicht möglich|kein(?:en)? zugriff|keine berechtigung|anmeld|\?)/i;
  const PLEA = /\b(sobald du|(?:ich )?warte (?:noch )?auf (?:dich|deine?n?)\b|brauche ich (?:noch )?(?:von dir|deine?n?)|(?:mir )?fehlt (?:mir )?(?:noch )?(?:von dir|deine?)|(?:komme|kann) (?:hier |so |ohne [^.]{2,40} )?(?:nicht weiter|ich nicht weitermachen)|sag mir (?:bitte |bescheid|kurz)|gib mir bitte|schick mir bitte|bitte (?:entscheide|bestätige|melde dich (?:dort |bei|im)|gib [^.]{2,40} frei))/i;
  const ending = (t) => String(t || '').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/(\*\*|__|`)/g, '').trim().slice(-900);
  const hint = (t) => HINT.test(ending(t));
  function plea(t) { const l = ending(t).replace(/^\s*[-*>#]+\s+/gm, '').split(/(?<=[.!?])\s+|\n+/).filter((x) => x.trim()); const s = l.slice(-5).reverse().find((x) => PLEA.test(x)); return s ? s.trim() : null; }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const tidy = (s) => cap(s.trim());
  // Ist der Satz vollständig genug, um ihn vorzulesen? Liefert fertige Sätze und den Rest.
  function sentences(t) {
    const out = []; let rest = t, m;
    while ((m = /^([\s\S]{18,}?(?<!\b(?:z|B|bzw|ca|Dr|Nr|u|a|d|h|\d))[.!?:])(?=\s)\s+/.exec(rest))) { out.push(m[1].trim()); rest = rest.slice(m[0].length); }
    return { out, rest };
  }
  // „Volker soll weitermachen“, „Noch einmal versuchen“: gilt nur für jemanden, der feststeckt
  function goOn(text, waits, agents = waits) {
    const l = waits.filter((x) => x.trouble && x.options.length); if (!l.length || /\?\s*$/.test(text)) return null; const w = String(text || '').split(/[\s,.:;!„“"]+/).filter(Boolean); if (!w.length || w.length > 9) return null;
    let who = null; const rest = []; for (const x of w) { const n = norm(x), a = FILL.has(n) || GO.has(n) ? null : findAgent(x, agents); if (a && !who) who = a; else rest.push(n); } if (!rest.some((x) => GO.has(x)) || !rest.every((x) => GO.has(x) || FILL.has(x) || ALLOW.has(x) || NUM[1].includes(x))) return null;
    if (who) { const x = l.find((y) => y.key === who.key); return x ? { key: x.key, n: 1, label: x.options[0].label } : null; } return l.length === 1 ? { key: l[0].key, n: 1, label: l[0].options[0].label } : { say: `Wen meinst du, ${l.map((x) => x.name).join(' oder ')}?` };
  }
  // „Wähl bitte …, dann arbeite ich weiter“: Diese Bitte ist überholt, sobald danach ein neuer Auftrag kommt
  const moot = (t) => /(^|\s)(dann|danach|damit ich|sobald du)\s.*\sweiter|\sweiter(\s|,).*\s(sobald|wenn) du\s/i.test(String(t || ''));
  return { tell, asksLeave, near, next, moot, goOn, hint, plea, order, risky, harmless, tied, mend, sound, grant, sendIt, question, settled, reply, always, yesLike, noLike, freeText, unname, parse, findAgent, findDept, deptBy, ALL, isAll, homeBy, deptMiss, deptLabel, deptPath, chain, norm, sentences };
})();
if (typeof module !== 'undefined') module.exports = TeamIntent;
