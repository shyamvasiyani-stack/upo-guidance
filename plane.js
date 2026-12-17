/* A small airliner that flies real great-circle routes over the globe, with twin contrails and blinking lights.
   Shared by the opening film and the scrolling home page.  window.__PlaneKit(T, {scene, sun, R, v3}) -> {update, group} */
window.__PlaneKit = function (T, o) {
  const { scene, sun, R, v3 } = o;
  /* ---- geometry (length 1 along +Z, wings along X, up +Y), merged into one mesh with vertex colours ---- */
  const P = [], N = [], C = [];
  const push = (g, m, col) => {
    g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(m); g.computeVertexNormals();
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) C.push(col[0], col[1], col[2]);
  };
  const prism = (top, bot) => {  /* two quads (same winding) -> closed slab */
    const v = [], q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
    q(top[0], top[1], top[2], top[3]); q(bot[0], bot[3], bot[2], bot[1]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; q(top[i], bot[i], bot[j], top[j]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); return g;
  };
  const M = new T.Matrix4(), I = new T.Matrix4();
  const white = [.9, .91, .93], grey = [.62, .65, .7], dark = [.16, .18, .22], saff = [.9, .42, .05], belly = [.74, .77, .82];
  /* fuselage: lathe profile, then lay it along Z */
  const prof = [[.004, .5], [.02, .485], [.038, .45], [.052, .4], [.06, .33], [.0625, .2], [.0625, -.2], [.058, -.3], [.044, -.39], [.026, -.45], [.012, -.495], [.004, -.5]].map(a => new T.Vector2(a[0], a[1]));
  push(new T.LatheGeometry(prof, 18), new T.Matrix4().makeRotationX(Math.PI / 2), white);
  push(new T.CylinderGeometry(.0635, .0635, .018, 18, 1, true), new T.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0, .43), saff); /* saffron cheat line near the nose */
  /* wings (swept, slight dihedral) */
  for (const s of [-1, 1]) {
    const w = (xr, zr, y, xt, zt0, zt1, yt) => [[s * xr, y, zr[0]], [s * xr, y, zr[1]], [s * xt, yt, zt1], [s * xt, yt, zt0]];
    const t = .006, top = w(.05, [.1, -.12], .006, .5, -.15, -.25, .035), bot = top.map(a => [a[0], a[1] - t * 1.6, a[2]]);
    const a = s > 0 ? [top, bot] : [top.slice().reverse(), bot.slice().reverse()];
    push(prism(a[0], a[1]), I, grey);
    /* tail-plane */
    const tp = [[s * .02, .015, -.38], [s * .02, .015, -.47], [s * .2, .03, -.5], [s * .2, .03, -.44]], tb = tp.map(a => [a[0], a[1] - .008, a[2]]);
    const b = s > 0 ? [tp, tb] : [tp.slice().reverse(), tb.slice().reverse()];
    push(prism(b[0], b[1]), I, grey);
    /* engines under the wings */
    push(new T.CylinderGeometry(.03, .026, .15, 14), new T.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * .17, -.045, .02), belly);
    push(new T.CylinderGeometry(.021, .021, .02, 14), new T.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * .17, -.045, .098), dark);
    push(new T.CylinderGeometry(.015, .02, .03, 12), new T.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * .17, -.045, -.062), dark);
    push(prism([[s * .17 - .004, -.02, .07], [s * .17 - .004, -.02, -.04], [s * .17 + .004, -.02, -.04], [s * .17 + .004, -.02, .07]].map(a => [...a]), [[s * .17 - .004, .003, .07], [s * .17 - .004, .003, -.04], [s * .17 + .004, .003, -.04], [s * .17 + .004, .003, .07]]), I, grey);
  }
  /* vertical fin */
  { const f = [[-.004, .055, -.3], [-.004, .055, -.47], [-.004, .21, -.5], [-.004, .21, -.43]], g = f.map(a => [a[0] + .008, a[1], a[2]]);
    push(prism(f, g), I, saff); }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  const mat = new T.ShaderMaterial({
    uniforms: { sun: { value: sun }, fade: { value: 1 } }, side: T.DoubleSide, transparent: true,
    vertexShader: 'attribute vec3 color;varying vec3 vN,vC,vW;void main(){vC=color;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 vN,vC,vW;uniform vec3 sun;uniform float fade;void main(){
      vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 V=normalize(cameraPosition-vW),up=normalize(vW);
      float l=max(dot(n,sun),0.),sky=.5+.5*dot(n,up),sl=smoothstep(-.1,.3,dot(up,sun));
      vec3 H=normalize(sun+V);float sp=pow(max(dot(n,H),0.),48.)*.55*l;
      vec3 col=vC*(vec3(.34,.42,.62)*(.1+.2*sky)*(.4+.6*sl)+vec3(1.,.96,.88)*l*1.65*(.2+.8*sl))+vec3(1.,.95,.85)*sp*sl;
      col+=vec3(.3,.5,1.)*pow(1.-max(dot(n,V),0.),3.)*.06;
      gl_FragColor=vec4(col,fade);}`
  });
  const body = new T.Mesh(geo, mat); body.frustumCulled = false;
  const group = new T.Group(); group.add(body); group.visible = false; group.renderOrder = 3;
  /* navigation lights: red (left), green (right), white strobe on the tail */
  const lamp = (x, y, z, rgb) => { const m = new T.Mesh(new T.SphereGeometry(.014, 8, 6), new T.MeshBasicMaterial({ color: new T.Color().setRGB(...rgb), transparent: true })); m.position.set(x, y, z); group.add(m); return m; };
  const lights = [lamp(.5, .035, -.2, [5, .25, .2]), lamp(-.5, .035, -.2, [.2, 4, .8]), lamp(0, .215, -.5, [6, 6, 6]), lamp(0, -.062, .1, [6, 5.5, 4])];
  /* contrails */
  const NT = 64, trail = [0, 1].map(() => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(NT * 3), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(NT * 3), 3));
    const l = new T.Line(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); l.frustumCulled = false; l.visible = false; scene.add(l); return l; });
  scene.add(group);

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const A = new T.Vector3(), B = new T.Vector3(), tmp = new T.Vector3(), f = new T.Vector3(), up = new T.Vector3(), rt = new T.Vector3(), mm = new T.Matrix4();
  let cacheKey = '', w = 1, cruise = .0;
  const at = (u, out) => {  /* point on the route at fraction u: great circle with a gentle climb and descent */
    const s = Math.sin(w), t = clamp(u, 0, 1);
    out.copy(A).multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(B, Math.sin(t * w) / s).normalize();
    return out.multiplyScalar(R * (1.007 + cruise * Math.pow(Math.sin(Math.PI * t), .6)));
  };
  /* from, to = [lat, lon]; u = progress 0..1; alpha = visibility 0..1; camPos = camera position (world); time in seconds */
  function update(from, to, u, alpha, camPos, time) {
    if (alpha <= .01) { group.visible = false; trail.forEach(l => l.visible = false); return; }
    const key = from + '|' + to;
    if (key !== cacheKey) { cacheKey = key; A.copy(v3(from[0], from[1], 1)).normalize(); B.copy(v3(to[0], to[1], 1)).normalize(); w = Math.max(A.angleTo(B), .002); cruise = .012; }
    const p = new T.Vector3(); at(u, p);
    at(u + .004, tmp); f.copy(tmp).sub(p).normalize(); up.copy(p).normalize();
    rt.crossVectors(up, f).normalize(); up.crossVectors(f, rt).normalize();   /* x = up × f ... then re-orthogonalise */
    mm.makeBasis(rt, up, f);
    const dist = camPos.distanceTo(p), size = clamp(dist * .03, .07, .34);
    group.position.copy(p); group.quaternion.setFromRotationMatrix(mm); group.scale.setScalar(size); group.visible = true; mat.uniforms.fade.value = alpha;
    const ph = time * 2.1;
    lights[0].visible = lights[1].visible = true; lights[2].visible = (time % 1.1) < .09; lights[3].visible = (time % 1.1) > .5 && (time % 1.1) < .57;
    /* trails */
    const tl = Math.min(u, .16), len = tl / (NT - 1);
    for (let k = 0; k < 2; k++) {
      const l = trail[k], pa = l.geometry.attributes.position, ca = l.geometry.attributes.color, side = (k ? 1 : -1) * size * .17;
      for (let i = 0; i < NT; i++) {
        at(u - i * len - .003, tmp); tmp.addScaledVector(rt, side * (1 + i * .012)).addScaledVector(up, -size * .045);
        pa.setXYZ(i, tmp.x, tmp.y, tmp.z); const a = Math.pow(1 - i / (NT - 1), 2.2) * .55 * alpha * Math.min(1, u * 14); ca.setXYZ(i, a, a * .97, a * .93);
      }
      pa.needsUpdate = ca.needsUpdate = true; l.visible = tl > .002;
    }
  }
  return { update, group };
};
