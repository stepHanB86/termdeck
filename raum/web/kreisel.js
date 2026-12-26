// termdeck – die Zentrale als Kreiselgerät: drei kardanisch gelagerte Ringe aus satiniertem Metall um einen Kern aus schwarzem Glas.
// Räumlich berechnet, mit Trägheit und Reibung. Die Farbe des Lichts im Kern zeigt den Zustand.
// Dazu die Datenbahnen: gespannte Glasfasern, in denen Licht läuft und die wie eine Saite schwingen.
// Ohne WebGL zeigt CSS einen Ersatz, die Zentrale ist nie unsichtbar.
'use strict';
window.makeSpace = (cv, onChange = () => {}) => {
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  const POS = 'gl_Position=vec4(x/S*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);';
  const SRC = {
    gyro: [`attribute vec2 v;uniform vec2 S,C;uniform float H;varying vec2 u;void main(){u=v*1.02;vec2 x=C+vec2(u.x,-u.y)*H;${POS}}`, `precision highp float;varying vec2 u;
uniform mat3 A,B,D;uniform vec3 K;uniform float px,on,amp,lit,rc,day,rim;uniform vec3 M0,M1;
float ring(vec3 q,float r,vec2 b){vec2 d=abs(vec2(length(q.xy)-r,q.z))-b;return length(max(d,0.))+min(max(d.x,d.y),0.)-.005;}
float pin(vec3 q,float a,float b){return max(length(q.yz)-.015,abs(abs(q.x)-(a+b)*.5)-(b-a)*.5);}
float map(vec3 p){
  vec3 a=A*p,b=B*p,c=D*p;
  float d=ring(p,.965,vec2(.004,.012));d=min(d,pin(p.yxz,.85,.96));
  d=min(d,ring(a,.845,vec2(.009,.044)));d=min(d,pin(a,.72,.84));
  d=min(d,ring(b,.715,vec2(.009,.040)));d=min(d,pin(b.yxz,.59,.71));
  return min(d,ring(c,.585,vec2(.009,.036)));
}
vec3 nor(vec3 p){vec2 e=vec2(.0015,-.0015);return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
// Studio: eine große Lichtwanne oben, ein schmaler Streifen links, schwache Aufhellung rechts
vec3 env(vec3 r){float a=smoothstep(.25,.95,r.y)*1.25,b=exp(-pow((r.x+.72)*4.2,2.))*smoothstep(-.7,.3,r.y)*.75,c=exp(-pow((r.x-.8)*5.,2.))*rim;return vec3(.97,.985,1.)*(a+b+c)+vec3(.075,.08,.09)*(1.+.7*r.y);}
vec3 metal(vec3 p,vec3 n,vec3 rd){
  vec3 r=reflect(rd,n);float f=pow(1.-max(dot(n,-rd),0.),5.),ao=clamp(map(p+n*.05)/.05,0.,1.)*.45+.55,l=length(p);
  float in_=max(dot(n,-p/l),0.);
  vec3 c=mix(M0*(env(r)*.95+vec3(.13)*(1.+n.y)),M1*(env(r)*.80+vec3(.40)*(1.1+.75*n.y)),day)*(1.+f);
  return c*ao+K*on*in_*(.34+amp*.75)/(l*l+.12);
}
vec3 shot(vec3 o,vec3 d,out float al){
  al=0.;float b=dot(o,d),h=b*b-dot(o,o)+rc*rc,tc=h>0.?-b-sqrt(h):9.,t=3.6;bool hit=false;
  for(int i=0;i<46;i++){float e=map(o+d*t);if(e<.0012){hit=true;break;}t+=e*.96;if(t>5.7||t>tc)break;}
  if(hit&&t<tc){al=1.;vec3 p=o+d*t;return metal(p,nor(p),d);}
  if(tc<8.){al=1.;vec3 p=o+d*tc,n=p/rc,r=reflect(d,n);float nv=max(dot(n,-d),0.),F=.10+.9*pow(1.-nv,5.);
    vec3 m=env(r);float s=.03;for(int i=0;i<20;i++){vec3 q=p+r*s;float e=map(q);if(e<.004){m=metal(q,nor(q),r);break;}s+=e;if(s>1.)break;}
    vec3 T=refract(d,n,.68);float k=max(dot(-p,T),0.),g=length(p+T*k)/rc;
    vec3 in_=K*on*(exp(-g*g*9.)*(.55+amp*1.1)+exp(-g*2.6)*(.30+amp*.5));
    return m*F+in_+vec3(.018,.02,.024)*(.6+.4*n.y);}
  return vec3(0.);
}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  float l=length(u);if(l>1.01)discard;vec3 c=vec3(0.);float a=0.;
  for(int i=0;i<4;i++){vec2 j=i==0?vec2(-.125,-.375):i==1?vec2(.375,-.125):i==2?vec2(.125,.375):vec2(-.375,.125);float al;
    vec3 o=vec3(0.,0.,4.6),d=normalize(vec3(u+j*px,-4.6));vec3 q=shot(o,d,al);c+=(1.-exp(-q*1.55*lit))*al;a+=al;}
  c*=.25;a*=.25;vec3 halo=K*on*(1.-a)*exp(-max(l-rc,0.)*5.)*(.10+amp*.22)*smoothstep(1.,.7,l);
  vec2 q=(u-vec2(.02,-.10))*vec2(1.,1.08);float sh=(1.-a)*day*.17*smoothstep(1.,.2,length(q)),ti=(1.-a)*day*on*.20*smoothstep(1.,.3,l); // Tageslicht: weicher Schatten auf der Wand, dazu ein Hauch der Zustandsfarbe
  gl_FragColor=vec4(max(c+(hash(gl_FragCoord.xy)-.5)/255.*a+halo*(1.-day)+vec3(.11,.14,.2)*sh+K*.8*ti,0.),a+sh+ti);}`],
    // Faser: s = Weg in Pixeln, e = Seite. Die Auslenkung ist die einer gezupften Saite (drei Eigenschwingungen)
    faser: [`attribute vec4 p;attribute vec2 q;uniform vec2 S,O;uniform float P,T;uniform vec3 Z;varying float s,d;varying float y;
void main(){s=q.x;d=q.y*P;float w=clamp(s/T,0.,1.)*3.14159265;vec2 x=p.xy+O+p.zw*(d+Z.x*sin(w)+Z.y*sin(2.*w)+Z.z*sin(3.*w));y=x.y;${POS}}`, `precision highp float;varying float s,d,y;
uniform float W,L,low,on,run,off,gap,dir,len,day;uniform vec3 c;
void main(){
  float end=clamp((low-y)/24.,0.,1.)*smoothstep(0.,10.,s);
  if(run<.5){float n=d/W,a=smoothstep(W+.55,W-.45,abs(d)),hi=exp(-pow((n+.32)*2.1,2.));
    if(day>.5){vec3 k=mix(vec3(.60,.64,.69),c,.12+.55*on)*(.80+.34*hi);gl_FragColor=vec4(k*a*end,a*end);return;}
    vec3 k=mix(vec3(.50,.525,.57),c,.16+.42*on);gl_FragColor=vec4((k*(.42+.62*hi)+c*on*.20*exp(-n*n*2.))*a*end,a*end);return;}
  float z=dir>0.?s:L-s,x=run>1.5?off-z:mod(off-z,gap);if(x<0.)discard;
  float e=exp(-x/len)*smoothstep(0.,4.,x),h=exp(-pow((x-5.)/6.,2.)),core=exp(-d*d/(W*W*.7)),glow=exp(-abs(d)/3.6)*.26;
  if(day>.5){float m=end*smoothstep(0.,16.,L-s),q=clamp(e*(core*.9+glow*.8)+h*glow*.6,0.,.95)*m,wh=clamp((h+e*.35)*exp(-d*d/(W*W*.28)),0.,1.)*m;gl_FragColor=vec4(mix(c*q,vec3(1.),wh),max(q,wh));return;} // auf Hell: weißes Licht im Inneren der farbigen Faser
  vec3 k=mix(c,vec3(1.),.18)*e*(core+glow)+vec3(1.)*h*(core*.9+glow*.7);
  gl_FragColor=vec4(k*end*smoothstep(0.,16.,L-s),0.);}`],
  };
  const G = {}; let on = false, w = 1, h = 1, dpr = 1, quad = null, web = null, dirty = null;
  function init() {
    try {
      for (const [n, [vs, fs]] of Object.entries(SRC)) {
        const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(n + ': ' + gl.getShaderInfoLog(o)); return o; };
        const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(n + ': ' + gl.getProgramInfoLog(p));
        const U = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const k = gl.getActiveUniform(p, i).name; U[k] = gl.getUniformLocation(p, k); }
        G[n] = { p, U, a: Object.fromEntries(['v', 'p', 'q'].map((k) => [k, gl.getAttribLocation(p, k)])) };
      }
      quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); web = gl.createBuffer(); dirty = verts;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); on = true; // Alpha 0 = Licht, Alpha 1 = Körper
    } catch (e) { console.warn('Raum', e.message); on = false; }
  }
  // ---------- Fasern ----------
  let verts = null, lines = []; const swing = new Map(), shots = [];
  function strands(list) { // [{ id, dept, key, pts, trunk, c, run, active, bg, ask, off }]; pts in gleichen Abständen, Sprünge (hinter Titeln) bleiben Lücken
    const v = []; lines = list.map((l) => {
      const P = l.pts, from = v.length / 6; let s = 0;
      for (let i = 0; i < P.length; i++) {
        const a = P[i - 1] || P[i], b = P[i], c = P[i + 1] || P[i], cut0 = i && Math.hypot(b[0] - a[0], b[1] - a[1]) > 12, cut1 = Math.hypot(c[0] - b[0], c[1] - b[1]) > 12, p = cut0 ? b : a, q = cut1 ? b : c;
        if (i && !cut0) s += Math.hypot(b[0] - a[0], b[1] - a[1]);
        const dx = q[0] - p[0], dy = q[1] - p[1], m = Math.hypot(dx, dy) || 1, nx = -dy / m, ny = dx / m, put = (e) => v.push(b[0], b[1], nx, ny, s, e);
        if (cut0) put(-1); put(-1); put(1); if (cut1) put(1);
      }
      return { ...l, from, n: v.length / 6 - from, L: s };
    });
    verts = dirty = new Float32Array(v);
  }
  const bend = (id, now) => { const z = swing.get(id); if (!z) return [0, 0, 0]; const t = now - z.t; if (t > 2.6) { swing.delete(id); return [0, 0, 0]; } return [0, 1, 2].map((i) => z.a[i] * Math.cos(13.5 * (i + 1) * t + z.f) * Math.exp(-(1.5 + 0.9 * i) * t)); };
  // Zupfen an der Stelle u (0..1): je nach Ort klingen andere Eigenschwingungen an, wie bei einer echten Saite
  let clock = 0; const pluck = (id, u, a) => { const z = bend(id, clock); swing.set(id, { t: clock, f: 0, a: [0, 1, 2].map((i) => Math.max(-9, Math.min(9, z[i] + (a * Math.sin((i + 1) * Math.PI * u)) / (i + 1)))) }); };
  let old = null;
  function touch(x, y) { // Der Mauszeiger streift eine Faser (Koordinaten der Leinwand)
    let hit = false; if (old && Math.hypot(x - old[0], y - old[1]) < 160) for (const l of lines) if (l.trunk > 40 && !l.run) for (let i = 0, s = 0; i < l.pts.length - 1 && s < l.trunk; i++) {
      const p = l.pts[i], q = l.pts[i + 1], ux = q[0] - p[0], uy = q[1] - p[1], m = Math.hypot(ux, uy); if (!m || m > 12) continue; s += m;
      const s0 = ux * (old[1] - p[1]) - uy * (old[0] - p[0]), s1 = ux * (y - p[1]) - uy * (x - p[0]); if (s0 * s1 > 0 || s0 === s1) continue;
      const k = s0 / (s0 - s1), cx = old[0] + (x - old[0]) * k, cy = old[1] + (y - old[1]) * k, r = ((cx - p[0]) * ux + (cy - p[1]) * uy) / (m * m); if (r < 0 || r > 1) continue;
      pluck(l.dept, s / l.trunk, Math.sign(s1 - s0) * Math.min(7, 2 + Math.hypot(x - old[0], y - old[1]) * 0.12)); hit = true; break;
    }
    old = [x, y]; return hit;
  }
  function drawWeb(o) {
    if (!verts?.length) return; const g = G.faser, U = g.U; gl.useProgram(g.p); gl.bindBuffer(gl.ARRAY_BUFFER, web); if (dirty) { gl.bufferData(gl.ARRAY_BUFFER, dirty, gl.STATIC_DRAW); dirty = null; }
    gl.enableVertexAttribArray(g.a.p); gl.vertexAttribPointer(g.a.p, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(g.a.q); gl.vertexAttribPointer(g.a.q, 2, gl.FLOAT, false, 24, 16);
    gl.uniform2f(U.S, w, h); gl.uniform2f(U.O, o.ox, o.oy); gl.uniform1f(U.low, o.low); gl.uniform1f(U.day, o.day);
    const draw = (l, m) => { const z = o.calm ? [0, 0, 0] : bend(l.dept, clock); gl.uniform3fv(U.Z, z); gl.uniform1f(U.T, Math.max(1, l.trunk)); gl.uniform1f(U.L, l.L); gl.uniform3fv(U.c, m.c || l.c); gl.uniform1f(U.W, m.W); gl.uniform1f(U.P, m.P); gl.uniform1f(U.on, m.on || 0); gl.uniform1f(U.run, m.run || 0); gl.uniform1f(U.off, m.off || 0); gl.uniform1f(U.gap, m.gap || 1); gl.uniform1f(U.dir, m.dir || 1); gl.uniform1f(U.len, m.len || 1); gl.drawArrays(gl.TRIANGLE_STRIP, l.from, l.n); };
    for (const l of lines) if (!l.run) draw(l, { W: l.active ? 2.1 : 1.8, P: 3.5, on: l.active ? 1 : 0 });
    if (!o.calm) for (const l of lines) if (l.run && l.active) { const v = l.bg ? 70 : 150, gap = l.bg ? 620 : 430; draw(l, { W: 1.9, P: 15, run: 1, off: o.t0 * v + l.off, gap, dir: l.ask ? -1 : 1, len: l.bg ? 46 : 74 }); if (!l.bg && !l.ask) draw(l, { W: 1.5, P: 11, run: 1, off: o.t0 * 105 + l.off * 1.7, gap: 560, dir: -1, len: 30 }); }
    for (let i = shots.length - 1; i >= 0; i--) { const b = shots[i], l = lines.find((x) => x.run && x.key === b.key); b.s += o.dt * Math.max(520, (l?.L || 0) * 0.9); if (!l || b.s > l.L + 330) { shots.splice(i, 1); continue; } draw(l, { W: 2.5, P: 20, run: 2, off: b.s, dir: b.home ? -1 : 1, len: 105, c: b.c }); }
  }
  // ---------- Kreisel: Winkel und Drehgeschwindigkeit je Ring ----------
  const a = [0.62, -0.5, 0.75], v = [0.12, -0.09, 0.15], POSE = [0.3, 0.26, -0.24]; let rc = 0.42;
  // Jeder Zustand hat eine eigene Bewegungsart, erkennbar auch aus dem Augenwinkel:
  // still: fast stehend, die Ringe pendeln langsam aus · hört zu: ausgerichtet auf dich, atmet mit deiner Stimme
  // denkt: alle Ringe kreisen schnell, mal zieht der eine an, mal der andere · spricht: die Ringe schwingen im Takt der Stimme hin und her
  let beat = 0, loud = 0;
  function turn(o) {
    const S = o.st, dt = Math.min(o.dt, 0.05), t = o.t; if (o.calm) return;
    loud += (o.amp - loud) * Math.min(1, dt * 7); beat += dt * (1.9 + 2.6 * loud); // lauter gesprochen heißt schneller geschwungen
    const quiet = Math.max(0, 1 - S.listen - S.think - S.speak), k = o.lit > 0.7 ? 1 : 0.3;
    for (let i = 0; i < 3; i++) {
      const to = (goal) => Math.atan2(Math.sin(2 * (goal - a[i])), Math.cos(2 * (goal - a[i]))) / 2; // Vorder- und Rückseite sind gleich
      const surge = 0.5 + 0.5 * Math.sin(t * (0.9 + 0.23 * i) + i * 2.1), think = [1, -1, 1][i] * (0.9 + 1.9 * surge * surge) * [0.8, 0.95, 1.15][i];
      const idle = [0.07, -0.05, 0.09][i] * k * (1 + 0.9 * Math.sin(t * 0.21 + i * 1.7)), swing = [0.5, -0.42, 0.62][i] + Math.sin(beat + i * 0.85) * (0.16 + 0.55 * loud), hear = POSE[i] + (0.03 + 0.2 * loud) * Math.sin(t * (1.3 + i * 0.5));
      v[i] += dt * (quiet * (idle - v[i]) * 1.1 + S.think * (think - v[i]) * 2.2 + S.listen * (to(hear) * 12 - v[i] * 4.8) + S.speak * (to(swing) * 22 - v[i] * 5.5)); a[i] += v[i] * dt;
    }
    const size = 0.42 * (1 + S.listen * (0.02 + 0.07 * loud) + S.speak * 0.13 * loud + S.think * 0.03 * Math.sin(t * 2.4) - quiet * 0.03); rc += (size - rc) * Math.min(1, dt * 9);
  }
  const mul = (x, y) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(x[i * 3] * y[j] + x[i * 3 + 1] * y[3 + j] + x[i * 3 + 2] * y[6 + j]); return r; };
  const Ry = (t) => [Math.cos(t), 0, Math.sin(t), 0, 1, 0, -Math.sin(t), 0, Math.cos(t)], Rx = (t) => [1, 0, 0, 0, Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t)];
  if (gl) {
    init();
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); on = false; onChange(); });
    cv.addEventListener('webglcontextrestored', () => { init(); onChange(); });
  }
  return {
    ok: () => on, busy: () => shots.length > 0 || swing.size > 0, strands, touch,
    size(W, H, r) { w = W; h = H; dpr = r; const x = Math.round(W * r), y = Math.round(H * r); if (cv.width !== x || cv.height !== y) { cv.width = x; cv.height = y; } },
    // Auftrag oder Ergebnis läuft als heller Lichtpuls durch die Faser und bringt sie zum Schwingen
    send(key, col, home) { const l = lines.find((x) => x.run && x.key === key); if (!on || !l || shots.length > 7) return; shots.push({ key, c: col, home, s: 0 }); pluck(l.dept, home ? 0.8 : 0.2, 3.4); },
    // Anstoßen mit der Hand: Der Kreisel nimmt den Schwung auf und läuft durch Reibung aus
    push(dx, dy) { v[0] += dx; v[1] += dy; v[2] += (dx - dy) * 0.6; for (let i = 0; i < 3; i++) v[i] = Math.max(-5, Math.min(5, v[i])); },
    // o: { x, y, H, t, t0, dt, amp, lit, on, K, st: { listen, think, speak }, ox, oy, low, calm }
    paint(o) {
      if (!on) return; clock += o.dt; turn(o);
      gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT); drawWeb(o);
      if (o.y < -o.H * 1.1) return;
      const g = G.gyro, U = g.U, r1 = Ry(a[0]), r2 = mul(r1, Rx(a[1])), r3 = mul(r2, Ry(a[2])); gl.useProgram(g.p); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(g.a.v); gl.vertexAttribPointer(g.a.v, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(U.S, w, h); gl.uniform2f(U.C, o.x, o.y); gl.uniform1f(U.H, o.H); gl.uniform1f(U.px, 1 / (o.H * dpr)); gl.uniform1f(U.on, o.on); gl.uniform1f(U.amp, o.amp); gl.uniform1f(U.lit, o.lit); gl.uniform1f(U.rc, rc); gl.uniform1f(U.day, o.day); gl.uniform3fv(U.K, o.K); gl.uniform3fv(U.M0, o.metal?.[1] || [0.6, 0.62, 0.66]); gl.uniform3fv(U.M1, o.metal?.[0] || [0.93, 0.81, 0.63]); gl.uniform1f(U.rim, o.rim || 0.22); // Metall der Ringe je Design, dunkel und hell
      gl.uniformMatrix3fv(U.A, false, r1); gl.uniformMatrix3fv(U.B, false, r2); gl.uniformMatrix3fv(U.D, false, r3); // zeilenweise übergeben = transponiert = Welt nach Ring
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
};
