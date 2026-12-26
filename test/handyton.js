// Ton und Mikrofon am Handy, mit nachgestellten iPhone-Fehlern: Jeder muss sich ohne Neustart der App von selbst oder beim nächsten Antippen erledigen
const assert = require('assert'), RW = require('./raum-web.js'), { sleep, ok } = RW;
const STELL = `if(!window._m){window._m={gum:navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices),AC:AudioContext,calls:[],plan:[],modes:[]};
const stumm=()=>{const c=new _m.AC();return c.createMediaStreamDestination().stream};
navigator.mediaDevices.getUserMedia=(c)=>{_m.calls.push(c.audio.echoCancellation);const p=_m.plan.shift();return p==='stumm'?Promise.resolve(stumm()):p==='haengt'?new Promise(()=>{}):p==='belegt'?Promise.reject(Object.assign(new Error('x'),{name:'NotReadableError'})):p==='nein'?Promise.reject(Object.assign(new Error('x'),{name:'NotAllowedError'})):_m.gum(c)};
const h=Stimme.hooks.mode;Stimme.hooks.mode=(m)=>{_m.modes.push(m);h(m)}}`;
const hoer = (plan, o = '{}') => `_m.plan=${JSON.stringify(plan)};_m.calls=[];_m.modes=[];const t=performance.now(),L=Stimme.listen(${o});if(!L)return 'belegt';const r=await L.result;return {ms:Math.round(performance.now()-t),err:r.error?.message,still:r.error?.still,heard:r.heard,n:r.n,calls:_m.calls,modes:_m.modes}`;
module.exports = async () => {
  const W = await RW.welt(), url = W.base.replace('127.0.0.1', 'localhost'); let g;
  try {
    g = await RW.browser(`${url}/handy/`, { w: 390, h: 844, touch: true }); await g.until(`typeof Stimme!=='undefined'&&window._handy`); await g.ev(STELL);
    const hin = (x) => (!x.err && x.n > 2 && x.modes.includes('listen') ? x : assert.fail(JSON.stringify(x))), kurz = '{max:2500}';
    let r = hin(await g.ev(hoer([], kurz))); assert.equal(r.calls.length, 1); assert.deepEqual(r.modes.filter((m) => m !== 'off'), ['start', 'listen']); ok('Mikrofon hört beim ersten Antippen');
    r = hin(await g.ev(hoer(['stumm'], kurz))); assert.equal(r.calls.length, 2); assert.equal(r.modes.filter((m) => m === 'listen').length, 1); assert.ok(r.ms < 6500, r.ms); ok('Stummes Mikrofon: öffnet sich von selbst neu, „Ich höre dir zu“ erst, wenn wirklich Ton kommt');
    r = hin(await g.ev(hoer(['stumm', 'stumm'], kurz))); assert.deepEqual(r.calls, [true, true, false]); ok('Hilft das nicht, geht es ohne Klangfilter weiter');
    r = hin(await g.ev(hoer(['haengt'], kurz))); assert.equal(r.calls.length, 2); ok('Antwortet das Mikrofon gar nicht, wird nach kurzer Zeit neu geöffnet');
    r = await g.ev(hoer(['stumm', 'stumm', 'stumm'], kurz)); assert.ok(r.still && r.ms < 9000, JSON.stringify(r)); assert.match(r.err, /Tippe noch einmal/); assert.doesNotMatch(r.err, /schließ/); hin(await g.ev(hoer([], kurz))); ok('Bleibt es stumm, hilft das nächste Antippen; die App muss nicht geschlossen werden');
    r = await g.ev(hoer(['nein'])); assert.match(r.err, /gesperrt/); assert.equal(r.calls.length, 1); ok('Ist das Mikrofon gesperrt, steht sofort da, wo man es erlaubt');
    // Ton: Der Tonweg bleibt nach einer Unterbrechung hängen und lässt sich nicht wecken
    const wav = `const w=(()=>{const n=24000,b=new Uint8Array(44+n*2),v=new DataView(b.buffer),s=(o,t)=>[...t].forEach((c,i)=>{b[o+i]=c.charCodeAt(0)});s(0,'RIFF');v.setUint32(4,36+n*2,true);s(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,24000,true);v.setUint32(28,48000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,n*2,true);for(let i=0;i<n;i++)v.setInt16(44+i*2,8000*Math.sin(i/12),true);return b})();`;
    const sag = (vor = '') => `${wav}_m.modes=[];let zu=0;const hb=Stimme.hooks.blocked;Stimme.hooks.blocked=()=>{zu++};${vor}let laut=0;const i=setInterval(()=>{laut=Math.max(laut,Stimme.loud())},40);Stimme.say(Promise.resolve(w));await new Promise(ok=>Stimme.afterwards(ok));clearInterval(i);Stimme.hooks.blocked=hb;return {laut,zu,modes:_m.modes}`;
    r = await g.ev(sag('Stimme.unlock();')); assert.ok(r.laut > 0.03 && !r.zu, JSON.stringify(r)); ok('Antwort ist zu hören');
    await g.ev(`window._S=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'state');window._alt=new WeakSet();const R=AudioContext.prototype.resume;window._tot=(an)=>{window._an=an};const N=AudioContext;window._neu=0;window.AudioContext=N;Object.defineProperty(BaseAudioContext.prototype,'state',{configurable:true,get(){if(!this._b){this._b=1;if(window._an)this._tot=0}return this._tot?'interrupted':_S.get.call(this)}});AudioContext.prototype.resume=function(){return this._tot?new Promise(()=>{}):R.call(this)};const G=AudioContext.prototype.createAnalyser;AudioContext.prototype.createAnalyser=function(){window._out=this;_neu++;return G.call(this)}`);
    await g.ev(`document.dispatchEvent(new Event('visibilitychange'));return 1`); await g.ev(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));Stimme.unlock();return 1`); assert.equal(await g.ev(`return _neu`), 1); r = await g.ev(sag()); assert.ok(r.laut > 0.03 && !r.zu, JSON.stringify(r)); ok('Nach App-Wechsel oder Sperre: Antippen baut den Ton neu auf');
    await g.ev(`_out._tot=1`); await g.ev(`Stimme.unlock();return 1`); assert.equal(await g.ev(`return _neu`), 2); r = await g.ev(sag()); assert.ok(r.laut > 0.03 && !r.zu, JSON.stringify(r)); ok('Nach einem Anruf „unterbrochen“: neuer Tonweg statt ewigem Warten');
    await g.ev(`_out._tot=1`); r = await g.ev(sag()); assert.ok(r.modes.includes('speak') && !r.zu, JSON.stringify(r)); ok('Mitten im Gespräch unterbrochen: Die Antwort kommt über den zweiten Weg');
    r = hin(await g.ev(hoer(['stumm'], kurz))); r = await g.ev(sag()); assert.ok(r.modes.includes('speak') && !r.zu, JSON.stringify(r)); ok('Nach einem Neuaufbau des Mikrofons ist auch die Antwort zu hören');
    assert.deepEqual(g.errors.filter((e) => !/favicon|manifest/.test(e)), []);
  } finally { await g?.close(); await W.close(); }
};
