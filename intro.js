/* University Guidance: opening film.
   Night over India, sunrise over the horizon, a pull-back to a real satellite Earth, light arcs to universities on six continents,
   then a dissolve into the home page. Everything is drawn in WebGL with a small HDR post chain (bloom, sun flare, grade, grain). */
(() => {
'use strict';
const root = document.documentElement, ov = document.getElementById('intro');
if (!ov || !root.classList.contains('intro')) return;
const T = window.__T, $ = s => ov.querySelector(s);
const FILM = 15500;                       /* ms */
let finished = false;
const DEST = [                            /* destination cities, all of them present in the university list */
  ['Dubai', 25.20, 55.27], ['Singapore', 1.35, 103.82], ['Hong Kong', 22.32, 114.17], ['Tokyo', 35.68, 139.69],
  ['Melbourne', -37.81, 144.96], ['Sydney', -33.87, 151.21], ['Nairobi', -1.29, 36.82], ['Cape Town', -33.92, 18.42],
  ['Zurich', 47.37, 8.54], ['Paris', 48.85, 2.35], ['London', 51.51, -0.13], ['São Paulo', -23.55, -46.63],
  ['Buenos Aires', -34.60, -58.38], ['Boston', 42.36, -71.06], ['Toronto', 43.66, -79.40], ['Stanford', 37.43, -122.17]];
const ORIGIN = ['India', 18.52, 73.86];
const CAPS = [
  [.025, 'University Guidance', 'Every journey begins somewhere.'],
  [.235, 'Beyond the campus', 'The world opens up.'],
  [.445, 'One connected world', '700+ universities. Six continents.'],
  [.655, 'Every destination', 'Within reach, from where you are.'],
  [.81, '', '']];

/* ---------- ending the film ---------- */
function restartHero() {
  document.querySelectorAll('#home .hb .w, #home .hb .r, #home .hb .f').forEach(e => { e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; });
}
function finish(quick) {
  if (finished) return; finished = true;
  try { sessionStorage.upoIntro = 1 } catch (e) {}
  try { if (/[?&]intro=1/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  document.querySelectorAll('header,main,footer').forEach(e => e.inert = false);
  ov.classList.add('out'); root.classList.remove('intro');
  if (!quick) restartHero();
  setTimeout(() => { ov.classList.remove('out'); ov.hidden = true; stop && stop(); }, quick ? 60 : 1300);
}
let stop = null;
if (!T || !T.WebGLRenderer) { finish(true); return; }
document.querySelectorAll('header,main,footer').forEach(e => e.inert = true);

/* ---------- renderer ---------- */
const cv = $('#ic');
let gl;
try { gl = new T.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) { finish(true); return; }
if (!gl.capabilities.isWebGL2) { finish(true); return; }
T.ColorManagement.enabled = false; gl.outputColorSpace = T.LinearSRGBColorSpace; gl.setClearColor(0x000000, 1);
const small = innerWidth < 761, low = small || (navigator.hardwareConcurrency || 8) <= 4;
const hdr = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
const R = 2.2, D2R = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, seg = (p, a, b) => ease(clamp((p - a) / (b - a)));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const v3 = (lat, lon, r = R) => new T.Vector3(r * Math.cos(lat * D2R) * Math.cos(lon * D2R), r * Math.sin(lat * D2R), -r * Math.cos(lat * D2R) * Math.sin(lon * D2R));

/* ---------- shader pieces ---------- */
const NOISE = `
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vnoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float cloudD(vec3 n,float time){
 float a=time*.011;n=vec3(n.x*cos(a)-n.z*sin(a),n.y,n.x*sin(a)+n.z*cos(a));
 vec3 p=n*4.6;vec3 w=vec3(vnoise(p*.7),vnoise(p*.7+5.2),vnoise(p*.7+9.7))-.5;
 float c=fbm(p+w*1.4)*.62+fbm(p*3.3+w)*.26+fbm(p*9.+w*.6)*.12;float lat=abs(n.y);
 return smoothstep(.52,.8,c+.08*cos(lat*8.)-.02);}
`;
const sun = new T.Vector3(0, 0, 1), U_time = { value: 0 }, U_close = { value: 1 };
const earthMat = new T.ShaderMaterial({
  uniforms: { day: { value: null }, night: { value: null }, aux: { value: null }, sun: { value: sun }, time: U_time, close: U_close, bump: { value: low ? 0 : 1 } },
  vertexShader: 'varying vec3 vP;varying vec2 vUv;void main(){vP=position;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 vP;varying vec2 vUv;uniform sampler2D day,night,aux;uniform vec3 sun;uniform float time,close,bump;${NOISE}
  void main(){
   vec3 N=normalize(vP),V=normalize(cameraPosition-vP);
   vec3 ds=texture2D(day,vUv).rgb,ax=texture2D(aux,vUv).rgb;float sea=smoothstep(.02,.18,ds.b-ds.r),wm=smoothstep(.35,.65,ax.g);
   float hgt=(ax.r*.95+dot(ds,vec3(.3,.59,.11))*.3)*(1.-wm*.92);
   vec2 dH=vec2(dFdx(hgt),dFdy(hgt))*.07*bump;vec3 q0=dFdx(vP),q1=dFdy(vP),r1=cross(q1,N),r2=cross(N,q0);float det=dot(q0,r1);
   vec3 Nn=normalize(abs(det)*N-sign(det)*(dH.x*r1+dH.y*r2));
   float ng=dot(N,sun),nl=dot(Nn,sun),lit=smoothstep(-.1,.3,ng);
   vec3 tint=mix(vec3(1.45,.58,.3),vec3(1.),smoothstep(-.02,.55,ng));
   vec3 alb=pow(ds,vec3(2.2));
   float det2=fbm(N*520.),det3=fbm(N*2100.);alb*=1.+(det2-.5)*.7*close*(1.-sea*.6)+(det3-.5)*.55*close*close*(1.-wm);
   vec3 col=alb*1.5*max(nl,0.)*tint*lit;
   col+=alb*vec3(.35,.5,1.)*.05*(1.-lit);
   vec3 H=normalize(sun+V);vec3 Nw=normalize(Nn+(vec3(fbm(N*700.+time*.04),fbm(N*700.+7.1),fbm(N*700.+13.3))-.5)*(.05+.1*close));float nh=max(dot(mix(Nn,Nw,wm),H),0.);
   col+=vec3(1.,.84,.62)*pow(nh,420.)*.32*wm*lit;
   col+=vec3(.1,.17,.34)*pow(1.-max(dot(Nn,V),0.),4.)*wm*lit*.9;
   float cs=cloudD(normalize(N+(sun-N*ng)*.03),time);col*=1.-.5*cs*lit;
   vec3 k=texture2D(night,vUv).rgb;float m=max(k.r,k.g);
   float city=smoothstep(.09,.62,m),haze=smoothstep(.06,.45,m)*.1;
   float sp=.55+.9*h31(vec3(vUv*7000.,floor(time*2.)));city*=mix(1.,sp,close);
   col+=(vec3(1.,.66,.32)*(city*(4.+close*5.)+haze*2.4))*(1.-lit)*(1.-cs*.7);
   float rim=pow(1.-max(dot(N,V),0.),3.4);col+=vec3(.22,.48,1.)*rim*(.05+.8*lit);
   gl_FragColor=vec4(col,1.);}`
});
const cloudMat = new T.ShaderMaterial({
  uniforms: { sun: { value: sun }, time: U_time },
  vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 vP;uniform vec3 sun;uniform float time;${NOISE}
  void main(){vec3 N=normalize(vP),V=normalize(cameraPosition-vP);float d=cloudD(N,time);if(d<.01)discard;
   float nl=dot(N,sun),lit=smoothstep(-.1,.3,nl);vec3 tint=mix(vec3(1.45,.6,.32),vec3(1.),smoothstep(-.02,.5,nl));
   vec3 c=vec3(.96,.98,1.)*(1.55*max(nl,0.)*tint*lit*mix(1.,.82,d)+.014);
   c+=vec3(.25,.45,1.)*pow(1.-max(dot(N,V),0.),3.)*.35*lit;
   float near=smoothstep(.45,1.4,length(cameraPosition)-2.2);gl_FragColor=vec4(c,d*.74*mix(.35,1.,near));}`,
  transparent: true, depthWrite: false
});
const atmoMat = new T.ShaderMaterial({
  uniforms: { c: { value: new T.Color('#5ea6ff') }, k: { value: 1.35 }, sun: { value: sun }, warm: { value: 1 } },
  vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader: `varying vec3 w;uniform vec3 c,sun;uniform float k,warm;void main(){
   vec3 d=normalize(w-cameraPosition);vec3 q=cameraPosition-d*dot(cameraPosition,d);float h=(length(q)/${R.toFixed(2)}-1.)/.3;
   float lit=smoothstep(-.3,.55,dot(normalize(q),sun));float toSun=pow(max(dot(d,sun),0.),6.);
   float g=(exp(-max(h,0.)*17.)*.8+exp(-max(h,0.)*5.)*.3)*(.06+lit+toSun*.5*warm)*smoothstep(1.,.5,h);
   vec3 col=mix(c,vec3(1.,.56,.26),clamp(toSun*exp(-h*8.)*warm*1.4,0.,1.));
   float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;g=max(0.,g+n*.01);
   gl_FragColor=vec4(col*g*k,1.);}`,
  side: T.BackSide, transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor
});

/* ---------- scene ---------- */
const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .02, 420);
const earth = new T.Mesh(new T.SphereGeometry(R, low ? 112 : 192, low ? 72 : 120), earthMat);
const clouds = new T.Mesh(new T.SphereGeometry(R * 1.011, low ? 96 : 160, low ? 64 : 100), cloudMat); clouds.renderOrder = 1;
const atmo = new T.Mesh(new T.SphereGeometry(R * 1.3, 96, 64), atmoMat); atmo.renderOrder = 2;
const dome = new T.Mesh(new T.SphereGeometry(250, 48, 32), new T.ShaderMaterial({
  uniforms: {}, side: T.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;${NOISE}void main(){vec3 n=normalize(d);float b=dot(n,normalize(vec3(.3,.85,.42)));float band=exp(-b*b*11.);
   float dust=fbm(n*5.)*.9+.1,st=fbm(n*11.+3.);vec3 col=mix(vec3(.16,.2,.36),vec3(.45,.34,.26),st)*band*(.2+dust)*.17;
   gl_FragColor=vec4(col,1.);}` })); dome.renderOrder = -3;
{ /* stars */
  const n = low ? 2200 : 4800, P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n), Q = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = new T.Vector3().randomDirection().multiplyScalar(200), b = Math.pow(Math.random(), 4), w = Math.random();
    P.set([v.x, v.y, v.z], i * 3); const lum = .35 + 1.9 * b; C.set([lum * (.8 + .25 * w), lum * .9, lum * (1.1 - .3 * w)], i * 3); S[i] = 1 + 2.4 * b; Q[i] = Math.random();
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('size', new T.BufferAttribute(S, 1)); g.setAttribute('seed', new T.BufferAttribute(Q, 1));
  var stars = new T.Points(g, new T.ShaderMaterial({ uniforms: { time: U_time, px: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute vec3 color;attribute float size,seed;uniform float time,px;varying vec3 c;varying float a;void main(){c=color;a=.8+.2*sin(time*(1.+seed*2.5)+seed*60.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size*px;}',
    fragmentShader: 'varying vec3 c;varying float a;void main(){float d=length(gl_PointCoord-.5);float f=smoothstep(.5,0.,d);gl_FragColor=vec4(c*a*f*f,1.);}' }));
  stars.frustumCulled = false; stars.renderOrder = -2;
}
scene.add(dome, stars, earth, clouds, atmo);

/* light arcs, markers, lift-off particles */
const arcOf = (A, B, color, width) => {
  const a = A.clone().normalize(), b = B.clone().normalize(), w = Math.max(a.angleTo(b), .001), pts = [], top = .03 + Math.min(.09 * w, .16);
  for (let i = 0; i <= 72; i++) { const t = i / 72, s = Math.sin(w); pts.push(a.clone().multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(b, Math.sin(t * w) / s).normalize().multiplyScalar(R * 1.004 + R * top * Math.sin(Math.PI * t))); }
  return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 90, width, 6), new T.ShaderMaterial({
    uniforms: { c: { value: new T.Color(color) }, head: { value: 0 }, t: { value: 0 }, o: { value: .6 } },
    vertexShader: 'varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying float u;uniform vec3 c;uniform float head,t,o;void main(){if(u>head)discard;
     float tip=smoothstep(.14,0.,head-u)*step(head,.999);float pulse=smoothstep(.1,0.,fract(t-u));
     gl_FragColor=vec4((c*(.5+o)+vec3(1.,.9,.7)*(tip*2.2+pulse*1.1))*(o*.7+tip+pulse*.8),1.);}`,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
};
const sprite = (draw, size = 64) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); return new T.CanvasTexture(c); };
const dotTex = sprite((c, s) => { const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, '#fff'); g.addColorStop(.2, 'rgba(255,255,255,.95)'); g.addColorStop(.35, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s); });
const ringTex = sprite((c, s) => { const g = c.createRadialGradient(s / 2, s / 2, s * .3, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.72, 'rgba(255,255,255,.9)'); g.addColorStop(.8, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s); }, 128);
const spr = (tex, col, pos) => { const m = new T.Sprite(new T.SpriteMaterial({ map: tex, color: new T.Color().setRGB(...col), blending: T.AdditiveBlending, depthWrite: false, transparent: true })); m.position.copy(pos); scene.add(m); return m; };
const home = v3(ORIGIN[1], ORIGIN[2], R * 1.004);
const marks = DEST.map((d, i) => { const pos = v3(d[1], d[2], R * 1.004);
  return { d, i, pos, dot: spr(dotTex, [3, 2.6, 1.8], v3(d[1], d[2], R * 1.012)), ring: spr(ringTex, [2.4, 2, 1.3], v3(d[1], d[2], R * 1.008)), arc: arcOf(home, v3(d[1], d[2]), '#ffc474', .0032) }; });
marks.forEach(k => scene.add(k.arc));
const kit = window.__PlaneKit ? window.__PlaneKit(T, { scene, sun, R, v3 }) : null;
const homeDot = spr(dotTex, [4, 3.2, 2], home), homeRing = spr(ringTex, [3, 2.4, 1.4], home);
{ /* points of light that lift off India and settle across the world */
  const N = low ? 900 : 2000, A = new Float32Array(N * 3), B = new Float32Array(N * 3), S = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = v3(ORIGIN[1] + (Math.random() - .35) * 30, ORIGIN[2] + (Math.random() - .5) * 42, R * (1.004 + Math.random() * .1));
    const b = new T.Vector3().randomDirection().multiplyScalar(R * (1.05 + Math.random() * .38)); A.set(a.toArray(), i * 3); B.set(b.toArray(), i * 3); S[i] = Math.random();
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(A, 3)); g.setAttribute('b', new T.BufferAttribute(B, 3)); g.setAttribute('s', new T.BufferAttribute(S, 1));
  var pm = new T.ShaderMaterial({ uniforms: { m: { value: 0 }, o: { value: 0 }, t: { value: 0 }, px: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute vec3 b;attribute float s;uniform float m,t,px;varying float a;void main(){float k=smoothstep(s*.4,.6+s*.4,m);vec3 p=mix(position,b,k);p=normalize(p)*(mix(length(position),length(b),k)+sin(k*3.14159)*.55);vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp(px*(.6+s*1.2)*3.2/-q.z,1.,px*3.4);a=.4+.6*abs(sin(t*.8+s*40.));}',
    fragmentShader: 'uniform float o;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.8,.5)*1.8*smoothstep(.5,0.,d)*a*o,1.);}' });
  var pts = new T.Points(g, pm); pts.frustumCulled = false; scene.add(pts);
}

/* ---------- post chain ---------- */
const FS = 'varying vec2 vUv;';
const quadGeo = new T.BufferGeometry(); quadGeo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); quadGeo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const quad = new T.Mesh(quadGeo, null); quad.frustumCulled = false; const qScene = new T.Scene(); qScene.add(quad); const qCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const pmat = (frag, uniforms) => new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: FS + frag, depthTest: false, depthWrite: false });
const matBright = pmat(`uniform sampler2D t;uniform vec2 tx;void main(){vec3 s=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i/2)-.5)*tx*1.5;vec3 c=texture2D(t,vUv+o).rgb;float l=max(c.r,max(c.g,c.b));s+=c*clamp((l-1.)/1.2,0.,1.)*1.2;}gl_FragColor=vec4(s*.25,1.);}`, { t: { value: null }, tx: { value: new T.Vector2() } });
const matDown = pmat(`uniform sampler2D t;uniform vec2 tx;void main(){vec3 s=texture2D(t,vUv+tx*vec2(-.5,-.5)).rgb+texture2D(t,vUv+tx*vec2(.5,-.5)).rgb+texture2D(t,vUv+tx*vec2(-.5,.5)).rgb+texture2D(t,vUv+tx*vec2(.5,.5)).rgb;gl_FragColor=vec4(s*.25,1.);}`, { t: { value: null }, tx: { value: new T.Vector2() } });
const matBlur = pmat(`uniform sampler2D t;uniform vec2 d;void main(){vec3 s=texture2D(t,vUv).rgb*.227027;vec2 o1=d*1.3846154,o2=d*3.2307692;s+=(texture2D(t,vUv+o1).rgb+texture2D(t,vUv-o1).rgb)*.3162162;s+=(texture2D(t,vUv+o2).rgb+texture2D(t,vUv-o2).rgb)*.0702703;gl_FragColor=vec4(s,1.);}`, { t: { value: null }, d: { value: new T.Vector2() } });
const U_c = { tS: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, sunUV: { value: new T.Vector2(.5, .5) }, sunVis: { value: 0 }, fade: { value: 0 }, time: { value: 0 }, asp: { value: 1 }, res: { value: new T.Vector2(1, 1) }, expo: { value: 1 }, bloomK: { value: 1 } };
const matComp = pmat(`uniform sampler2D tS,b1,b2,b3;uniform vec2 sunUV,res;uniform float sunVis,fade,time,asp,expo,bloomK;
 float hh(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
 vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
 void main(){vec2 uv=vUv,c=uv-.5;float ca=dot(c,c)*.007;
  vec3 s=vec3(texture2D(tS,uv+c*ca).r,texture2D(tS,uv).g,texture2D(tS,uv-c*ca).b);
  vec3 bl=(texture2D(b1,uv).rgb*.55+texture2D(b2,uv).rgb*.5+texture2D(b3,uv).rgb*.6)*bloomK;
  vec2 d=uv-sunUV;d.x*=asp;float r=length(d);
  vec3 fl=vec3(1.,.7,.42)*(exp(-r*4.2)*.5+exp(-r*17.)*1.1+exp(-r*90.)*2.4);
  fl+=vec3(.55,.72,1.)*exp(-abs(d.y)*60.)*exp(-abs(d.x)*2.6)*.55;
  for(int i=1;i<4;i++){float f=float(i);vec2 g=sunUV+(vec2(.5)-sunUV)*(1.+f*.55);vec2 e=uv-g;e.x*=asp;float q=length(e);
   fl+=mix(vec3(.3,.55,1.),vec3(1.,.5,.25),f/3.)*smoothstep(.05+.02*f,.0,q)*.07/f;}
  vec3 col=(s+bl+fl*sunVis)*expo;col=aces(col);
  col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,1.08);col*=vec3(.98,1.,1.04);
  float v=smoothstep(1.05,.25,length(c*vec2(1.,.85)*1.25));col*=mix(.58,1.,v);
  col=pow(col,vec3(1./2.2));
  col+=(hh(uv*res+fract(time)*61.)-.5)*.045*(1.-col*.6);
  gl_FragColor=vec4(col*fade,1.);}`, U_c);

