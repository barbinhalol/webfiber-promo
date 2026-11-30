
/* =====================================================================================================
   5. CÉU E ENTORNO (para a vista das janelas e do terraço não cair no vazio)
   ===================================================================================================== */
var CEU_VS = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4( ( viewMatrix * vec4( position, 0.0 ) ).xyz, 1.0 ); gl_Position = p.xyww; }';   // sempre centrado na câmera, no fundo
var CEU_FS = [
  'uniform vec3 uSol; uniform vec3 uLua; uniform float uNoite; uniform float uDisco; uniform float uTempo; varying vec3 vDir;',
  'float h21( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }',
  'float rd( vec2 p ){ vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h21( i + vec2( 0.0, 1.0 ) ), h21( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }',
  'float fbm( vec2 p ){ float a = 0.5; float s = 0.0; for ( int i = 0; i < 5; i ++ ) { s += a * rd( p ); p = p * 2.03 + vec2( 17.1, 9.2 ); a *= 0.5; } return s; }',
  'void main(){',
  '  vec3 d = normalize( vDir ); float h = d.y; float mu = max( dot( d, uSol ), 0.0 );',
  '  float t = pow( 1.0 - max( h, 0.0 ), 3.4 );',
  '  vec3 dia = mix( vec3( 0.14, 0.31, 0.68 ), vec3( 0.58, 0.73, 0.90 ), t );',
  '  dia += vec3( 1.0, 0.78, 0.5 ) * ( pow( mu, 6.0 ) * 0.16 + pow( mu, 60.0 ) * 0.5 + pow( mu, 900.0 ) * 4.0 );',
  '  if ( h > 0.0 ) {',
  '    vec2 p = d.xz / ( h + 0.14 ) * 0.85 + vec2( uTempo * 0.004, 0.0 );',
  '    float c = smoothstep( 0.5, 0.82, fbm( p ) ) * smoothstep( 0.0, 0.16, h ) * 0.72;',
  '    float c2 = smoothstep( 0.55, 0.9, fbm( p * 2.6 + 31.0 ) ) * smoothstep( 0.0, 0.3, h ) * 0.3;',
  '    dia = mix( dia, vec3( 1.0, 0.985, 0.96 ) * ( 0.82 + 0.5 * pow( mu, 3.0 ) ), max( c, c2 ) );',
  '  }',
  '  dia += uDisco * vec3( 1.0, 0.93, 0.82 ) * 70.0 * smoothstep( 0.99985, 0.99993, dot( d, uSol ) );',
  '  dia = mix( dia, mix( vec3( 0.5, 0.63, 0.76 ), vec3( 0.26, 0.28, 0.27 ), smoothstep( 0.0, - 0.3, h ) ), smoothstep( 0.015, - 0.02, h ) ) * 1.2;',
  '  vec3 noite = mix( vec3( 0.0035, 0.007, 0.02 ), vec3( 0.022, 0.028, 0.055 ), t ) + vec3( 0.16, 0.1, 0.05 ) * pow( 1.0 - abs( h ), 14.0 );',
  '  if ( h > 0.0 ) {',
  '    vec2 g = d.xz / ( h + 0.35 ) * 90.0; vec2 gi = floor( g ); float e = h21( gi ); vec2 o = vec2( h21( gi + 3.1 ), h21( gi + 7.7 ) ) - 0.5;',
  '    float s = smoothstep( 0.09, 0.0, length( fract( g ) - 0.5 - o * 0.6 ) ) * step( 0.93, e );',
  '    noite += vec3( 0.9, 0.95, 1.0 ) * s * ( 0.25 + 1.2 * h21( gi + 1.3 ) ) * smoothstep( 0.0, 0.25, h );',
  '    float ml = dot( d, uLua ); noite += vec3( 0.85, 0.9, 1.0 ) * ( smoothstep( 0.9996, 0.99975, ml ) * 2.2 * uDisco + pow( max( ml, 0.0 ), 180.0 ) * 0.1 );',
  '  }',
  '  noite = mix( noite, vec3( 0.012, 0.012, 0.016 ), smoothstep( 0.01, - 0.03, h ) );',
  '  gl_FragColor = vec4( mix( dia, noite, uNoite ), 1.0 );',
  '}'].join('\n');
