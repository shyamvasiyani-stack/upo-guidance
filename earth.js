/* Scroll-driven Earth. One fixed WebGL canvas; every section of the page is a camera state, blended as you scroll. */
(() => {
'use strict';
const root = document.documentElement, isHome = () => !location.hash.replace(/^#\/?/, '');
function engine(T) {
const cv = document.getElementById('earth');
const fail = () => { window.__flyFail = 1; root.classList.add('nogl'); root.classList.remove('fly', 'flyp'); };
if (!T || !T.WebGLRenderer || !cv) { fail(); return; }
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const DEST = [
  ['Dubai', 25.20, 55.27], ['Singapore', 1.35, 103.82], ['Hong Kong', 22.32, 114.17], ['Tokyo', 35.68, 139.69],
  ['Melbourne', -37.81, 144.96], ['Sydney', -33.87, 151.21], ['Nairobi', -1.29, 36.82], ['Cape Town', -33.92, 18.42],
  ['Zurich', 47.37, 8.54], ['Paris', 48.85, 2.35], ['London', 51.51, -0.13], ['São Paulo', -23.55, -46.63],
  ['Buenos Aires', -34.60, -58.38], ['Boston', 42.36, -71.06], ['Toronto', 43.66, -79.40], ['Stanford', 37.43, -122.17]];
const ORIGIN = ['India', 18.52, 73.86];
/* ---------- renderer ---------- */
let gl;
try { gl = new T.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) { fail(); return; }
if (!gl.capabilities.isWebGL2) { fail(); return; }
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


/* ---------- scene states ---------- */
const F = ['camLat', 'camLon', 'lnAlt', 'tgtLat', 'tgtLon', 'tgtK', 'fov', 'cx', 'cy', 'sunLon', 'sunLat', 'expo', 'av', 'lab', 'jw'];
let curKey = 'hero', land = true, scenes = [], S = {}, cur = null, tgt = null;
const RAW = {
  world:   { lat: 22, lon: 30, d: .8, dp: .7, sl: 8, av: .8, lab: 0 },
  logos:   { lat: 20, lon: 60, d: 1.3, dp: 1.1, sl: 20, expo: .1, av: 0, lab: 0 },
  hero:    { lat: 20, lon: 8,   d: .86, dp: .9,  sl: 10,  av: 1,  lab: 1 },
  na:      { lat: 34, lon: -98, d: 1.02, dp: .95, sl: -150, av: .5, lab: 1 },
  sa:      { lat: -12, lon: -58, d: 1.02, dp: .95, sl: -110, av: .5, lab: 1 },
  eu:      { lat: 47, lon: 12,  d: 1.02, dp: .95, sl: -42, av: .5, lab: 1 },
  af:      { lat: 4, lon: 22,   d: 1.02, dp: .95, sl: -32,  av: .5, lab: 1 },
  as:      { lat: 30, lon: 95,  d: 1.02, dp: .95, sl: 42,  av: .5, lab: 1 },
  oc:      { lat: -25, lon: 140, d: 1.02, dp: .95, sl: 86, av: .5, lab: 1 },
  guide:   { lat: 18, lon: 40,  d: .62, dp: .55, cx: .86, cxp: .78, cy: .3, cyp: .12, sl: 10, expo: .6, av: .25, lab: 0 },
  journey: { lat: 33, lon: 38,  d: .86, dp: .8, cx: .72, cyp: .26, sl: 0, av: .4, lab: 1, labp: 0, jw: 1 },
  connect: { lat: 6, lon: 58, alt: .27, tl: 16, tn: 84, tk: 1, fov: 44, cx: .5, cy: .5, cxp: .5, cyp: .5, sl: 160, sla: -20, expo: 1.15, av: 0, lab: 0 }
};
function build_states() {
  S = {};
  for (const k in RAW) {
    const r = RAW[k], fov = r.fov || 30, px = land ? (r.d || 1) * H : (r.dp || r.d || 1) * W;
    const alt = r.alt || (R * H / (px * Math.tan(fov / 2 * D2R)) - R);
    S[k] = [r.lat, r.lon, Math.log(alt), r.tl || 0, r.tn || 0, r.tk || 0, fov,
      land ? (r.cx ?? .68) : (r.cxp ?? .5), land ? (r.cy ?? .5) : (r.cyp ?? .3), r.sl, r.sla ?? -16, r.expo ?? 1, r.av ?? 1, land ? (r.lab ?? 1) : (r.labp ?? r.lab ?? 1), r.jw ?? 0];
  }
}
const labs = document.getElementById('labels');
const tags = DEST.map((d, i) => ({ pos: v3(d[1], d[2], R * 1.004), el: Object.assign(document.createElement('div'), { className: 'il', innerHTML: '<span></span><i></i>' }) }));
tags.forEach((g, i) => { g.el.firstChild.textContent = DEST[i][0]; g.el.style.opacity = 0; labs.append(g.el); });

function size() {
  const nw = innerWidth, nh = innerHeight;
  if (W > 1 && nw === W && Math.abs(nh - H) < 140) return;
  W = nw; H = nh; land = W > H * .95;
  let pr = Math.min(devicePixelRatio || 1, low ? 1.5 : 2); while (W * H * pr * pr > (low ? 1.7e6 : 3.9e6) && pr > .75) pr -= .125;
  gl.setPixelRatio(pr); gl.setSize(W, H, false); const v = new T.Vector2(); gl.getDrawingBufferSize(v); bw = v.x; bh = v.y; U_c.res.value.set(bw, bh); build(); build_states(); layout();
}
let tops = [], jTop = 0, jH = 1;
function layout() {
  scenes = [...document.querySelectorAll('[data-scene]')].filter(e => e.offsetParent !== null);
  tops = scenes.map(e => e.getBoundingClientRect().top + scrollY);
  const j = document.querySelector('[data-scene="journey"]'); if (j) { jTop = j.getBoundingClientRect().top + scrollY; jH = j.offsetHeight; }
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function target() {
  if (!scenes.length) return cur || S.hero;
  const y = scrollY + H * .5; let i = 0; while (i < tops.length - 1 && y >= tops[i + 1]) i++;
  curKey = scenes[i].dataset.scene;
  const gs = e => S[e.dataset.scene] || S.hero, A = gs(scenes[i]), B = gs(scenes[Math.min(i + 1, scenes.length - 1)]);
  const span = (tops[i + 1] ?? tops[i] + 1) - tops[i], t = i === tops.length - 1 ? 0 : smooth(.42, 1, (y - tops[i]) / span);
  return A.map((a, k) => lerp(a, B[k], t));
}

/* ---------- frame ---------- */
const sunDir = new T.Vector3(), sunPt = new T.Vector3(), tmp = new T.Vector3(), scr = new T.Vector3(); let time = 0;
function pose(t) {
  const k = cur, alt = Math.exp(k[2]);
  const dr = .3 + alt * .5, drift = new T.Vector3(Math.sin(t * .43) * .5 + Math.sin(t * 1.21 + 1.3) * .25, Math.sin(t * .37 + 2.1) * .5 + Math.sin(t * .93) * .25, Math.sin(t * .31 + .4) * .4).multiplyScalar(reduce ? 0 : .008 * dr);
  const slow = reduce ? 0 : Math.sin(t * .06) * 2.5;
  cam.position.copy(v3(k[0], k[1] + slow, R + alt)).add(drift);
  cam.up.set(0, 1, 0); cam.lookAt(v3(k[3], k[4], R * k[5]).add(drift.clone().multiplyScalar(-.6)));
  cam.fov = k[6]; cam.near = Math.max(.012, alt * .12); cam.aspect = W / H;
  const cx = k[7] * W, cy = k[8] * H; cam.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  sunDir.copy(v3(k[10], k[9], 1)).normalize(); sun.copy(sunDir);
  U_close.value = 1 - sstep(.22, .9, alt); atmoMat.uniforms.warm.value = 1 - sstep(.3, 1.4, alt) * .55;
  U_time.value = t; U_c.time.value = t; stars.material.uniforms.px.value = gl.getPixelRatio() * (low ? 1.1 : 1.25); stars.rotation.y = t * .0015;
  sunPt.copy(cam.position).addScaledVector(sunDir, 100).project(cam);
  const c = cam.position, tc = -c.dot(sunDir), dist = tc > 0 ? tmp.copy(c).addScaledVector(sunDir, tc).length() : 99;
  const vis = sstep(R * .985, R * 1.06, dist) * (sunPt.z < 1 && cam.getWorldDirection(tmp).dot(sunDir) > .25 ? 1 : 0) * sstep(.25, .55, tmp.dot(sunDir)) * sstep(1.9, 1.05, Math.max(Math.abs(sunPt.x), Math.abs(sunPt.y)));
  U_c.sunUV.value.set(sunPt.x * .5 + .5, sunPt.y * .5 + .5); U_c.sunVis.value = vis * .85 * sstep(1.4, .5, alt); U_c.asp.value = W / H;
  U_c.fade.value = ready ? 1 : 0; U_c.expo.value = k[11]; U_c.bloomK.value = 1;
  pm.uniforms.o.value = 0;
  if (kit) {
    const ROUTE = { hero: 10, logos: 10, world: 10, na: 13, sa: 11, eu: 9, af: 6, as: 3, oc: 5, guide: 0, journey: 10, connect: -1 }, di = ROUTE[curKey] ?? 10;
    if (fl.key !== curKey) { fl.key = curKey; fl.t0 = t - (window.__planeAt || 0) * 11; }
    if (di < 0) kit.update([0, 0], [0, 1], 0, 0, cam.position, t);
    else {
      const jr = curKey === 'journey', ph = ((t - fl.t0) / 11) % 1.5, uu = jr ? clamp((scrollY + H * .6 - jTop) / Math.max(1, jH * .8)) * .985 : Math.min(ph, 1.2);
      const al = jr ? clamp(uu * 12) : clamp(ph * 8) * clamp((1.04 - ph) * 8);
      kit.update([ORIGIN[1], ORIGIN[2]], [DEST[di][1], DEST[di][2]], Math.min(uu, 1), al, cam.position, t);
    }
  }
  const av = clamp(k[12]), jw = clamp(k[14]), jp = clamp((scrollY + H * .6 - jTop) / Math.max(1, jH * .8));
  marks.forEach((m, j) => {
    const n = m.arc.material.uniforms, isL = DEST[j][0] === 'London';
    n.head.value = isL ? lerp(1, jp, jw) : 1; m.arc.visible = av > .02 && n.head.value > .001;
    n.t.value = t * .15 + j * .37; n.o.value = isL ? lerp(.5 * av, 1, jw) : .5 * av;
    const dd = cam.position.distanceTo(m.pos); m.dot.scale.setScalar(.0001 + dd * (.011 + .004 * Math.sin(t * 2.2 + j)) * av); m.dot.material.opacity = av; m.ring.visible = false;
  });
  homeDot.scale.setScalar(.0001 + cam.position.distanceTo(home) * (.016 + .004 * Math.sin(t * 2.4)) * av); homeDot.material.opacity = av; homeRing.visible = false;
  const used = [], lab = clamp(k[13]);
  tags.forEach(g => {
    scr.copy(g.pos).project(cam); const face = tmp.copy(g.pos).normalize().dot(cam.position.clone().sub(g.pos).normalize());
    const x = (scr.x * .5 + .5) * W, y = (1 - (scr.y * .5 + .5)) * H, w = g.el.offsetWidth || 70;
    let px = clamp(x - 5, 6, W - w - 22), py = y - 30; for (const u of used) if (Math.abs(u[0] - px) < (u[2] + w) / 2 + 10 && Math.abs(u[1] - py) < 24) py = u[1] + 26; used.push([px, py, w]);
    g.el.style.transform = `translate(${px}px,${py}px)`; g.el.style.opacity = scr.z < 1 ? clamp((face - .12) * 5) * lab : 0;
  });
}


function adopt() {
  const f = document.querySelector('#home .hero .f'), ls = document.getElementById('logosec');
  if (ls) { ls.hidden = false; if (f && !ls.contains(f)) ls.append(f); }
}
function setActive() {
  active = isHome() && ready; root.classList.toggle('fly', active);
  if (active) { layout(); [60, 350, 1200].forEach(ms => setTimeout(layout, ms)); if (cur) { tgt = target(); } }
}
addEventListener('hashchange', () => setActive());
/* ---------- loop ---------- */
const fl = { key: null, t0: 0 };
let ready = false, active = false, last = performance.now(), hold = false;
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min((now - last) / 1000, .1); last = now;
  if (hold || document.hidden || !ready || !active || !scenes.length) return; time += dt;
  tgt = target(); if (!cur || reduce) cur = tgt.slice(); else { const kk = 1 - Math.exp(-dt * 3.2); for (let i = 0; i < cur.length; i++) cur[i] += (tgt[i] - cur[i]) * kk; }
  pose(time); post();
}
window.__snap = y => { hold = true; scrollTo({ top: y, behavior: 'instant' }); layout(); tgt = target(); cur = tgt.slice(); pose(1.5); post(); return [...cur].map(v => +v.toFixed(2)); };
window.__tops = () => (layout(), tops);
new ResizeObserver(() => { size(); layout(); }).observe(document.body); addEventListener('resize', size); addEventListener('load', layout); size();
const load = new T.TextureLoader(), tex = u => new Promise((res, rej) => load.load(u, t => { t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.minFilter = T.LinearMipmapLinearFilter; res(t); }, undefined, rej));
setTimeout(() => { if (!ready) fail(); }, 16000);
Promise.all([tex('day.jpg'), tex('night.jpg'), tex('aux.jpg')]).then(([d, n, a]) => { earthMat.uniforms.aux.value = a; earthMat.uniforms.day.value = d; earthMat.uniforms.night.value = n; ready = true; adopt(); setActive(); window.__earthReady = 1; }).catch(fail);
requestAnimationFrame(tick);
}

/* ---------- boot: wait for the opening film, make sure THREE r160 is there, then start ---------- */
const waitIntro = cb => {
  if (!root.classList.contains('intro')) return cb();
  const mo = new MutationObserver(() => { if (!root.classList.contains('intro')) { mo.disconnect(); cb(); } });
  mo.observe(root, { attributes: true, attributeFilter: ['class'] });
};
const withTHREE = cb => {
  if (window.__T) return cb(window.__T);
  const keep = window.THREE, sc = document.createElement('script'); sc.src = 'three.min.js';
  sc.onload = () => { window.__T = window.THREE; window.THREE = keep; cb(window.__T); };
  sc.onerror = () => { window.__flyFail = 1; root.classList.add('nogl'); root.classList.remove('fly', 'flyp'); };
  document.head.append(sc);
};
let started = false;
const tryStart = () => { if (started || !isHome()) return; started = true; waitIntro(() => withTHREE(engine)); };
tryStart(); addEventListener('hashchange', tryStart);
})();