let W = 1, H = 1, bw = 1, bh = 1, rts = null;
const mkRT = (w, h, o) => new T.WebGLRenderTarget(w, h, Object.assign({ type: hdr ? T.HalfFloatType : T.UnsignedByteType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }, o));
function build() {
  if (rts) Object.values(rts).forEach(r => r.dispose());
  rts = { s: mkRT(bw, bh, { depthBuffer: true, samples: low ? 0 : 4 }) };
  [['a', 4], ['b', 8], ['c', 16]].forEach(([k, f]) => { const w = Math.max(2, bw / f | 0), h = Math.max(2, bh / f | 0); rts[k] = mkRT(w, h); rts[k + 't'] = mkRT(w, h); });
}
const pass = (m, to) => { quad.material = m; gl.setRenderTarget(to); gl.render(qScene, qCam); };
function post() {
  gl.setRenderTarget(rts.s); gl.render(scene, cam);
  const s = rts.s.texture, lv = [['a', rts.a, rts.at], ['b', rts.b, rts.bt], ['c', rts.c, rts.ct]];
  matBright.uniforms.t.value = s; matBright.uniforms.tx.value.set(1 / bw, 1 / bh); pass(matBright, rts.a);
  let prev = rts.a;
  lv.forEach(([k, A, B], i) => {
    if (i) { matDown.uniforms.t.value = prev.texture; matDown.uniforms.tx.value.set(1 / prev.width, 1 / prev.height); pass(matDown, A); }
    matBlur.uniforms.t.value = A.texture; matBlur.uniforms.d.value.set(1 / A.width, 0); pass(matBlur, B);
    matBlur.uniforms.t.value = B.texture; matBlur.uniforms.d.value.set(0, 1 / A.height); pass(matBlur, A); prev = A;
  });
  U_c.tS.value = s; U_c.b1.value = rts.a.texture; U_c.b2.value = rts.b.texture; U_c.b3.value = rts.c.texture; pass(matComp, null);
}

