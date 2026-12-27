// termdeck – Arbeitet eine Kraft gerade im Auftrag der Leitung? Nur dann darf sie einen Auftrag an andere weitergeben.
// Nachrichten aus dem eigenen Team ändern daran nichts. Wer das ist, zeigt allein die von Claude Code geprüfte Prozessnummer, nie ein Name im Text.
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const peer = (o, t) => ({ t, pid: o?.verifiedLocal === true && Number.isInteger(o.verifiedPeerPid) && o.verifiedPeerPid > 1 ? o.verifiedPeerPid : 0 });
// tail: Verlauf der Kraft, auto: Anfang eines Auftrags, der nicht von der Leitung kam, lead: Rückkehr aus einem eigenen Gespräch, team(pid): gehört dieser Prozess zum Team und liest nichts von außen
function leads({ tail, auto, lead, team }) {
  if (!tail?.prompt) return false; if (auto && flat(tail.prompt).startsWith(auto) && !lead) return false;
  const l = (tail.peers || []).filter((x) => x.t > (tail.promptAt || 0)); return (tail.peerAt || 0) <= (tail.promptAt || 0) || (l.length > 0 && l.every((x) => x.pid && team(x.pid)));
}
module.exports = { leads, peer };
