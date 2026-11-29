
/* =====================================================================================================
   6. MOTOR GRÁFICO: HDR com MSAA, sol com sombra, oclusão de ambiente, reflexo planar (piso ou piscina),
      bloom, ACES e refinamento progressivo quando a câmera para (antisserrilhado, sombra suave, oclusão limpa)
   ===================================================================================================== */
var NIVEIS = {
  baixa: { maxPix: 0.85e6, movPix: 0.5e6, minS: 0.6, msaa: 0, ao: 0.5, aoMov: false, reflMov: false, sombra: 1024, amostras: 10 },
  media: { maxPix: 1.35e6, movPix: 0.85e6, minS: 0.7, msaa: 4, ao: 0.5, aoMov: true, reflMov: false, sombra: 2048, amostras: 20 },
  alta: { maxPix: 2.3e6, movPix: 1.5e6, minS: 0.8, msaa: 4, ao: 1, aoMov: true, reflMov: true, sombra: 2048, amostras: 36 }
};
var ORDEM_NIVEIS = ['baixa', 'media', 'alta'];
var PASSE_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
function criarMotor(canvas) {
  var renderer = new T3.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) { renderer.dispose(); throw new Error('webgl2'); }
  renderer.physicallyCorrectLights = true; renderer.outputEncoding = T3.LinearEncoding; renderer.toneMapping = T3.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0x000000, 1); renderer.info.autoReset = false;
  MAX_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  var gl = renderer.getContext();
  function rtOK(o) { var rt = new T3.WebGLRenderTarget(8, 8, o), ok; renderer.setRenderTarget(rt); renderer.clear(); ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); rt.dispose(); return ok; }
  var hdr = T3.HalfFloatType, msaaMax = 4;
  if (!rtOK({ type: hdr, samples: 4 })) { msaaMax = 0; if (!rtOK({ type: hdr })) hdr = T3.UnsignedByteType; }

  var cena = new T3.Scene(), camera = new T3.PerspectiveCamera(70, 1, 0.06, 900);
  camera.layers.enable(1); camera.layers.enable(2); camera.rotation.order = 'YXZ';
  var ceu = criarCeu(); cena.add(ceu.malha);
  var cenaCeu = new T3.Scene(), ceuEnv = new T3.Mesh(ceu.malha.geometry, ceu.malha.material); ceuEnv.frustumCulled = false; cenaCeu.add(ceuEnv);
  var sol = new T3.DirectionalLight(0xffffff, 8); sol.castShadow = true; sol.shadow.bias = -0.0005; sol.shadow.normalBias = 0.028; cena.add(sol); cena.add(sol.target);
  cena.fog = new T3.FogExp2(0x9fbbe0, 0.0021);
  var pmrem = new T3.PMREMGenerator(renderer), envs = { dia: null, noite: null };

  /* ---------- alvos de render ---------- */
  function mk(o) { return new T3.WebGLRenderTarget(4, 4, o); }
  var cenaRT = null, gRT = mk({ minFilter: T3.NearestFilter, magFilter: T3.NearestFilter });
  gRT.depthTexture = new T3.DepthTexture(4, 4); gRT.depthTexture.minFilter = gRT.depthTexture.magFilter = T3.NearestFilter;
  var aoRT = mk({ minFilter: T3.LinearFilter, magFilter: T3.LinearFilter, depthBuffer: false }), aoRT2 = mk({ minFilter: T3.LinearFilter, magFilter: T3.LinearFilter, depthBuffer: false });
  var corRT = mk({ type: hdr, depthBuffer: false }), ldrRT = mk({ depthBuffer: false }), accA = mk({ type: hdr, depthBuffer: false }), accB = mk({ type: hdr, depthBuffer: false });
  var reflRT = mk({ type: hdr, generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter, magFilter: T3.LinearFilter });
  var bDes = [], bSob = [], NB = 5, i;
  for (i = 0; i < NB; i++) { bDes.push(mk({ type: hdr, depthBuffer: false })); if (i < NB - 1) bSob.push(mk({ type: hdr, depthBuffer: false })); }
  var texVazia = new T3.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T3.RGBAFormat); texVazia.needsUpdate = true;
  UNI.uReflTex.value = reflRT.texture;

  /* ---------- passes de tela cheia ---------- */
  var quadCena = new T3.Scene(), quadCam = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T3.Mesh(new T3.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false; quadCena.add(quad);
  function SM(fs, u) { return new T3.ShaderMaterial({ vertexShader: PASSE_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false }); }
  function passe(mat, rt) { quad.material = mat; renderer.setRenderTarget(rt); renderer.render(quadCena, quadCam); }
  var nucleo = (function () {
    var k = [], r = rng(5), v, j, s;
    for (j = 0; j < 16; j++) { do { v = new T3.Vector3(r() * 2 - 1, r() * 2 - 1, r()); } while (v.lengthSq() > 1 || v.z < 0.1); v.normalize(); s = j / 16; k.push(v.multiplyScalar((0.1 + 0.9 * s * s) * (0.4 + 0.6 * r()))); }
    return k;
  })();
  var aoMat = SM([
    'uniform sampler2D tDepth; uniform sampler2D tNormal; uniform mat4 uProj; uniform mat4 uProjInv; uniform vec3 uKernel[16]; uniform float uRadius; uniform float uSeed; varying vec2 vUv;',
    'vec3 vpos( vec2 uv ){ float d = texture2D( tDepth, uv ).x; vec4 c = uProjInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return c.xyz / c.w; }',
    'float ign( vec2 p ){ return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }',
    'void main(){',
    '  float d = texture2D( tDepth, vUv ).x; if ( d > 0.99999 ) { gl_FragColor = vec4( 1.0 ); return; }',
    '  vec3 P = vpos( vUv ); vec3 N = normalize( texture2D( tNormal, vUv ).xyz * 2.0 - 1.0 );',
    '  float a = ign( gl_FragCoord.xy + uSeed * vec2( 31.7, 17.3 ) ) * 6.2831853; vec3 rv = vec3( cos( a ), sin( a ), 0.0 );',
    '  vec3 Tn = normalize( rv - N * dot( rv, N ) ); vec3 Bn = cross( N, Tn ); mat3 TBN = mat3( Tn, Bn, N );',
    '  float rad = min( uRadius, - P.z * 0.35 ); float occ = 0.0;',
    '  for ( int i = 0; i < 16; i ++ ) {',
    '    vec3 sp = P + TBN * uKernel[ i ] * rad; vec4 o = uProj * vec4( sp, 1.0 ); vec2 suv = o.xy / o.w * 0.5 + 0.5;',
    '    float sz = vpos( suv ).z; float rc = smoothstep( 0.0, 1.0, rad / abs( P.z - sz ) );',
    '    occ += step( sp.z + 0.012 + 0.004 * abs( P.z ), sz ) * rc;',
    '  }',
    '  gl_FragColor = vec4( vec3( 1.0 - occ / 16.0 ), 1.0 );',
    '}'].join('\n'), { tDepth: { value: null }, tNormal: { value: null }, uProj: { value: new T3.Matrix4() }, uProjInv: { value: new T3.Matrix4() }, uKernel: { value: nucleo }, uRadius: { value: 0.34 }, uSeed: { value: 0 } });
  var blurMat = SM([
    'uniform sampler2D tAO; uniform sampler2D tDepth; uniform vec2 uTexel; uniform float uNear; uniform float uFar; varying vec2 vUv;',
    'float lin( float d ){ return uNear * uFar / ( uFar - d * ( uFar - uNear ) ); }',
    'void main(){ float dc = lin( texture2D( tDepth, vUv ).x ); float s = 0.0; float w = 0.0;',
    '  for ( int x = -2; x < 2; x ++ ) for ( int y = -2; y < 2; y ++ ) { vec2 o = ( vec2( float( x ), float( y ) ) + 0.5 ) * uTexel; float a = texture2D( tAO, vUv + o ).x;',
    '    float dd = lin( texture2D( tDepth, vUv + o ).x ); float k = max( 0.0, 1.0 - abs( dd - dc ) / ( 0.03 * dc + 0.015 ) ); s += a * k; w += k; }',
    '  gl_FragColor = vec4( vec3( s / max( w, 1e-4 ) ), 1.0 ); }'].join('\n'), { tAO: { value: null }, tDepth: { value: null }, uTexel: { value: new T3.Vector2() }, uNear: { value: 0.06 }, uFar: { value: 900 } });
  var compMat = SM([
    'uniform sampler2D tColor; uniform sampler2D tAO; uniform float uAO; varying vec2 vUv;',
    'void main(){ vec3 c = texture2D( tColor, vUv ).rgb; float ao = pow( texture2D( tAO, vUv ).x, 1.4 ); float l = max( c.r, max( c.g, c.b ) );',
    '  float k = mix( 1.0, ao, uAO ); k = mix( k, 1.0, smoothstep( 4.0, 14.0, l ) ); gl_FragColor = vec4( min( c * k, vec3( 200.0 ) ), 1.0 ); }'].join('\n'), { tColor: { value: null }, tAO: { value: null }, uAO: { value: 1 } });
  var claroMat = SM([
    'uniform sampler2D tColor; uniform float uExp; uniform float uLim; varying vec2 vUv;',
    'void main(){ vec3 c = min( texture2D( tColor, vUv ).rgb * uExp, vec3( 40.0 ) ); float l = max( c.r, max( c.g, c.b ) ); gl_FragColor = vec4( c * smoothstep( uLim, uLim + 1.6, l ), 1.0 ); }'].join('\n'), { tColor: { value: null }, uExp: { value: 1 }, uLim: { value: 1.25 } });
  var desceMat = SM([
    'uniform sampler2D tTex; uniform vec2 uH; varying vec2 vUv;',
    'void main(){ vec3 s = texture2D( tTex, vUv ).rgb * 4.0 + texture2D( tTex, vUv + uH ).rgb + texture2D( tTex, vUv - uH ).rgb + texture2D( tTex, vUv + vec2( uH.x, - uH.y ) ).rgb + texture2D( tTex, vUv + vec2( - uH.x, uH.y ) ).rgb; gl_FragColor = vec4( s * 0.125, 1.0 ); }'].join('\n'), { tTex: { value: null }, uH: { value: new T3.Vector2() } });
  var sobeMat = SM([
    'uniform sampler2D tTex; uniform sampler2D tSoma; uniform vec2 uH; varying vec2 vUv;',
    'void main(){ vec3 s = texture2D( tTex, vUv + vec2( - uH.x * 2.0, 0.0 ) ).rgb + texture2D( tTex, vUv + vec2( uH.x * 2.0, 0.0 ) ).rgb + texture2D( tTex, vUv + vec2( 0.0, uH.y * 2.0 ) ).rgb + texture2D( tTex, vUv + vec2( 0.0, - uH.y * 2.0 ) ).rgb;',
    '  s += ( texture2D( tTex, vUv + uH ).rgb + texture2D( tTex, vUv - uH ).rgb + texture2D( tTex, vUv + vec2( uH.x, - uH.y ) ).rgb + texture2D( tTex, vUv + vec2( - uH.x, uH.y ) ).rgb ) * 2.0;',
    '  gl_FragColor = vec4( s / 12.0 + texture2D( tSoma, vUv ).rgb, 1.0 ); }'].join('\n'), { tTex: { value: null }, tSoma: { value: null }, uH: { value: new T3.Vector2() } });
  var finalMat = SM([
    'uniform sampler2D tColor; uniform sampler2D tBloom; uniform float uExp; uniform float uBloom; uniform float uVig; uniform float uSeed; varying vec2 vUv;',
    'vec3 fit( vec3 v ){ vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }',
    'vec3 aces( vec3 c ){ const mat3 mi = mat3( vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ), vec3( 0.04823, 0.01566, 0.83777 ) );',
    '  const mat3 mo = mat3( vec3( 1.60475, - 0.10208, - 0.00327 ), vec3( - 0.53108, 1.10813, - 0.07276 ), vec3( - 0.07367, - 0.00605, 1.07602 ) );',
    '  c *= 1.0 / 0.6; c = mi * c; c = fit( c ); c = mo * c; return clamp( c, 0.0, 1.0 ); }',
    'vec3 srgb( vec3 c ){ return mix( c * 12.92, 1.055 * pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( vec3( 0.0031308 ), c ) ); }',
    'float ign( vec2 p ){ return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }',
    'void main(){ vec3 c = max( texture2D( tColor, vUv ).rgb, vec3( 0.0 ) ) * uExp + texture2D( tBloom, vUv ).rgb * uBloom;',
    '  c = srgb( aces( c ) ); vec2 q = vUv - 0.5; c *= 1.0 - uVig * dot( q, q ); c += ( ign( gl_FragCoord.xy + uSeed ) - 0.5 ) / 255.0 * step( 0.5, uSeed );',
    '  gl_FragColor = vec4( c, 1.0 ); }'].join('\n'), { tColor: { value: null }, tBloom: { value: null }, uExp: { value: 1 }, uBloom: { value: 0.3 }, uVig: { value: 0.26 }, uSeed: { value: 0 } });
  var accMat = SM('uniform sampler2D tPrev; uniform sampler2D tNew; uniform float uW; varying vec2 vUv; void main(){ gl_FragColor = mix( texture2D( tPrev, vUv ), texture2D( tNew, vUv ), uW ); }', { tPrev: { value: null }, tNew: { value: null }, uW: { value: 1 } });
  var blitMat = SM([
    'uniform sampler2D tTex; uniform float uSeed; varying vec2 vUv;',
    'float ign( vec2 p ){ return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }',
    'void main(){ vec3 c = texture2D( tTex, vUv ).rgb; c += ( ign( gl_FragCoord.xy + uSeed ) - 0.5 ) / 255.0; gl_FragColor = vec4( c, 1.0 ); }'].join('\n'), { tTex: { value: null }, uSeed: { value: 0 } });
  var normalMat = new T3.MeshNormalMaterial();

  /* ---------- estado ---------- */
  var E = { renderer: renderer, cena: cena, camera: camera, sol: sol, casa: null, entorno: null, noite: false, exposicao: 1, exposicaoAlvo: 1, sujo: true, sombraSuja: true, amostra: 0, quadros: 0,
    nivel: 'alta', pedido: 'auto', teto: 'alta', aoQuadro: null, aoProgresso: null, aoNivel: null, planoRefl: 0, reflLigado: true, aguaVista: false, emaMs: 30, contexto: true };
  var Q = NIVEIS.alta, cssW = 2, cssH = 2, bw = 2, bh = 2, iw = 2, ih = 2, escAgora = 1, sI = 1, tremido = false, seq = 0, ultimoSujo = 0, semente = 0, raf = 0, ativo = false, tAnt = 0, msaaAtual = -1;
  var tLento = 0, tRapido = 0, tTroca = 0, solBase = new T3.Vector3(), solDir = new T3.Vector3(SOL.x, SOL.z, -SOL.y), eixoA = new T3.Vector3(), eixoB = new T3.Vector3();
  eixoA.crossVectors(solDir, new T3.Vector3(0, 1, 0)).normalize(); eixoB.crossVectors(solDir, eixoA).normalize();

  function alocar(esc) {
    escAgora = esc; iw = Math.max(2, Math.round(bw * esc)); ih = Math.max(2, Math.round(bh * esc));
    var m = Math.min(Q.msaa, msaaMax);
    if (!cenaRT || msaaAtual !== m) { if (cenaRT) cenaRT.dispose(); cenaRT = new T3.WebGLRenderTarget(iw, ih, { type: hdr, samples: m }); msaaAtual = m; }
    [cenaRT, corRT, ldrRT, accA, accB].forEach(function (rt) { rt.setSize(iw, ih); });
    var aw = Math.max(2, Math.round(iw * Q.ao)), ah = Math.max(2, Math.round(ih * Q.ao));
    [gRT, aoRT, aoRT2].forEach(function (rt) { rt.setSize(aw, ah); });
    blurMat.uniforms.uTexel.value.set(1 / aw, 1 / ah);
    reflRT.setSize(Math.max(2, iw >> 1), Math.max(2, ih >> 1));
    var w = iw, h = ih, j;
    for (j = 0; j < NB; j++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); bDes[j].setSize(w, h); if (j < NB - 1) bSob[j].setSize(w, h); }
  }
  function ajustarFov() {
    var a = camera.aspect, g = 180 / Math.PI;
    camera.fov = Math.min(92, Math.max(62, 2 * Math.atan(0.92 / a) * g)); camera.updateProjectionMatrix();
  }
  E.tamanho = function (w, h) {
    cssW = Math.max(2, w); cssH = Math.max(2, h);
    var dpr = Math.min(window.devicePixelRatio || 1, 2), pr = Math.max(0.5, Math.min(dpr, Math.sqrt(Q.maxPix / (cssW * cssH))));
    renderer.setPixelRatio(pr); renderer.setSize(cssW, cssH, false);
    bw = Math.floor(cssW * pr); bh = Math.floor(cssH * pr);
    sI = clamp(Math.sqrt(Q.movPix / (bw * bh)), Q.minS, 1);
    camera.aspect = cssW / cssH; ajustarFov(); alocar(1); E.sujo = true;
  };
  function aplicarNivel(nome) {
    E.nivel = nome; Q = NIVEIS[nome];
    if (sol.shadow.mapSize.x !== Q.sombra) { sol.shadow.mapSize.set(Q.sombra, Q.sombra); if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } E.sombraSuja = true; }
    E.tamanho(cssW, cssH); tLento = tRapido = 0; tTroca = performance.now();
    if (E.aoNivel) E.aoNivel(E.pedido, nome);
  }
  E.qualidade = function (pedido) {                                    // 'auto' | 'baixa' | 'media' | 'alta'
    E.pedido = pedido;
    aplicarNivel(pedido === 'auto' ? (ORDEM_NIVEIS.indexOf(E.nivel) > ORDEM_NIVEIS.indexOf(E.teto) ? E.teto : E.nivel) : pedido);
  };

  /* ---------- céu, sol e ambiente (dia / noite) ---------- */
  function ambiente(noite) {
    var ch = noite ? 'noite' : 'dia';
    if (!envs[ch]) { ceu.u.uNoite.value = noite ? 1 : 0; ceu.u.uDisco.value = 0; envs[ch] = pmrem.fromScene(cenaCeu, 0, 0.1, 100); ceu.u.uDisco.value = 1; }
    return envs[ch].texture;
  }
  E.definirNoite = function (noite) {
    E.noite = !!noite; cena.environment = ambiente(E.noite); ceu.u.uNoite.value = E.noite ? 1 : 0;
    if (E.noite) { sol.color.setRGB(0.55, 0.68, 1.0); sol.intensity = 0.1; cena.fog.color.setRGB(0.02, 0.025, 0.045); UNI.uPlCeu.value.set(0.03, 0.04, 0.075); UNI.uPlLamp.value.set(1.0, 0.78, 0.55, 6.2); UNI.uAguaLuz.value.set(0.5, 1.7, 2.4); }
    else { sol.color.setRGB(1.0, 0.93, 0.82); sol.intensity = 8.5; cena.fog.color.setRGB(0.6, 0.76, 0.95); UNI.uPlCeu.value.set(3.85, 3.72, 3.45); UNI.uPlLamp.value.set(1.0, 0.78, 0.55, 0); UNI.uAguaLuz.value.set(1.5, 1.5, 1.45); }
    if (E.entorno) E.entorno.noite(E.noite);
    if (E.casa) E.casa.grupo.children.forEach(function (m) { if (m.userData.chave === 'luzTeto' || m.userData.chave === 'luzFora') m.material = E.noite ? MAT.luzOn : MAT.luzOff; });
    lampadas(); E.sujo = true; E.sombraSuja = true;
  };
  function lampadas() {                                                // quais luminárias valem agora (de noite, todas; de dia, só as dos cômodos sem janela)
    var n = 0, L = E.casa ? E.casa.lampadas : [];
    L.forEach(function (l) {
      if (n >= N_LAMP || !(E.noite || l.sempre)) return;
      var fora = l.tipo !== 'plafon', z0 = l.andar * ALT.andar;
      UNI.uPlPos.value[n].set(l.x, l.z, -l.y, l.alc);
      UNI.uPlCor.value[n].set(l.cor[0] * l.pot, l.cor[1] * l.pot, l.cor[2] * l.pot, l.k);
      UNI.uPlAlt.value[n].set(z0 - (l.andar ? 0.16 : 0.5), z0 + (fora ? 4.5 : ALT.andar - 0.075), l.alc);
      n++;
    });
    UNI.uPlN.value = n;
  }
  function enquadrarSol() {                                            // câmera de sombra do sol justa na casa
    var c = E.casa.caixa, zt = E.casa.altura + 0.6, cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, D = 46, cam = sol.shadow.camera, v = new T3.Vector3(), mn = new T3.Vector3(1e9, 1e9, 1e9), mx = new T3.Vector3(-1e9, -1e9, -1e9), j;
    sol.target.position.set(cx, zt / 2, -cy); sol.target.updateMatrixWorld();
    solBase.copy(sol.target.position).addScaledVector(solDir, D); sol.position.copy(solBase); sol.updateMatrixWorld();
    cam.position.copy(sol.position); cam.lookAt(sol.target.position); cam.updateMatrixWorld();
    for (j = 0; j < 8; j++) { v.set(j & 1 ? c.x1 + 0.6 : c.x0 - 0.6, j & 2 ? zt : -0.6, -(j & 4 ? c.y1 + 0.6 : c.y0 - 0.6)).applyMatrix4(cam.matrixWorldInverse); mn.min(v); mx.max(v); }
    cam.left = mn.x; cam.right = mx.x; cam.bottom = mn.y; cam.top = mx.y; cam.near = Math.max(0.5, -mx.z - 1); cam.far = -mn.z + 1; cam.updateProjectionMatrix();
  }
  E.definirCasa = function (casa, texCampo, texVis) {
    E.casa = casa; cena.add(casa.grupo);
    UNI.uPlCampo.value = texCampo; UNI.uPlVis.value = texVis; UNI.uPlOrg.value.fromArray(casa.campo.org);
    if (casa.piscina) { var r = casa.piscina.r; UNI.uPisc0.value.set(r.x0, casa.piscina.zFundo, -r.y1); UNI.uPisc1.value.set(r.x1, casa.piscina.zAgua, -r.y0); }
    enquadrarSol(); E.definirNoite(E.noite);
  };
  E.retirarCasa = function () {
    if (!E.casa) return;
    cena.remove(E.casa.grupo); E.casa.grupo.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    if (UNI.uPlCampo.value) UNI.uPlCampo.value.dispose(); if (UNI.uPlVis.value) UNI.uPlVis.value.dispose();
    UNI.uPlCampo.value = null; UNI.uPlVis.value = null; E.casa = null;
  };
  E.definirEntorno = function (ent) { if (E.entorno) { cena.remove(E.entorno.grupo); E.entorno.descartar(); } E.entorno = ent; if (ent) { ent.grupo.traverse(function (o) { o.layers.set(2); }); cena.add(ent.grupo); ent.noite(E.noite); } };

  /* ---------- reflexo planar (câmera espelhada no plano y = h, com corte oblíquo) ---------- */
  var vcam = new T3.PerspectiveCamera(), _p = new T3.Vector3(), _l = new T3.Vector3(), _u = new T3.Vector3(), _rot = new T3.Matrix4(), _pl = new T3.Plane(), _cp = new T3.Vector4(), _q = new T3.Vector4();
  var _bias = new T3.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  vcam.layers.enable(1); vcam.layers.enable(2);
  function renderReflexo(h) {
    _p.setFromMatrixPosition(camera.matrixWorld); _rot.extractRotation(camera.matrixWorld);
    _l.set(0, 0, -1).applyMatrix4(_rot).add(_p); _u.set(0, 1, 0).applyMatrix4(_rot);
    vcam.position.set(_p.x, 2 * h - _p.y, _p.z); vcam.up.set(_u.x, -_u.y, _u.z); vcam.lookAt(_l.x, 2 * h - _l.y, _l.z);
    vcam.near = camera.near; vcam.far = camera.far; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(camera.projectionMatrix); vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    UNI.uReflMat.value.copy(_bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    _pl.set(_u.set(0, 1, 0), -h); _pl.applyMatrix4(vcam.matrixWorldInverse);
    _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    var e = vcam.projectionMatrix.elements;
    _q.x = (Math.sign(_cp.x) + e[8]) / e[0]; _q.y = (Math.sign(_cp.y) + e[9]) / e[5]; _q.z = -1; _q.w = (1 + e[10]) / e[14];
    _cp.multiplyScalar(2 / _cp.dot(_q));
    e[2] = _cp.x; e[6] = _cp.y; e[10] = _cp.z + 1 - 0.003; e[14] = _cp.w;
    var k = UNI.uReflK.value.x; UNI.uReflK.value.x = 0; UNI.uReflTex.value = texVazia;      // não se pode ler a textura em que se está desenhando
    renderer.setRenderTarget(reflRT); renderer.render(cena, vcam);
    UNI.uReflK.value.x = k; UNI.uReflTex.value = reflRT.texture;
  }

  function renderizar(s, parado, animado) {
    renderer.info.reset();
    var casa = E.casa, js = animado && s > 0 ? 1 + (s % 16) : s, comAO = parado || Q.aoMov, comRefl = E.reflLigado && (parado || Q.reflMov), j, w, h, u;
    if (s > 0) camera.setViewOffset(iw, ih, halton(js, 2) - 0.5, halton(js, 3) - 0.5, iw, ih); else if (camera.view) camera.clearViewOffset();
    if (s > 0 && !animado) {                                            // sol com tamanho: sombra nítida perto de quem a lança, suave longe
      var a = halton(s, 5) * 6.2832, r = Math.sqrt(halton(s, 7)) * 0.62;
      sol.position.copy(solBase).addScaledVector(eixoA, Math.cos(a) * r).addScaledVector(eixoB, Math.sin(a) * r); sol.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true; tremido = true;
    } else {
      if (tremido) { sol.position.copy(solBase); sol.updateMatrixWorld(); }
      if (tremido || E.sombraSuja) renderer.shadowMap.needsUpdate = true;
      tremido = false; E.sombraSuja = false;
    }
    UNI.uReflK.value.set(comRefl ? 1 : 0, E.planoRefl);
    if (comRefl) renderReflexo(E.planoRefl);
    renderer.setRenderTarget(cenaRT); renderer.render(cena, camera);
    if (comAO) {
      var bg = cena.background, fg = cena.fog; cena.overrideMaterial = normalMat; cena.fog = null; camera.layers.set(0);
      renderer.setRenderTarget(gRT); renderer.render(cena, camera);
      cena.overrideMaterial = null; cena.fog = fg; cena.background = bg; camera.layers.enable(1); camera.layers.enable(2);
      u = aoMat.uniforms; u.tDepth.value = gRT.depthTexture; u.tNormal.value = gRT.texture; u.uProj.value.copy(camera.projectionMatrix); u.uProjInv.value.copy(camera.projectionMatrixInverse); u.uSeed.value = s;
      passe(aoMat, aoRT);
      blurMat.uniforms.tAO.value = aoRT.texture; blurMat.uniforms.tDepth.value = gRT.depthTexture; blurMat.uniforms.uNear.value = camera.near; blurMat.uniforms.uFar.value = camera.far;
      passe(blurMat, aoRT2);
    }
    compMat.uniforms.tColor.value = cenaRT.texture; compMat.uniforms.tAO.value = aoRT2.texture; compMat.uniforms.uAO.value = comAO ? 1 : 0;
    passe(compMat, corRT);
    /* bloom: só o que passa do branco, espalhado em 5 oitavas */
    claroMat.uniforms.tColor.value = corRT.texture; claroMat.uniforms.uExp.value = E.exposicao; passe(claroMat, bDes[0]);
    for (j = 1; j < NB; j++) { desceMat.uniforms.tTex.value = bDes[j - 1].texture; desceMat.uniforms.uH.value.set(0.5 / bDes[j - 1].width, 0.5 / bDes[j - 1].height); passe(desceMat, bDes[j]); }
    var de = bDes[NB - 1];
    for (j = NB - 2; j >= 0; j--) { sobeMat.uniforms.tTex.value = de.texture; sobeMat.uniforms.tSoma.value = bDes[j].texture; sobeMat.uniforms.uH.value.set(0.5 / de.width, 0.5 / de.height); passe(sobeMat, bSob[j]); de = bSob[j]; }
    u = finalMat.uniforms; u.tColor.value = corRT.texture; u.tBloom.value = bSob[0].texture; u.uExp.value = E.exposicao; u.uBloom.value = E.noite ? 0.34 : 0.2;
    semente = (semente + 7.31) % 64;
    if (!parado) { u.uSeed.value = semente + 1; passe(finalMat, null); }
    else {
      u.uSeed.value = 0; passe(finalMat, ldrRT);
      accMat.uniforms.tPrev.value = accA.texture; accMat.uniforms.tNew.value = ldrRT.texture; accMat.uniforms.uW.value = animado ? Math.max(1 / (s + 1), 0.16) : 1 / (s + 1);
      passe(accMat, accB); var t = accA; accA = accB; accB = t;
      blitMat.uniforms.tTex.value = accA.texture; blitMat.uniforms.uSeed.value = semente; passe(blitMat, null);
    }
    if (camera.view) camera.clearViewOffset();
    E.quadros++;
  }

  function adaptar(agora, dt) {                                        // nível automático: mede o tempo de quadro em movimento
    E.emaMs = E.emaMs * 0.85 + dt * 0.15;
    if (E.emaMs > 46 && sI > Q.minS + 0.001) { sI = Math.max(Q.minS, sI * 0.95); return; }
    if (E.pedido !== 'auto' || agora - tTroca < 3500) return;
    var k = ORDEM_NIVEIS.indexOf(E.nivel);
    if (E.emaMs > 46) { tLento += dt; tRapido = 0; if (tLento > 1600 && k > 0) aplicarNivel(ORDEM_NIVEIS[k - 1]); }
    else if (E.emaMs < 19) { tRapido += dt; tLento = 0; if (tRapido > 5000 && k < ORDEM_NIVEIS.indexOf(E.teto)) aplicarNivel(ORDEM_NIVEIS[k + 1]); }
    else { tLento = Math.max(0, tLento - dt); tRapido = 0; }
  }
  function quadro(agora) {
    raf = ativo ? requestAnimationFrame(quadro) : 0;
    if (!ativo || !E.casa || cssW < 4 || !E.contexto) return;
    var dt = Math.min(100, agora - tAnt); tAnt = agora;
    if (E.aoQuadro) E.aoQuadro(dt / 1000, agora);
    var de = E.exposicaoAlvo - E.exposicao;
    if (Math.abs(de) > E.exposicao * 0.012) { E.exposicao += de * (1 - Math.exp(-dt / 420)); E.sujo = true; } else if (de !== 0) { E.exposicao = E.exposicaoAlvo; }
    var anim = E.aguaVista;
    if (anim || E.sujo) UNI.uTempo.value += dt / 1000;
    ceu.u.uTempo.value = UNI.uTempo.value;
    if (E.sujo) {
      E.sujo = false; seq++;
      if (seq >= 3) adaptar(agora, agora - ultimoSujo);
      ultimoSujo = agora;
      if (seq >= 3 && Math.abs(escAgora - sI) > 0.04 && sI < 0.97) alocar(sI);
      renderizar(0, false, false); E.amostra = 0;
      if (E.aoProgresso) E.aoProgresso(0);
    } else {
      seq = 0;
      if (escAgora !== 1) { if (agora - ultimoSujo > 170) { alocar(1); renderizar(0, true, anim); E.amostra = 1; } }
      else if (anim) { if (agora - ultimoSujo > 60) { renderizar(E.amostra, true, true); E.amostra = Math.min(E.amostra + 1, 100000); if (E.aoProgresso) E.aoProgresso(1); } }
      else if (E.amostra < Q.amostras && agora - ultimoSujo > 60) { renderizar(E.amostra, true, false); E.amostra++; if (E.aoProgresso) E.aoProgresso(E.amostra / Q.amostras); }
    }
  }
  E.iniciar = function () { if (ativo) return; ativo = true; tAnt = performance.now(); E.sujo = true; raf = requestAnimationFrame(quadro); };
  E.parar = function () { ativo = false; if (raf) cancelAnimationFrame(raf); raf = 0; };
  E.ativo = function () { return ativo; };
  E.sujar = function (sombra) { E.sujo = true; if (sombra) E.sombraSuja = true; };
  E.aquecer = function () { try { renderer.compile(cena, camera); } catch (e) { /* segue */ } };
  E.pronto = function () { return !E.sujo && escAgora === 1 && (E.aguaVista ? E.amostra >= Q.amostras : E.amostra >= Q.amostras); };
  E.descartar = function () {
    E.parar(); E.retirarCasa(); E.definirEntorno(null);
    [cenaRT, gRT, aoRT, aoRT2, corRT, ldrRT, accA, accB, reflRT].concat(bDes, bSob).forEach(function (rt) { if (rt) rt.dispose(); });
    if (envs.dia) envs.dia.dispose(); if (envs.noite) envs.noite.dispose(); pmrem.dispose();
    ceu.malha.geometry.dispose(); ceu.malha.material.dispose(); renderer.dispose();
  };
  alocar(1);
  return E;
}