/* ---------- camera path ---------- */
const port = { cx: .5, cy: .5 }; let keys = [];
const ln = Math.log;
function makeKeys() {
  const land = W > H * .95, px = land ? Math.min(H * .84, W * .5) : Math.min(W * .94, H * .46), fov = 30;
  const finalAlt = R * H / (px * Math.tan(fov / 2 * D2R)) - R, midAlt = finalAlt * .5;
  /* t, camLat, camLon, ln(alt), tgtLat, tgtLon, tgtK, fov, roll, sunLon, sunLat */
  keys = [
    [0.00, 4, 50, ln(.30), 14, 84, 1.0, 46, -5, 208, -22],
    [0.17, 8, 60, ln(.22), 18, 82, 1.0, 42, -3, 166, -20],
    [0.36, 13, 68, ln(.45), 17, 77, .95, 38, -1, 132, -19],
    [0.56, 17, 72, ln(1.5), 15, 73, .55, 34, 0, 102, -18],
    [0.78, 20, 56, ln(midAlt), 12, 50, 0, 31, 0, 60, -18],
    [1.00, 20, 8, ln(finalAlt), 0, 0, 0, fov, 0, 10, -18]];
  port.cx = land ? .67 : .5; port.cy = land ? .5 : .38;
}
function hermite(p) {
  let i = 0; while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], s = clamp((p - a[0]) / h), s2 = s * s, s3 = s2 * s, out = [];
  const tg = (j, k) => (j === 0 || j === keys.length - 1) ? 0 : (keys[j + 1][k] - keys[j - 1][k]) / (keys[j + 1][0] - keys[j - 1][0]);
  for (let k = 1; k < a.length; k++) out.push((2 * s3 - 3 * s2 + 1) * a[k] + (s3 - 2 * s2 + s) * h * tg(i, k) + (-2 * s3 + 3 * s2) * b[k] + (s3 - s2) * h * tg(i + 1, k));
  return out;
}

