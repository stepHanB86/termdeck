// TARVI – die Zentrale als Körper im Raum. Jedes Design hat seine eigene Form: Ringkreisel (Graphit), flüssiges Kupfer (Petrol),
// Messgitter (Instrument), Irisblende (Werkbank) und Glaskugel mit Lichtschleiern (Klarglas). Umriss und Zustandsfarben sind überall gleich.
// Räumlich berechnet, mit Trägheit und Reibung. Die Farbe des Lichts im Kern zeigt den Zustand.
// Dazu die Datenbahnen, ebenfalls je Design: Faser, Rohr mit Tropfen, Messleiste, Gliederschiene, Doppelfaden. In Ruhe ist jede nur eine schlichte Linie.
// Ohne WebGL zeigt CSS einen Ersatz, die Zentrale ist nie unsichtbar.
'use strict';
window.makeSpace = (cv, onChange = () => {}) => {
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  const POS = 'gl_Position=vec4(x/S*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);';
  // Gemeinsamer Kopf der vier weiteren Formen. ph: Zeit, die je Zustand schneller läuft; G: Drehung; Q: hört zu, denkt, spricht; klein: vereinfachte Fassung
  const KOPF = `precision highp float;varying vec2 u;uniform vec3 K,M0,M1,Q;uniform float px,on,amp,lit,day,rim,ph,G,klein,auf;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 env(vec3 r){float a=smoothstep(.25,.95,r.y)*1.25,b=exp(-pow((r.x+.72)*4.2,2.))*smoothstep(-.7,.3,r.y)*.75,c=exp(-pow((r.x-.8)*5.,2.))*rim;return vec3(.97,.985,1.)*(a+b+c)+vec3(.075,.08,.09)*(1.+.7*r.y);}
void aus(vec3 c,float a,float l,float r){vec3 halo=K*on*(1.-a)*exp(-max(l-r,0.)*16.)*(.16+amp*.3)*smoothstep(1.01,.9,l);
  vec2 q=(u-vec2(.02,-.06))*vec2(1.,1.04);float sh=(1.-a)*day*.22*smoothstep(1.,.75,length(q)),ti=(1.-a)*day*on*.2*smoothstep(1.,.8,l);
  gl_FragColor=vec4(max(c*a+(hash(gl_FragCoord.xy)-.5)/255.*a+halo*(1.-day)+vec3(.11,.14,.2)*sh+K*.8*ti,0.),a+sh+ti);}
`;
  const FORM = {
    // Flüssiges Kupfer: glatt im Leerlauf, Ringe vom Mittelpunkt beim Zuhören, ein Wirbel beim Denken, Wellen beim Sprechen
    kupfer: `const float R=.875;
float h(vec3 n){float d=acos(clamp(n.z,-1.,1.)),w=atan(n.y,n.x),s=length(n.xy);
  float ruhe=.010*(sin(2.6*n.x+1.7*n.y+ph*.8)+sin(3.1*n.y-1.3*n.z-ph*.6));
  float ring=(.013+.024*amp)*sin(d*15.-ph*3.2)*smoothstep(1.6,.2,d);
  float dreh=.017*sin(3.*w+7.5*s+G*3.)*smoothstep(.04,.5,s);
  float well=(.006+.013*amp)*sin(n.y*17.+1.1*sin(n.x*2.6+ph)-ph*3.)*smoothstep(1.,.55,s*s);
  return ruhe+(ring*Q.x+dreh*Q.y+well*Q.z)*(klein>.5?.6:1.);}
void main(){float l=length(u);if(l>1.01)discard;vec2 e=u/max(l,1e-4);float r=R+h(vec3(e,0.)),a=smoothstep(r+px,r-px,l);vec3 c=vec3(0.);
  if(a>0.){float q=min(l/r,.9995);vec3 n0=normalize(vec3(e*q,sqrt(1.-q*q))),tx=normalize(cross(vec3(0.,1.,.01),n0)),ty=cross(n0,tx);float k=.012,b=h(n0);
    vec3 n=normalize(n0-(tx*(h(normalize(n0+tx*k))-b)+ty*(h(normalize(n0+ty*k))-b))/k*.95),v=vec3(0.,0.,-1.),f=reflect(v,n);float nv=max(n.z,0.),F=pow(1.-nv,4.);
    vec3 m=mix(M0,M1,day);c=m*(env(f)*mix(1.05,.95,day)+vec3(mix(.15,.32,day))*(1.+.75*n.y))*(1.+F*.8);c*=mix(.62,1.,smoothstep(-1.,.4,n.y));
    c+=m*exp(-pow((f.y-.72)*3.4,2.))*.28;                                         // breite, satinierte Lichtkante
    float unten=pow(max(dot(n,normalize(vec3(0.,-.86,.42))),0.),2.6);c+=K*on*(unten*(.34+amp*.34)*(.45+.9*env(f).x)+F*.42); // das Zustandslicht spiegelt sich von unten im Metall
    c=1.-exp(-c*1.4*lit);}
  aus(c,a,l,r);}`,
    // Messgitter: Vorderseite scharf, Rückseite schwach. Abtaststrich nur beim Zuhören und Denken, beim Sprechen werden die Breitenkreise zur Tonkurve
    gitter: `const float R=.945,PI=3.14159265;
float strich(float d,float w){return smoothstep(w+px*.9,w-px*.2,d);}
vec2 netz(vec3 p,float sp){vec3 q=p;float ct=cos(.42),st=sin(.42);q=vec3(p.x,ct*p.y-st*p.z,st*p.y+ct*p.z);
  float lat=asin(clamp(q.y,-1.,1.)),lon=atan(q.x,q.z)+G,cl=max(cos(lat),.02),nl=klein>.5?4.:8.,nb=klein>.5?4.:6.,w=max(.0042,px*.62);
  float wl=Q.z*(.02+.17*amp)*sin(lon*7.+ph*3.)*cl;
  float a=abs(fract(lon/(PI/nl)+.5)-.5)*(PI/nl)*cl,lt=lat+wl,b=abs(fract(lt/(PI/nb)+.5)-.5)*(PI/nb);if(abs(lt)>PI*.44)b=1.;
  float g=max(strich(a,w)*smoothstep(.06,.2,cl),strich(b,w*(abs(lt)<.12?1.9:1.)));
  float t=abs(fract(lon/(PI/72.)+.5)-.5)*(PI/72.)*cl;if(klein<.5&&abs(lt)<.055)g=max(g,strich(t,w*.8)*.8);
  float z=mod(lon-G-ph*1.5,2.*PI),f=exp(-z*2.6)+Q.y*exp(-mod(z+PI,2.*PI)*2.6);return vec2(g,f*max(Q.x,Q.y));}
void main(){float l=length(u);if(l>1.01)discard;float a=smoothstep(R+px,R-px,l);vec3 c=vec3(0.);float al=0.;
  if(a>0.){float z=sqrt(max(R*R-l*l,0.));vec2 v=netz(vec3(u,z)/R,1.),h=netz(vec3(u,-z)/R,1.);float F=pow(1.-z/R,3.);
    vec3 tinte=mix(vec3(.80,.84,.90),vec3(.13,.15,.19),day),satt=mix(K,K*.62,day),grund=mix(vec3(.050,.056,.066),vec3(.86,.885,.915),day)*(1.+.25*u.y);
    float g=v.x*.92+h.x*(1.-v.x)*.20,rand=strich(abs(l-R+.006),max(.006,px));
    c=grund+satt*on*(mix(.10,.05,day)+F*.25);c=mix(c,satt*1.15,clamp((v.y*.42+h.y*.12)*on,0.,.7));
    c=mix(c,mix(tinte,satt*1.25,clamp(on*.35+v.y*.8,0.,.85)),g*mix(.35,1.,smoothstep(0.,.35,z)));c=mix(c,tinte,rand*.9);
    float rk=.13+.05*Q.x+.10*Q.z*amp+.02*Q.y,k=smoothstep(rk+px,rk-px,l),s=sqrt(max(rk*rk-l*l,0.))/rk;vec3 n=vec3(u/rk,s);
    c+=satt*on*exp(-max(l-rk,0.)*9.)*mix(.55,.0,day)*(.6+amp);c=mix(c,mix(satt,mix(M0,M1,day),.25)*(.35+.75*s+env(reflect(vec3(0.,0.,-1.),n))*.35)*(.35+on),k);
    c=mix(c*c*.6+c*.4,c,day)*mix(.55+.45*lit,1.,day);al=a*mix(.93,.95,day);c*=1.+.06*day;}
  aus(c,al,l,R);}`,
    // Irisblende: geschlossen = aus, ein Spalt = bereit, weit offen = hört zu. Die Glut ist tief rotorange, nie Gold und nie reines Rot
    iris: `const float PI=3.14159265;
void main(){float l=length(u);if(l>1.01)discard;const float RA=.965,RI=.835;float a=smoothstep(RA+px,RA-px,l),nb=klein>.5?6.:9.;vec3 c=vec3(0.),m=mix(M0,M1,day);
  if(a>0.){vec3 glut=mix(K,vec3(1.,.25,.07),clamp(Q.x+(1.-Q.x-Q.y-Q.z)*.85,0.,1.));
    float dreh=auf*1.5+G,best=-1.,d1=0.,d2=9.,ma=-9.;
    for(int i=0;i<9;i++){float f=float(i);if(f>=nb)break;float w=2.*PI*f/nb+dreh,w2=w+2.*PI/nb;float d=dot(u,vec2(cos(w),sin(w)))-auf,e=dot(u,vec2(cos(w2),sin(w2)))-auf;ma=max(ma,d);if(d>0.&&e<=0.){best=f;d1=d;d2=-e;}}
    float g=smoothstep(px,-px,ma);                                              // 1 = Öffnung
    float w=2.*PI*best/nb+dreh;vec2 nn=vec2(cos(w),sin(w)),tt=vec2(-nn.y,nn.x);
    vec3 n=normalize(vec3(u*.42-nn*.16+tt*.10,1.)),r=reflect(vec3(0.,0.,-1.),n);float korn=(hash(vec2(floor(dot(u,nn)/max(px,.004)),best))-.5)*.10*(1.-klein);
    float zug=pow(abs(dot(normalize(u+1e-4),normalize(vec2(-.45,.9)))),6.)*.34;
    vec3 st=m*(env(r)*.55+mix(.17,.42,day)*(1.+.55*dot(nn,vec2(-.35,.94)))+zug+korn);
    st*=mix(.42,1.,smoothstep(0.,.10,d2));st+=m*exp(-pow((d1-.010)/max(.007,px),2.))*.85;                // Schatten unter der Nachbarlamelle, blanke Schneide
    st+=glut*on*exp(-d1*mix(15.,9.,Q.x))*mix(.60,.34,day)*smoothstep(.02,.12,auf)*(.7+amp);           // Glut auf den Schneiden
    float tief=l/max(auf,.02);vec3 in_=glut*(.30+1.05*on)*(1.15-.62*tief*tief)*(1.+amp*.5)+mix(vec3(1.,.72,.42),vec3(1.,.40,.16),Q.x)*exp(-tief*tief*5.)*(.10+.34*on);in_*=smoothstep(0.,-.045,ma)*.7+.3;
    c=mix(st,in_,g);
    float ring=smoothstep(RI-px,RI+px,l),mr=(l-(RI+RA)*.5)/((RA-RI)*.5);vec3 rn=normalize(vec3(u/max(l,.01)*mr*.9,1.));vec3 fa=m*(env(reflect(vec3(0.,0.,-1.),rn))*.8+mix(.15,.42,day)*(1.+.5*rn.y));
    float bo=atan(u.y,u.x),bz=(fract(bo/(2.*PI)*12.)-.5)*2.*PI/12.*l,bd=length(vec2(bz,l-(RI+RA)*.5));if(klein<.5)fa*=1.-.72*smoothstep(.021+px,.021-px,bd);
    c*=mix(1.,.45,smoothstep(RI-.07,RI,l)*(1.-ring));c=mix(c,fa,ring);c=1.-exp(-c*1.5*mix(.6+.4*lit,1.,day));}
  aus(c,a,l,RA);}`,
    // Glaskugel: innen höchstens drei Lichtschleier. Zuhören bündelt sie zur Mitte, Denken verdreht sie, Sprechen lässt sie schwingen
    glas: `const float R=.95;
float schleier(vec3 p,float i){float x=p.x*cos(i*1.05+G*.5*(.3+Q.y))+p.z*sin(i*1.05+G*.5*(.3+Q.y)),z=p.z*cos(i*1.05)-p.x*sin(i*1.05);
  float eng=1.-.55*Q.x,f=(.30*sin(x*2.5+ph*.55+i*2.1)+.13*sin(z*3.4-ph*.4+i))*eng+(i-1.)*.23*eng+Q.z*(.05+.24*amp)*sin(x*6.5+ph*2.6+i*1.4)+Q.y*.34*x*sin(ph*.5+i*2.1);
  float d=p.y-f;return exp(-d*d*210.)+.16*exp(-abs(d)*9.);}
void main(){float l=length(u);if(l>1.01)discard;float a=smoothstep(R+px,R-px,l);vec3 c=vec3(0.);float al=0.;
  if(a>0.){float z=sqrt(max(R*R-l*l,0.));vec3 n=vec3(u,z)/R,v=vec3(0.,0.,-1.),r=reflect(v,n),T=refract(v,n,.74);float nv=n.z,F=.05+.95*pow(1.-nv,3.6),len=-2.*dot(n,T)*R;
    float s0=0.,s1=0.,s2=0.;float ver=hash(gl_FragCoord.xy);for(int i=0;i<18;i++){vec3 p=n*R+T*len*(float(i)+.25+.5*ver)/18.;p/=R;float w=(1.-dot(p,p)*.8);s1+=schleier(p,1.)*w;if(klein<.5){s0+=schleier(p,0.)*w;s2+=schleier(p,2.)*w;}}
    s0/=18.;s1/=18.;s2/=18.;vec3 A=mix(K,vec3(.42,.62,1.),.55),B=K,C=mix(K,vec3(.72,.56,1.),.50);float st=(.55+.95*on+amp*.35)*(1.-.34*Q.x);
    vec3 li=(A*A*s0+B*B*s1*1.25+C*C*s2)*st*3.1;float dicht=clamp((s0+s1*1.2+s2)*2.2*(.35+on*.6),0.,.86);
    vec3 nacht=vec3(.045,.060,.105)*(1.1+.6*n.y)+li+env(r)*F*1.2+vec3(.55,.66,.95)*pow(1.-nv,2.4)*.32;nacht=1.-exp(-nacht*1.35*lit);
    vec3 tf=(A*s0+B*s1*1.25+C*s2)/max(s0+s1*1.25+s2,.001);vec3 tag=mix(vec3(.90,.925,.975)*(1.+.05*n.y),tf*.80,dicht);tag=mix(tag,vec3(.44,.51,.68),pow(1.-nv,2.6)*.62)+vec3(1.)*smoothstep(.75,1.5,env(r).x)*.20;
    float gl=exp(-dot((u-vec2(-.34,.55))*vec2(.62,1.25),(u-vec2(-.34,.55))*vec2(.62,1.25))*60.)*.42;c=mix(nacht,tag,day)+gl;al=a*mix(.90,.93,day);}
  aus(c,al,l,R);}`,
    // Plasma: sieben Lichtbögen vom Kern zum Glas, dazwischen leuchtendes Gas. Wohin die Bögen greifen, rechnet „bogen“ als Physik:
    // Die Enden stoßen sich ab, Wärme zieht sie nach oben, der Mauszeiger zieht sie an, schwache reißen ab und zünden woanders neu
    plasma: `uniform vec3 P0,P1;uniform vec4 A[7];const float R=.95;
void main(){float l=length(u);if(l>1.01)discard;float a=smoothstep(R+px,R-px,l);vec3 c=vec3(0.);
  if(a>0.){float z=sqrt(max(R*R-l*l,0.));vec3 n=vec3(u,z)/R,v=vec3(0.,0.,-1.),r=reflect(v,n);float F=.04+.96*pow(1.-n.z,4.),N=klein>.5?16.:30.,ver=hash(gl_FragCoord.xy+fract(ph)*61.);
    vec3 su=vec3(0.);float ke=.07+.05*amp+.03*Q.y;
    for(int i=0;i<30;i++){if(float(i)>=N)break;vec3 p=vec3(u,z*(1.-2.*(float(i)+ver)/N))/R;float q=length(p);
      vec3 w=sin(p.yzx*4.1+ph*vec3(1.1,.9,1.3)+1.6*sin(p.zxy*3.3-ph*.8)),w2=sin(p.zxy*12.+w*2.2+ph*vec3(2.9,2.3,2.6)),s=p+q*(.115*w+.040*w2)*(1.+.5*amp);
      float b=0.;for(int k=0;k<7;k++){vec3 d=A[k].xyz;float t=dot(s,d);vec3 o=s-d*t;float e=dot(o,o);b+=A[k].w*(.00042/(e+.00022)+.0020/(e+.011))*smoothstep(.0,.10,t);}
      float g=1.-abs(dot(sin(s*5.2+ph*.5),cos(s.zxy*4.3-ph*.35)))*.62;g=pow(max(g,0.),9.)*(1.-q*q)*smoothstep(.08,.5,q);
      su+=mix(mix(vec3(1.),P0,.35+.5*smoothstep(.05,.5,q)),P1,smoothstep(.55,1.,q))*b+mix(P0,P1,.5+.5*w.x)*g*(.22+.30*Q.y)+mix(vec3(1.),P0,.35)*exp(-q*q/(ke*ke))*1.6;}
    su*=2.*z/N*(.62+.62*on+amp*.55);
    float fuss=0.;for(int k=0;k<7;k++)fuss+=A[k].w*pow(max(dot(n,A[k].xyz),0.),240.);
    su+=mix(P0,P1,.6)*fuss*.42+mix(P1,K,.5)*pow(1.-n.z,2.2)*(.16+.38*on);
    c=vec3(.012,.014,.024)+P1*.035*(1.+n.y)+su*3.1+env(r)*F*.85;c=1.-exp(-c*1.25*mix(.25+.75*lit,1.,day*.5));
    c+=exp(-dot((u-vec2(-.36,.56))*vec2(.7,1.35),(u-vec2(-.36,.56))*vec2(.7,1.35))*70.)*.20;}
  aus(c,a,l,R);}`,
  };
  const SRC = {
    // Partikel: jedes Teilchen hat Ort und Geschwindigkeit, gerechnet in „schwarm“. Hinten klein und blass, vorn groß und hell
    schwarm: [`attribute vec4 p;uniform vec2 S,C;uniform float H,gr,amp;varying float t,z;void main(){float f=3.6/(3.6-p.z);z=clamp(p.z*.5+.5,0.,1.);t=p.w;vec2 x=C+vec2(p.x,-p.y)*f*H;${POS}gl_PointSize=gr*f*(.55+.75*z)*(.8+.5*fract(t*7.)+.35*amp);}`,
      `precision highp float;varying float t,z;uniform vec3 P0,P1,K;uniform float on,day,lit,amp;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float a=exp(-d*2.6)*(1.-d*d)*mix(.14,1.,z*z);
vec3 c=mix(mix(P0,P1,fract(t*3.)),K,.08+.42*on);if(day>.5){c=mix(c*.62,vec3(.10,.12,.17),.30);a=min(a*1.15,1.);gl_FragColor=vec4(c*a,a);}else{c=mix(c,vec3(1.),.10*z*z+.05*amp);a*=(.78+.42*on)*(.3+.7*lit);gl_FragColor=vec4(c*a,a*.25);}}`],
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
  return c*ao+K*on*in_*(.13+amp*.25)/(l*l+.12);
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
uniform float W,L,low,on,run,off,gap,dir,len,day,F,T;uniform vec3 c,M;
void licht(float q,float wh,float m){q=clamp(q,0.,1.)*m;wh=clamp(wh,0.,1.)*m;if(day>.5){wh*=.55;q=max(q,wh)*.98;gl_FragColor=vec4(mix(c*q,vec3(1.)*q,wh),q);}else gl_FragColor=vec4(mix(c,vec3(1.),.12)*q+vec3(1.)*wh*.7,q*.55);}
float feld(float x){return fract(x/20.)*20.;}
void main(){
  float end=clamp((low-y)/24.,0.,1.)*smoothstep(0.,10.,s),b=s<T?s:s-T;
  if(F>.5&&(run>.5||on>.5)){
    float ad=abs(d);
    if(run<.5){vec3 k;float a;
      if(F<1.5){float n=d/2.7,hi=exp(-pow((n+.38)*3.,2.)),z=sqrt(max(1.-n*n,0.));a=smoothstep(3.2,2.2,ad);k=mix(M*(.20+.42*z+.85*hi),M*(.42+.45*z+.5*hi),day);k=mix(k,c*(.35+.7*z),day>.5?.14:.36);if(day>.5)k=mix(k,vec3(dot(k,vec3(.3,.6,.1)))*vec3(1.12,.86,.72),.42);}   // Kupferrohr
      else if(F<2.5){float p=mod(b,10.),t=smoothstep(.95,.35,abs(p-5.)),g=mod(floor(b/10.),5.)<.5?6.4:4.4;a=max(smoothstep(1.05,.35,abs(ad-2.4)),t*step(2.4,ad)*smoothstep(g+.5,g-.5,ad)*.75);k=mix(c*.85+vec3(.12),c*.80,day);} // Doppellinie mit Teilstrichen
      else if(F<3.5){float p=feld(b),q=smoothstep(0.,1.2,p)*smoothstep(17.6,16.4,p),n=d/3.6,bev=smoothstep(1.,3.,p)*smoothstep(16.5,14.5,p);a=smoothstep(4.1,3.1,ad)*q;k=M*mix(.34+.30*bev,.62+.25*bev,day)*(1.-.42*n)+c*.20;a=max(a,smoothstep(1.3,.5,ad)*.8);if(q<.5)k=M*.42;}      // Gliederschiene
      else {float o=2.3*clamp((s-30.)/14.,-1.,1.)*clamp((L-s-30.)/14.,-1.,1.),e=exp(-pow((d-o)/.85,2.)),f=exp(-pow((d+o)/.85,2.));a=clamp(e+f,0.,1.)*.92;k=mix(mix(c,vec3(.86,.92,1.),.30*e),c*.86,day);} // Doppelfaden
      gl_FragColor=vec4(k*a*end,a*end);return;}
    float z=dir>0.?s:L-s,x=run>1.5?off-z:mod(off-z,gap),m=end*smoothstep(0.,16.,L-s),g=run>1.5?1.25:1.;if(x<0.)discard;
    if(F<1.5){float r=x<7.*g?sqrt(max(1.-pow((x-7.*g)/(7.*g),2.),0.)):max(1.-(x-7.*g)/(20.*g),0.);r*=5.2*g;float q=smoothstep(r+.7,r-.7,ad)*step(.4,r);licht(q*.95+exp(-length(vec2(max(x-10.,0.)*.5+max(6.-x,0.),d))/6.)*.22,exp(-(pow((x-5.*g)/2.6,2.)+pow((d+1.7)/1.2,2.)))*.95,m);} // Tropfen
    else if(F<2.5){float p=x<11.*g?1.:x>15.*g&&x<21.*g?.8:x>25.*g&&x<28.*g?.55:0.;float q=p*smoothstep(2.6*g+.4,2.6*g-.4,ad);licht(q+exp(-ad/3.)*exp(-x/22.)*.25,q*step(x,11.*g)*(day>.5?0.:.62),m);}          // eckige Pakete
    else if(F<3.5){float p=feld(b),q=smoothstep(0.,1.2,p)*smoothstep(17.6,16.4,p),mi=dir>0.?s-p+9.:L-(s-p+9.),xx=run>1.5?off-mi:mod(off-mi,gap),e=xx<0.?0.:exp(-xx/(len*.85))*smoothstep(0.,7.,xx);licht(e*q*smoothstep(4.,3.,ad)+e*exp(-ad/4.)*.22,e*e*q*smoothstep(2.6,.6,ad)*.62,m);} // ganze Glieder glühen auf und kühlen ab
    else {float e=exp(-x/len)*smoothstep(0.,6.,x),h=exp(-pow((x-7.)/8.,2.)),t=exp(-pow((ad-2.3)/1.05,2.));licht((e+h*.5)*(t+exp(-ad/4.6)*.34),(h*.9+e*.25)*t,m);}                                              // Licht in beiden Fäden
    return;}
  if(run<.5){float n=d/W,a=smoothstep(W+.55,W-.45,abs(d)),hi=exp(-pow((n+.32)*2.1,2.));
    if(day>.5){vec3 k=mix(vec3(.60,.64,.69),c,.12+.55*on)*(.80+.34*hi);gl_FragColor=vec4(k*a*end,a*end);return;}
    vec3 k=mix(vec3(.50,.525,.57),c,.16+.42*on);gl_FragColor=vec4((k*(.42+.62*hi)+c*on*.20*exp(-n*n*2.))*a*end,a*end);return;}
  float z=dir>0.?s:L-s,x=run>1.5?off-z:mod(off-z,gap);if(x<0.)discard;
  float e=exp(-x/len)*smoothstep(0.,4.,x),h=exp(-pow((x-5.)/6.,2.)),core=exp(-d*d/(W*W*.7)),glow=exp(-abs(d)/3.6)*.26;
  if(day>.5){float m=end*smoothstep(0.,16.,L-s),q=clamp(e*(core*.9+glow*.8)+h*glow*.6,0.,.95)*m,wh=clamp((h+e*.35)*exp(-d*d/(W*W*.28)),0.,1.)*m;gl_FragColor=vec4(mix(c*q,vec3(1.),wh),max(q,wh));return;} // auf Hell: weißes Licht im Inneren der farbigen Faser
  vec3 k=mix(c,vec3(1.),.18)*e*(core+glow)+vec3(1.)*h*(core*.9+glow*.7);
  gl_FragColor=vec4(k*end*smoothstep(0.,16.,L-s),0.);}`],
  };
  const G = {}, NR = { kreisel: 0, kupfer: 1, gitter: 2, iris: 3, glas: 4 }, KERN = { ...NR, plasma: 5, schwarm: 6, flach: 7 }; let form = 'kreisel', kern = 'kreisel', // form: Design der Bahnen, kern: Design der Zentrale
    on = false, w = 1, h = 1, dpr = 1, quad = null, web = null, dirty = null;
  function init(nur) {
    try {
      for (const [n, [vs, fs]] of Object.entries({ ...SRC, ...Object.fromEntries(Object.entries(FORM).map(([n, x]) => [n, [SRC.gyro[0], KOPF + x]])) })) {
        if ((n in FORM || n === 'schwarm') && n !== kern) continue; // jede Form erst übersetzen, wenn ihr Design gewählt ist
        if (nur && n !== nur) continue;
        const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(n + ': ' + gl.getShaderInfoLog(o)); return o; };
        const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(n + ': ' + gl.getProgramInfoLog(p));
        const U = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const k = gl.getActiveUniform(p, i).name; U[k] = gl.getUniformLocation(p, k); }
        G[n] = { p, U, a: Object.fromEntries(['v', 'p', 'q'].map((k) => [k, gl.getAttribLocation(p, k)])) };
      }
      if (nur) return true;
      quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); web = gl.createBuffer(); dirty = verts;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); on = true; // Alpha 0 = Licht, Alpha 1 = Körper
    } catch (e) { console.warn('Raum', e.message); if (nur) return false; on = false; }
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
    gl.uniform2f(U.S, w, h); gl.uniform2f(U.O, o.ox, o.oy); gl.uniform1f(U.low, o.low); gl.uniform1f(U.day, o.day); const F = NR[form] || 0; gl.uniform1f(U.F, F); gl.uniform3fv(U.M, o.metal?.[o.day > 0.5 ? 0 : 1] || [0.6, 0.62, 0.66]);
    const draw = (l, m) => { const z = o.calm ? [0, 0, 0] : bend(l.dept, clock); gl.uniform3fv(U.Z, z); gl.uniform1f(U.T, Math.max(1, l.trunk)); gl.uniform1f(U.L, l.L); gl.uniform3fv(U.c, m.c || l.c); gl.uniform1f(U.W, m.W); gl.uniform1f(U.P, m.P); gl.uniform1f(U.on, m.on || 0); gl.uniform1f(U.run, m.run || 0); gl.uniform1f(U.off, m.off || 0); gl.uniform1f(U.gap, m.gap || 1); gl.uniform1f(U.dir, m.dir || 1); gl.uniform1f(U.len, m.len || 1); gl.drawArrays(gl.TRIANGLE_STRIP, l.from, l.n); };
    for (const l of lines) if (!l.run) draw(l, { W: l.active ? 2.1 : F ? 1.3 : 1.8, P: F && l.active ? 8 : 3.5, on: l.active ? 1 : 0 });
    // Höchstens sechs Bahnen tragen das volle Licht, wer dich braucht zuerst. Weitere zeigen nur einen einzelnen, ruhigen Puls: So bleiben auch zwanzig übersichtlich
    if (!o.calm) lines.filter((l) => l.run && l.active && !l.leise).sort((p, q) => (q.ask ? 1 : 0) - (p.ask ? 1 : 0)).forEach((l, i) => { const still = i > 5, v = l.bg || still ? 70 : 150, gap = still ? 980 : l.bg ? 620 : 430; draw(l, { W: 1.9, P: 15, run: 1, off: o.t0 * v + l.off, gap, dir: l.ask ? -1 : 1, len: l.bg ? 46 : 74 }); if (!l.bg && !l.ask && !still) draw(l, { W: 1.5, P: 11, run: 1, off: o.t0 * 105 + l.off * 1.7, gap: 560, dir: -1, len: 30 }); });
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
  // Die übrigen Formen: eigene Zeit, Drehung und Öffnung. Bei „weniger Bewegung“ steht jeder Zustand als fertiges Bild
  let ph = 3, spin = 0.4, vs = 0.1, open = 0.1;
  function flow(o) {
    const S = o.st, dt = Math.min(o.dt, 0.05), lau = o.calm ? 0.45 * Math.max(S.listen, S.speak) : loud, aus = o.lit < 0.6, soll = aus ? 0 : 0.085 + S.listen * (0.44 + 0.10 * lau) + S.think * 0.17 + S.speak * (0.20 + 0.26 * lau + (o.calm ? 0 : (0.018 + 0.04 * lau) * Math.sin(beat * 1.7)));
    if (o.calm) { open = soll; return lau; }
    ph += dt * (0.05 + 0.27 * Math.min(1, S.listen + S.think + S.speak) + S.listen * 0.75 + S.think * 1.0 + S.speak * 1.35); vs += ((aus ? 0 : 0.05 + S.think * 0.75 + S.listen * 0.06) - vs) * Math.min(1, dt * 1.6); spin += vs * dt; open += (soll - open) * Math.min(1, dt * 8); return lau;
  }
  // ---------- Plasma: die Lichtbögen ----------
  let zeiger = null; const stoss = [0, 0], BO = [...Array(7)].map((_, i) => { const y = 1 - (2 * i + 1) / 7, r = Math.sqrt(1 - y * y), w = i * 2.39996; return { d: [r * Math.cos(w), y, r * Math.sin(w)], v: [0, 0, 0], s: 0.7, z: 0.8 }; }), BF = new Float32Array(28);
  function bogen(o, lau) {
    const S = o.st, dt = Math.min(o.dt, 0.05); if (!o.calm) {
      const q = zeiger && Math.hypot(...zeiger) < 1 ? [zeiger[0], zeiger[1], Math.sqrt(Math.max(0, 1 - zeiger[0] ** 2 - zeiger[1] ** 2))] : null, still = Math.max(0, 1 - S.listen - S.think - S.speak);
      BO.forEach((b, i) => {
        const f = [Math.sin(ph * 0.9 + i * 2.3) * 0.5 + stoss[0], 0.22 + Math.cos(ph * 0.7 + i * 1.7) * 0.5 + stoss[1], Math.sin(ph * 0.6 + i * 3.1) * 0.4 + S.listen * 1.5];
        for (const c of BO) if (c !== b) { const x = [0, 1, 2].map((k) => b.d[k] - c.d[k]), m = 0.05 + x[0] ** 2 + x[1] ** 2 + x[2] ** 2; for (let k = 0; k < 3; k++) f[k] += (x[k] / (m * Math.sqrt(m))) * 0.20; } // Gleiche Ladung stößt sich ab
        if (q) { const x = [0, 1, 2].map((k) => q[k] - b.d[k]), m = Math.hypot(...x); if (m < 1.25) for (let k = 0; k < 3; k++) f[k] += x[k] * 7 * (1.25 - m); }
        f[0] += S.think * 2.6 * b.d[2]; f[2] -= S.think * 2.6 * b.d[0]; // Denken: Die Bögen kreisen
        if (!q) for (let k = 0; k < 3; k++) f[k] *= 1 - 0.85 * still; // Mikrofon aus: nur ein sehr langsames Treiben
        const n = f[0] * b.d[0] + f[1] * b.d[1] + f[2] * b.d[2]; for (let k = 0; k < 3; k++) { b.v[k] += (f[k] - n * b.d[k] - b.v[k] * 2.1) * dt; b.d[k] += b.v[k] * dt; }
        const m = Math.hypot(...b.d); for (let k = 0; k < 3; k++) b.d[k] /= m;
        if (still < 0.5 && Math.random() < dt * (0.35 + S.speak * 1.6 + S.think * 0.8)) b.z = 0.25 + Math.random() * 0.95; if (still < 0.5 && Math.random() < dt * (0.06 + S.speak * 0.3)) { b.z = 0; }
        b.s += (b.z * (0.62 + 0.3 * S.listen + S.speak * (0.1 + 0.9 * lau) + S.think * 0.3) - b.s) * Math.min(1, dt * 5);
        if (b.z === 0 && b.s < 0.05) { const w = Math.random() * 6.283, y = Math.random() * 1.6 - 0.7, r = Math.sqrt(Math.max(0, 1 - y * y)); b.d = [r * Math.cos(w), y, r * Math.sin(w)]; b.v = [0, 0, 0]; b.z = 0.9; }
      }); const e = Math.exp(-dt * 4); stoss[0] *= e; stoss[1] *= e; }
    BO.forEach((b, i) => BF.set([...b.d, b.s], i * 4)); return BF;
  }
  // ---------- Partikel: Federn halten sie auf der Hülle, eine Strömung trägt sie, Reibung beruhigt sie ----------
  let wach = 0, SN = 0, SP = null, SV = null, SH = null, SB = null, sq = 0;
  function streu(n) { SN = n; SP = new Float32Array(n * 4); SV = new Float32Array(n * 3); SH = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), w = i * 2.3999632, k = i % 5 ? 1 : 0.35 + 0.4 * ((i * 0.618) % 1); SH.set([r * Math.cos(w), y, r * Math.sin(w), k], i * 4); SP.set([r * Math.cos(w) * 0.8 * k, y * 0.8 * k, r * Math.sin(w) * 0.8 * k, (i * 0.61803) % 1], i * 4); } SB ||= gl.createBuffer(); }
  function schwarm(o, lau, P) {
    const n = o.H < 30 ? 420 : o.H < 60 ? 1300 : 2600; if (SN !== n) streu(n); const S = o.st, steps = o.calm ? 0 : 1, dt = Math.min(o.dt, 0.04), t = ph, q = zeiger && Math.hypot(...zeiger) < 1.1 ? zeiger : null; wach = Math.min(1, S.listen + S.think + S.speak); sq += dt * (0.03 + 0.07 * wach + S.think * 0.35);
    const tn = Math.sin(0.22), tc = Math.cos(0.22), feder = 15 + 75 * S.think, reib = Math.exp(-dt * (2.6 + S.listen * 1.2));
    if (steps) for (let i = 0, a = 0, b = 0; i < n; i++, a += 4, b += 3) {
      let x = SP[a], y = SP[a + 1], z = SP[a + 2]; const k = SH[a + 3], l = Math.sqrt(x * x + y * y + z * z) || 1e-4, ux = x / l, uy = y / l, uz = z / l;
      // Ruheabstand: atmet leise, beim Zuhören laufen Ringe auf dich zu, beim Sprechen schlägt die Stimme Wellen in die Hülle
      let R = 0.80 * (k === 1 ? 1 : k) * (1 + 0.018 * Math.sin(t * 1.3 + k * 9)); const d = Math.acos(Math.max(-1, Math.min(1, uz)));
      R += S.listen * (-0.07 + (0.030 + 0.10 * lau) * Math.sin(d * 11 + t * 4)) + S.speak * (0.03 + 0.20 * lau) * Math.sin(3 * Math.atan2(ux, uz) + t * 2.2) * Math.sin(uy * 7 - t * 3.1);
      const fr = (R - l) * feder;
      // Die Strömung ist die Rotation eines Feldes und damit quellenfrei, deshalb klumpt nichts
      const f = 0.05 + 0.15 * wach + 0.14 * S.listen - S.think * 0.06 + S.speak * 0.5 * lau, gx = f * (Math.cos(y * 4.1 + t * 0.7) * 1.7 - Math.sin(z * 3.3 - t * 0.5) * 1.4), gy = f * (Math.cos(z * 3.7 - t * 0.6) * 1.6 - Math.sin(x * 4.3 + t * 0.4) * 1.5), gz = f * (Math.cos(x * 3.5 + t * 0.5) * 1.5 - Math.sin(y * 3.9 - t * 0.7) * 1.6);
      // Jedes Teilchen hängt locker an seinem Platz auf der sich drehenden Hülle. Beim Denken ziehen die Breitenkreise gegeneinander, die Kugel bleibt dabei ganz
      const hx = SH[a], hy = SH[a + 1], hz = SH[a + 2], dr = sq + S.think * 0.5 * Math.sin(t * 0.9 + hy * 4), c0 = Math.cos(dr), s0 = Math.sin(dr), rx = hx * c0 + hz * s0, rz = hz * c0 - hx * s0, m0 = 1 / Math.sqrt(rx * rx + hy * hy + rz * rz);
      const ox = rx * m0, oy = (hy * tc - rz * tn * 0.55 - ox * tn * 0.8) * m0, oz = rz * m0 * tc + hy * m0 * tn * 0.55, zug = 5.5 + S.think * 7 + S.listen * 5;
      let fx = ux * fr + gx + (ox * R - x) * zug, fy = uy * fr + gy + (oy * R - y) * zug, fz = uz * fr + gz + (oz * R - z) * zug;
      if (q) { const px = x - q[0], py = y - q[1], m = px * px + py * py; if (m < 0.16 && z > -0.2) { const s = (0.16 - m) * 70; fx += px * s; fy += py * s; fz -= s * 0.05; } }
      fx += stoss[0] * 1.6 * (1 + uz); fy += stoss[1] * 1.6 * (1 + uz);
      const vx = (SV[b] + fx * dt) * reib, vy = (SV[b + 1] + fy * dt) * reib, vz = (SV[b + 2] + fz * dt) * reib; SV[b] = vx; SV[b + 1] = vy; SV[b + 2] = vz; x += vx * dt; y += vy * dt; z += vz * dt; const e = Math.sqrt(x * x + y * y + z * z); if (e > 0.89) { const m = 0.89 / e; x *= m; y *= m; z *= m; } SP[a] = x; SP[a + 1] = y; SP[a + 2] = z;
    }
    const e = Math.exp(-dt * 4); stoss[0] *= e; stoss[1] *= e; const p = G.schwarm, U = p.U; gl.useProgram(p.p); gl.bindBuffer(gl.ARRAY_BUFFER, SB); gl.bufferData(gl.ARRAY_BUFFER, SP, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(p.a.p); gl.vertexAttribPointer(p.a.p, 4, gl.FLOAT, false, 0, 0);
    gl.uniform2f(U.S, w, h); gl.uniform2f(U.C, o.x, o.y); gl.uniform3fv(U.K, o.K); gl.uniform3fv(U.P0, P[0]); gl.uniform3fv(U.P1, P[1]); for (const [k, x] of Object.entries({ H: o.H * 1.1, gr: Math.max(2.2, o.H * 0.052) * dpr, on: o.on, amp: lau, day: o.day, lit: o.lit })) gl.uniform1f(U[k], x); gl.drawArrays(gl.POINTS, 0, n);
  }
  const mul = (x, y) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(x[i * 3] * y[j] + x[i * 3 + 1] * y[3 + j] + x[i * 3 + 2] * y[6 + j]); return r; };
  const Ry = (t) => [Math.cos(t), 0, Math.sin(t), 0, 1, 0, -Math.sin(t), 0, Math.cos(t)], Rx = (t) => [1, 0, 0, 0, Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t)];
  if (gl) {
    init();
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); on = false; onChange(); });
    cv.addEventListener('webglcontextrestored', () => { init(); onChange(); });
  }
  // Zeichnet der Prozessor statt einer Grafikkarte (virtuelle und sehr alte Rechner)?
  let weich = false; try { const e = gl?.getExtension('WEBGL_debug_renderer_info'); weich = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(String(gl?.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER))); } catch {}
  return {
    ok: () => on, weich: () => weich, busy: () => shots.length > 0 || swing.size > 0, strands, touch,
    size(W, H, r) { w = W; h = H; dpr = r; const x = Math.round(W * r), y = Math.round(H * r); if (cv.width !== x || cv.height !== y) { cv.width = x; cv.height = y; } },
    // Auftrag oder Ergebnis läuft als heller Lichtpuls durch die Faser und bringt sie zum Schwingen
    send(key, col, home) { const l = lines.find((x) => x.run && x.key === key); if (!on || !l || shots.length > 7) return; shots.push({ key, c: col, home, s: 0 }); pluck(l.dept, home ? 0.8 : 0.2, 3.4); },
    // Anstoßen mit der Hand: Der Kreisel nimmt den Schwung auf und läuft durch Reibung aus
    push(dx, dy) { vs = Math.max(-4, Math.min(4, vs + dx + dy * 0.5)); v[0] += dx; v[1] += dy; v[2] += (dx - dy) * 0.6; for (let i = 0; i < 3; i++) v[i] = Math.max(-5, Math.min(5, v[i])); stoss[0] += dx * 2.2; stoss[1] -= dy * 2.2; },
    // Zeiger über der Zentrale, von -1 bis 1, oder null: Das Plasma greift danach, die Teilchen weichen aus
    zeig(p) { zeiger = p; },
    // o: { x, y, H, t, t0, dt, amp, lit, on, K, st: { listen, think, speak }, ox, oy, low, calm }
    paint(o) {
      if (!on) return; if (o.form === 'schlicht' && (!o.kern || o.kern === 'flach')) { gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT); shots.length = 0; swing.clear(); return; } // „Schlicht“ zeichnet einen einfachen Kreis im Stil, hier bleibt es leer
      form = o.form in NR ? o.form : 'kreisel'; const will = o.kern in KERN ? o.kern : form;
      if (will !== kern) { kern = will; if ((kern in FORM || kern === 'schwarm') && G[kern] === undefined && !init(kern)) G[kern] = null; } // lässt sich eine Form hier nicht übersetzen, bleibt der Kreisel
      clock += o.dt; turn(o); const lau = flow(o);
      gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT); if (o.form === 'schlicht') { shots.length = 0; swing.clear(); } else drawWeb(o);
      if (o.y < -o.H * 1.1 || kern === 'flach') return; const P = o.plasma || [[0.55, 0.72, 1], [0.62, 0.42, 1]];
      if (kern === 'schwarm' && G.schwarm) return void schwarm(o, lau, P);
      if (G[kern]) {
        const g = G[kern], U = g.U; gl.useProgram(g.p); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(g.a.v); gl.vertexAttribPointer(g.a.v, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(U.S, w, h); gl.uniform2f(U.C, o.x, o.y); gl.uniform3fv(U.K, o.K); gl.uniform3fv(U.M0, o.metal[1]); gl.uniform3fv(U.M1, o.metal[0]); gl.uniform3f(U.Q, o.st.listen, o.st.think, o.st.speak);
        for (const [k, x] of Object.entries({ H: o.H, px: 1 / (o.H * dpr), on: o.on, amp: lau, lit: o.lit, day: o.day, rim: o.rim || 0.22, ph, G: spin % 6283.185, klein: o.H < 45 ? 1 : 0, auf: open })) gl.uniform1f(U[k], x);
        if (kern === 'plasma') { gl.uniform3fv(U.P0, P[0]); gl.uniform3fv(U.P1, P[1]); gl.uniform4fv(U['A[0]'], bogen(o, lau)); }
        return void gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      const g = G.gyro, U = g.U, r1 = Ry(a[0]), r2 = mul(r1, Rx(a[1])), r3 = mul(r2, Ry(a[2])); gl.useProgram(g.p); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(g.a.v); gl.vertexAttribPointer(g.a.v, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(U.S, w, h); gl.uniform2f(U.C, o.x, o.y); gl.uniform1f(U.H, o.H); gl.uniform1f(U.px, 1 / (o.H * dpr)); gl.uniform1f(U.on, o.on); gl.uniform1f(U.amp, o.amp); gl.uniform1f(U.lit, o.lit); gl.uniform1f(U.rc, rc); gl.uniform1f(U.day, o.day); gl.uniform3fv(U.K, o.K); gl.uniform3fv(U.M0, o.metal?.[1] || [0.6, 0.62, 0.66]); gl.uniform3fv(U.M1, o.metal?.[0] || [0.93, 0.81, 0.63]); gl.uniform1f(U.rim, o.rim || 0.22); // Metall der Ringe je Design, dunkel und hell
      gl.uniformMatrix3fv(U.A, false, r1); gl.uniformMatrix3fv(U.B, false, r2); gl.uniformMatrix3fv(U.D, false, r3); // zeilenweise übergeben = transponiert = Welt nach Ring
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
};
