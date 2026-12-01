
/* ---------- uniformes compartilhados e remendo dos materiais padrão do three.js ----------
   Luz em planta: uma textura por andar (lado a lado num atlas) guarda, para cada ponto da planta,
   R = quanto de luz do dia chega ali (1 = céu aberto), G = luz rebatida das luminárias, BA = de onde vem a luz do dia.
   Cada luminária tem um "mapa de visibilidade" em planta (o que ela enxerga por cima das paredes e através dos vãos),
   então a luz atravessa as portas e não vaza pelas paredes, sem custar mapas de sombra. */
var UNI = null, N_LAMP = 24;
/* luzes de enfeite (globo, lanterna, fita da estante, neon): brilho próprio, compensado pela exposição para não estourar de noite */
var EMISSIVOS = { luzTela: [0.22, 0.55, 1.5], luzSuave: [2.4, 2.0, 1.5], luzNeonR: [2.9, 0.35, 1.3], luzNeonA: [0.2, 1.15, 2.7], luzNeonY: [2.6, 1.7, 0.2] };
/* o clarão que essas luzes deixam na parede e nas prateleiras (somado por cima, some no escuro): é luz da cena, não se compensa */
var HALOS = { luzHalo: [0.8, 0.62, 0.36], luzHaloR: [1.5, 0.25, 0.75], luzHaloA: [0.22, 0.78, 1.5], luzHaloY: [1.4, 1.0, 0.18] };
function compensarEmissivos(exp) { var k = clamp(0.85 / Math.max(exp, 0.1), 0.3, 1.4), n; if (!MAT) return; for (n in EMISSIVOS) if (MAT[n]) MAT[n].color.setRGB(EMISSIVOS[n][0] * k, EMISSIVOS[n][1] * k, EMISSIVOS[n][2] * k); }
function criarUniformes() {
  var i, P = [], C = [], A = [];
  for (i = 0; i < N_LAMP; i++) { P.push(new T3.Vector4()); C.push(new T3.Vector4()); A.push(new T3.Vector3()); }
  UNI = {
    uPlCampo: { value: null }, uPlOrg: { value: new T3.Vector4(0, 0, 1, 1) }, uPlNiv: { value: ALT.andar - ALT.laje / 2 },
    uPlEsc: { value: new T3.Vector4(1, 1, -1, -1) }, uPlEscP: { value: new T3.Vector4(0, 1, 0, 0) },
    uPlCeu: { value: new T3.Vector3(1, 1, 1) }, uPlLamp: { value: new T3.Vector4(1, 0.8, 0.6, 0) }, uPlK: { value: new T3.Vector4(0.5, 0.22, 0.5, 1) },
    uPlPos: { value: P }, uPlCor: { value: C }, uPlAlt: { value: A }, uPlN: { value: 0 }, uPlVis: { value: null },
    uReflTex: { value: null }, uReflMat: { value: new T3.Matrix4() }, uReflK: { value: new T3.Vector2(0, 0) },
    uEspTex: { value: null }, uEspMat: { value: new T3.Matrix4() }, uEspK: { value: 0 },
    uTempo: { value: 0 }, uOndas: { value: null }, uPast: { value: null }, uPisc0: { value: new T3.Vector3() }, uPisc1: { value: new T3.Vector3(1, 1, 1) },
    uAguaLuz: { value: new T3.Vector3(1, 1, 1) }, uAguaK: { value: new T3.Vector4(0.16, 1.4, 0, 0) }
  };
}
var GLSL_DECL = [
  'uniform sampler2D uPlCampo; uniform vec4 uPlOrg; uniform float uPlNiv; uniform vec3 uPlCeu; uniform vec4 uPlLamp; uniform vec4 uPlK; uniform vec4 uPlEsc; uniform vec4 uPlEscP;',
  'uniform vec4 uPlPos[ ' + N_LAMP + ' ]; uniform vec4 uPlCor[ ' + N_LAMP + ' ]; uniform vec3 uPlAlt[ ' + N_LAMP + ' ]; uniform int uPlN; uniform sampler2D uPlVis;',
  'uniform sampler2D uReflTex; uniform mat4 uReflMat; uniform vec2 uReflK; uniform sampler2D uEspTex; uniform mat4 uEspMat; uniform float uEspK;',
  'uniform float uTempo; uniform sampler2D uOndas; uniform sampler2D uPast; uniform vec3 uPisc0; uniform vec3 uPisc1; uniform vec3 uAguaLuz; uniform vec4 uAguaK;', ''].join('\n');