/* ---------- labels and captions ---------- */
const labs = $('#il'); const tags = [{ pos: home, t: ORIGIN[0], from: .3, to: .62, home: 1 }, ...marks.map((k, i) => ({ pos: k.pos, t: k.d[0], from: .6 + i * .0095 + .1, to: 2, k }))];
tags.forEach(g => { g.el = document.createElement('div'); g.el.className = 'il' + (g.home ? ' home' : ''); g.el.innerHTML = '<i></i><span></span>'; g.el.lastChild.textContent = g.t; g.el.style.opacity = 0; labs.append(g.el); });
const capEl = $('#icap'), titleEl = $('#ititle'); let ci = -1, scr = new T.Vector3(), tmp = new T.Vector3();
function captions(p) {
  const i = CAPS.findLastIndex(c => p >= c[0]);
  if (i !== ci) { ci = i; capEl.style.opacity = 0; capEl.classList.remove('on'); setTimeout(() => { if (ci === i && CAPS[i] && CAPS[i][1]) { capEl.children[0].textContent = CAPS[i][1]; capEl.children[1].textContent = CAPS[i][2]; capEl.classList.add('on'); capEl.style.opacity = 1; } }, i ? 420 : 80); }
  titleEl.classList.toggle('on', p >= CAPS[4][0]);
}

