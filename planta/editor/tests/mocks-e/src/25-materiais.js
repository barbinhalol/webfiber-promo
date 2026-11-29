
/* ---------- uniformes compartilhados e remendo dos materiais padrão do three.js ----------
   Luz em planta: uma textura por andar (lado a lado num atlas) guarda, para cada ponto da planta,
   R = quanto de luz do dia chega ali (1 = céu aberto), G = luz rebatida das luminárias, BA = de onde vem a luz do dia.
   Cada luminária tem um "mapa de visibilidade" em planta (o que ela enxerga por cima das paredes e através dos vãos),
   então a luz atravessa as portas e não vaza pelas paredes, sem custar mapas de sombra. */
var UNI = null, N_LAMP = 24;
function criarUniformes() {
  var i, P = [], C = [], A = [];
  for (i = 0; i < N_LAMP; i++) { P.push(new T3.Vector4()); C.push(new T3.Vector4()); A.push(new T3.Vector3()); }
  UNI = {
    uPlCampo: { value: null }, uPlOrg: { value: new T3.Vector4(0, 0, 1, 1) }, uPlNiv: { value: ALT.andar - ALT.laje / 2 },
    uPlCeu: { value: new T3.Vector3(1, 1, 1) }, uPlLamp: { value: new T3.Vector4(1, 0.8, 0.6, 0) }, uPlK: { value: new T3.Vector4(0.5, 0.45, 0.5, 0) },
    uPlPos: { value: P }, uPlCor: { value: C }, uPlAlt: { value: A }, uPlN: { value: 0 }, uPlVis: { value: null },
    uReflTex: { value: null }, uReflMat: { value: new T3.Matrix4() }, uReflK: { value: new T3.Vector2(0, 0) },
    uTempo: { value: 0 }, uOndas: { value: null }, uPast: { value: null }, uPisc0: { value: new T3.Vector3() }, uPisc1: { value: new T3.Vector3(1, 1, 1) },
    uAguaLuz: { value: new T3.Vector3(1, 1, 1) }, uAguaK: { value: new T3.Vector4(0.16, 1.4, 0, 0) }
  };
}
var GLSL_DECL = [
  'uniform sampler2D uPlCampo; uniform vec4 uPlOrg; uniform float uPlNiv; uniform vec3 uPlCeu; uniform vec4 uPlLamp; uniform vec4 uPlK;',
  'uniform vec4 uPlPos[ ' + N_LAMP + ' ]; uniform vec4 uPlCor[ ' + N_LAMP + ' ]; uniform vec3 uPlAlt[ ' + N_LAMP + ' ]; uniform int uPlN; uniform sampler2D uPlVis;',
  'uniform sampler2D uReflTex; uniform mat4 uReflMat; uniform vec2 uReflK;',
  'uniform float uTempo; uniform sampler2D uOndas; uniform sampler2D uPast; uniform vec3 uPisc0; uniform vec3 uPisc1; uniform vec3 uAguaLuz; uniform vec4 uAguaK;', ''].join('\n');