function glslLuz(modo) {
  return [
    '{',
    '  vec3 pWP = ( vec4( geometry.position, 0.0 ) * viewMatrix ).xyz + cameraPosition;',
    '  vec3 pWN = inverseTransformDirection( geometry.normal, viewMatrix );',
    '  vec2 pUv = ( pWP.xz + pWN.xz * 0.12 - uPlOrg.xy ) * uPlOrg.zw;',
    '  float pY = pWP.y;',                         // o 2º lance da escada passa por cima do lavabo: ali, acima do forro, vale a luz do andar de cima
    '  if ( pWP.x > uPlEsc.x && pWP.x < uPlEsc.z && pWP.z > uPlEsc.y && pWP.z < uPlEsc.w && dot( uPlEscP.xyz, pWP ) + uPlEscP.w > 0.012 ) pY = max( pY, uPlNiv + 0.06 );',
    '  pUv = clamp( pUv, 0.003, 0.997 ); pUv.x = ( pUv.x + step( uPlNiv, pY ) ) * 0.5;',
    '  vec4 pF = texture2D( uPlCampo, pUv );',
    '  float pDentro = 1.0 - smoothstep( 0.86, 0.97, pF.r );',
    '  vec2 pDir = pF.ba * 2.0 - 1.0;',
    '  float pLado = ( 1.0 + uPlK.x * dot( pWN.xz, pDir ) ) * ( 0.93 + 0.07 * pWN.y );',
    '  #if defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )',
    '  float pLum = dot( iblIrradiance, vec3( 0.3, 0.59, 0.11 ) );',                       // fora: a luz do céu chega menos azul (o entorno claro também rebate)
    '  iblIrradiance = mix( mix( iblIrradiance, vec3( pLum ) * vec3( 1.05, 1.0, 0.93 ), uPlK.z ) * uPlK.w, uPlCeu * ( pF.r * pLado ), pDentro );',
    '  #endif',
    '  #if defined( RE_IndirectDiffuse )',
    '  irradiance += uPlLamp.rgb * ( pF.g * uPlLamp.a * ( 0.8 + 0.2 * pWN.y ) );',
    '  #endif',
    '  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )',
    '  radiance = mix( radiance, radiance * ( uPlK.y * pF.r ) + uPlCeu * ( 0.27 * pF.r ), pDentro ) + uPlLamp.rgb * ( pF.g * uPlLamp.a * 0.22 );',
    '  #endif',
    modo === 1 ? [
      '  if ( uReflK.x > 0.0 && abs( pWP.y - uReflK.y ) < 0.03 && pWN.y > 0.5 ) {',
      '    vec4 rC = uReflMat * vec4( pWP, 1.0 ); vec2 rUv = rC.xy / rC.w + ( geometry.normal.xy - ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xy ) * 0.06;',
      '    radiance = mix( radiance, texture2DLodEXT( uReflTex, rUv, 0.3 + material.roughness * 7.0 ).rgb, uReflK.x );',
      '  }'].join('\n') : '',
    modo === 3 ? [                                // espelho de parede: reflexo planar de verdade quando está à vista; senão, o ambiente
      '  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )',
      '  if ( uEspK > 0.0 ) { vec4 eC = uEspMat * vec4( pWP, 1.0 ); radiance = texture2D( uEspTex, eC.xy / eC.w ).rgb; } else radiance = uPlCeu * ( 0.3 * pF.r ) + uPlLamp.rgb * ( pF.g * uPlLamp.a * 0.3 );',
      '  #endif'].join('\n') : '',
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
    '    vec3 lA = uPlAlt[ i ]; if ( pY < lA.x || pY > lA.y ) continue;',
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
  if (!REMENDOS) REMENDOS = [remendo(0), remendo(1), remendo(2), remendo(3)];
  mat.onBeforeCompile = REMENDOS[modo];
  mat.customProgramCacheKey = function () { return 'pl' + modo; };
  return mat;
}

/* ---------- materiais (criados uma vez; a casa pode ser refeita sem refazê-los) ---------- */
var MAT = null, TEX = null;
/* escala do uv de cada textura: repetições por metro */
var ESC = { azulB: 1 / 0.9, tec: 1 / 0.26, couro: 1 / 0.6, fibra: 1 / 0.22, felpa: 1 / 0.5, papelQ: 1 / 1.3, papelS: 1 / 0.9, p40: 1 / 2.0, p30: 1 / 1.5, pvar: 1 / 1.8, liso: 1 / 2.4, ppedra: 1 / 1.8, pint: 1 / 1.6, pext: 1 / 1.6, azul: 1 / 1.2, pedra: 1 / 1.25, deck: 1 / 1.5, mad: 1 / 1.4, gran: 1 / 0.9, conc: 1 / 2.2, papel: 1 / 0.9, telha: 1 / 2.0 };
function hex(c) { return new T3.Color(c); }                   // cor sRGB -> linear (ColorManagement moderno)
function* fazerMateriais(S, prog) {
  /* gerador: cada textura é pintada em fatias; prog(fração) faz a tela de espera andar. S = lado das texturas grandes */
  var s2 = Math.max(256, S >> 1), t, M = {}, X = {}, k = 0, N = 14;
  function std(o) { return remendar(new T3.MeshStandardMaterial(o), 0); }
  function fis(o) { return remendar(new T3.MeshPhysicalMaterial(o), 0); }
  function comRel(m, tx, f) { if (tx.rel) { m.normalMap = tx.rel; m.normalScale.set(f, f); } return m; }
  function ok() { k++; if (prog) prog(k / N); }
  t = X.p40 = yield* texLajota(S, 5, [217, 214, 209], 11, { junta: 1.6 * S / 1024, variacao: 0.035, ro: 0.2, corJunta: [122, 119, 114], veio: 0.25, riscos: 0.05 });   // cerâmica cinza-clara 40 cm, escovada
  M.p40 = remendar(comRel(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.5), 1); ok(); yield;
  t = X.p30 = yield* texLajota(S, 5, [229, 229, 225], 21, { junta: 2 * S / 1024, variacao: 0.035, ro: 0.24, corJunta: [152, 152, 150], veio: 0.3 });
  M.p30 = remendar(comRel(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.5), 1); ok(); yield;
  t = X.pvar = yield* texLajota(s2, 4, [228, 215, 192], 31, { junta: 2.0 * s2 / 512, variacao: 0.06, ro: 0.5, corJunta: [150, 140, 124], veio: 0.2, rel: 1.5 });      // varanda: bege 45 cm, assentado a 45°
  M.pvar = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.8); ok(); yield;
  t = X.liso = yield* texLiso(s2, [204, 208, 210], 41); M.liso = remendar(new T3.MeshStandardMaterial({ map: t.map, roughnessMap: t.ro, roughness: 1 }), 1); ok(); yield;
  t = X.ppedra = yield* texLajota(S, 4, [190, 170, 138], 51, { junta: 5 * S / 1024, variacao: 0.1, ro: 0.72, corJunta: [104, 96, 86], veio: 1.4, rel: 2.2, pedra: 0.5 });   // terraço: lajota bege tipo pedra 45 cm, junta larga
  M.ppedra = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 1.0); ok(); yield;
  t = X.pedra = yield* texPedraParede(S, 61); M.pedra = comRel(std({ map: t.map, roughness: 0.92 }), t, 1.3); ok(); yield;
  t = X.pint = yield* texPintura(s2, 71, false);
  M.pint = comRel(std({ map: t.map, color: hex('#f3efe6'), roughness: 0.9, vertexColors: true }), t, 0.13);   // pintável: a cor escolhida entra por vértice, o relevo da tinta fica
  M.teto = comRel(std({ map: t.map, color: hex('#f8f7f3'), roughness: 0.95 }), t, 0.06);
  M.guarda = comRel(std({ map: t.map, color: hex('#f4f2ed'), roughness: 0.8 }), t, 0.12); ok(); yield;
  t = X.pext = yield* texPintura(s2, 81, true);
  M.pext = comRel(std({ map: t.map, color: hex('#e6d181'), roughness: 0.94, vertexColors: true }), t, 0.6);          // fachada, varanda e terraço: amarelo texturado
  M.mureta = comRel(std({ map: t.map, color: hex('#e3cd7c'), roughness: 0.94, vertexColors: true }), t, 0.6); ok(); yield;
  t = X.azul = yield* texAzulejo(s2, 91, null, 6, 5); M.azul = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.35); yield;
  t = X.azulB = yield* texAzulejo(s2, 93, [218, 208, 192], 2, 2); M.azulB = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 0.35); ok(); yield;   // banheiros: revestimento bege grande
  t = X.deck = yield* texMadeira(S, 101, [[58, 40, 28], [102, 74, 52], [142, 108, 78]], 10); M.deck = comRel(std({ map: t.map, roughnessMap: t.ro, roughness: 1 }), t, 1.0); ok(); yield;
  t = X.mad = yield* texMadeira(S, 111, [[112, 76, 46], [164, 120, 78], [198, 158, 112]], 0);
  M.mad = comRel(fis({ map: t.map, roughnessMap: t.ro, roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.22 }), t, 0.35); ok(); yield;
  t = X.gran = yield* texGranito(s2, 121, [168, 160, 146], 0.5); M.soleira = std({ map: t.map, roughnessMap: t.ro, roughness: 1 });
  t = X.granP = yield* texGranito(s2, 131, [150, 143, 124], 0.6); M.granito = fis({ map: t.map, roughnessMap: t.ro, roughness: 1, clearcoat: 0.5, clearcoatRoughness: 0.1 }); ok(); yield;   // bancadas: granito bege-esverdeado
  t = X.tec = yield* texTecido(256, 171, 26, 1.6, 0.22);
  M.tecCinza = comRel(fis({ map: t.map, color: hex('#868a90'), roughness: 0.95, sheen: 0.5, sheenRoughness: 0.6, sheenColor: hex('#c9ccd2') }), t, 0.7);
  M.mostarda = std({ color: hex('#c9973a'), roughness: 0.8 });
  M.tecBranco = comRel(fis({ map: t.map, color: new T3.Color(1.16, 1.14, 1.08), roughness: 0.93, sheen: 0.5, sheenRoughness: 0.55, sheenColor: hex('#ffffff') }), t, 0.5);                     // roupa de cama
  M.tecEscuro = comRel(fis({ map: t.map, color: hex('#3d4046'), roughness: 0.95, sheen: 0.4, sheenRoughness: 0.6, sheenColor: hex('#8d9199') }), t, 0.7);   // grafite: também com o brilho de pano
  M.tecAzul = comRel(fis({ map: t.map, color: hex('#4f6f95'), roughness: 0.93, sheen: 0.55, sheenRoughness: 0.55, sheenColor: hex('#b9cbe0') }), t, 0.7);     // cores de tecido da etapa 3B (com o brilho de pano)
  M.tecVerde = comRel(fis({ map: t.map, color: hex('#6f8a63'), roughness: 0.93, sheen: 0.55, sheenRoughness: 0.55, sheenColor: hex('#c9d8c0') }), t, 0.7);
  M.tecCaramelo = comRel(fis({ map: t.map, color: hex('#b5814f'), roughness: 0.97, sheen: 0.9, sheenRoughness: 0.45, sheenColor: hex('#edc79b') }), t, 0.3);   // camurça caramelo do sofá da sala de cima (fotos)
  M.tecMarinho = comRel(fis({ map: t.map, color: hex('#1c2c57'), roughness: 0.9, sheen: 0.7, sheenRoughness: 0.5, sheenColor: hex('#8fa6d8') }), t, 0.9);   // colcha azul-marinho matelassê
  M.tecGelo = comRel(fis({ map: t.map, color: hex('#c9c4ba'), roughness: 0.93, sheen: 0.6, sheenRoughness: 0.5, sheenColor: hex('#f2efe9') }), t, 0.6);      // fronhas cinza-claras
  M.tecTrico = comRel(fis({ map: t.map, color: hex('#b4b5b6'), roughness: 1, sheen: 0.9, sheenRoughness: 0.7, sheenColor: hex('#d5d7da') }), t, 1.4);          // manta de tricô grosso
  M.tecCeu = comRel(fis({ map: t.map, color: hex('#9dbfe6'), roughness: 0.92, sheen: 0.6, sheenRoughness: 0.5, sheenColor: hex('#e3eefb') }), t, 0.6);      // manta e almofada azul-claras
  M.tecTerra = comRel(fis({ map: t.map, color: hex('#b06a4a'), roughness: 0.92, sheen: 0.55, sheenRoughness: 0.55, sheenColor: hex('#e6c3ae') }), t, 0.7);
  M.tecBege = comRel(fis({ map: t.map, color: hex('#cfc0a4'), roughness: 0.9, sheen: 0.8, sheenRoughness: 0.5, sheenColor: hex('#f1e7d2') }), t, 0.45); yield;
  t = X.couro = yield* texCouro(256, 181);
  M.couro = comRel(fis({ map: t.map, color: hex('#a8612c'), roughnessMap: t.ro, roughness: 1, clearcoat: 0.22, clearcoatRoughness: 0.35 }), t, 0.55); yield;
  t = X.fibra = yield* texTecido(256, 191, 6, 3.2, 0.5); M.fibra = comRel(std({ map: t.map, color: hex('#55585d'), roughness: 0.62 }), t, 1.0); yield;
  t = X.felpa = yield* texFelpa(256, 201); M.tapete = comRel(fis({ map: t.map, color: hex('#d9c9a9'), roughness: 1, sheen: 1, sheenRoughness: 0.8, sheenColor: hex('#f4ead6') }), t, 1.3); yield;
  M.tapeteAzul = comRel(fis({ map: t.map, color: hex('#22356a'), roughness: 1, sheen: 1, sheenRoughness: 0.8, sheenColor: hex('#93a8dc') }), t, 1.3);
  M.tapeteCinza = comRel(fis({ map: t.map, color: hex('#a4a6a8'), roughness: 1, sheen: 1, sheenRoughness: 0.8, sheenColor: hex('#e6e7e8') }), t, 1.3);
  t = X.ornato = yield* texOrnato(128, 211); M.dourado = comRel(std({ map: t.map, color: hex('#c9a04a'), metalness: 0.9, roughness: 0.36 }), t, 0.8); yield;
  X.papelQ = texPapelDesenho(512, 221, 'pop'); M.papelQ = std({ map: X.papelQ, roughness: 0.85 });
  X.papelS = texPapelDesenho(512, 231, 'folhas'); M.papelS = std({ map: X.papelS, roughness: 0.85 }); yield;
  t = X.conc = yield* texConcreto(s2, 141); M.conc = comRel(std({ map: t.map, color: hex('#d2cec5'), roughness: 0.95 }), t, 0.6);
  M.pedraClara = comRel(std({ map: t.map, color: new T3.Color(1.34, 1.31, 1.22), roughness: 0.94 }), X.pedra, 1.7);        // colunas do aparador: pedra clara, com o relevo dos filetes
  t = X.papel = yield* texPapel(s2, 151); M.papel = comRel(std({ map: t.map, roughness: 0.88 }), t, 0.3);
  t = X.telha = yield* texTelha(256); M.telha = comRel(std({ map: t.map, roughness: 0.85 }), t, 1.0); ok(); yield;
  X.past = (yield* texPastilha(s2, 161)).map; X.ondas = yield* texOndas(256); UNI.uOndas.value = X.ondas; UNI.uPast.value = X.past;
  M.agua = remendar(new T3.MeshStandardMaterial({ color: 0x000000, roughness: 0.045, metalness: 0 }), 2);
  M.pastilha = std({ map: X.past, roughness: 0.25 });
  M.rodape = fis({ color: hex('#f5f3ef'), roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.3 });
  M.lacaBrilho = fis({ color: hex('#f1efe8'), roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, reflectivity: 0.6 });   // portas de correr laqueadas: refletem o ambiente
  M.azulMarinho = fis({ color: hex('#1b2a52'), roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.25 });
  M.tijolo = std({ color: hex('#efeee9'), roughness: 0.88 });                                    // tijolinho branco fosco (o relevo é de verdade)
  M.pretoFosco = std({ color: hex('#18181a'), roughness: 0.92 });
  M.madMel = comRel(fis({ map: X.mad.map, color: new T3.Color(1.7, 2.05, 2.1), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.45, clearcoatRoughness: 0.2 }), X.mad, 0.35);   // carvalho cor de mel envernizado (marcenaria dos quartos)
  M.madCarvalho = comRel(fis({ map: X.mad.map, color: new T3.Color(1.32, 1.4, 1.46), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.2, clearcoatRoughness: 0.3 }), X.mad, 0.35);   // carvalho claro de réguas largas (parede da TV de cima)
  M.laca = fis({ color: hex('#f3f1eb'), roughness: 0.36, clearcoat: 0.4, clearcoatRoughness: 0.18 });
  M.louca = fis({ color: hex('#f6f6f3'), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 });
  M.preto = fis({ color: hex('#161618'), roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.2 });
  M.armario = fis({ color: hex('#ece9e2'), roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.2 });
  M.alu = std({ color: hex('#c2c5c8'), metalness: 0.9, roughness: 0.46 });                       // esquadrias: alumínio natural
  M.ferro = std({ color: hex('#1b1b1d'), metalness: 0.7, roughness: 0.45 });
  M.nogueira = comRel(fis({ map: X.mad.map, color: new T3.Color(0.5, 0.36, 0.3), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.25, clearcoatRoughness: 0.3 }), X.mad, 0.35);
  M.laminado = comRel(fis({ map: X.mad.map, color: new T3.Color(0.24, 0.2, 0.19), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.25, clearcoatRoughness: 0.3 }), X.mad, 0.35);   // tampo e nichos da cozinha: laminado imitando nogueira escura (fotos)
  M.madClara = comRel(fis({ map: X.mad.map, color: new T3.Color(1.75, 2.3, 2.9), roughnessMap: X.mad.ro, roughness: 1, clearcoat: 0.3, clearcoatRoughness: 0.24 }), X.mad, 0.35);   // madeira clara envernizada
  M.verde = fis({ color: hex('#93bd2c'), roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.15, side: T3.DoubleSide });
  M.vermelho = fis({ color: hex('#b3261d'), roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  M.acBege = std({ color: hex('#ddd3b6'), roughness: 0.55 });
  M.planta = std({ color: hex('#356f2c'), roughness: 0.6, side: T3.DoubleSide });
  M.persiana = std({ color: hex('#18181b'), roughness: 0.75, side: T3.DoubleSide });
  M.vidroBloco = fis({ color: hex('#a9bcb8'), roughness: 0.12, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
  M.inox = std({ color: hex('#c9ccd0'), metalness: 1, roughness: 0.28 });
  M.cromo = std({ color: hex('#dfe2e6'), metalness: 1, roughness: 0.12 });
  M.espelho = remendar(new T3.MeshStandardMaterial({ color: hex('#f1f4f5'), metalness: 1, roughness: 0.02 }), 3);
  M.tela = fis({ color: hex('#050506'), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });
  M.plastico = std({ color: hex('#eeede9'), roughness: 0.5 });
  M.borracha = std({ color: hex('#2a2b2d'), roughness: 0.8 });
  function vd(op, cor) { return remendar(new T3.MeshPhysicalMaterial({ color: cor || 0x000000, roughness: 0.03, metalness: 0, transparent: true, opacity: op, depthWrite: false, side: T3.DoubleSide,
    blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor, blendEquation: T3.AddEquation }), 0); }
  M.vidro = vd(0.06); M.vidroVerde = vd(0.12, 0x030705); M.vidroFume = vd(0.5, 0x2a1309); M.vidroMesa = vd(0.16, 0x050807);   // fumê: portas de correr
  M.luzOn = new T3.MeshBasicMaterial({ color: new T3.Color(7.5, 6.0, 4.1), fog: false });
  M.luzOff = std({ color: hex('#f4f3ee'), roughness: 0.35 });
  M.luzAuto = M.luzOn;
  Object.keys(EMISSIVOS).forEach(function (n) { M[n] = new T3.MeshBasicMaterial({ color: new T3.Color(EMISSIVOS[n][0], EMISSIVOS[n][1], EMISSIVOS[n][2]), fog: false }); });
  var hd = new Uint8Array(32 * 32 * 4), hi, hj, hv;                    // mancha redonda que some para as bordas
  for (hi = 0; hi < 32; hi++) for (hj = 0; hj < 32; hj++) { hv = Math.round(255 * Math.pow(Math.max(0, 1 - hyp(hi - 15.5, hj - 15.5) / 15.5), 2)); hd[(hi * 32 + hj) * 4] = hd[(hi * 32 + hj) * 4 + 1] = hd[(hi * 32 + hj) * 4 + 2] = hv; hd[(hi * 32 + hj) * 4 + 3] = 255; }
  X.halo = new T3.DataTexture(hd, 32, 32, T3.RGBAFormat); X.halo.magFilter = X.halo.minFilter = T3.LinearFilter; X.halo.needsUpdate = true;
  M.sombraChao = new T3.MeshBasicMaterial({ color: 0x000000, alphaMap: X.halo, transparent: true, opacity: 0.42, depthWrite: false, fog: false });   // sombra de contato debaixo dos móveis
  Object.keys(HALOS).forEach(function (n) { M[n] = new T3.MeshBasicMaterial({ map: X.halo, color: new T3.Color(HALOS[n][0], HALOS[n][1], HALOS[n][2]), transparent: true, blending: T3.AdditiveBlending, depthWrite: false, fog: false }); });
  MAT = M; TEX = X; ok();
}
/* como cada material vira malha: lança sombra? recebe? camada 1 = vidro (fica fora do passe de oclusão) */
var REGRA = { vidroFume: { sombra: false, camada: 1, ordem: 5 }, vidroMesa: { sombra: false, camada: 1, ordem: 5 }, tapete: { sombra: false }, papelQ: { sombra: false }, papelS: { sombra: false },
  vidro: { sombra: false, camada: 1, ordem: 5 }, vidroVerde: { sombra: false, camada: 1, ordem: 5 }, agua: { sombra: false, camada: 1 } };
Object.keys(HALOS).forEach(function (n) { REGRA[n] = { sombra: false, camada: 1, ordem: 6 }; });
REGRA.sombraChao = { sombra: false, camada: 1, ordem: 3 }; REGRA.tapeteAzul = REGRA.tapeteCinza = { sombra: false };