/* ---------- frame ---------- */
const sunPt = new T.Vector3(), sunDir = new T.Vector3(); let time = 0;
function pose(p, t) {
  const k = hermite(p), alt = Math.exp(k[2]);
  const dr = .3 + alt * .55, drift = new T.Vector3(Math.sin(t * .43) * .5 + Math.sin(t * 1.21 + 1.3) * .25, Math.sin(t * .37 + 2.1) * .5 + Math.sin(t * .93) * .25, Math.sin(t * .31 + .4) * .4).multiplyScalar(.011 * dr);
  cam.position.copy(v3(k[0], k[1], R + alt)).add(drift);
  const tg = v3(k[3], k[4], R * k[5]); cam.up.set(0, 1, 0); cam.lookAt(tg.add(drift.clone().multiplyScalar(-.6)));
  cam.rotateZ((k[7] + Math.sin(t * .27) * .35 * Math.min(1, 1.4 - p)) * D2R);
  cam.fov = k[6]; cam.near = Math.max(.012, alt * .12); cam.aspect = W / H;
  const fr = seg(p, .72, .985), cx = lerp(.5, port.cx, fr) * W, cy = lerp(.5, port.cy, fr) * H;
  cam.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  sunDir.copy(v3(k[9], k[8], 1)).normalize(); sun.copy(sunDir);
  U_close.value = 1 - sstep(.22, .62, p);
  atmoMat.uniforms.warm.value = 1 - sstep(.3, .72, p) * .55;
  U_time.value = t; U_c.time.value = t; stars.material.uniforms.px.value = gl.getPixelRatio() * (low ? 1.1 : 1.25);
  /* sun position and how much of it clears the limb */
  sunPt.copy(cam.position).addScaledVector(sunDir, 100).project(cam);
  const c = cam.position, tc = -c.dot(sunDir), dist = tc > 0 ? tmp.copy(c).addScaledVector(sunDir, tc).length() : 99;
  const vis = sstep(R * .985, R * 1.06, dist) * (sunPt.z < 1 && cam.getWorldDirection(tmp).dot(sunDir) > .25 ? 1 : 0) * sstep(.25, .55, tmp.dot(sunDir)) * sstep(1.9, 1.05, Math.max(Math.abs(sunPt.x), Math.abs(sunPt.y)));
  U_c.sunUV.value.set(sunPt.x * .5 + .5, sunPt.y * .5 + .5); U_c.sunVis.value = vis * (1 - sstep(.5, .78, p)) * .85; U_c.asp.value = W / H;
  U_c.fade.value = sstep(0, .045, p) * (1 - 0 * p); U_c.expo.value = lerp(1.18, 1.0, sstep(.1, .6, p)); U_c.bloomK.value = lerp(1.35, 1.0, sstep(.2, .7, p));
  /* effects */
  pm.uniforms.m.value = seg(p, .3, .66); pm.uniforms.o.value = seg(p, .2, .33) * (1 - .7 * seg(p, .66, .9)); pm.uniforms.t.value = t; pm.uniforms.px.value = gl.getPixelRatio();
  stars.rotation.y = t * .0015;
  marks.forEach((k2, j) => {
    const a0 = .6 + j * .0095, g = seg(p, a0, a0 + .13), arr = seg(p, a0 + .115, a0 + .16), n = k2.arc.material.uniforms;
    k2.arc.visible = g > 0; n.head.value = g; n.t.value = t * .15 + j * .37; n.o.value = .5 * (1 - .25 * seg(p, .9, 1));
    const dd = cam.position.distanceTo(k2.pos); k2.dot.scale.setScalar(.0001 + dd * (.011 + .004 * Math.sin(t * 2.2 + j)) * arr); k2.dot.material.opacity = arr;
    const rp = clamp((p - (a0 + .118)) / .09); k2.ring.visible = rp > 0 && rp < 1; k2.ring.scale.setScalar(dd * (.012 + rp * .07)); k2.ring.material.opacity = (1 - rp) * (1 - rp) * .9;
  });
  if (kit) kit.update([ORIGIN[1], ORIGIN[2]], [DEST[10][1], DEST[10][2]], seg(p, .69, .985), seg(p, .69, .72) * (1 - seg(p, .985, 1)), cam.position, t);
  const hd = cam.position.distanceTo(home), hp = seg(p, .26, .46); homeDot.scale.setScalar(.0001 + hd * (.016 + .004 * Math.sin(t * 2.4)) * hp); homeDot.material.opacity = hp * (1 - .5 * seg(p, .7, .95));
  const hr = (t * .55) % 1; homeRing.visible = hp > .2; homeRing.scale.setScalar(hd * (.014 + hr * .06)); homeRing.material.opacity = (1 - hr) * (1 - hr) * hp * .8;
  /* labels */
  const used = [];
  tags.forEach(g => {
    const on = p > g.from && p < g.to; scr.copy(g.pos).project(cam);
    const face = tmp.copy(g.pos).normalize().dot(cam.position.clone().sub(g.pos).normalize());
    const x = (scr.x * .5 + .5) * W, y = (1 - (scr.y * .5 + .5)) * H, w = g.el.offsetWidth || 70;
    let px = clamp(x - 5, 6, W - w - 22), py = y - 30;
    for (const u of used) if (Math.abs(u[0] - px) < (u[2] + w) / 2 + 10 && Math.abs(u[1] - py) < 24) py = u[1] + 26;
    used.push([px, py, w]);
    g.el.style.transform = `translate(${px}px,${py}px)`; g.el.style.opacity = on && scr.z < 1 ? clamp((face - .12) * 5) * (g.k ? seg(p, g.from, g.from + .04) : seg(p, g.from, g.from + .03)) * (1 - seg(p, g.to - .04, g.to)) : 0;
  });
  ov.style.setProperty('--bar', (lerp(W > H ? .115 : .075, 0, seg(p, .8, .975)) * 100).toFixed(2) + '%');
  $('#ip i').style.transform = `scaleX(${p})`;
  captions(p);
}
function size() {
  W = ov.clientWidth || innerWidth; H = ov.clientHeight || innerHeight;
  let pr = Math.min(devicePixelRatio || 1, low ? 1.5 : 2); while (W * H * pr * pr > (low ? 1.7e6 : 3.9e6) && pr > .75) pr -= .125;
  gl.setPixelRatio(pr); gl.setSize(W, H, false); const v = new T.Vector2(); gl.getDrawingBufferSize(v); bw = v.x; bh = v.y; U_c.res.value.set(bw, bh); build(); makeKeys();
}
new ResizeObserver(() => { size(); }).observe(ov); size();