function glslLuz(modo) {
  return [
    '{',
    '  vec3 pWP = ( vec4( geometry.position, 0.0 ) * viewMatrix ).xyz + cameraPosition;',
    '  vec3 pWN = inverseTransformDirection( geometry.normal, viewMatrix );',
    '  vec2 pUv = ( pWP.xz + pWN.xz * 0.12 - uPlOrg.xy ) * uPlOrg.zw;',
    '  pUv = clamp( pUv, 0.003, 0.997 ); pUv.x = ( pUv.x + step( uPlNiv, pWP.y ) ) * 0.5;',
    '  vec4 pF = texture2D( uPlCampo, pUv );',
    '  float pDentro = 1.0 - smoothstep( 0.86, 0.97, pF.r );',
    '  vec2 pDir = pF.ba * 2.0 - 1.0;',
    '  float pLado = ( 1.0 + uPlK.x * dot( pWN.xz, pDir ) ) * ( 0.93 + 0.07 * pWN.y );',
    '  #if defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )',
    '  float pLum = dot( iblIrradiance, vec3( 0.3, 0.59, 0.11 ) );',                       // fora: a luz do céu chega menos azul (o entorno claro também rebate)
    '  iblIrradiance = mix( mix( iblIrradiance, vec3( pLum ) * vec3( 1.05, 1.0, 0.93 ), uPlK.z ), uPlCeu * ( pF.r * pLado ), pDentro );',
    '  #endif',
    '  #if defined( RE_IndirectDiffuse )',
    '  irradiance += uPlLamp.rgb * ( pF.g * uPlLamp.a * ( 0.8 + 0.2 * pWN.y ) );',
    '  #endif',
    '  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )',
    '  radiance = mix( radiance, radiance * ( uPlK.y * pF.r ) + uPlCeu * ( 0.2 * pF.r ), pDentro ) + uPlLamp.rgb * ( pF.g * uPlLamp.a * 0.22 );',
    '  #endif',
    modo === 1 ? [
      '  if ( uReflK.x > 0.0 && abs( pWP.y - uReflK.y ) < 0.03 && pWN.y > 0.5 ) {',
      '    vec4 rC = uReflMat * vec4( pWP, 1.0 ); vec2 rUv = rC.xy / rC.w + ( geometry.normal.xy - ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xy ) * 0.06;',
      '    radiance = mix( radiance, texture2DLodEXT( uReflTex, rUv, 0.3 + material.roughness * 7.0 ).rgb, uReflK.x );',
      '  }'].join('\n') : '',
    modo === 2 ? [
      '  if ( uReflK.x > 0.0 && abs( pWP.y - uReflK.y ) < 0.05 ) {',
      '    vec4 rC = uReflMat * vec4( pWP, 1.0 ); vec2 rUv = rC.xy / rC.w + pWN.xz * 0.045;',
      '    radiance = mix( radiance, texture2DLodEXT( uReflTex, rUv, 0.6 ).rgb, uReflK.x );',
      '  }',
      '  {',                                   // o que se vê através da água: raio refratado até o fundo/paredes do tanque
      '    vec3 aV = normalize( pWP - cameraPosition ); vec3 aR = refract( aV, pWN, 0.752 ); aR += vec3( 1e-5 );',
      '    vec3 tA = ( uPisc0 - pWP ) / aR; vec3 tB = ( uPisc1 - pWP ) / aR; vec3 tM = max( tA, tB );',
      '    float aT = min( tM.x, min( tA.y, tM.z ) ); if ( aT < 0.0 ) aT = tA.y;',
      '    vec3 aH = pWP + aR * aT; vec2 aUv = aT == tA.y ? aH.xz : ( aT == tM.x ? aH.zy : aH.xy );',
      '    vec3 aCor = texture2DLodEXT( uPast, aUv * 1.25, clamp( log2( 1.0 + length( pWP - cameraPosition ) * 0.7 ), 0.0, 4.0 ) ).rgb;',
      '    float aCa = min( texture2D( uOndas, aH.xz * 0.9 + uTempo * vec2( 0.031, 0.017 ) ).b, texture2D( uOndas, aH.zx * 0.71 - uTempo * vec2( 0.023, -0.014 ) ).b );',
      '    aCor *= uAguaLuz * ( 0.62 + uAguaK.y * aCa * ( aT == tA.y ? 1.0 : 0.5 ) );',
      '    vec3 aAbs = exp( - aT * vec3( 0.85, 0.2, 0.14 ) );',
      '    aCor = aCor * aAbs + uAguaLuz * vec3( 0.02, 0.2, 0.24 ) * ( 1.0 - aAbs.r );',
      '    float aF = 0.02 + 0.98 * pow( 1.0 - saturate( dot( - aV, pWN ) ), 5.0 );',
      '    totalEmissiveRadiance += aCor * ( 1.0 - aF );',
      '  }'].join('\n') : '',
    '  for ( int i = 0; i < ' + N_LAMP + '; i ++ ) {',
    '    if ( i >= uPlN ) break;',
    '    vec3 lA = uPlAlt[ i ]; if ( pWP.y < lA.x || pWP.y > lA.y ) continue;',
    '    vec4 lP = uPlPos[ i ]; vec3 lV = lP.xyz - pWP; float d2 = dot( lV, lV ); if ( d2 > lP.w * lP.w ) continue;',
    '    vec4 lC = uPlCor[ i ];',
    '    vec2 lQ = ( pWP.xz + pWN.xz * 0.07 - lP.xz ) / ( 2.0 * lA.z ) + 0.5;',
    '    vec2 lT = ( vec2( mod( lC.a, 8.0 ), floor( lC.a / 8.0 ) ) + clamp( lQ, 0.01, 0.99 ) ) * vec2( 0.125, 0.25 );',
    '    float lVis = texture2D( uPlVis, lT ).r; if ( lVis < 0.004 ) continue;',
    '    float lD = sqrt( d2 ); vec3 lL = lV / lD; float lW = 1.0 - pow2( pow2( lD / lP.w ) ); lW *= lW;',
    '    IncidentLight pl; pl.color = lC.rgb * ( lVis * lW * ( 0.2 + 0.8 * smoothstep( - 0.12, 0.5, lL.y ) ) / ( d2 + 0.08 ) );',
    '    pl.direction = normalize( ( viewMatrix * vec4( lL, 0.0 ) ).xyz ); pl.visible = true;',
    '    RE_Direct( pl, geometry, material, reflectedLight );',
    '  }',
    '}', ''].join('\n');
}
var GLSL_AGUA_NORMAL = [
  '{',
  '  vec3 aWP = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition;',
  '  vec4 a1 = texture2D( uOndas, aWP.xz * 0.62 + uTempo * vec2( 0.024, 0.014 ) );',
  '  vec4 a2 = texture2D( uOndas, aWP.zx * 0.27 - uTempo * vec2( 0.017, - 0.012 ) );',
  '  vec2 aN = ( a1.rg + a2.rg - 1.0 ) * uAguaK.x;',
  '  normal = normalize( ( viewMatrix * vec4( normalize( vec3( aN.x, 1.0, aN.y ) ), 0.0 ) ).xyz );',
  '}', ''].join('\n');
