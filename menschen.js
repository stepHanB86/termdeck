// TARVI – Antwortseite für echte Menschen im Team: Jede Person hat einen eigenen geheimen Link, sieht dort nur ihre Aufträge
// und trägt Ergebnis, Rückfrage oder Dateien ein. Läuft im eigenen Netz und nur, wenn sie eingeschaltet ist.
const http = require('http'), fs = require('fs'), path = require('./pfad.js'), os = require('os'), crypto = require('crypto');
const MAX_TEXT = 20000, MAX_FILE = 25e6, MAX_DIR = 500e6;

const lanIp = () => { for (const [n, l] of Object.entries(os.networkInterfaces())) if (!/^(lo|docker|br-|veth|virbr|wg|tun)/.test(n)) { const x = l.find((y) => y.family === 'IPv4' && !y.internal); if (x) return x.address; } return '127.0.0.1'; };

module.exports = function menschen({ dir, host = '0.0.0.0', find, data, answer }) {
  let srv = null, at = 0, err = '';
  const bad = new Map(); // Adresse -> { n, t }: bremst das Durchprobieren von Links
  const head = (nonce) => ({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'content-security-policy': `default-src 'none'; connect-src 'self'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'` });
  const body = (q, max) => new Promise((ok, no) => { const l = []; let n = 0; q.on('data', (d) => { n += d.length; if (n > max) { no(new Error('zu groß')); q.destroy(); } else l.push(d); }); q.on('end', () => ok(Buffer.concat(l))); q.on('error', no); });
  async function handle(q, r) {
    const nonce = crypto.randomBytes(12).toString('base64'), send = (c, o) => { r.writeHead(c, { ...head(nonce), 'content-type': 'application/json; charset=utf-8' }); r.end(JSON.stringify(o)); };
    const u = new URL(q.url, 'http://x'), m = /^\/a\/([\w-]{43})(?:\/(daten|antwort|datei))?$/.exec(u.pathname), ip = q.socket.remoteAddress, b = bad.get(ip);
    if (b && Date.now() - b.t < 60000 && b.n > 20) return send(429, { error: 'Zu viele Versuche. Bitte eine Minute warten.' });
    const p = m && find(m[1]); if (!p) { if (bad.size > 500) bad.clear(); bad.set(ip, { n: b && Date.now() - b.t < 60000 ? b.n + 1 : 1, t: Date.now() }); return send(404, { error: 'Dieser Link gilt nicht mehr. Bitte einen neuen anfordern.' }); }
    if (q.method === 'GET' && !m[2]) { r.writeHead(200, { ...head(nonce), 'content-type': 'text/html; charset=utf-8' }); return r.end(PAGE.replaceAll('%N%', nonce)); }
    if (q.method === 'GET' && m[2] === 'daten') return send(200, data(p));
    // Verändern nur mit POST und nur von der eigenen Seite aus: Vorschau-Programme in Mailern lösen so nie etwas aus
    if (q.method !== 'POST' || q.headers['x-termdeck'] !== '1') return send(405, { error: 'So geht das nicht.' });
    if (m[2] === 'datei') {
      const box = path.join(dir, p.id); fs.mkdirSync(box, { recursive: true, mode: 0o700 });
      const used = fs.readdirSync(box).reduce((n, f) => n + fs.statSync(path.join(box, f)).size, 0); if (used > MAX_DIR) return send(507, { error: 'Die Ablage ist voll.' });
      const name = path.basename(u.searchParams.get('name') || 'datei').normalize('NFC').replace(/[^\p{L}\p{N}._ -]/gu, '_').replace(/^\.+/, '').slice(-90) || 'datei', id = `${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}-${name}`;
      let d; try { d = await body(q, MAX_FILE); } catch { return send(413, { error: 'Die Datei ist größer als 25 MB.' }); } fs.writeFileSync(path.join(box, id), d, { mode: 0o600 }); return send(200, { ok: true, id, name });
    }
    if (m[2] === 'antwort') {
      let o; try { o = JSON.parse((await body(q, 200000)).toString('utf8')); } catch { return send(400, { error: 'Das kam nicht vollständig an.' }); }
      const files = (Array.isArray(o.files) ? o.files : []).slice(0, 12).map((f) => path.join(dir, p.id, path.basename(String(f)))).filter((f) => fs.existsSync(f));
      const x = answer(p, { id: o.id ? String(o.id) : null, text: String(o.text || '').slice(0, MAX_TEXT), kind: ['fertig', 'frage', 'nein'].includes(o.kind) ? o.kind : 'fertig', files, via: 'seite' }); return send(x.error ? 400 : 200, x);
    }
    return send(404, { error: 'Gibt es nicht.' });
  }
  const stop = () => new Promise((r) => { if (!srv) return r(); const s = srv; srv = null; at = 0; s.closeAllConnections?.(); s.close(() => r()); });
  async function start(port) { await stop(); err = ''; const s = http.createServer((q, r) => { handle(q, r).catch(() => { try { r.writeHead(500); r.end(); } catch {} }); }); s.requestTimeout = 120000; await new Promise((r) => { s.once('error', (e) => { err = e.code === 'EADDRINUSE' ? `Anschluss ${port} ist schon belegt.` : String(e.message); r(); }); s.listen(port, host, () => { srv = s; at = s.address().port; r(); }); }); return err ? { error: err } : { ok: true, port: at }; }
  return { start, stop, status: () => ({ on: !!srv, port: at, error: err, local: srv ? `http://${host === '127.0.0.1' ? host : lanIp()}:${at}` : '' }), token: () => crypto.randomBytes(32).toString('base64url') };
};