/* ---------- playback ---------- */
let p = 0, playing = false, skipFrom = null, skipT = 0, last = performance.now(), raf = 0, ready = false, endT = 0, shown = false;
const skipBtn = $('#iskip');
function skip() { if (!finished && skipFrom === null && ready) { skipFrom = p; skipT = 0; } }
skipBtn.onclick = skip; addEventListener('keydown', e => { if (!finished && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); skip(); } });
function tick(now) {
  raf = requestAnimationFrame(tick); const dt = Math.min((now - last) / 1000, .1); last = now;
  if (window.__hold || !ready) return;
  time += dt;
  if (playing) {
    if (skipFrom === null) p = Math.min(time * 1000 / FILM, 1); else { skipT += dt; p = lerp(skipFrom, 1, ease(Math.min(skipT / .9, 1))); }
    if (p >= 1) { playing = false; finish(); }
  }
  pose(p, time); post();
  if (!shown) { shown = true; ov.classList.add('go'); skipBtn.focus({ preventScroll: true }); }
}
stop = () => { cancelAnimationFrame(raf); try { gl.dispose(); rts && Object.values(rts).forEach(r => r.dispose()); } catch (e) {} };
window.__introAt = q => { window.__hold = 1; p = q; time = q * FILM / 1000; ov.classList.add('go'); pose(p, time); post(); return gl.info.render.calls; };

/* ---------- load assets, then play ---------- */
const load = new T.TextureLoader(), tex = u => new Promise((res, rej) => load.load(u, t => { t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; res(t); }, undefined, rej));
const giveUp = setTimeout(() => { if (!ready) finish(true); }, 14000);
Promise.all([tex('day.jpg'), tex('night.jpg'), tex('aux.jpg')]).then(([d, n, a]) => {
  earthMat.uniforms.aux.value = a;
  earthMat.uniforms.day.value = d; earthMat.uniforms.night.value = n;
  clearTimeout(giveUp); ready = true; playing = true; time = 0; last = performance.now(); window.__introReady = 1;
}).catch(() => finish(true));
requestAnimationFrame(tick);
})();