function remendo(modo) {
  var luz = glslLuz(modo);
  return function (sh) {
    for (var k in UNI) sh.uniforms[k] = UNI[k];
    var f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_DECL).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + luz);
    if (modo === 2) f = f.replace('#include <normal_fragment_maps>', GLSL_AGUA_NORMAL);
    sh.fragmentShader = f;
  };
}
var REMENDOS = null;
function remendar(mat, modo) {
  modo = modo || 0;
  if (!REMENDOS) REMENDOS = [remendo(0), remendo(1), remendo(2)];
  mat.onBeforeCompile = REMENDOS[modo];
  mat.customProgramCacheKey = function () { return 'pl' + modo; };
  return mat;
}

/* ---------- materiais (criados uma vez; a casa pode ser refeita sem refazê-los) ---------- */
var MAT = null, TEX = null;
/* escala do uv de cada textura: repetições por metro */
var ESC = { p40: 1 / 2.0, p30: 1 / 1.5, pvar: 1 / 1.5, liso: 1 / 2.4, ppedra: 1 / 2.4, pint: 1 / 1.6, pext: 1 / 1.6, azul: 1 / 1.2, pedra: 1 / 1.25, deck: 1 / 1.5, mad: 1 / 1.4, gran: 1 / 0.9, conc: 1 / 2.2, papel: 1 / 0.9, telha: 1 / 2.0 };
function hex(c) { return new T3.Color(c); }                   // cor sRGB -> linear (ColorManagement moderno)
function etapasMateriais(S) {
  /* devolve a lista de passos (um por textura), para a tela de espera andar entre eles; S = lado das texturas grandes */
  var s2 = Math.max(256, S >> 1), t, M = {}, X = {};
  function std(o) { return remendar(new T3.MeshStandardMaterial(o), 0); }
  function fis(o) { return remendar(new T3.MeshPhysicalMaterial(o), 0); }
  function comRel(m, tx, k) { if (tx.rel) { m.normalMap = tx.rel; m.normalScale.set(k, k); } return m; }
  var etapas = [
    function () { t = X.p40 = texLajota(S, 5, [224, 216, 202], 11, { junta: 1.5 * S / 1024, variacao: 0.05, ro: 0.17, corJunta: [156, 150, 140] });
      M.p40 = remendar(comRel(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.5), 1); },
    function () { t = X.p30 = texLajota(S, 5, [228, 228, 224], 21, { junta: 2 * S / 1024, variacao: 0.035, ro: 0.24, corJunta: [150, 150, 148], veio: 0.3 });
      M.p30 = remendar(comRel(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.5), 1); },
    function () { t = X.pvar = texLajota(s2, 5, [206, 190, 160], 31, { junta: 2.2 * s2 / 512, variacao: 0.1, ro: 0.55, corJunta: [128, 120, 106], veio: 0.2, rel: 1.8 });
      M.pvar = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.8); },
    function () { t = X.liso = texLiso(s2, [202, 206, 208], 41); M.liso = remendar(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), 1); },
    function () { t = X.ppedra = texPedraPiso(S, 51); M.ppedra = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 1.0); },
    function () { t = X.pedra = texPedraParede(S, 61); M.pedra = comRel(std({ map: t.map, roughness: 0.92 }), t, 1.25); },
    function () { t = X.pint = texPintura(s2, 71, false);
      M.pint = comRel(std({ map: t.map, color: hex('#f1ede4'), roughness: 0.9 }), t, 0.22);
      M.teto = comRel(std({ map: t.map, color: hex('#f6f5f1'), roughness: 0.95 }), t, 0.15);
      M.guarda = comRel(std({ map: t.map, color: hex('#f3f1ec'), roughness: 0.8 }), t, 0.2); },
    function () { t = X.pext = texPintura(s2, 81, true);
      M.pext = comRel(std({ map: t.map, color: hex('#e7e1d5'), roughness: 0.94 }), t, 0.75);
      M.mureta = comRel(std({ map: t.map, color: hex('#ded7c8'), roughness: 0.94 }), t, 0.75); },
    function () { t = X.azul = texAzulejo(s2, 91); M.azul = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.35); },
    function () { t = X.deck = texMadeira(S, 101, [[58, 40, 28], [102, 74, 52], [142, 108, 78]], 10); M.deck = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 1.0); },
    function () { t = X.mad = texMadeira(S, 111, [[112, 76, 46], [164, 120, 78], [198, 158, 112]], 0);
      M.mad = comRel(fis({ map: t.map, roughnessMap: t.ro, roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.22 }), t, 0.35);
      M.madEsc = comRel(fis({ map: t.map, color: new T3.Color(0.42, 0.36, 0.34), roughnessMap: t.ro, roughness: 1, clearcoat: 0.3, clearcoatRoughness: 0.25 }), t, 0.35); },
    function () { t = X.gran = texGranito(s2, 121, [152, 150, 146], 0.5); M.soleira = std({ map: t.map, roughnessMap: t.ro, roughness: 1 });
      t = X.granP = texGranito(s2, 131, [26, 26, 29], 0.22); M.granito = fis({ map: t.map, roughnessMap: t.ro, roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.08 }); },
    function () { t = X.conc = texConcreto(s2, 141); M.conc = comRel(std({ map: t.map, color: hex('#cfcbc2'), roughness: 0.95 }), t, 0.6);
      t = X.papel = texPapel(s2, 151); M.papel = comRel(std({ map: t.map, roughness: 0.88 }), t, 0.3);
      t = X.telha = texTelha(256); M.telha = comRel(std({ map: t.map, roughness: 0.85 }), t, 1.0); },
    function () { X.past = texPastilha(s2, 161).map; X.ondas = texOndas(256); UNI.uOndas.value = X.ondas; UNI.uPast.value = X.past;
      M.agua = remendar(new T3.MeshStandardMaterial({ color: 0x000000, roughness: 0.045, metalness: 0 }), 2);
      M.pastilha = std({ map: X.past, roughness: 0.25 }); },
    function () {
      M.rodape = fis({ color: hex('#f4f2ee'), roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.3 });
      M.laca = fis({ color: hex('#f2f0ea'), roughness: 0.36, clearcoat: 0.4, clearcoatRoughness: 0.18 });
      M.louca = fis({ color: hex('#f6f6f3'), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 });
      M.preto = fis({ color: hex('#141416'), roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.2 });
      M.armario = fis({ color: hex('#e9e6df'), roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.2 });
      M.alu = std({ color: hex('#1b1b1d'), metalness: 0.75, roughness: 0.38 });
      M.inox = std({ color: hex('#c9ccd0'), metalness: 1, roughness: 0.28 });
      M.cromo = std({ color: hex('#dfe2e6'), metalness: 1, roughness: 0.12 });
      M.espelho = std({ color: hex('#eef2f3'), metalness: 1, roughness: 0.03 });
      M.tela = fis({ color: hex('#050506'), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });
      M.plastico = std({ color: hex('#ecebe7'), roughness: 0.5 });
      M.borracha = std({ color: hex('#2a2b2d'), roughness: 0.8 });
      var vd = function (op, cor) { return remendar(new T3.MeshPhysicalMaterial({ color: cor || 0x000000, roughness: 0.03, metalness: 0, transparent: true, opacity: op, depthWrite: false, side: T3.DoubleSide,
        blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor, blendEquation: T3.AddEquation }), 0); };
      M.vidro = vd(0.06); M.vidroVerde = vd(0.1, 0x020403);
      M.luzOn = new T3.MeshBasicMaterial({ color: new T3.Color(14, 11.5, 8.2), fog: false });
      M.luzOff = std({ color: hex('#f4f3ee'), roughness: 0.35 });
      M.luzAuto = new T3.MeshBasicMaterial({ color: new T3.Color(14, 11.5, 8.2), fog: false });
      M.luzPisc = new T3.MeshBasicMaterial({ color: new T3.Color(2, 9, 12), fog: false });
    }
  ];
  etapas.push(function () { MAT = M; TEX = X; });
  return etapas;
}
/* como cada material vira malha: lança sombra? recebe? camada 1 = vidro (fica fora do passe de oclusão) */
var REGRA = { vidro: { sombra: false, camada: 1, ordem: 5 }, vidroVerde: { sombra: false, camada: 1, ordem: 5 }, agua: { sombra: false, camada: 1 }, luzOn: { sombra: false }, luzAuto: { sombra: false }, luzOff: { sombra: false }, luzPisc: { sombra: false } };
