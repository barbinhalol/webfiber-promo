
/* =====================================================================================================
   6. MOTOR GRÁFICO: HDR com MSAA, sol com sombra, oclusão de ambiente, reflexo planar (piso ou piscina),
      bloom, ACES e refinamento progressivo quando a câmera para (antisserrilhado, sombra suave, oclusão limpa)
   ===================================================================================================== */
/* Degraus de carga, do mais leve ao mais completo. O passeio começa baixo e sobe enquanto o quadro couber no orçamento;
   se um quadro estoura (~95 ms), desce já no seguinte. pix = pontos desenhados andando; par = parado (refino completo).
   cheio = o refino parado usa oclusão, reflexo e sol com tamanho; senão o refino só acumula quadros (antisserrilhado). */
var DEGRAUS = [
  { pix: 0.10e6, par: 0.10e6, msaa: 0, ao: 0, aoMov: false, refl: false, reflMov: false, bloom: false, sombra: 1024, amostras: 6, cheio: false },
  { pix: 0.20e6, par: 0.20e6, msaa: 0, ao: 0, aoMov: false, refl: false, reflMov: false, bloom: false, sombra: 1024, amostras: 8, cheio: false },
  { pix: 0.38e6, par: 0.38e6, msaa: 0, ao: 0, aoMov: false, refl: false, reflMov: false, bloom: true, sombra: 1024, amostras: 10, cheio: false },
  { pix: 0.60e6, par: 0.85e6, msaa: 0, ao: 0.5, aoMov: false, refl: true, reflMov: false, bloom: true, sombra: 1024, amostras: 10, cheio: true },
  { pix: 0.85e6, par: 1.35e6, msaa: 4, ao: 0.5, aoMov: true, refl: true, reflMov: false, bloom: true, sombra: 2048, amostras: 20, cheio: true },
  { pix: 1.50e6, par: 2.30e6, msaa: 4, ao: 1, aoMov: true, refl: true, reflMov: true, bloom: true, sombra: 2048, amostras: 36, cheio: true }
];
var TETO_NIVEL = { auto: 5, baixa: 3, media: 4, alta: 5 }, NOME_GRAU = ['baixa', 'baixa', 'baixa', 'baixa', 'media', 'alta'];
var ORCA = { estouro: 95, lento: 62, folga: 36 };                       // ms por quadro: acima de `estouro` desce já; média acima de `lento` desce; até `folga` pode subir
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
  var espRT = mk({ type: hdr, minFilter: T3.LinearFilter, magFilter: T3.LinearFilter });
  UNI.uReflTex.value = reflRT.texture; UNI.uEspTex.value = espRT.texture;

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
    nivel: 'baixa', grau: 2, pedido: 'auto', teto: 5, forcar: false, custo: 0, aoQuadro: null, aoProgresso: null, aoNivel: null, planoRefl: 0, reflLigado: true, aguaVista: false, emaMs: 30, contexto: true };
  var Q = DEGRAUS[2], cssW = 2, cssH = 2, iw = 2, ih = 2, parAlocado = false, tremido = false, seq = 0, ultimoSujo = 0, semente = 0, raf = 0, ativo = false, tAnt = 0, tRender = 0, msaaAtual = -1;
  var rapidos = 0, tTroca = 0, bloqueio = [], refinoLeve = 0, cerca = null, tEnvio = 0, tipoEnvio = '', proximo = 0;
  var solBase = new T3.Vector3(), solDir = new T3.Vector3(SOL.x, SOL.z, -SOL.y), eixoA = new T3.Vector3(), eixoB = new T3.Vector3();
  eixoA.crossVectors(solDir, new T3.Vector3(0, 1, 0)).normalize(); eixoB.crossVectors(solDir, eixoA).normalize();

  /* a tela (canvas) tem o tamanho do que se desenha; o CSS a estica até o contêiner (aparelho fraco desenha menos pontos) */
  function alocar(parado) {
    var pix = parado ? Q.par : Q.pix, k = Math.min(Math.min(window.devicePixelRatio || 1, 2), Math.sqrt(pix / (cssW * cssH))), w = Math.max(2, Math.round(cssW * k)), h = Math.max(2, Math.round(cssH * k)), m = Math.min(Q.msaa, msaaMax), j;
    parAlocado = !!parado;
    if (!cenaRT || msaaAtual !== m) { if (cenaRT) cenaRT.dispose(); cenaRT = new T3.WebGLRenderTarget(w, h, { type: hdr, samples: m }); msaaAtual = m; }
    else if (w === iw && h === ih) return;
    iw = w; ih = h;
    renderer.setPixelRatio(1); renderer.setSize(iw, ih, false);
    [cenaRT, corRT, ldrRT, accA, accB].forEach(function (rt) { rt.setSize(iw, ih); });
    var aw = Math.max(2, Math.round(iw * (Q.ao || 0.5))), ah = Math.max(2, Math.round(ih * (Q.ao || 0.5)));
    if (!Q.ao) { aw = ah = 2; }
    [gRT, aoRT, aoRT2].forEach(function (rt) { rt.setSize(aw, ah); });
    blurMat.uniforms.uTexel.value.set(1 / aw, 1 / ah);
    if (Q.refl) { reflRT.setSize(Math.max(2, iw >> 1), Math.max(2, ih >> 1)); espRT.setSize(Math.max(2, Math.round(iw * 0.6)), Math.max(2, Math.round(ih * 0.6))); } else { reflRT.setSize(2, 2); espRT.setSize(2, 2); }
    w = iw; h = ih;
    for (j = 0; j < NB; j++) { w = Q.bloom ? Math.max(2, w >> 1) : 2; h = Q.bloom ? Math.max(2, h >> 1) : 2; bDes[j].setSize(w, h); if (j < NB - 1) bSob[j].setSize(w, h); }
  }
  function ajustarFov() {
    var a = camera.aspect, g = 180 / Math.PI;
    camera.fov = Math.min(92, Math.max(62, 2 * Math.atan(0.92 / a) * g)); camera.updateProjectionMatrix();
  }
  E.tamanho = function (w, h) {
    if (Math.abs(w - cssW) < 1 && Math.abs(h - cssH) < 1 && cenaRT) return;
    cssW = Math.max(2, w); cssH = Math.max(2, h);
    camera.aspect = cssW / cssH; ajustarFov(); iw = ih = 0; alocar(false); E.sujo = true;
  };
  function aplicarGrau(g) {
    E.grau = g; Q = DEGRAUS[g]; E.nivel = NOME_GRAU[g];
    if (sol.shadow.mapSize.x !== Q.sombra) { sol.shadow.mapSize.set(Q.sombra, Q.sombra); if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } E.sombraSuja = true; }
    iw = ih = 0; alocar(false); rapidos = 0; refinoLeve = 0; tTroca = agoraMs(); E.emaMs = 30; E.sujo = true;
    if (E.entorno) E.entorno.detalhe(g > 0);                              // no degrau de emergência as copas ficam simplificadas (as mesmas árvores, um gomo só)
    if (E.aoNivel) E.aoNivel(E.pedido, E.nivel, g < 3);
  }
  /* 'auto' | 'baixa' | 'media' | 'alta'. Escolha manual vai direto ao degrau pedido, mas o orçamento continua valendo (a não ser em teste, com forcar) */
  E.qualidade = function (pedido, forcar) {
    E.pedido = pedido; E.teto = TETO_NIVEL[pedido] === undefined ? 5 : TETO_NIVEL[pedido]; E.forcar = !!forcar; bloqueio = [];
    if (E.forcar && cerca) { gl.deleteSync(cerca); cerca = null; }
    aplicarGrau(pedido === 'auto' && !forcar ? Math.min(E.grau, E.teto) : E.teto);
  };

  /* ---------- céu, sol e ambiente (dia / noite) ---------- */
  function ambiente(noite) {
    var ch = noite ? 'noite' : 'dia';
    if (!envs[ch]) { ceu.u.uNoite.value = noite ? 1 : 0; ceu.u.uDisco.value = 0; envs[ch] = pmrem.fromScene(cenaCeu, 0, 0.1, 100); ceu.u.uDisco.value = 1; }
    return envs[ch].texture;
  }
  E.definirNoite = function (noite) {
    E.noite = !!noite; cena.environment = ambiente(E.noite); ceu.u.uNoite.value = E.noite ? 1 : 0;
    if (E.noite) { sol.color.setRGB(0.55, 0.68, 1.0); sol.intensity = 0.1; cena.fog.color.setRGB(0.02, 0.025, 0.045); UNI.uPlCeu.value.set(0.03, 0.04, 0.075); UNI.uPlLamp.value.set(1.0, 0.78, 0.55, 5.2); UNI.uAguaLuz.value.set(0.3, 1.0, 1.45); UNI.uPlK.value.w = 1; }
    else { sol.color.setRGB(1.0, 0.93, 0.82); sol.intensity = 8.5; cena.fog.color.setRGB(0.6, 0.76, 0.95); UNI.uPlCeu.value.set(3.85, 3.72, 3.45); UNI.uPlLamp.value.set(1.0, 0.78, 0.55, 0); UNI.uAguaLuz.value.set(1.5, 1.5, 1.45); UNI.uPlK.value.w = 1.9; }   // w: à sombra, fora, chega também a luz rebatida do entorno ensolarado
    if (E.entorno) E.entorno.noite(E.noite);
    if (E.casa) E.casa.grupo.children.forEach(function (m) { if (m.userData.chave === 'luzTeto' || m.userData.chave === 'luzFora') m.material = E.noite ? MAT.luzOn : MAT.luzOff; });
    lampadas(); E.sujo = true; E.sombraSuja = true;
  };
  function lampadas() {                                                // quais luminárias valem agora (de noite, todas; de dia, só as dos cômodos sem janela)
    var n = 0, L = E.casa ? E.casa.lampadas : [];
    L.forEach(function (l) {
      if (n >= N_LAMP || !(E.noite || l.sempre) || !(l.pot > 0)) return;
      var fora = l.tipo !== 'plafon', z0 = l.andar * ALT.andar;
      UNI.uPlPos.value[n].set(l.x, l.z, -l.y, l.alc);
      UNI.uPlCor.value[n].set(l.cor[0] * l.pot, l.cor[1] * l.pot, l.cor[2] * l.pot, l.k);
      UNI.uPlAlt.value[n].set(z0 - (l.andar ? 0.16 : 0.5), z0 + (fora ? 4.5 : ALT.andar - 0.075), l.alc);
      n++;
    });
    UNI.uPlN.value = n;
  }
  E.lampadas = function () { lampadas(); E.sujo = true; };              // a decoração apagou ou trocou a cor de uma luz (fita de LED)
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
    var e = casa.esc;
    if (e) {
      var k = e.h / (e.len2 / e.n2), a0 = (e.n1 + e.nw) * e.h - 0.14;
      var c1 = e.P(0, 0.012, -0.02), c2 = e.P(0, e.W2 + 0.02, e.len2 + 0.02);     // a face da parede virada para a sala fica de fora
      UNI.uPlEsc.value.set(Math.min(c1[0], c2[0]), Math.min(-c1[1], -c2[1]), Math.max(c1[0], c2[0]), Math.max(-c1[1], -c2[1]));
      UNI.uPlEscP.value.set(-k * e.d2[0], 1, k * e.d2[1], -a0 + k * (e.piv[0] * e.d2[0] + e.piv[1] * e.d2[1]));
    } else UNI.uPlEsc.value.set(1, 1, -1, -1);
    if (casa.piscina) { var r = casa.piscina.r; UNI.uPisc0.value.set(r.x0, casa.piscina.zFundo, -r.y1); UNI.uPisc1.value.set(r.x1, casa.piscina.zAgua, -r.y0); }
    enquadrarSol(); E.definirNoite(E.noite);
  };
  /* sofás: grupo à parte, para trocar de modelo sem refazer a casa */
  E.definirSofas = function (g) {
    if (E.sofas) { cena.remove(E.sofas); E.sofas.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); }
    E.sofas = g || null; if (g) cena.add(g);
    E.sombraSuja = true; E.sujo = true;
  };
  /* grupos avulsos da etapa 2: o móvel selecionado (desenhado à parte enquanto é arrastado) e as marcas de seleção */
  E.extras = {};
  E.definirExtra = function (nome, g) {
    var a = E.extras[nome]; if (a) { cena.remove(a); a.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); }
    E.extras[nome] = g || null; if (g) cena.add(g);
    E.sombraSuja = true; E.sujo = true;
  };
  E.retirarCasa = function () {
    E.definirSofas(null); Object.keys(E.extras).forEach(function (k) { E.definirExtra(k, null); });
    if (!E.casa) return;
    cena.remove(E.casa.grupo); E.casa.grupo.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    if (UNI.uPlCampo.value) UNI.uPlCampo.value.dispose(); if (UNI.uPlVis.value) UNI.uPlVis.value.dispose();
    UNI.uPlCampo.value = null; UNI.uPlVis.value = null; E.casa = null;
  };
  E.definirEntorno = function (ent) { if (E.entorno) { cena.remove(E.entorno.grupo); E.entorno.descartar(); } E.entorno = ent; if (ent) { ent.grupo.traverse(function (o) { o.layers.set(2); }); cena.add(ent.grupo); ent.noite(E.noite); ent.detalhe(E.grau > 0); } };

  /* ---------- reflexo planar: câmera espelhada num plano (piso, água ou espelho de parede), com corte oblíquo ---------- */
  var vcam = new T3.PerspectiveCamera(), _p = new T3.Vector3(), _l = new T3.Vector3(), _u = new T3.Vector3(), _n = new T3.Vector3(), _o = new T3.Vector3(), _rot = new T3.Matrix4(), _pl = new T3.Plane(), _cp = new T3.Vector4(), _q = new T3.Vector4();
  var _bias = new T3.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  vcam.layers.enable(1); vcam.layers.enable(2);
  function espelhar(rt, ox, oy, oz, nx, ny, nz, matriz) {                // plano que passa por (ox,oy,oz) com normal (nx,ny,nz), em coordenadas do three.js
    var d, e;
    _n.set(nx, ny, nz); _o.set(ox, oy, oz);
    _p.setFromMatrixPosition(camera.matrixWorld); _rot.extractRotation(camera.matrixWorld);
    _l.set(0, 0, -1).applyMatrix4(_rot).add(_p); _u.set(0, 1, 0).applyMatrix4(_rot);
    d = _p.clone().sub(_o).dot(_n); vcam.position.copy(_p).addScaledVector(_n, -2 * d);
    d = _l.clone().sub(_o).dot(_n); _l.addScaledVector(_n, -2 * d);
    _u.addScaledVector(_n, -2 * _u.dot(_n)); vcam.up.copy(_u); vcam.lookAt(_l);
    vcam.near = camera.near; vcam.far = camera.far; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(camera.projectionMatrix); vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    matriz.copy(_bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    _pl.setFromNormalAndCoplanarPoint(_n, _o); _pl.applyMatrix4(vcam.matrixWorldInverse);
    _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    e = vcam.projectionMatrix.elements;
    _q.x = (Math.sign(_cp.x) + e[8]) / e[0]; _q.y = (Math.sign(_cp.y) + e[9]) / e[5]; _q.z = -1; _q.w = (1 + e[10]) / e[14];
    _cp.multiplyScalar(2 / _cp.dot(_q));
    e[2] = _cp.x; e[6] = _cp.y; e[10] = _cp.z + 1 - 0.003; e[14] = _cp.w;
    var k = UNI.uReflK.value.x, ke = UNI.uEspK.value; UNI.uReflK.value.x = 0; UNI.uEspK.value = 0; UNI.uReflTex.value = texVazia; UNI.uEspTex.value = texVazia;   // não se pode ler a textura em que se está desenhando
    renderer.setRenderTarget(rt); renderer.render(cena, vcam);
    UNI.uReflK.value.x = k; UNI.uEspK.value = ke; UNI.uReflTex.value = reflRT.texture; UNI.uEspTex.value = espRT.texture;
  }
  function renderReflexo(h) { espelhar(reflRT, 0, h, 0, 0, 1, 0, UNI.uReflMat.value); }
  /* há um espelho de parede à vista, de frente e perto? (só um por quadro: o mais próximo) */
  var frE = new T3.Frustum(), mtE = new T3.Matrix4(), cxE = new T3.Box3();
  function espelhoVisto() {
    var L = E.casa ? E.casa.espelhos : null, best = null, bd = 7.5, j, m, d, cp = camera.position;
    if (!L || !L.length) return null;
    mtE.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frE.setFromProjectionMatrix(mtE);
    for (j = 0; j < L.length; j++) {
      m = L[j]; d = (cp.x - m.x) * m.nx + (-cp.z - m.y) * m.ny;
      if (d < 0.05 || d > bd || Math.abs(cp.y - m.z) > 2.2) continue;
      cxE.min.set(m.x - m.larg / 2 - 0.02, m.z - m.alt / 2, -m.y - m.larg / 2 - 0.02); cxE.max.set(m.x + m.larg / 2 + 0.02, m.z + m.alt / 2, -m.y + m.larg / 2 + 0.02);
      if (frE.intersectsBox(cxE)) { best = m; bd = d; }
    }
    return best;
  }

  /* um quadro. s = número da amostra (0 = sem tremor); parado = acumula; cheio = com tudo (oclusão, reflexo, sol com tamanho) */
  function renderizar(s, parado, animado, cheio) {
    renderer.info.reset();
    var js = animado && s > 0 ? 1 + (s % 16) : s, comAO = Q.ao > 0 && (cheio || Q.aoMov), comRefl = E.reflLigado && Q.refl && (cheio || Q.reflMov), j, u, cor, de;
    if (s > 0) camera.setViewOffset(iw, ih, halton(js, 2) - 0.5, halton(js, 3) - 0.5, iw, ih); else if (camera.view) camera.clearViewOffset();
    if (s > 0 && cheio && !animado) {                                   // sol com tamanho: sombra nítida perto de quem a lança, suave longe
      var a = halton(s, 5) * 6.2832, r = Math.sqrt(halton(s, 7)) * 0.62;
      sol.position.copy(solBase).addScaledVector(eixoA, Math.cos(a) * r).addScaledVector(eixoB, Math.sin(a) * r); sol.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true; tremido = true;
    } else {
      if (tremido) { sol.position.copy(solBase); sol.updateMatrixWorld(); }
      if (tremido || E.sombraSuja) renderer.shadowMap.needsUpdate = true;
      tremido = false; E.sombraSuja = false;
    }
    var esp = Q.refl && (cheio || Q.reflMov) ? espelhoVisto() : null;
    UNI.uEspK.value = esp ? 1 : 0;
    if (esp) espelhar(espRT, esp.x, esp.z, -esp.y, esp.nx, 0, -esp.ny, UNI.uEspMat.value);
    UNI.uReflK.value.set(comRefl ? 1 : 0, E.planoRefl);
    if (comRefl) renderReflexo(E.planoRefl);
    renderer.setRenderTarget(cenaRT); renderer.render(cena, camera);
    cor = cenaRT.texture;
    if (comAO) {
      var fg = cena.fog; cena.overrideMaterial = normalMat; cena.fog = null; camera.layers.set(0);
      renderer.setRenderTarget(gRT); renderer.render(cena, camera);
      cena.overrideMaterial = null; cena.fog = fg; camera.layers.enable(1); camera.layers.enable(2);
      u = aoMat.uniforms; u.tDepth.value = gRT.depthTexture; u.tNormal.value = gRT.texture; u.uProj.value.copy(camera.projectionMatrix); u.uProjInv.value.copy(camera.projectionMatrixInverse); u.uSeed.value = s;
      passe(aoMat, aoRT);
      blurMat.uniforms.tAO.value = aoRT.texture; blurMat.uniforms.tDepth.value = gRT.depthTexture; blurMat.uniforms.uNear.value = camera.near; blurMat.uniforms.uFar.value = camera.far;
      passe(blurMat, aoRT2);
      compMat.uniforms.tColor.value = cenaRT.texture; compMat.uniforms.tAO.value = aoRT2.texture; compMat.uniforms.uAO.value = 1;
      passe(compMat, corRT); cor = corRT.texture;
    }
    u = finalMat.uniforms; u.tColor.value = cor; u.uExp.value = E.exposicao;
    if (Q.bloom) {                                                      // bloom: só o que passa do branco, espalhado em 5 oitavas
      claroMat.uniforms.tColor.value = cor; claroMat.uniforms.uExp.value = E.exposicao; passe(claroMat, bDes[0]);
      for (j = 1; j < NB; j++) { desceMat.uniforms.tTex.value = bDes[j - 1].texture; desceMat.uniforms.uH.value.set(0.5 / bDes[j - 1].width, 0.5 / bDes[j - 1].height); passe(desceMat, bDes[j]); }
      de = bDes[NB - 1];
      for (j = NB - 2; j >= 0; j--) { sobeMat.uniforms.tTex.value = de.texture; sobeMat.uniforms.tSoma.value = bDes[j].texture; sobeMat.uniforms.uH.value.set(0.5 / de.width, 0.5 / de.height); passe(sobeMat, bSob[j]); de = bSob[j]; }
      u.tBloom.value = bSob[0].texture; u.uBloom.value = E.noite ? 0.34 : 0.2;
    } else { u.tBloom.value = texVazia; u.uBloom.value = 0; }
    semente = (semente + 7.31) % 64;
    if (!parado) { u.uSeed.value = semente + 1; passe(finalMat, null); }
    else {
      u.uSeed.value = 0; passe(finalMat, ldrRT);
      accMat.uniforms.tPrev.value = accA.texture; accMat.uniforms.tNew.value = ldrRT.texture; accMat.uniforms.uW.value = animado ? Math.max(1 / (s + 1), 0.16) : 1 / (s + 1);
      passe(accMat, accB); var t = accA; accA = accB; accB = t;
      blitMat.uniforms.tTex.value = accA.texture; blitMat.uniforms.uSeed.value = semente; passe(blitMat, null);
    }
    if (camera.view) camera.clearViewOffset();
    E.quadros++; tRender = agoraMs();
  }

  /* ---------- orçamento de quadro ----------
     Só um quadro "em voo" por vez: depois de mandar um quadro, espera a placa terminar (cerca de sincronismo, sem travar a página)
     antes de mandar o próximo. O tempo medido decide se desce ou sobe de degrau. */
  function emVoo() {
    if (!cerca) return false;
    var st = gl.clientWaitSync(cerca, 0, 0), agora = agoraMs();
    if (st === gl.TIMEOUT_EXPIRED && agora - tEnvio < 9000) return true;
    gl.deleteSync(cerca); cerca = null;
    E.custo = agora - tEnvio; medir(E.custo, tipoEnvio, agora);
    /* quadro caro: deixa a página respirar antes do próximo. Refinando parado, a folga é do tamanho do próprio quadro (até 0,4 s):
       há aparelhos em que mostrar o quadro segura a página o tempo todo dele, e sem folga os toques esperavam vários quadros seguidos */
    proximo = agora + (E.custo > 45 ? (E.amostra > 0 && !E.sujo ? Math.min(E.custo * 1.2, 400) : Math.min(E.custo * 0.25, 60)) : 0);
    return false;
  }
  function descer(n, agora) { var g = Math.max(0, E.grau - n); if (g === E.grau) return; bloqueio[E.grau] = agora + 25000; aplicarGrau(g); }
  function medir(custo, tipo, agora) {
    E.emaMs = E.emaMs * 0.7 + custo * 0.3;
    if (E.forcar) return;
    if (tipo === 'cheio') { if (custo > 170) refinoLeve = agora + 30000; return; }   // refino completo caro demais: fica só no acúmulo
    if (custo > ORCA.estouro) descer(custo > 450 ? 3 : custo > 220 ? 2 : 1, agora);
    else if (E.emaMs > ORCA.lento) descer(1, agora);
    else if (custo <= ORCA.folga) { rapidos++; if (rapidos >= 8 && agora - tTroca > 600 && E.grau < E.teto && !((bloqueio[E.grau + 1] || 0) > agora)) aplicarGrau(E.grau + 1); }
    else rapidos = Math.max(0, rapidos - 2);
  }
  function quadro(agora) {
    raf = ativo ? requestAnimationFrame(quadro) : 0;
    if (!ativo || !E.casa || cssW < 4 || !E.contexto) return;
    var dt = Math.min(100, agora - tAnt), desenhou = '', anim, cheio; tAnt = agora;
    if (E.aoQuadro) E.aoQuadro(dt / 1000, agora);
    var dex = E.exposicaoAlvo - E.exposicao;
    if (Math.abs(dex) > E.exposicao * 0.012) { E.exposicao += dex * (1 - Math.exp(-dt / 420)); E.sujo = true; } else if (dex !== 0) { E.exposicao = E.exposicaoAlvo; }
    if (E.expEmis !== E.exposicao) { E.expEmis = E.exposicao; compensarEmissivos(E.exposicao); }
    if (!E.forcar) { if (emVoo()) return; if (agoraMs() < proximo) return; }
    cheio = Q.cheio && !(refinoLeve > agoraMs()); anim = E.aguaVista && cheio;
    if (E.sujo || anim) { UNI.uTempo.value += Math.min(0.25, (agoraMs() - tRender) / 1000); ceu.u.uTempo.value = UNI.uTempo.value; }
    if (E.sujo) {
      E.sujo = false; seq++; ultimoSujo = agora;
      if (parAlocado && seq >= 3) alocar(false);
      renderizar(0, false, false, false); E.amostra = 0; desenhou = 'mov';
      if (E.aoProgresso) E.aoProgresso(0);
    } else {
      seq = 0;
      if (cheio && !parAlocado && Q.par !== Q.pix) { if (agora - ultimoSujo > 170) { alocar(true); renderizar(0, true, anim, true); E.amostra = 1; desenhou = 'cheio'; } }
      else if (anim) { if (agora - ultimoSujo > 60) { renderizar(E.amostra, true, true, true); E.amostra = Math.min(E.amostra + 1, 100000); desenhou = 'cheio'; if (E.aoProgresso) E.aoProgresso(1); } }
      else if (E.amostra < Q.amostras && agora - ultimoSujo > 60) { renderizar(E.amostra, true, false, cheio); E.amostra++; desenhou = cheio ? 'cheio' : 'mov'; if (E.aoProgresso) E.aoProgresso(E.amostra / Q.amostras); }
    }
    if (desenhou && !E.forcar) { cerca = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); tEnvio = agoraMs(); tipoEnvio = desenhou; }
  }
  E.iniciar = function () { if (ativo) return; ativo = true; tAnt = agoraMs(); E.sujo = true; raf = requestAnimationFrame(quadro); };
  E.parar = function () { ativo = false; if (raf) cancelAnimationFrame(raf); raf = 0; };     // para na hora: nenhum quadro novo é mandado
  E.ativo = function () { return ativo; };
  E.sujar = function (sombra) { E.sujo = true; if (sombra) E.sombraSuja = true; };
  E.tela = function () { return [iw, ih]; };
  E.pronto = function () { return !E.sujo && !cerca && E.amostra >= Q.amostras && (parAlocado || !Q.cheio || Q.par === Q.pix || refinoLeve > agoraMs()); };
  /* aquecimento em fatias, com a tela de espera na frente: sobe as texturas e compila cada material num passo separado,
     esperando a placa terminar entre um e outro; no fim mede um quadro em cada degrau e começa no mais alto que couber no orçamento */
  function* esperarPlaca() {
    var f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = agoraMs(); gl.flush();
    if (!f) return 0;
    yield 'espera';
    while (gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED && agoraMs() - t0 < 6000) yield 'espera';
    gl.deleteSync(f); return agoraMs() - t0;
  }
  E.aquecer = function* (prog) {
    var todos = cena.children, lista = [], j, mats = [aoMat, blurMat, compMat, claroMat, desceMat, sobeMat, finalMat, accMat, blitMat], mini = mk({ type: hdr }), n, vistos = [], c;   // mesmo formato do alvo da cena: num aparelho sem placa, o 1º quadro de verdade não precisa preparar tudo de novo de uma vez
    ambiente(E.noite); yield* esperarPlaca();
    if (E.casa) E.casa.grupo.children.forEach(function (m) { lista.push(m); });
    if (E.sofas) E.sofas.children.forEach(function (m) { lista.push(m); });
    if (E.entorno) E.entorno.grupo.children.forEach(function (m) { lista.push(m); });
    lista.push(ceu.malha); n = lista.length + mats.length + 4;
    try {
      for (j = 0; j < lista.length; j++) {                               // cada malha desenhada sozinha num alvo minúsculo: sobe geometria e texturas e compila o material dela
        var o = lista[j], fc = o.frustumCulled, mt = o.material;
        ['map', 'roughnessMap', 'normalMap', 'emissiveMap'].forEach(function (k) { var tx = mt && mt[k]; if (tx && vistos.indexOf(tx) < 0) { vistos.push(tx); try { renderer.initTexture(tx); } catch (e) { /* sobe no primeiro uso */ } } });
        cena.children = [sol, sol.target, o]; o.frustumCulled = false;
        try { renderer.setRenderTarget(mini); renderer.render(cena, camera); } catch (e) { /* segue: prepara no primeiro uso */ }
        o.frustumCulled = fc;
        if (prog) prog((j + 1) / n);
        yield* esperarPlaca();
      }
    } finally { cena.children = todos; }
    [UNI.uPlCampo.value, UNI.uPlVis.value, UNI.uOndas.value, UNI.uPast.value].forEach(function (tx) { if (tx) { try { renderer.initTexture(tx); } catch (e) { /* ok */ } } });
    yield* esperarPlaca();
    for (j = 0; j < mats.length; j++) { passe(mats[j], mini); if (prog) prog((lista.length + j + 1) / n); yield* esperarPlaca(); }
    if (!E.forcar && E.grau !== 0) { aplicarGrau(0); yield* esperarPlaca(); }   // o 1º quadro inteiro sai no degrau mais leve (sem suavização nem reflexo): num aparelho sem placa ele custava mais de 1 s de uma vez
    /* os passes de tela cheia, cada um no alvo de verdade dele (formato e profundidade diferentes do alvo de aquecimento), um por fatia */
    var aquec = [[finalMat, null], [finalMat, ldrRT], [accMat, accB], [blitMat, null], [compMat, corRT], [aoMat, aoRT], [blurMat, aoRT2]];
    for (j = 0; j < aquec.length; j++) { try { passe(aquec[j][0], aquec[j][1]); } catch (e) { /* prepara no primeiro uso */ } yield* esperarPlaca(); }
    /* a sombra do sol, uma vez, numa fatia só dela: a câmera olha para longe de tudo, então só o mapa de sombra é desenhado */
    var camFora = new T3.PerspectiveCamera(20, 1, 0.1, 2); camFora.position.set(0, -9000, 0); camFora.lookAt(0, -9999, 0); camFora.layers.enable(1); camFora.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true; E.sombraSuja = false; tremido = false;
    var tS0 = agoraMs(); try { renderer.setRenderTarget(mini); renderer.render(cena, camFora); } catch (e) { renderer.shadowMap.needsUpdate = true; }
    var tS1 = agoraMs(); yield* esperarPlaca(); if (prog) prog(1); E.calibre = 'sombra:' + Math.round(tS1 - tS0) + '+' + Math.round(agoraMs() - tS1) + ' ';
    var tM0 = agoraMs(); try { renderer.setRenderTarget(mini); renderer.render(cena, camera); } catch (e) { /* ok */ }
    var tM1 = agoraMs(); yield* esperarPlaca(); E.calibre += 'cenaMini:' + Math.round(tM1 - tM0) + '+' + Math.round(agoraMs() - tM1) + ' ';
    renderer.setRenderTarget(null); mini.dispose();
    var tQ0 = agoraMs(); renderizar(0, false, false, false); var tQ1 = agoraMs(); yield* esperarPlaca(); E.calibre += 'quadro1:' + Math.round(tQ1 - tQ0) + '+' + Math.round(agoraMs() - tQ1) + ' ';
    if (!E.forcar) {                                                    // calibração: do degrau mais leve para cima, até onde o quadro couber
      var graus = [0, 2, 4, 5], melhor = 0;
      for (j = 0; j < graus.length && graus[j] <= E.teto; j++) {
        aplicarGrau(graus[j]); renderizar(0, false, false, false); yield* esperarPlaca();
        renderizar(0, false, false, false); c = yield* esperarPlaca();
        E.calibre = (E.calibre || '') + graus[j] + ':' + Math.round(c) + ' ';
        if (c > ORCA.folga + 6) break;
        melhor = graus[j];
        if (prog) prog((lista.length + mats.length + j + 1) / n);
      }
      if (E.grau !== melhor) aplicarGrau(melhor);
      proximo = 0; E.emaMs = 30;
    }
    E.sujo = true;
  };
  E.descartar = function () {
    E.parar(); E.retirarCasa(); E.definirEntorno(null);
    if (cerca) { try { gl.deleteSync(cerca); } catch (e) { /* ok */ } cerca = null; }
    [cenaRT, gRT, aoRT, aoRT2, corRT, ldrRT, accA, accB, reflRT, espRT].concat(bDes, bSob).forEach(function (rt) { if (rt) rt.dispose(); });
    if (envs.dia) envs.dia.dispose(); if (envs.noite) envs.noite.dispose(); pmrem.dispose(); texVazia.dispose();
    ceu.malha.geometry.dispose(); ceu.malha.material.dispose(); renderer.dispose();
  };
  return E;
}