function criarCeu() {
  var u = { uSol: { value: new T3.Vector3(SOL.x, SOL.z, -SOL.y) }, uLua: { value: new T3.Vector3(-0.42, 0.62, -0.66).normalize() }, uNoite: { value: 0 }, uDisco: { value: 1 }, uTempo: { value: 0 } };
  var m = new T3.ShaderMaterial({ vertexShader: CEU_VS, fragmentShader: CEU_FS, uniforms: u, side: T3.BackSide, depthWrite: false, depthTest: true, fog: false });
  var malha = new T3.Mesh(new T3.SphereGeometry(50, 32, 16), m);
  malha.frustumCulled = false; malha.renderOrder = -10; malha.layers.set(1); malha.name = 'ceu';
  return { malha: malha, u: u };
}
function envoltoria(pts) {                                             // casca convexa (anti-horária)
  var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), lo = [], up = [], i;
  function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
  for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
  for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
  lo.pop(); up.pop(); return lo.concat(up);
}
function* criarEntorno(casa, S) {
  var G = new T3.Group(), r = rng(907), mats = [], texs = [], i;
  function std(o) { var m = new T3.MeshStandardMaterial(o); mats.push(m); return m; }
  function malha(mh, mat) { var g = mh.pronta(), m; if (!g) return null; m = new T3.Mesh(g, mat); m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = false; G.add(m); return m; }
  var tMata = yield* texCopas(256, 801, 9), tAsf = yield* texAsfalto(256, 811), tChao = yield* texConcreto(256, 821); texs.push(tMata.map, tMata.rel, tAsf.map, tChao.map, tChao.rel);
  yield;
  /* chão da cidade, avenida a leste e calçadas */
  var chao = new Malha(), asf = new Malha(), calc = new Malha(), faixa = new Malha();
  chao.caixa(-420, -420, SOLO - 1, 420, 40, SOLO, 1 / 14, 32);
  asf.caixa(19, -400, SOLO, 31, 400, SOLO + 0.03, 1 / 6, 32); asf.caixa(-400, -34, SOLO, 19, -26, SOLO + 0.03, 1 / 6, 32);
  calc.caixa(16.6, -400, SOLO, 19, 400, SOLO + 0.16, 1 / 3, 32 | 2 | 1); calc.caixa(31, -400, SOLO, 33.6, 400, SOLO + 0.16, 1 / 3, 32 | 1 | 2);
  for (i = -40; i < 40; i++) faixa.caixa(24.92, i * 9, SOLO + 0.035, 25.08, i * 9 + 4, SOLO + 0.04, 1, 32);
  malha(chao, std({ map: tChao.map, color: hex('#8f9a84'), roughness: 1 })); malha(asf, std({ map: tAsf.map, roughness: 0.92 }));
  malha(calc, std({ map: tChao.map, color: hex('#b9b6ad'), roughness: 0.95 })); malha(faixa, std({ color: hex('#e8e4d2'), roughness: 0.8 }));
  yield;
  /* morro com mata ao norte: a malha já tem o relevo das copas (ondas de 10 a 20 m), mais densa perto */
  var n1 = reticula(831, 9, 9), n2 = reticula(832, 31, 31), n3 = reticula(833, 64, 64), W = 780, D = 420, nx = 120, nz = 56, mo = new Malha(), x, z, hm = [], q;
  /* o morro fica logo atrás (norte) e dá a volta pelo oeste, como nas fotos do terraço: mata fechada subindo acima do prédio */
  function sobe(px, py) { var rn = suave(0, 150, py - 36), rw = suave(0, 150, -40 - px) * suave(-190, -90, py); return 1 - (1 - rn) * (1 - rw); }
  function alt(px, py) { var s = sobe(px, py); return s <= 0 ? SOLO : SOLO + s * (50 + 26 * n1((px + 400) / 90, (py + 150) / 90) + 7 * n2((px + 400) / 26, (py + 150) / 26)) * (1 - suave(250, 380, Math.abs(px - 10)) * 0.4); }
  function copas(px, py) { var d = suave(0.02, 0.2, sobe(px, py)); return d * (n3((px + 400) / 13, (py + 150) / 13) * 3.4 + n2((px + 400) / 5.5, (py + 150) / 5.5) * 1.4) - (d <= 0 ? 0.5 : 0); }
  W = 800; D = 590; nx = 112; nz = 76;
  for (z = 0; z <= nz; z++) for (x = 0; x <= nx; x++) { var px = -W / 2 - 4 + W * x / nx, py = -150 + D * z / nz; hm.push([px, py, alt(px, py) + copas(px, py)]); }
  for (z = 0; z < nz; z++) {
    for (x = 0; x < nx; x++) {
      q = [hm[z * (nx + 1) + x], hm[z * (nx + 1) + x + 1], hm[(z + 1) * (nx + 1) + x + 1], hm[(z + 1) * (nx + 1) + x]];
      if (q[0][2] > SOLO || q[1][2] > SOLO || q[2][2] > SOLO || q[3][2] > SOLO) mo.face(q[0], q[1], q[2], q[3], [0, 0, 1], 1 / 34);
    }
    if (cedeu()) yield;
  }
  yield;
  var gm = mo.pronta(), gp = gm.attributes.position, gn = gm.attributes.normal, gi, v3n = new T3.Vector3();
  yield;
  /* normais suaves: a malha foi feita face a face; soma as normais dos vértices que coincidem */
  (function () { var mapa = {}, ch; gm.computeVertexNormals(); for (gi = 0; gi < gp.count; gi++) { ch = Math.round(gp.getX(gi) * 20) + '|' + Math.round(gp.getZ(gi) * 20); (mapa[ch] = mapa[ch] || [0, 0, 0]); mapa[ch][0] += gn.getX(gi); mapa[ch][1] += gn.getY(gi); mapa[ch][2] += gn.getZ(gi); }
    for (gi = 0; gi < gp.count; gi++) { ch = mapa[Math.round(gp.getX(gi) * 20) + '|' + Math.round(gp.getZ(gi) * 20)]; v3n.set(ch[0], ch[1], ch[2]).normalize(); gn.setXYZ(gi, v3n.x, v3n.y, v3n.z); } })();
  var mm = new T3.Mesh(gm, std({ map: tMata.map, normalMap: tMata.rel, roughness: 1 })); mm.material.normalScale.set(1.5, 1.5); mm.matrixAutoUpdate = false; G.add(mm);
  yield;
  /* árvores (instâncias): copa em gomos achatados (um grande e três menores fundidos), mais escura por baixo e por dentro,
     com a textura de dossel; no pé do morro, em volta das casas e ao longo da avenida */
  var copaM = new Malha(), k, j, v3 = new T3.Vector3(), cores = [], lobos = [[0, 0.1, 0, 1, 0.62], [0.62, -0.08, 0.2, 0.62, 0.5], [-0.4, -0.05, 0.55, 0.66, 0.5], [-0.25, -0.1, -0.62, 0.6, 0.48]];
  lobos.forEach(function (L, li) {
    var g = new T3.IcosahedronGeometry(1, 1), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, q, f, y;
    for (q = 0; q < P.count; q++) {
      v3.fromBufferAttribute(P, q); f = 0.86 + 0.28 * n2(v3.x * 2.3 + 7 + li * 3.1 + v3.y * 1.7, v3.z * 2.3 + 3 - v3.y); y = v3.y;
      P.setXYZ(q, L[0] + v3.x * f * L[3], L[1] + (y < 0 ? y * 0.45 : y) * f * L[4], L[2] + v3.z * f * L[3]);
      v3.set(v3.x, v3.y * 0.6 + 0.55, v3.z).normalize(); N.setXYZ(q, v3.x, v3.y, v3.z);
      U.setXY(q, U.getX(q) * 3 + li * 0.37, U.getY(q) * 2 + li * 0.21);
      f = (0.5 + 0.5 * suave(-0.45, 0.7, y)) * (li ? 0.9 : 1); cores.push(f, f, f * 0.97);
    }
    copaM.geo(g);
  });
  var copa = copaM.pronta(); copa.setAttribute('color', new T3.BufferAttribute(new Float32Array(cores), 3));
  var nArv = 210, arv = new T3.InstancedMesh(copa, std({ map: tMata.map, normalMap: tMata.rel, roughness: 1, vertexColors: true }), nArv), tron = new T3.InstancedMesh(new T3.CylinderGeometry(0.12, 0.2, 1, 6), std({ color: hex('#4a3a2b'), roughness: 1 }), nArv), M4 = new T3.Matrix4(), cor = new T3.Color(), qz = new T3.Quaternion(), e3 = new T3.Euler();
  arv.material.normalScale.set(1.8, 1.8);
  for (k = 0; k < nArv; k++) {
    var ax, ay, sc = 2.8 + r() * 2.6, zc, base, tom = 0.8 + r() * 0.4, tipo = r();
    if (k < nArv * 0.66) { ax = -95 + r() * 215; ay = 24 + Math.pow(r(), 1.4) * 104; if (Math.abs(ax - 3) < 8.5 && ay > 23 && ay < 37) ay += 17; if (ax > 15.5 && ax < 34.5) ax += (ax < 25 ? -14 : 14) * (0.6 + r()); }
    else if (k < nArv * 0.8) { ax = (r() < 0.5 ? 17.6 : 32.4) + (r() - 0.5) * 0.5; ay = -140 + r() * 150; sc *= 0.7; }
    else { ax = -70 + r() * 62; ay = -70 + r() * 80; if (ax > -34 && ay > -42) ax -= 38; sc *= 0.8; }
    base = alt(ax, ay); zc = base + 3.0 + r() * 5.5;                    // altura do tronco: as copas chegam à altura do apartamento
    e3.set((r() - 0.5) * 0.25, r() * 6.28, (r() - 0.5) * 0.25); qz.setFromEuler(e3);
    M4.compose(v3.set(ax, zc + sc * 0.25, -ay), qz, new T3.Vector3(sc * (0.95 + r() * 0.3), sc * (0.8 + r() * 0.5), sc * (0.95 + r() * 0.3))); arv.setMatrixAt(k, M4);
    if (tipo > 0.93) cor.setRGB(1.25, 1.2, 0.75); else cor.setRGB(tom * (0.8 + r() * 0.3), tom * (0.95 + r() * 0.25), tom * (0.72 + r() * 0.25));
    arv.setColorAt(k, cor);
    qz.identity(); M4.compose(v3.set(ax, (zc + base) / 2, -ay), qz, new T3.Vector3(1, zc - base + 0.4, 1)); tron.setMatrixAt(k, M4);
    if (!(k & 31) && cedeu()) yield;
  }
  arv.frustumCulled = false; tron.frustumCulled = false; G.add(arv); G.add(tron);
  /* as MESMAS árvores com copa simplificada (um gomo só), para o degrau mais leve: nunca somem, só ficam mais simples */
  var gl = new T3.IcosahedronGeometry(1, 1), pl = gl.attributes.position, cl = [];
  for (k = 0; k < pl.count; k++) { v3.fromBufferAttribute(pl, k); cl.push(0.55 + 0.45 * suave(-0.45, 0.7, v3.y), 0.55 + 0.45 * suave(-0.45, 0.7, v3.y), 0.53 + 0.44 * suave(-0.45, 0.7, v3.y)); pl.setXYZ(k, v3.x * 1.25, 0.1 + (v3.y < 0 ? v3.y * 0.45 : v3.y) * 0.66, v3.z * 1.25); }
  gl.setAttribute('color', new T3.BufferAttribute(new Float32Array(cl), 3));
  var arvLeve = new T3.InstancedMesh(gl, arv.material, nArv); arvLeve.instanceMatrix = arv.instanceMatrix; arvLeve.instanceColor = arv.instanceColor; arvLeve.frustumCulled = false; arvLeve.visible = false; G.add(arvLeve);
  yield;
  /* a casa antiga, ao norte */
  var ca = new Malha(), te = new Malha(), jn = new Malha(), cxo = 3, cyo = 30, hw = 5.2, hd = 3.9, hz = 3.3, ov = 0.55, zt = SOLO + hz, cum = zt + 2.3;
  ca.caixa(cxo - hw, cyo - hd, SOLO, cxo + hw, cyo + hd, zt, 1 / 3, 15);
  te.gira = true;
  te.face([cxo - hw - ov, cyo - hd - ov, zt], [cxo + hw + ov, cyo - hd - ov, zt], [cxo + hw - 2.6, cyo, cum], [cxo - hw + 2.6, cyo, cum], [0, -1, 1], 1 / 2);
  te.face([cxo + hw + ov, cyo + hd + ov, zt], [cxo - hw - ov, cyo + hd + ov, zt], [cxo - hw + 2.6, cyo, cum], [cxo + hw - 2.6, cyo, cum], [0, 1, 1], 1 / 2);
  te.gira = false;
  te.tri([cxo - hw - ov, cyo + hd + ov, zt], [cxo - hw - ov, cyo - hd - ov, zt], [cxo - hw + 2.6, cyo, cum], [-0.6, 0, 0.8], [[0, 0], [4, 0], [2, 2]]);
  te.tri([cxo + hw + ov, cyo - hd - ov, zt], [cxo + hw + ov, cyo + hd + ov, zt], [cxo + hw - 2.6, cyo, cum], [0.6, 0, 0.8], [[0, 0], [4, 0], [2, 2]]);
  [-3.2, -1.1, 1.1, 3.2].forEach(function (o) { jn.caixa(cxo + o - 0.45, cyo - hd - 0.02, SOLO + 1.0, cxo + o + 0.45, cyo - hd + 0.02, SOLO + 2.3, 1, 4); });
  malha(ca, std({ map: tChao.map, color: hex('#e3d6b4'), roughness: 0.95 })); malha(te, std({ map: MAT.telha.map, normalMap: MAT.telha.normalMap, roughness: 0.9 })); malha(jn, std({ color: hex('#2d3b45'), roughness: 0.3 }));
  yield;
  /* prédios: o nosso (andares de baixo), vizinhos colados e a outra margem da avenida */
  var fach = [texFachada(841, [228, 208, 136]), texFachada(842, [222, 224, 226]), texFachada(843, [224, 206, 180]), texFachada(844, [216, 168, 124])], fm = fach.map(function (f) { texs.push(f.map, f.emi); return std({ map: f.map, emissiveMap: f.emi, emissive: new T3.Color(0, 0, 0), roughness: 0.85 }); });
  var pred = [new Malha(), new Malha(), new Malha(), new Malha()], topo = new Malha(), sac = new Malha();
  function predio(x0, y0, x1, y1, z0, z1, qual, lado) {                 // lado: fachada com sacadas ('O' = virada para nós, a oeste; 'L'; 'S'; 'N')
    var e = 1 / 12, z, w = Math.min(x1 - x0, y1 - y0);
    pred[qual].caixa(x0, y0, z0, x1, y1, z1, e, 15); topo.caixa(x0, y0, z1 - 0.2, x1, y1, z1, 1 / 4, 32);
    if (z1 - z0 > 11) {                                                 // casa de máquinas e caixa-d'água na cobertura; sacadas em lajes salientes
      topo.caixa(x0 + w * 0.3, y0 + w * 0.3, z1, x0 + w * 0.3 + w * 0.34, y0 + w * 0.3 + w * 0.3, z1 + 2.6, 1 / 4, 47); topo.caixa(x0 - 0.15, y0 - 0.15, z1 - 0.1, x1 + 0.15, y1 + 0.15, z1 + 0.9, 1 / 4, 15);
      for (z = z0 + 3.05; z < z1 - 1; z += 3) {
        if (lado === 'O') sac.caixa(x0 - 1.0, y0 + 1.2, z - 0.12, x0, y1 - 1.2, z + 0.9, 1 / 6, 63); else if (lado === 'L') sac.caixa(x1, y0 + 1.2, z - 0.12, x1 + 1.0, y1 - 1.2, z + 0.9, 1 / 6, 63);
        else if (lado === 'S') sac.caixa(x0 + 1.2, y0 - 1.0, z - 0.12, x1 - 1.2, y0, z + 0.9, 1 / 6, 63); else if (lado === 'N') sac.caixa(x0 + 1.2, y1, z - 0.12, x1 - 1.2, y1 + 1.0, z + 0.9, 1 / 6, 63);
      }
    }
  }
  var cxa = casa.caixa, corpo = null;
  function nosso(c) {                                                   // os andares de baixo do nosso prédio seguem o contorno do apartamento
    var q = []; c.an[0].comodos.forEach(function (o) { o.fora.forEach(function (p) { q.push(p); }); }); c.an[0].areas.forEach(function (a) { a.pts.forEach(function (p) { q.push(p); }); });
    if (corpo) { G.remove(corpo); corpo.geometry.dispose(); corpo = null; }
    if (q.length < 3) return;
    var casco = envoltoria(q), nb = new Malha(), u0 = 0;
    casco.forEach(function (p, j) { var b = casco[(j + 1) % casco.length], l = hyp(b[0] - p[0], b[1] - p[1]); if (l < 0.01) return; nb.pano(p[0], p[1], b[0], b[1], SOLO, -0.3, SOLO, -0.3, (b[1] - p[1]) / l, -(b[0] - p[0]) / l, 1 / 12, u0, SOLO); u0 += l; });
    nb.chapa(casco.slice().reverse(), -0.31, false);
    corpo = malha(nb, fm[0]); if (corpo) { corpo.layers.set(2); corpo.updateMatrix(); }
  }
  nosso(casa);
  predio(cxa.x0 - 13, cxa.y0 - 19, cxa.x1 - 3, cxa.y0 - 0.9, SOLO, -3.4, 2, ''); predio(cxa.x0 - 17, cxa.y0 - 1.5, cxa.x0 - 1.4, cxa.y0 + 9.5, SOLO, -4.6, 1, '');
  [[40, -92, 56, -70, 24, 1, 'O'], [42, -58, 58, -38, 12, 3, 'O'], [66, -30, 84, -6, 30, 3, 'O'], [60, 16, 76, 34, 21, 1, 'O'], [38, 46, 52, 62, 9, 2, 'O'], [64, 44, 80, 62, 27, 1, 'O'], [-62, -66, -42, -46, 15, 2, 'L'], [-98, -30, -76, -4, 24, 1, 'L'],
    [-60, -26, -40, -8, 9, 2, 'L'], [100, -84, 126, -52, 36, 1, 'O'], [-30, -112, -4, -84, 21, 3, 'N'], [12, -98, 32, -74, 15, 2, 'N'], [104, 0, 130, 36, 24, 2, 'O'], [56, -62, 64, -44, 6, 1, ''], [86, 6, 98, 22, 9, 3, ''], [38, 72, 50, 86, 18, 3, 'O']]
    .forEach(function (b) { predio(b[0], b[1], b[2], b[3], SOLO, SOLO + b[4], b[5], b[6]); });
  pred.forEach(function (p, j) { malha(p, fm[j]); }); malha(topo, std({ map: tChao.map, color: hex('#a9a39a'), roughness: 1 })); malha(sac, std({ map: tChao.map, color: hex('#e9e6df'), roughness: 0.9 }));
  /* caixa-d'água de concreto e a casa velha de telha, ao lado do terraço (fotos) */
  var cdg = new Malha(), cv = new Malha(), tv2 = new Malha(), wx = cxa.x0 - 7.2, wy = cxa.y1 - 1.5;
  cdg.caixa(wx, wy, SOLO, wx + 3.6, wy + 3.6, 4.3, 1 / 3, 47); cdg.caixa(wx - 0.12, wy - 0.12, 2.9, wx + 3.72, wy + 3.72, 3.05, 1 / 3, 63);
  malha(cdg, std({ map: tChao.map, normalMap: tChao.rel, color: hex('#8d8c88'), roughness: 1 }));
  cv.caixa(wx - 9, wy + 5, SOLO, wx + 1.5, wy + 11, 0.4, 1 / 3, 15); tv2.gira = true;
  tv2.face([wx - 9.5, wy + 4.5, 0.4], [wx + 2, wy + 4.5, 0.4], [wx + 2, wy + 8, 2.2], [wx - 9.5, wy + 8, 2.2], [0, -1, 1], 1 / 2); tv2.face([wx + 2, wy + 11.5, 0.4], [wx - 9.5, wy + 11.5, 0.4], [wx - 9.5, wy + 8, 2.2], [wx + 2, wy + 8, 2.2], [0, 1, 1], 1 / 2); tv2.gira = false;
  cv.tri([wx + 1.5, wy + 5, 0.4], [wx + 1.5, wy + 11, 0.4], [wx + 1.5, wy + 8, 2.1], [1, 0, 0], [[0, 0], [2, 0], [1, 1]]);
  malha(cv, std({ map: tChao.map, color: hex('#e4e1d8'), roughness: 0.95 })); malha(tv2, std({ map: MAT.telha.map, normalMap: MAT.telha.normalMap, roughness: 0.9 }));
  /* carros (caixas) na avenida e no posto */
  var car = [new Malha(), new Malha(), new Malha()], cvd = new Malha();
  [[22.3, -42, 0], [22.3, -18, 1], [22.4, 9, 2], [27.6, -30, 1], [27.6, 2, 0], [27.7, 31, 2], [22.3, 47, 0], [40.5, -2.5, 1], [47.5, 1.5, 0], [27.6, -64, 2], [22.4, -75, 1]].forEach(function (c) {
    car[c[2]].bloco(c[0] - 0.85, c[1] - 2.05, SOLO + 0.28, c[0] + 0.85, c[1] + 2.05, SOLO + 0.95, 0.12, 1); cvd.bloco(c[0] - 0.74, c[1] - 1.05, SOLO + 0.95, c[0] + 0.74, c[1] + 0.95, SOLO + 1.45, 0.14, 1);
  });
  malha(car[0], std({ color: hex('#e9e9e6'), roughness: 0.35, metalness: 0.3 })); malha(car[1], std({ color: hex('#2b2d31'), roughness: 0.35, metalness: 0.4 })); malha(car[2], std({ color: hex('#e8b90f'), roughness: 0.4, metalness: 0.2 })); malha(cvd, std({ color: hex('#1a2026'), roughness: 0.15, metalness: 0.5 }));
  yield;
  /* posto de combustível do outro lado da avenida */
  var po = new Malha(), pv = new Malha(), pb = new Malha(), px0 = 36, py0 = -6;
  po.caixa(px0, py0, SOLO + 5.2, px0 + 16, py0 + 11, SOLO + 5.9, 1, 63); [[1, 1], [15, 1], [1, 10], [15, 10]].forEach(function (c) { pb.caixa(px0 + c[0] - 0.2, py0 + c[1] - 0.2, SOLO, px0 + c[0] + 0.2, py0 + c[1] + 0.2, SOLO + 5.2, 1, 15); });
  pv.caixa(px0 - 0.03, py0 - 0.03, SOLO + 5.3, px0 + 16.03, py0 + 11.03, SOLO + 5.62, 1, 15);
  [[4, 3.5], [4, 7.5], [11, 3.5], [11, 7.5]].forEach(function (c) { pb.caixa(px0 + c[0] - 0.3, py0 + c[1] - 0.5, SOLO, px0 + c[0] + 0.3, py0 + c[1] + 0.5, SOLO + 1.7, 1, 47); });
  po.caixa(px0 + 18, py0 - 2, SOLO, px0 + 27, py0 + 12, SOLO + 3.6, 1 / 3, 47);
  malha(po, std({ color: hex('#f1f1ee'), roughness: 0.6 })); malha(pv, std({ color: hex('#f0c116'), roughness: 0.5 }));   /* cobertura amarela, sem marca */ malha(pb, std({ color: hex('#d9dadc'), roughness: 0.5, metalness: 0.3 }));
  /* luzes da rua (só acendem à noite) */
  var post = new Malha(), lz = new Malha();
  for (i = -6; i <= 6; i++) [18.2, 31.8].forEach(function (xx, j) { var yy = i * 22 + j * 11; post.caixa(xx - 0.07, yy - 0.07, SOLO, xx + 0.07, yy + 0.07, SOLO + 7, 1, 15); post.caixa(xx + (j ? -1.6 : 0), yy - 0.06, SOLO + 6.9, xx + (j ? 0 : 1.6), yy + 0.06, SOLO + 7, 1, 63); lz.caixa(xx + (j ? -1.7 : 1.2), yy - 0.14, SOLO + 6.82, xx + (j ? -1.2 : 1.7), yy + 0.14, SOLO + 6.9, 1, 63); });
  [[px0 + 4, py0 + 3], [px0 + 12, py0 + 3], [px0 + 4, py0 + 8], [px0 + 12, py0 + 8]].forEach(function (c) { lz.caixa(c[0] - 0.6, c[1] - 0.6, SOLO + 5.16, c[0] + 0.6, c[1] + 0.6, SOLO + 5.2, 1, 16); });
  malha(post, std({ color: hex('#55585c'), roughness: 0.6, metalness: 0.5 }));
  var mLuz = new T3.MeshBasicMaterial({ color: 0x000000, fog: false }), ml = malha(lz, mLuz); mats.push(mLuz);
  G.traverse(function (o) { if (o.isMesh) o.updateMatrix(); });
  return {
    grupo: G, predio: nosso, detalhe: function (sim) { arv.visible = !!sim; arvLeve.visible = !sim; },
    noite: function (sim) {
      fm.forEach(function (m) { m.emissive.setRGB(sim ? 1.6 : 0, sim ? 1.6 : 0, sim ? 1.6 : 0); });
      mLuz.color.setRGB(sim ? 9 : 0.25, sim ? 7.5 : 0.25, sim ? 4.8 : 0.25);
    },
    descartar: function () { G.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); mats.forEach(function (m) { m.dispose(); }); texs.forEach(function (t) { if (t) t.dispose(); }); }
  };
}