const PAGE = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="color-scheme" content="light dark"><title>Meine Aufträge</title><style nonce="%N%">
:root{--bg:#f5f5f3;--card:#fff;--ink:#1a1c20;--mut:#62666f;--line:#dcdcd7;--acc:#24544c;--on:#fff}@media(prefers-color-scheme:dark){:root{--bg:#121316;--card:#1a1c20;--ink:#eceae5;--mut:#9a9da6;--line:#2d3036;--acc:#9fd0c4;--on:#10201d}}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,sans-serif;padding:max(24px,env(safe-area-inset-top)) 18px 64px}main{max-width:680px;margin:0 auto}h1{font-size:26px;font-weight:600;letter-spacing:-.015em;margin:0 0 4px}.sub{color:var(--mut);margin:0 0 26px}
article{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;margin:0 0 16px}article.old{padding:14px 20px}.meta{color:var(--mut);font-size:14px;margin:0 0 8px}.txt{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}details{margin:12px 0 0}summary{cursor:pointer;color:var(--mut);min-height:32px}
.th{border-left:2px solid var(--line);padding:2px 0 2px 14px;margin:14px 0 0}.th b{font-size:14px}label{display:block;font-weight:600;margin:20px 0 6px}textarea{width:100%;min-height:120px;font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:12px;resize:vertical}textarea:focus-visible,button:focus-visible,.f:focus-within{outline:2px solid var(--acc);outline-offset:2px}
.row{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}button,.f{font:inherit;font-weight:600;min-height:46px;padding:0 18px;border-radius:8px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer;display:inline-flex;align-items:center}button.go{background:var(--acc);border-color:var(--acc);color:var(--on)}button:disabled{opacity:.5}.f input{position:absolute;opacity:0;width:1px;height:1px}
ul{margin:10px 0 0;padding-left:20px;color:var(--mut)}#msg{position:fixed;left:18px;right:18px;bottom:max(18px,env(safe-area-inset-bottom));max-width:680px;margin:0 auto;background:var(--ink);color:var(--bg);border-radius:10px;padding:14px 18px}h2{font-size:16px;margin:34px 0 12px}
</style></head><body><main><h1 id="h">Meine Aufträge</h1><p class="sub" id="s">Lädt …</p><div id="l"></div><h2 id="ho" hidden>Schon beantwortet</h2><div id="o"></div></main><div id="msg" role="status" hidden></div><script nonce="%N%">
const base=location.pathname,$=i=>document.getElementById(i),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e},when=t=>new Date(t).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
let mt;const msg=t=>{$('msg').textContent=t;$('msg').hidden=false;clearTimeout(mt);mt=setTimeout(()=>$('msg').hidden=true,6000)};
const api=async(p,o={})=>{let r;try{r=await fetch(base+p,{...o,headers:{'x-termdeck':'1',...(o.headers||{})}})}catch{throw Error('Gerade nicht erreichbar. Dein Text bleibt hier gespeichert, versuch es später noch einmal.')}const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Das hat nicht geklappt.');return j};
const keep=(k,v)=>{try{if(v===undefined)return localStorage.getItem('td:'+base.slice(-8)+k)||'';v?localStorage.setItem('td:'+base.slice(-8)+k,v):localStorage.removeItem('td:'+base.slice(-8)+k)}catch{return ''}};
const have=new Map();
function form(id){const w=el('div'),files=[],l=el('label',null,id?'Deine Antwort':'Was möchtest du melden?'),t=el('textarea');t.id='t'+(id||'neu');l.htmlFor=t.id;t.value=keep(t.id);t.oninput=()=>keep(t.id,t.value);const ul=el('ul');ul.hidden=true;
const r=el('div','row'),f=el('label','f','Datei anhängen'),i=el('input');f.style.margin=0;i.type='file';i.multiple=true;f.append(i);i.onchange=async()=>{for(const x of i.files){if(x.size>25e6){msg(x.name+' ist größer als 25 MB.');continue}try{const j=await api('/datei?name='+encodeURIComponent(x.name),{method:'POST',body:x});files.push(j.id);ul.hidden=false;ul.append(el('li',null,j.name))}catch(e){msg(e.message)}}i.value=''};
const send=async(kind,b)=>{if(!t.value.trim()&&!(kind==='fertig'&&files.length)){t.focus();return msg(kind==='frage'?'Bitte schreib deine Frage ins Feld.':kind==='nein'?'Bitte schreib kurz, warum es nicht geht.':'Bitte schreib kurz dein Ergebnis.')}for(const x of r.querySelectorAll('button'))x.disabled=true;try{await api('/antwort',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id,text:t.value,kind,files})});keep(t.id,'');t.value='';files.length=0;ul.replaceChildren();ul.hidden=true;msg(kind==='frage'?'Deine Frage ist angekommen.':'Danke, ist angekommen.');await load()}catch(e){msg(e.message)}for(const x of r.querySelectorAll('button'))x.disabled=false};
const b=(t,k,c)=>{const x=el('button',c,t);x.type='button';x.onclick=()=>send(k);r.append(x)};b(id?'Ergebnis senden':'Senden','fertig','go');if(id){b('Rückfrage stellen','frage');b('Kann ich nicht übernehmen','nein')}r.append(f);w.append(l,t,ul,r);return w}
function card(x){const a=el('article');a.append(el('p','meta',(x.from?'Von '+x.from+', ':'')+when(x.at)),el('p','txt',x.text));if(x.material){const d=el('details');d.append(el('summary',null,'Unterlagen dazu ansehen'),el('p','txt',x.material));a.append(d)}const th=el('div');a.append(th);a._th=th;a.append(form(x.id));return a}
async function load(){try{const d=await api('/daten');$('h').textContent='Hallo '+d.name;$('s').textContent=d.items.length?(d.items.length===1?'Ein Auftrag wartet auf dich.':d.items.length+' Aufträge warten auf dich.'):'Gerade liegt nichts für dich an.';const ids=new Set(d.items.map(x=>x.id));for(const[k,c]of have)if(k!=='neu'&&!ids.has(k)){c.remove();have.delete(k)}
for(const x of d.items){let c=have.get(x.id);if(!c){c=card(x);have.set(x.id,c);$('l').insertBefore(c,have.get('neu')||null)}const n=x.thread.length;if(c._n!==n){c._n=n;c._th.replaceChildren(...x.thread.map(y=>{const q=el('div','th');q.append(el('b',null,y.me?'Du':'Antwort'),el('p','txt',y.text));return q}))}}
if(!have.has('neu')){const a=el('article');const q=el('details');q.append(el('summary',null,'Etwas ohne Auftrag melden'),form(null));a.append(q);have.set('neu',a);$('l').append(a)}
$('ho').hidden=!d.done.length;$('o').replaceChildren(...d.done.map(x=>{const a=el('article','old');a.append(el('p','meta',when(x.at)+(x.no?', abgelehnt':'')),el('p','txt',x.text));const q=el('details');q.append(el('summary',null,'Deine Antwort'),el('p','txt',x.answer));a.append(q);return a}))}catch(e){$('s').textContent=e.message}}
load();setInterval(()=>{if(!document.hidden)load()},15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
</script></body></html>`;
