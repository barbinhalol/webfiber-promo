window.Planta = window.Planta || {};
/* Planta.desenho (B) — desenha um andar da planta em SVG ("planta humanizada") e cuida de zoom, arraste, pinça,
   toque, segurar, etiquetas de medida e da alça de arrastar parede.

   const vista = Planta.desenho.criar(svg, { T: 0.15, margem: 14 | { topo, dir, base, esq } });
   vista.definir(estado, andarId) · enquadrar() · modo('ver'|'medidas'|'paredes') · selecionar(id|null)
   vista.selecionarLado(id, i) · selecionarLado(null) · previa(andar|null) · on(evento, fn) · zoom(fator) · destruir()
   eventos: 'toque' {regiaoId, i} · 'segurar' {regiaoId, x, y, clientX, clientY} · 'medida' {regiaoId, i}
            'arrastar' {regiaoId, i, delta, fim}
   extras:  off(evento, fn) · margem(m) · escala() · centrar(x, y, pxPorMetro) · paraMundo(cx, cy) · paraTela(x, y)

   Por dentro: tudo que é planta mora num <g> "mundo" em METROS (y do desenho = -y da planta) com um único
   transform translate+scale. Arrastar só troca esse transform; o zoom troca o transform e reajusta o que tem
   tamanho fixo na tela (textos, etiquetas, alça, rejuntes). Só definir()/previa() refazem os elementos.
   Acabamento: pisos com material (padrões <pattern>), sombras por cópias deslocadas, nenhum filtro SVG.
   Cores: só variáveis CSS --pl-* com valor reserva. Textos do estado entram por textContent.
   Parede livre: com um cômodo escolhido (modos 'ver' e 'medidas'), cada lado em que porta, vão ou folha de porta
   tira parede ganha um fio verde nos trechos livres e, onde couber, a etiqueta pequena "livre 1,82" (grupos
   .pl-livre; a conta é do Planta.modelo.livres). Não respondem ao toque.
   O que foi assumido fora do contrato e as variáveis de cor novas estão em notas/b.md. */
(function (Planta) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var COR = {
    parede: 'var(--pl-parede, #2c2c34)', piso: 'var(--pl-piso, #ffffff)', grade: 'var(--pl-grade, #c9c9d2)',
    banho: 'var(--pl-banho, #eef1f3)', ext: 'var(--pl-ext, #f4ecd6)', extGrade: 'var(--pl-ext-grade, #dccfa8)',
    tinta: 'var(--pl-tinta, #1d1d22)', apagado: 'var(--pl-apagado, #6b6b78)', azul: 'var(--pl-azul, #3a8fc9)',
    ocre: 'var(--pl-ocre, #c9a24a)', pedra: 'var(--pl-pedra, #8a6a48)', madeira: 'var(--pl-madeira, #6f5846)',
    agua: 'var(--pl-agua, #8fd0c0)', sel: 'var(--pl-sel, #e2622b)', chipBg: 'var(--pl-chip-bg, #ffffff)',
    chipFg: 'var(--pl-chip-fg, #1d1d22)', chipBorda: 'var(--pl-chip-borda, #b9b9c6)', ok: 'var(--pl-ok, #1f9d55)',
    alca: 'var(--pl-alca, #e2622b)',
    livre: 'var(--pl-livre, var(--pl-ok, #1f9d55))',                      // trecho de parede livre para encostar móvel
    alerta: 'var(--pl-alerta, #b26a00)',                                  // medida anotada que deixou de bater com o desenho (mesma variável de aviso da interface)
    /* acabamento de "planta humanizada": variáveis NOVAS e opcionais (lista e uso em notas/b.md) */
    sombra: 'var(--pl-sombra, rgba(20, 20, 28, 0.2))',                    // cor da sombra JÁ com a transparência (paredes a 100 %, o resto a 40–90 % dela)
    pedraPiso: 'var(--pl-pedra-piso, #e2d2a6)',                           // 2º tom das lajes de pedra de varanda/terraço (misturado ao --pl-ext até 45 %)
    madeira2: 'var(--pl-madeira-2, #57432f)',                             // 2º tom (mais escuro) das réguas do deck e das frestas
    agua2: 'var(--pl-agua-2, #4aa6c8)',                                   // lado fundo do degradê da piscina
    piso2: 'var(--pl-piso-2, var(--pl-grade, #c9c9d2))',                  // variação de tom do porcelanato (até 15 %)
    banho2: 'var(--pl-banho-2, var(--pl-grade, #c9c9d2))',                // variação de tom do revestimento do banheiro (até 18 %)
    louca: 'var(--pl-louca, var(--pl-piso, #ffffff))',                    // louças, folha de porta, peitoril, degraus
    brilho: 'var(--pl-brilho, #ffffff)',                                  // reflexos da água e frisos claros (até 50 %)
    folha: 'var(--pl-folha, var(--pl-papel, #fbfaf7))',                   // a folha de papel em que a planta está desenhada
    fundoGrade: 'var(--pl-fundo-grade, var(--pl-apagado, #6b6b78))'       // grade técnica da folha (9–13 %)
  };
  var FONTE = 'var(--pl-fonte, system-ui, sans-serif)';
  var FONTE_NUM = 'var(--pl-fonte-num, ui-monospace, monospace)';
  var HALO = { 'paint-order': 'stroke', stroke: COR.piso, 'stroke-width': '3px', 'stroke-linejoin': 'round' };

  var MODOS = { ver: 1, medidas: 1, paredes: 1 };
  var SEGURAR_MS = 500;        // dedo parado por este tempo = 'segurar'
  var TOL_DEDO = 10;           // px: até aqui o dedo conta como parado
  var TOL_MOUSE = 5;
  var DUPLO_MS = 400;
  var ETQ_MIN = 0.03;          // todo lado ganha etiqueta (até dente de pilar); se não couber no zoom atual, vira um ponto de toque
  var ETQ_ALT = 14;            // altura visível da etiqueta (px): pequena, como cota de planta
  var ETQ_FONTE = 9;           // tamanho do número da etiqueta (px)
  var MOSTRAR_AREA = false;    // o dono não quer metros quadrados na planta; o que vale são as medidas das paredes
  var ETQ_TOQUE_L = 40, ETQ_TOQUE_A = 28;   // área de toque mínima (px)
  var LIV_ALT = 12, LIV_FONTE = 8;          // etiqueta "livre 1,82": menor e mais discreta que a de medida
  var LIV_FIO = 4;                          // px: distância do fio do trecho livre até a face da parede
  var ALCA_R = 24;             // raio visível da alça (px) -> 48 px de diâmetro; toque: 56 px
  var S_MAX = 600;             // px por metro
  var seq = 0;

  /* ------------------------------------------------------------------ geometria (reserva do Planta.modelo) */
  function rLados(r) {
    var p = r.pts, n = p.length, out = [], i, a, b, dx, dy, eixo;
    for (i = 0; i < n; i++) {
      a = p[i]; b = p[(i + 1) % n]; dx = b[0] - a[0]; dy = b[1] - a[1];
      eixo = Math.abs(dy) < 1e-6 ? 'x' : (Math.abs(dx) < 1e-6 ? 'y' : null);
      out.push({ i: i, a: a, b: b, comp: Math.sqrt(dx * dx + dy * dy), eixo: eixo, fixo: eixo === 'x' ? a[1] : (eixo === 'y' ? a[0] : null) });
    }
    return out;
  }
  function areaAssinada(p) {
    var s = 0, i, n = p.length, a, b;
    for (i = 0; i < n; i++) { a = p[i]; b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
    return s / 2;
  }
  function rArea(r) { return Math.abs(areaAssinada(r.pts)); }
  function rContem(r, x, y) {
    var p = r.pts, n = p.length, dentro = false, i, j, xi, yi, xj, yj;
    for (i = 0, j = n - 1; i < n; j = i++) {
      xi = p[i][0]; yi = p[i][1]; xj = p[j][0]; yj = p[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) { dentro = !dentro; }
    }
    return dentro;
  }
  function rCentro(r) {
    var p = r.pts, n = p.length, i, a, b, k, A = 0, cx = 0, cy = 0, q;
    q = r.rotulo && r.rotulo.pts && r.rotulo.pts[0];
    if (q && rContem(r, q[0], q[1])) { return [q[0], q[1]]; }
    for (i = 0; i < n; i++) { a = p[i]; b = p[(i + 1) % n]; k = a[0] * b[1] - b[0] * a[1]; A += k; cx += (a[0] + b[0]) * k; cy += (a[1] + b[1]) * k; }
    if (Math.abs(A) > 1e-9) { cx /= 3 * A; cy /= 3 * A; if (rContem(r, cx, cy)) { return [cx, cy]; } }
    /* polígono côncavo com o centroide fora: meio do maior trecho interno de uma linha horizontal */
    var y0 = Infinity, y1 = -Infinity, melhor = null, t, y, xs, j;
    for (i = 0; i < n; i++) { y0 = Math.min(y0, p[i][1]); y1 = Math.max(y1, p[i][1]); }
    for (t = 1; t < 8; t++) {
      y = y0 + (y1 - y0) * t / 8; xs = [];
      for (i = 0; i < n; i++) { a = p[i]; b = p[(i + 1) % n]; if ((a[1] > y) !== (b[1] > y)) { xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); } }
      xs.sort(function (u, w) { return u - w; });
      for (j = 0; j + 1 < xs.length; j += 2) { if (!melhor || xs[j + 1] - xs[j] > melhor[2]) { melhor = [(xs[j] + xs[j + 1]) / 2, y, xs[j + 1] - xs[j]]; } }
    }
    return melhor ? [melhor[0], melhor[1]] : [p[0][0], p[0][1]];
  }
  function rNormalFora(r, i) {
    var p = r.pts, n = p.length, a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1;
    return areaAssinada(p) > 0 ? [dy / L, -dx / L] : [-dy / L, dx / L];
  }
  function rFormatar(m) { return (Math.round(m * 100) / 100).toFixed(2).replace('.', ',') + ' m'; }
  function rChave(andarId, regiaoId, i) { return andarId + ':' + regiaoId + ':' + i; }
  function rRegioes(andar) { return (andar.comodos || []).concat(andar.areas || []); }
  function rObsContar(estado, andarId, regiaoId) {
    var l = estado && estado.obs && estado.obs[andarId + ':' + regiaoId];
    return l && l.length ? l.length : 0;
  }
  function ehPonto(v) { return v && v.length >= 2 && isFinite(v[0]) && isFinite(v[1]); }
  /* usa Planta.modelo[nome] quando existe e devolve algo válido; senão cai na reserva daqui */
  function usar(nome, reserva, valido) {
    return function () {
      var m = Planta.modelo, v;
      if (m && typeof m[nome] === 'function') {
        try { v = m[nome].apply(m, arguments); if (!valido || valido(v)) { return v; } } catch (e) { /* reserva */ }
      }
      return reserva.apply(null, arguments);
    };
  }
  var G = {
    lados: usar('lados', rLados, function (v) { return Array.isArray(v); }),
    area: usar('area', rArea, function (v) { return isFinite(v); }),
    centro: usar('centro', rCentro, ehPonto),
    contem: usar('contem', rContem),
    normalFora: usar('normalFora', rNormalFora, ehPonto),
    formatar: usar('formatar', rFormatar, function (v) { return typeof v === 'string' && v.length > 0; }),
    chave: usar('chave', rChave, function (v) { return typeof v === 'string'; }),
    regioes: usar('regioes', rRegioes, function (v) { return Array.isArray(v); }),
    obsContar: usar('obsContar', rObsContar, function (v) { return isFinite(v); })
  };

  function limitar(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function f(v) { return Math.round(v * 10000) / 10000; }
  function f2(v) { return Math.round(v * 100) / 100; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function okPts(p, n) {
    if (!p || p.length < n) { return false; }
    for (var i = 0; i < p.length; i++) { if (!ehPonto(p[i])) { return false; } }
    return true;
  }
  function pontos(p) {
    var s = [], i;
    for (i = 0; i < p.length; i++) { s.push(f(p[i][0]) + ',' + f(-p[i][1])); }
    return s.join(' ');
  }
  function distSeg(x, y, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? ((x - a[0]) * dx + (y - a[1]) * dy) / L2 : 0;
    t = limitar(t, 0, 1);
    var px = a[0] + t * dx - x, py = a[1] + t * dy - y;
    return Math.sqrt(px * px + py * py);
  }
  /* distância de (ox,oy), na direção (dx,dy), até a borda do polígono (pulando o lado `pular`) */
  function raio(p, ox, oy, dx, dy, pular) {
    var n = p.length, i, a, b, ex, ey, den, t, u, melhor = Infinity;
    for (i = 0; i < n; i++) {
      if (i === pular) { continue; }
      a = p[i]; b = p[(i + 1) % n]; ex = b[0] - a[0]; ey = b[1] - a[1];
      den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) { continue; }
      t = ((a[0] - ox) * ey - (a[1] - oy) * ex) / den;
      u = ((a[0] - ox) * dy - (a[1] - oy) * dx) / den;
      if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && t < melhor) { melhor = t; }
    }
    return melhor;
  }

  /* ------------------------------------------------------------------ SVG */
  function cria(nome, attrs, estilo) {
    var e = document.createElementNS(NS, nome), k;
    if (attrs) { for (k in attrs) { if (attrs[k] !== null && attrs[k] !== undefined) { e.setAttribute(k, attrs[k]); } } }
    if (estilo) { for (k in estilo) { e.style.setProperty(k, estilo[k]); } }
    return e;
  }
  function poe(pai, nome, attrs, estilo) { var e = cria(nome, attrs, estilo); pai.appendChild(e); return e; }
  function limpar(g) { while (g.firstChild) { g.removeChild(g.firstChild); } }
  function mesclar(a, b) { var o = {}, k; for (k in a) { o[k] = a[k]; } for (k in b) { o[k] = b[k]; } return o; }
  function agora() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  /* quebra um nome em duas linhas equilibradas (ou null se não tem espaço) */
  function quebrar(nome) {
    var pal = nome.split(/\s+/), melhor = null, k, a, b, m;
    if (pal.length < 2) { return null; }
    for (k = 1; k < pal.length; k++) {
      a = pal.slice(0, k).join(' '); b = pal.slice(k).join(' '); m = Math.max(a.length, b.length);
      if (!melhor || m < melhor[0]) { melhor = [m, a, b]; }
    }
    return [melhor[1], melhor[2]];
  }

  /* a sigla de um nome quando ele não cabe: iniciais ("QUARTO DE SERVIÇO" -> "QS", "QUARTO 2" -> "Q2") ou "LAV." */
  function sigla(nome) {
    var pal = nome.split(/\s+/).filter(function (w) { return w.length > 2 || /\d/.test(w); });
    if (pal.length === 2 && /^BANH/i.test(pal[0])) { return 'B.' + pal[1].slice(0, 3).toUpperCase(); }   // BANHO SOCIAL -> B.SOC, BANHO SUÍTE -> B.SUÍ (as iniciais dariam BS nos dois)
    if (pal.length >= 2) { return pal.map(function (w) { return w.charAt(0); }).join(''); }
    if (pal.length === 1 && pal[0].length > 4) { return pal[0].slice(0, 3) + '.'; }
    return null;
  }
  /* o segmento a-b toca o retângulo [x0,x1] × [y0,y1]? */
  function segRet(ax, ay, bx, by, x0, y0, x1, y1) {
    var dx = bx - ax, dy = by - ay, t0 = 0, t1 = 1, r, q;
    if (dx === 0) { if (ax < x0 || ax > x1) { return false; } }
    else {
      r = (x0 - ax) / dx; q = (x1 - ax) / dx;
      if (r > q) { dx = r; r = q; q = dx; }
      if (r > t0) { t0 = r; }
      if (q < t1) { t1 = q; }
      if (t0 > t1) { return false; }
    }
    if (dy === 0) { if (ay < y0 || ay > y1) { return false; } }
    else {
      r = (y0 - ay) / dy; q = (y1 - ay) / dy;
      if (r > q) { dy = r; r = q; q = dy; }
      if (r > t0) { t0 = r; }
      if (q < t1) { t1 = q; }
      if (t0 > t1) { return false; }
    }
    return true;
  }
  /* o ponto de dentro mais longe de todas as bordas (o "meio gordo" do polígono); entre os quase empatados, o mais
     perto de `perto` (para o nome sair o mínimo possível de onde o croqui o pôs) */
  function poloDe(p, perto) {
    var n = p.length, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, i, j, k, d, m, melhor = null, md = -Infinity, passo, cx, cy, rodada, N = 14, reg = { pts: p };
    for (i = 0; i < n; i++) { x0 = Math.min(x0, p[i][0]); x1 = Math.max(x1, p[i][0]); y0 = Math.min(y0, p[i][1]); y1 = Math.max(y1, p[i][1]); }
    function prova(px, py) {
      if (!rContem(reg, px, py)) { return; }
      m = Infinity;
      for (k = 0; k < n; k++) { d = distSeg(px, py, p[k], p[(k + 1) % n]); if (d < m) { m = d; } }
      if (perto) { m -= 0.04 * (Math.abs(px - perto[0]) + Math.abs(py - perto[1])); }
      if (m > md) { md = m; melhor = [px, py]; }
    }
    for (i = 0; i <= N; i++) { for (j = 0; j <= N; j++) { prova(x0 + (x1 - x0) * (i + 0.5) / (N + 1), y0 + (y1 - y0) * (j + 0.5) / (N + 1)); } }
    passo = Math.max(x1 - x0, y1 - y0) / (N + 1);
    for (rodada = 0; rodada < 3 && melhor; rodada++) {
      cx = melhor[0]; cy = melhor[1];
      for (i = -3; i <= 3; i++) { for (j = -3; j <= 3; j++) { prova(cx + i * passo / 4, cy + j * passo / 4); } }
      passo /= 4;
    }
    return melhor;
  }

  /* ================================================================== a vista */
  function criar(svg, opcoes) {
    if (!svg || !svg.appendChild) { throw new Error('Planta.desenho.criar: falta o elemento <svg>'); }
    opcoes = opcoes || {};
    var T = isFinite(opcoes.T) && opcoes.T > 0 ? +opcoes.T : 0.15;
    var pre = 'pl' + (++seq) + '-';
    var margem = lerMargem(opcoes.margem);

    var ouvintes = {};
    var estado = null, andarId = null, andar = null, previaAndar = null;
    var modoAtual = 'ver';
    var selReg = null, selLado = null;
    var v = { s: 40, tx: 0, ty: 0 };          // tela(px) = tx + x*s ; ty - y*s
    var sDesenhado = 0, sEnquadre = 0;
    var larg = 0, alt = 0;
    var enquadrado = true, jaEnquadrou = false, focado = false;
    var caixaAtual = null;                    // caixa da PLANTA (é ela que o enquadrar mostra)
    var FOLHA = 0.5;                          // quanto a folha de papel passa da planta, em metros (pode sangrar da tela)
    var destruido = false;
    var rafVista = 0, rafDes = 0, contDes = 0;

    var finos = [], finosSel = [], fixos = [], nomes = [], etqs = [], livs = [], padroes = [], dicas = [];
    var alca = null, arrasto = null;
    var cacheLarg = {};
    var ponteiros = {}, gesto = null, ultimoTipo = null, ultimoToque = null;
    var temporizador = 0, anel = null;

    /* ---- preparo do <svg> ---- */
    var estiloAntes = {};
    var ESTILO_SVG = { 'touch-action': 'none', 'user-select': 'none', '-webkit-user-select': 'none', '-webkit-touch-callout': 'none', '-webkit-tap-highlight-color': 'transparent', 'overflow': 'hidden' };
    (function () { for (var k in ESTILO_SVG) { estiloAntes[k] = svg.style.getPropertyValue(k); svg.style.setProperty(k, ESTILO_SVG[k]); } })();
    var viewBoxAntes = svg.getAttribute('viewBox');
    if (viewBoxAntes !== null) { svg.removeAttribute('viewBox'); }   // a vista trabalha em px do elemento

    var raiz = poe(svg, 'g', { 'class': 'pl-raiz' });
    var defs = poe(raiz, 'defs');
    var gMundo = poe(raiz, 'g', { 'class': 'pl-mundo' });
    var gFundo = poe(gMundo, 'g', { 'class': 'pl-fundo' }, { 'pointer-events': 'none' });
    var gBase = poe(gMundo, 'g', { 'class': 'pl-base' });
    var gSel = poe(gMundo, 'g', { 'class': 'pl-selecao' }, { 'pointer-events': 'none' });
    var gTextos = poe(gMundo, 'g', { 'class': 'pl-textos' }, { 'pointer-events': 'none' });
    var gEtq = poe(gMundo, 'g', { 'class': 'pl-etiquetas' });
    var gAlca = poe(gMundo, 'g', { 'class': 'pl-alcas' });
    var gSobre = poe(raiz, 'g', { 'class': 'pl-sobre' }, { 'pointer-events': 'none' });
    var medidor = poe(gSobre, 'text', { x: -9999, y: -9999 }, { visibility: 'hidden' });

    /* ---- texturas: padrões estáticos, criados uma vez (no zoom só muda a espessura do rejunte) ---- */
    var defsDin = poe(raiz, 'defs');          // degradês e recortes refeitos a cada desenho
    var nDin = 0;
    var TONS = [0.3, 0.05, 0.18, 0, 0.1, 0.24, 0, 0.14, 0.02, 0.2, 0.08, 0.28, 0.16, 0, 0.22, 0.06];
    function ref(nome) { return 'url(#' + pre + nome + ')'; }
    /* lajotas: bloco de 4×4 peças com leve variação de tom (corTom por cima da cor de base, com transparência) e rejunte fino */
    function padraoLajota(nome, lado, x, y, corTom, forca, corRejunte, opRejunte, giro) {
      var N = 4, W = N * lado, i, j, o, d = '';
      var p = poe(defs, 'pattern', { id: pre + nome, width: f(W), height: f(W), patternUnits: 'userSpaceOnUse', x: x, y: y, patternTransform: giro || null });
      for (j = 0; j < N; j++) {
        for (i = 0; i < N; i++) {
          o = TONS[(j * N + i) % TONS.length] * forca;
          if (o > 0.004) { poe(p, 'rect', { x: f(i * lado), y: f(j * lado), width: f(lado), height: f(lado), 'fill-opacity': f(o) }, { fill: corTom }); }
        }
      }
      for (i = 0; i <= N; i++) { d += 'M' + f(i * lado) + ' 0V' + f(W) + 'M0 ' + f(i * lado) + 'H' + f(W); }
      padroes.push({ el: poe(p, 'path', { d: d, fill: 'none' }, { stroke: corRejunte }), lado: lado, px: 1.25, op: opRejunte });
      return ref(nome);
    }
    var gradesPiso = {};
    function gradePiso(cm) {            // porcelanato; origem em (0; 0,9), como no croqui
      cm = Math.round(cm);
      if (!gradesPiso[cm]) { gradesPiso[cm] = padraoLajota('g' + cm, cm / 100, 0, -0.9, COR.piso2, 0.5, COR.grade, 1); }
      return gradesPiso[cm];
    }
    var P_BANHO = padraoLajota('gb', 0.2, 0, -0.9, COR.banho2, 0.6, COR.grade, 0.6);                                   // revestimento claro, peças pequenas
    var P_VARANDA = padraoLajota('gv', 0.3, 0, 0, COR.pedraPiso, 1.5, COR.extGrade, 1, 'translate(-4.3 -10.35) rotate(45)');   // pedra a 45°
    var P_TERRACO = padraoLajota('gt', 0.4, 0, 0, COR.pedraPiso, 1.5, COR.extGrade, 1);                                // pedra alinhada (a origem vem do grupo)
    /* deck: réguas de 14 cm com tons diferentes, frestas e emendas desencontradas */
    var P_DECK = (function () {
      var pw = 0.14, N = 6, W = pw * N, H = 2.4, i, d = '';
      var tom = [0.55, 0, 0.25, 0.8, 0.1, 0.4], emenda = [0.5, 1.7, 0.9, 2.1, 0.3, 1.3];
      var p = poe(defs, 'pattern', { id: pre + 'dk', width: f(W), height: H, patternUnits: 'userSpaceOnUse' });
      poe(p, 'rect', { width: f(W), height: H }, { fill: COR.madeira });
      for (i = 0; i < N; i++) {
        if (tom[i]) { poe(p, 'rect', { x: f(i * pw), width: pw, height: H, 'fill-opacity': tom[i] }, { fill: COR.madeira2 }); }
        d += 'M' + f(i * pw) + ' 0V' + H + 'M' + f(i * pw) + ' ' + emenda[i] + 'h' + pw;
      }
      d += 'M' + f(W) + ' 0V' + H;
      padroes.push({ el: poe(p, 'path', { d: d, fill: 'none' }, { stroke: COR.madeira2 }), lado: pw, px: 1.1, op: 1 });      // frestas e emendas
      padroes.push({ el: poe(p, 'path', { d: d, fill: 'none' }, { stroke: COR.sombra }), lado: pw, px: 1.1, op: 1 });
      return ref('dk');
    })();
    /* parede de pedra: fiadas de 8 cm com blocos de tons diferentes */
    var P_PEDRA = (function () {
      var W = 0.6, H = 0.16, p = poe(defs, 'pattern', { id: pre + 'pd', width: W, height: H, patternUnits: 'userSpaceOnUse' });
      poe(p, 'rect', { width: W, height: H }, { fill: COR.pedra });
      [[0, 0, 0.22, 0.2, 1], [0.42, 0, 0.18, 0.8, 0], [0.14, 0.08, 0.22, 1, 0], [0.5, 0.08, 0.1, 0.16, 1], [0.22, 0, 0.2, 0.4, 0]].forEach(function (b) {
        poe(p, 'rect', { x: b[0], y: b[1], width: b[2], height: 0.08, 'fill-opacity': b[3] }, { fill: b[4] ? COR.brilho : COR.sombra });
      });
      padroes.push({ el: poe(p, 'path', { d: 'M0 0H0.6M0 0.08H0.6M0 0.16H0.6M0.22 0V0.08M0.42 0V0.08M0.14 0.08V0.16M0.36 0.08V0.16M0.5 0.08V0.16', fill: 'none' }, { stroke: COR.tinta }), lado: 0.08, px: 0.9, op: 0.3 });
      return ref('pd');
    })();
    /* água da piscina: degradê do raso ao fundo */
    var P_AGUA = (function () {
      var g = poe(defs, 'linearGradient', { id: pre + 'ag', x1: 0, y1: 0, x2: 1, y2: 1 });
      poe(g, 'stop', { offset: 0 }, { 'stop-color': COR.agua });
      poe(g, 'stop', { offset: 1 }, { 'stop-color': COR.agua2 });
      return ref('ag');
    })();
    /* grade técnica bem leve (1 m e 5 m) da folha de papel */
    var P_GRADE1 = (function grade(nome, lado, op) {
      var p = poe(defs, 'pattern', { id: pre + nome, width: lado, height: lado, patternUnits: 'userSpaceOnUse' });
      padroes.push({ el: poe(p, 'path', { d: 'M0 0H' + lado + 'M0 0V' + lado + 'M0 ' + lado + 'H' + lado + 'M' + lado + ' 0V' + lado, fill: 'none' }, { stroke: COR.fundoGrade }), lado: lado, px: 1, op: op, minCel: 14 });
      return nome === 'f1' ? [ref(nome), grade('f5', 5, 0.13)] : ref(nome);
    })('f1', 1, 0.09);

    function lerMargem(m) {
      var p = { topo: 12, dir: 12, base: 12, esq: 12 }, k;
      if (typeof m === 'number' && isFinite(m)) { p.topo = p.dir = p.base = p.esq = Math.max(0, m); }
      else if (m && typeof m === 'object') { for (k in p) { if (isFinite(m[k])) { p[k] = Math.max(0, +m[k]); } } }
      return p;
    }

    /* ---- utilidades da vista ---- */
    function emitir(ev, dados) {
      var l = (ouvintes[ev] || []).slice(), i;
      for (i = 0; i < l.length; i++) {
        try { l[i](dados); } catch (e) { if (window.console && console.error) { console.error('[Planta.desenho] erro em um ouvinte de "' + ev + '":', e); } }
      }
    }
    function andarVisivel() { return previaAndar || andar; }
    function acharAndar(est, id) {
      var a = null, i, l;
      if (!est) { return null; }
      if (Planta.modelo && typeof Planta.modelo.andar === 'function') { try { a = Planta.modelo.andar(est, id); } catch (e) { a = null; } }
      if (!a) { l = est.andares || []; for (i = 0; i < l.length; i++) { if (l[i] && l[i].id === id) { a = l[i]; break; } } }
      return a || null;
    }
    function regioesDe(a) {
      var l = a ? G.regioes(a) : [], out = [], i;
      for (i = 0; i < l.length; i++) { if (l[i] && okPts(l[i].pts, 3)) { out.push(l[i]); } }
      return out;
    }
    function regiaoPorId(a, id) {
      var l = regioesDe(a), i;
      for (i = 0; i < l.length; i++) { if (l[i].id === id) { return l[i]; } }
      return null;
    }
    function medir() { var r = svg.getBoundingClientRect(); larg = r.width; alt = r.height; return r; }
    function paraMundo(clientX, clientY) {
      var r = svg.getBoundingClientRect();
      return { x: (clientX - r.left - v.tx) / v.s, y: (v.ty - (clientY - r.top)) / v.s, px: clientX - r.left, py: clientY - r.top };
    }
    function paraTela(x, y) {
      var r = svg.getBoundingClientRect();
      return { x: r.left + v.tx + x * v.s, y: r.top + v.ty - y * v.s };
    }
    function sMin() { return Math.max(4, Math.min(sEnquadre || 12, 40) * 0.5); }
    function calcCaixa(a) {
      var c = null, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      if (Planta.modelo && typeof Planta.modelo.caixa === 'function') {
        try { c = Planta.modelo.caixa(a); } catch (e) { c = null; }
        if (c && !(isFinite(c.x0) && isFinite(c.y0) && isFinite(c.x1) && isFinite(c.y1) && c.x1 > c.x0 && c.y1 > c.y0)) { c = null; }
      }
      if (!c) {
        (function varrer(o) {
          var k, i;
          if (!o || typeof o !== 'object') { return; }
          if (Array.isArray(o)) { for (i = 0; i < o.length; i++) { varrer(o[i]); } return; }
          for (k in o) {
            if (k === 'pts' && Array.isArray(o[k])) {
              for (i = 0; i < o[k].length; i++) {
                if (ehPonto(o[k][i])) { x0 = Math.min(x0, o[k][i][0]); x1 = Math.max(x1, o[k][i][0]); y0 = Math.min(y0, o[k][i][1]); y1 = Math.max(y1, o[k][i][1]); }
              }
            } else { varrer(o[k]); }
          }
        })(a);
        if (!(x1 > x0 && y1 > y0)) { return null; }
        c = { x0: x0, y0: y0, x1: x1, y1: y1 };
      }
      var folga = T + 0.06;                // a parede de fora e a sua sombra
      return { x0: c.x0 - folga, y0: c.y0 - folga, x1: c.x1 + folga, y1: c.y1 + folga };
    }
    function largTexto(s, familia, tam, peso) {
      var ch = familia + '|' + tam + '|' + peso + '|' + s, w = cacheLarg[ch];
      if (w) { return w; }
      medidor.style.setProperty('font-family', familia);
      medidor.style.setProperty('font-size', tam + 'px');
      medidor.style.setProperty('font-weight', peso);
      medidor.textContent = s;
      try { w = medidor.getComputedTextLength(); } catch (e) { w = 0; }
      if (w > 0) { cacheLarg[ch] = w; return w; }
      return s.length * tam * (familia === FONTE_NUM ? 0.6 : 0.58);    // svg ainda invisível: estimativa (não guarda)
    }
    function texto(pai, s, tam, peso, cor, familia, attrs) {
      var t = poe(pai, 'text', attrs || null, { 'font-family': familia || FONTE, 'font-size': tam + 'px', 'font-weight': String(peso), fill: cor });
      t.textContent = s;
      return t;
    }
    function fino(lista, el, m, px, trac) { lista.push({ el: el, m: m, px: px, trac: trac || null }); return el; }
    function tentar(fn) { try { fn(); } catch (e) { if (window.console && console.error) { console.error('[Planta.desenho]', e); } } }

    /* ================================================================ desenho da planta ("planta humanizada")
       Ordem das camadas: áreas externas → paredes do croqui (traço 2T) → pisos com material → soleiras → escadas →
       móveis e louças (cada um com a sua sombra) → sombra das paredes → paredes em cheio → guardas → janelas e portas.
       Sombras = cópias deslocadas e semitransparentes (luz de cima à esquerda). Nenhum filtro SVG. */
    var SOMBRA = 0.045;                    // m: sombra curta das paredes
    var SEL_M = Math.min(0.05, T / 3), SEL_PX = 2.5;   // contorno do cômodo escolhido: um terço da parede (5 cm no máximo), nunca menos de 2,5 px
    var ladosParede = [];                  // lados de todos os cômodos (para saber o que encosta em parede)
    /* traço fino de largura constante na tela, sem precisar mexer nele no zoom */
    function hl(px, extra) {
      var o = { 'vector-effect': 'non-scaling-stroke', 'stroke-width': px || 1 }, k;
      if (extra) { for (k in extra) { o[k] = extra[k]; } }
      return o;
    }
    function forma(pai, p, rx, attrs, estilo) {
      if (p.length >= 3) { return poe(pai, 'polygon', mesclar({ points: pontos(p) }, attrs || {}), estilo); }
      var x0 = Math.min(p[0][0], p[1][0]), x1 = Math.max(p[0][0], p[1][0]), y0 = Math.min(p[0][1], p[1][1]), y1 = Math.max(p[0][1], p[1][1]);
      return poe(pai, 'rect', mesclar({ x: f(x0), y: f(-y1), width: f(x1 - x0), height: f(y1 - y0), rx: rx || null }, attrs || {}), estilo);
    }
    function linha(pai, a, b, attrs, estilo) {
      return poe(pai, 'line', mesclar({ x1: f(a[0]), y1: f(-a[1]), x2: f(b[0]), y2: f(-b[1]) }, attrs || {}), estilo);
    }
    function vet(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1; return { x: dx / L, y: dy / L, L: L }; }
    /* faixa ao longo de a→b: do ponto c0 ao c1 (m, no sentido do traço), entre e0 e e1 (m) na normal ESQUERDA */
    function faixaPts(a, b, e0, e1, c0, c1) {
      var u = vet(a, b), nx = -u.y, ny = u.x;
      if (c0 === undefined) { c0 = 0; c1 = u.L; }
      return [[a[0] + u.x * c0 + nx * e0, a[1] + u.y * c0 + ny * e0], [a[0] + u.x * c1 + nx * e0, a[1] + u.y * c1 + ny * e0],
              [a[0] + u.x * c1 + nx * e1, a[1] + u.y * c1 + ny * e1], [a[0] + u.x * c0 + nx * e1, a[1] + u.y * c0 + ny * e1]];
    }
    function faixa(a, b, e0, e1, c0, c1) { return pontos(faixaPts(a, b, e0, e1, c0, c1)); }
    /* polilinha paralela, a d metros para a esquerda */
    function paralela(p, d) {
      var out = [], n = p.length, i, u0, u1, nx, ny, den;
      for (i = 0; i < n; i++) {
        u0 = i > 0 ? vet(p[i - 1], p[i]) : null; u1 = i < n - 1 ? vet(p[i], p[i + 1]) : null;
        if (u0 && u1) {
          den = 1 + u0.x * u1.x + u0.y * u1.y;
          if (den < 0.2) { nx = -u1.y; ny = u1.x; } else { nx = (-u0.y - u1.y) / den; ny = (u0.x + u1.x) / den; }
        } else { nx = -(u0 || u1).y; ny = (u0 || u1).x; }
        out.push([p[i][0] + nx * d, p[i][1] + ny * d]);
      }
      return out;
    }
    function sombra(pai, p, rx, d, op) {
      d = d || 0.03;
      return forma(pai, p, rx, { transform: 'translate(' + d + ' ' + d + ')', 'fill-opacity': op === undefined ? 0.8 : op }, { fill: COR.sombra });
    }
    function encostaParede(a, b) {
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, u = vet(a, b), i, l, w;
      for (i = 0; i < ladosParede.length; i++) {
        l = ladosParede[i];
        if (distSeg(mx, my, l[0], l[1]) < 0.05) { w = vet(l[0], l[1]); if (Math.abs(u.x * w.y - u.y * w.x) < 0.05) { return true; } }
      }
      return false;
    }
    function distParede(x, y) {
      var i, d, m = Infinity;
      for (i = 0; i < ladosParede.length; i++) { d = distSeg(x, y, ladosParede[i][0], ladosParede[i][1]); if (d < m) { m = d; } }
      return m;
    }

    /* As paredes de verdade: para cada lado de cada cômodo, a faixa de espessura T do lado de fora (com a quina em
       ponta, igual ao traço 2T do croqui), recortada onde há porta ou janela. Tudo num caminho só (um preenchimento,
       sem emendas), que serve para o cheio e para a sombra. `casou[k]` diz se a abertura k achou a sua parede. */
    function pecasParede(com, abert) {
      var d = '', casou = [];
      function quad(q) {
        var s = 0, i, a, b;
        for (i = 0; i < 4; i++) { a = q[i]; b = q[(i + 1) % 4]; s += a[0] * b[1] - b[0] * a[1]; }
        if (s < 0) { q = [q[3], q[2], q[1], q[0]]; }                    // todas no mesmo sentido: a regra "nonzero" vira união
        d += 'M' + f(q[0][0]) + ' ' + f(-q[0][1]) + 'L' + f(q[1][0]) + ' ' + f(-q[1][1]) + 'L' + f(q[2][0]) + ' ' + f(-q[2][1]) + 'L' + f(q[3][0]) + ' ' + f(-q[3][1]) + 'Z';
      }
      com.forEach(function (r) {
        var p = r.pts, n = p.length, sg = areaAssinada(p) > 0 ? 1 : -1, nor = [], q = [], i, a, b, u, n0, n1, den;
        for (i = 0; i < n; i++) { u = vet(p[i], p[(i + 1) % n]); nor.push({ nx: sg * u.y, ny: -sg * u.x, tx: u.x, ty: u.y, L: u.L }); }
        for (i = 0; i < n; i++) {
          n0 = nor[(i + n - 1) % n]; n1 = nor[i]; den = 1 + n0.nx * n1.nx + n0.ny * n1.ny;
          if (den < 0.125) { q.push([p[i][0] + n1.nx * T, p[i][1] + n1.ny * T]); }      // quina aguda demais: sem ponta (limite de miter do SVG)
          else { q.push([p[i][0] + (n0.nx + n1.nx) / den * T, p[i][1] + (n0.ny + n1.ny) / den * T]); }
        }
        for (i = 0; i < n; i++) {
          a = p[i]; b = p[(i + 1) % n]; n1 = nor[i];
          var cortes = [], k, ab, o0, o1, ox, oy, oL, dn, s0, s1, lo, hi, cur, ini;
          for (k = 0; k < abert.length; k++) {
            ab = abert[k]; o0 = ab.pts[0]; o1 = ab.pts[1]; ox = o1[0] - o0[0]; oy = o1[1] - o0[1]; oL = Math.sqrt(ox * ox + oy * oy);
            if (oL < 1e-6 || Math.abs(ox * n1.ty - oy * n1.tx) / oL > 0.03) { continue; }                 // não corre junto com este lado
            dn = (o0[0] - a[0]) * n1.nx + (o0[1] - a[1]) * n1.ny;
            if (dn < -0.03 || dn > T + 0.03) { continue; }                                                // não está na espessura desta parede
            s0 = (o0[0] - a[0]) * n1.tx + (o0[1] - a[1]) * n1.ty; s1 = (o1[0] - a[0]) * n1.tx + (o1[1] - a[1]) * n1.ty;
            lo = Math.max(0, Math.min(s0, s1)); hi = Math.min(n1.L, Math.max(s0, s1));
            if (hi - lo < 0.05) { continue; }
            cortes.push([lo, hi]); casou[k] = true;
          }
          if (!cortes.length) { quad([a, b, q[(i + 1) % n], q[i]]); continue; }
          cortes.sort(function (c1, c2) { return c1[0] - c2[0]; });
          cur = 0; ini = true;
          for (k = 0; k < cortes.length; k++) {
            lo = cortes[k][0]; hi = cortes[k][1];
            if (lo - cur > 0.004) {
              quad([[a[0] + n1.tx * cur, a[1] + n1.ty * cur], [a[0] + n1.tx * lo, a[1] + n1.ty * lo],
                    [a[0] + n1.tx * lo + n1.nx * T, a[1] + n1.ty * lo + n1.ny * T],
                    ini ? q[i] : [a[0] + n1.tx * cur + n1.nx * T, a[1] + n1.ty * cur + n1.ny * T]]);
            }
            if (hi > cur) { cur = hi; ini = false; }
          }
          if (n1.L - cur > 0.004) {
            quad([[a[0] + n1.tx * cur, a[1] + n1.ty * cur], b, q[(i + 1) % n],
                  ini ? q[i] : [a[0] + n1.tx * cur + n1.nx * T, a[1] + n1.ty * cur + n1.ny * T]]);
          }
        }
      });
      return { d: d, casou: casou };
    }

    function desenharBase(a) {
      var com = (a.comodos || []).filter(function (r) { return r && okPts(r.pts, 3); });
      var abert = (a.aberturas || []).filter(function (ab) { return ab && okPts(ab.pts, 2); });
      var internos = [], normais = [], paredes = { d: '', casou: [] };
      ladosParede = [];
      com.forEach(function (r) { var k, n = r.pts.length; for (k = 0; k < n; k++) { ladosParede.push([r.pts[k], r.pts[(k + 1) % n]]); } });

      /* 1. áreas externas: pedra em tom quente */
      tentar(function () {
        var g = poe(gBase, 'g', { 'class': 'pl-areas' });
        (a.areas || []).forEach(function (r) {
          if (!r || !okPts(r.pts, 3)) { return; }
          poe(g, 'polygon', { points: pontos(r.pts), 'data-regiao': r.id }, { fill: COR.ext });
          if (r.tipo === 'terraco') {
            /* lajotas alinhadas, começando no canto de baixo à esquerda (o ponto mais ao sul; entre eles, o mais a oeste) */
            var o = r.pts[0], k;
            for (k = 1; k < r.pts.length; k++) {
              if (r.pts[k][1] < o[1] - 1e-6 || (Math.abs(r.pts[k][1] - o[1]) < 1e-6 && r.pts[k][0] < o[0])) { o = r.pts[k]; }
            }
            poe(poe(g, 'g', { transform: 'translate(' + f(o[0]) + ' ' + f(-o[1]) + ')' }), 'polygon',
              { points: pontos(r.pts.map(function (q) { return [q[0] - o[0], q[1] - o[1]]; })), fill: P_TERRACO });
          } else {
            poe(g, 'polygon', { points: pontos(r.pts), fill: P_VARANDA });
          }
        });
      });

      /* 2. paredes como no croqui (traço 2T centrado na borda) e os pisos por cima; cômodos internos por último */
      tentar(function () {
        com.forEach(function (r) {
          var dentro = r.interno === true, c, j;
          if (!dentro && r.interno !== false) {
            c = G.centro(r);
            for (j = 0; j < com.length && !dentro; j++) {
              if (com[j] !== r && G.area(com[j]) > G.area(r) && G.contem(com[j], c[0], c[1])) { dentro = true; }
            }
          }
          (dentro ? internos : normais).push(r);
        });
        var gP = poe(gBase, 'g', { 'class': 'pl-paredes-base', fill: 'none', 'stroke-width': f(2 * T), 'stroke-linejoin': 'miter' }, { stroke: COR.parede });
        var gF = poe(gBase, 'g', { 'class': 'pl-pisos' });
        function parede(g, r) { poe(g, 'polygon', { points: pontos(r.pts) }); }
        function piso(g, r) {
          var liso = !(r.piso > 0);
          poe(g, 'polygon', { points: pontos(r.pts), 'data-regiao': r.id }, { fill: liso ? COR.banho : COR.piso });
          poe(g, 'polygon', { points: pontos(r.pts), fill: liso ? P_BANHO : gradePiso(r.piso) });
        }
        normais.forEach(function (r) { parede(gP, r); });
        normais.forEach(function (r) { piso(gF, r); });
        if (internos.length) {
          var gI = poe(gBase, 'g', { 'class': 'pl-internos' });
          internos.forEach(function (r) {
            parede(poe(gI, 'g', { fill: 'none', 'stroke-width': f(2 * T), 'stroke-linejoin': 'miter' }, { stroke: COR.parede }), r);
            piso(gI, r);
          });
        }
      });

      tentar(function () { paredes = pecasParede(com, abert); });

      /* 3. soleiras: o vão de portas e portas de correr, no nível do piso */
      tentar(function () {
        var g = poe(gBase, 'g', { 'class': 'pl-soleiras', 'stroke-opacity': 0.4 }, { fill: COR.piso, stroke: COR.apagado });
        abert.forEach(function (ab) {
          if (ab.tipo !== 'janela') { poe(g, 'polygon', hl(0.8, { points: faixa(ab.pts[0], ab.pts[1], -T / 2 - 0.004, T / 2 + 0.004) })); }
        });
      });

      /* 4. escadas */
      tentar(function () {
        var g = poe(gBase, 'g', { 'class': 'pl-escadas' });
        var primeiro = !estado || !estado.andares || !estado.andares.length || estado.andares[0] === andar || estado.andares[0].id === a.id;
        (a.escadas || []).forEach(function (e) { if (e) { tentar(function () { desenharEscada(g, e, primeiro); }); } });
      });

      /* 5. móveis e louças */
      tentar(function () {
        var g = poe(gBase, 'g', { 'class': 'pl-moveis' });
        (a.moveis || []).forEach(function (m) { tentar(function () { desenharMovel(g, m); }); });
      });

      /* 6. paredes: sombra projetada curta (duas cópias deslocadas) e o cheio escuro por cima */
      tentar(function () {
        if (!paredes.d) { return; }
        var g = poe(gBase, 'g', { 'class': 'pl-paredes' });
        poe(g, 'path', { d: paredes.d, transform: 'translate(' + f(SOMBRA * 1.9) + ' ' + f(SOMBRA * 1.9) + ')', 'fill-opacity': 0.5 }, { fill: COR.sombra });
        poe(g, 'path', { d: paredes.d, transform: 'translate(' + SOMBRA + ' ' + SOMBRA + ')' }, { fill: COR.sombra });
        poe(g, 'path', { d: paredes.d, 'class': 'pl-parede' }, { fill: COR.parede });
      });

      /* 7. guarda-corpos e muros: cada um com espessura, textura e sombra próprias */
      tentar(function () {
        var g = poe(gBase, 'g', { 'class': 'pl-guardas', fill: 'none', 'stroke-linejoin': 'round' });
        var TR = 'translate(' + f(SOMBRA * 0.9) + ' ' + f(SOMBRA * 0.9) + ')';
        (a.guardas || []).forEach(function (gd) {
          if (!gd || !okPts(gd.pts, 2)) { return; }
          var pp = pontos(gd.pts), t = gd.tipo, p0 = gd.pts[0];
          if (t === 'vidro') {
            /* vidro: faixa azul translúcida entre duas linhas finas, com montantes nas pontas e quinas */
            fino(finos, poe(g, 'polyline', { points: pp, 'stroke-opacity': 0.5, transform: TR }, { stroke: COR.sombra }), 0.07, 3);
            fino(finos, poe(g, 'polyline', { points: pp, 'stroke-opacity': 0.3 }, { stroke: COR.azul }), 0.07, 3);
            poe(g, 'polyline', hl(1, { points: pontos(paralela(gd.pts, 0.032)) }), { stroke: COR.azul });
            poe(g, 'polyline', hl(1, { points: pontos(paralela(gd.pts, -0.032)) }), { stroke: COR.azul });
            gd.pts.forEach(function (q) { poe(g, 'circle', { cx: f(q[0]), cy: f(-q[1]), r: 0.04 }, { fill: COR.azul }); });
          } else if (t === 'pedra') {
            fino(finos, poe(g, 'polyline', { points: pp, 'stroke-linecap': 'round', transform: TR }, { stroke: COR.sombra }), 0.16, 3.6);
            /* o grupo desloca a origem do padrão para as fiadas acompanharem a parede */
            var gg = poe(g, 'g', { transform: 'translate(' + f(p0[0]) + ' ' + f(-p0[1] - 0.08) + ')' });
            fino(finos, poe(gg, 'polyline', { points: gd.pts.map(function (q) { return f(q[0] - p0[0]) + ',' + f(-(q[1] - p0[1]) + 0.08); }).join(' '), stroke: P_PEDRA, 'stroke-linecap': 'round' }), 0.16, 3.6);
          } else if (t === 'parede') {
            fino(finos, poe(g, 'polyline', { points: pp, 'stroke-linecap': 'round', transform: TR }, { stroke: COR.sombra }), 0.15, 3.2);
            fino(finos, poe(g, 'polyline', { points: pp, 'stroke-linecap': 'round' }, { stroke: COR.parede }), 0.15, 3.2);
          } else {
            /* mureta: corpo ocre com o capeamento mais claro no meio */
            fino(finos, poe(g, 'polyline', { points: pp, 'stroke-linecap': 'round', transform: TR }, { stroke: COR.sombra }), 0.12, 3);
            fino(finos, poe(g, 'polyline', { points: pp, 'stroke-linecap': 'round' }, { stroke: COR.ocre }), 0.12, 3);
            fino(finos, poe(g, 'polyline', { points: pp, 'stroke-opacity': 0.3, 'stroke-linecap': 'round' }, { stroke: COR.brilho }), 0.04, 0.9);
          }
        });
      });

      /* 8. janelas (peitoril + vidro), folhas de porta com espessura e arco discreto, portas de correr com duas folhas de vidro */
      tentar(function () {
        var g = poe(gBase, 'g', { 'class': 'pl-aberturas' });
        var gArco = poe(g, 'g', { fill: 'none', 'stroke-opacity': 0.75 }, { stroke: COR.apagado });
        abert.forEach(function (ab, k) {
          var p0 = ab.pts[0], p1 = ab.pts[1], u = vet(p0, p1), L = u.L;
          if (L < 1e-6) { return; }
          if (ab.tipo !== 'janela' && !paredes.casou[k]) {      // abertura fora de qualquer parede conhecida: vão por cima, como no croqui
            poe(g, 'polygon', { points: faixa(p0, p1, -T / 2 - 0.025, T / 2 + 0.025) }, { fill: COR.piso });
          }
          if (ab.tipo === 'porta' && ab.vao === true) {
            /* vão sem folha (passagem aberta): a soleira (camada 3), um tracinho em cada ombreira, que passa um pouco
               das duas faces da parede, e as duas faces da parede seguindo por cima, tracejadas (a viga). Nada de folha
               nem de arco: é o que diz que ali se passa sem abrir porta. */
            var gv = poe(g, 'g', { 'class': 'pl-vao', 'data-id': ab.id, fill: 'none', 'stroke-linecap': 'round' }, { stroke: COR.tinta });
            var sob = T / 2 + 0.055;
            [0, L].forEach(function (c) {
              var bx = p0[0] + u.x * c, by = p0[1] + u.y * c;
              linha(gv, [bx - u.y * sob, by + u.x * sob], [bx + u.y * sob, by - u.x * sob], hl(1.4, { 'class': 'pl-vao-ombreira' }));
            });
            [-T / 2, T / 2].forEach(function (d) {
              linha(gv, [p0[0] + u.x * 0.03 - u.y * d, p0[1] + u.y * 0.03 + u.x * d], [p1[0] - u.x * 0.03 - u.y * d, p1[1] - u.y * 0.03 + u.x * d],
                hl(1, { 'stroke-dasharray': '3 4', 'stroke-opacity': 0.6, 'class': 'pl-vao-viga' }), { stroke: COR.apagado });
            });
          } else if (ab.tipo === 'porta') {
            var h = ab.dob === 'b' ? p1 : p0, e = ab.dob === 'b' ? p0 : p1, lado = ab.lado === -1 ? -1 : 1, ux, uy;
            if (Math.abs(u.y) < 1e-6) { ux = 0; uy = lado; }            // parede horizontal: folha para y + lado*L
            else if (Math.abs(u.x) < 1e-6) { ux = lado; uy = 0; }       // parede vertical: folha para x + lado*L
            else { ux = -u.y * lado; uy = u.x * lado; }                 // inclinada: perpendicular
            var lx = h[0] + ux * L, ly = h[1] + uy * L, wx = (e[0] - h[0]) / L * 0.04, wy = (e[1] - h[1]) / L * 0.04;
            /* arco de 90° centrado na dobradiça, da ponta fechada (e) até a ponta aberta (l) */
            var cruz = (e[0] - h[0]) * (ly - h[1]) - (e[1] - h[1]) * (lx - h[0]);
            poe(gArco, 'path', hl(1, { d: 'M ' + f(e[0]) + ' ' + f(-e[1]) + ' A ' + f(L) + ' ' + f(L) + ' 0 0 ' + (cruz < 0 ? 1 : 0) + ' ' + f(lx) + ' ' + f(-ly), 'stroke-dasharray': '3 3' }));
            var folha = [[h[0], h[1]], [lx, ly], [lx + wx, ly + wy], [h[0] + wx, h[1] + wy]];
            poe(g, 'polygon', { points: pontos(folha), transform: 'translate(0.025 0.025)', 'fill-opacity': 0.7 }, { fill: COR.sombra });
            poe(g, 'polygon', hl(1, { points: pontos(folha), 'class': 'pl-porta-folha' }), { fill: COR.louca, stroke: COR.tinta });
          } else if (ab.tipo === 'correr') {
            poe(g, 'polygon', hl(1, { points: faixa(p0, p1, 0.004, 0.044, 0, L * 0.54), 'fill-opacity': 0.3 }), { fill: COR.azul, stroke: COR.azul });
            poe(g, 'polygon', hl(1, { points: faixa(p0, p1, -0.044, -0.004, L * 0.46, L), 'fill-opacity': 0.3 }), { fill: COR.azul, stroke: COR.azul });
          } else {
            poe(g, 'polygon', hl(0.8, { points: faixa(p0, p1, -T / 2 - 0.004, T / 2 + 0.004), 'stroke-opacity': 0.55 }), { fill: COR.louca, stroke: COR.apagado });
            poe(g, 'polygon', hl(1, { points: faixa(p0, p1, -0.026, 0.026), 'fill-opacity': 0.32 }), { fill: COR.azul, stroke: COR.azul });
          }
        });
      });
    }

    /* escada: pisos sombreados em degradê (mais escuro embaixo, mais claro em cima), espelhos marcados, corrimão e seta */
    function desenharEscada(g, e, primeiroAndar) {
      var seta = e.seta && okPts(e.seta.pts, 2) ? e.seta.pts : null, segs = [], total = 0, k, u;
      var sobe = e.sentido === 'sobe' ? true : (e.sentido === 'desce' ? false : primeiroAndar);   // no 1º andar a seta sobe; nos de cima, desce
      if (seta) { for (k = 0; k + 1 < seta.length; k++) { u = vet(seta[k], seta[k + 1]); segs.push({ a: seta[k], b: seta[k + 1], u: u, ac: total }); total += u.L; } }
      function segDe(x, y) {
        var m = null, md = Infinity, i, d;
        for (i = 0; i < segs.length; i++) { d = distSeg(x, y, segs[i].a, segs[i].b); if (d < md - 1e-9) { md = d; m = segs[i]; } }
        return m;
      }
      function tom(t) { t = limitar(t, 0, 1); return sobe ? 0.36 - 0.28 * t : 0.08 + 0.28 * t; }
      var gC = poe(g, 'g');
      (e.caixas || []).forEach(function (c) {
        if (!c || !okPts(c.pts, 2)) { return; }
        var x0 = Math.min(c.pts[0][0], c.pts[1][0]), x1 = Math.max(c.pts[0][0], c.pts[1][0]), y0 = Math.min(c.pts[0][1], c.pts[1][1]), y1 = Math.max(c.pts[0][1], c.pts[1][1]);
        var sg = segDe((x0 + x1) / 2, (y0 + y1) / 2), lo = Infinity, hi = -Infinity, id, gr;
        forma(gC, c.pts, 0, null, { fill: COR.louca });
        if (sg && total > 0) {
          [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(function (q) { var pr = (q[0] - sg.a[0]) * sg.u.x + (q[1] - sg.a[1]) * sg.u.y; lo = Math.min(lo, pr); hi = Math.max(hi, pr); });
          id = pre + 'd' + (nDin++);
          gr = poe(defsDin, 'linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: f(sg.a[0] + sg.u.x * lo), y1: f(-(sg.a[1] + sg.u.y * lo)), x2: f(sg.a[0] + sg.u.x * hi), y2: f(-(sg.a[1] + sg.u.y * hi)) });
          poe(gr, 'stop', { offset: 0, 'stop-opacity': f(tom((sg.ac + lo) / total)) }, { 'stop-color': COR.apagado });
          poe(gr, 'stop', { offset: 1, 'stop-opacity': f(tom((sg.ac + hi) / total)) }, { 'stop-color': COR.apagado });
          forma(gC, c.pts, 0, { fill: 'url(#' + id + ')' });
        } else {
          forma(gC, c.pts, 0, { 'fill-opacity': 0.14 }, { fill: COR.apagado });
        }
        forma(gC, c.pts, 0, hl(1, { fill: 'none' }), { stroke: COR.apagado });
      });
      var gB = poe(g, 'g', { 'fill-opacity': 0.2 }, { fill: COR.apagado });
      var gL = poe(g, 'g', null, { stroke: COR.apagado });
      var gT = poe(g, 'g', { 'stroke-opacity': 0.7, 'stroke-dasharray': '4 4' }, { stroke: COR.apagado });
      /* degrau tracejado que passa POR CIMA de outro cômodo (fora das caixas da escada: o lance sobre o banheiro e o
         lavabo): bem mais leve, para não se confundir com o que há dentro do cômodo de baixo */
      var gTL = poe(g, 'g', { 'stroke-opacity': 0.3, 'stroke-dasharray': '2 5', 'class': 'pl-escada-por-cima' }, { stroke: COR.apagado });
      function foraDasCaixas(x, y) {
        var cs = e.caixas || [], i, c;
        for (i = 0; i < cs.length; i++) {
          c = cs[i] && cs[i].pts;
          if (okPts(c, 2) && x >= Math.min(c[0][0], c[1][0]) - 0.01 && x <= Math.max(c[0][0], c[1][0]) + 0.01 && y >= Math.min(c[0][1], c[1][1]) - 0.01 && y <= Math.max(c[0][1], c[1][1]) + 0.01) { return false; }
        }
        return true;
      }
      (e.linhas || []).forEach(function (l) {
        if (!l || !okPts(l.pts, 2)) { return; }
        var a = l.pts[0], b = l.pts[1], w, sg, s;
        if (l.trac) { linha(foraDasCaixas((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) && regiaoEm((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) ? gTL : gT, a, b, hl(1)); return; }
        sg = segDe((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        if (sg) {
          /* sombra do espelho: cai no degrau de baixo (contra a seta quando ela sobe) */
          w = vet(a, b); s = (-w.y * sg.u.x + w.x * sg.u.y) >= 0 ? 1 : -1;
          poe(gB, 'polygon', { points: faixa(a, b, 0, s * (sobe ? -1 : 1) * 0.075) });
        }
        linha(gL, a, b, hl(1));
      });
      if (e.corrimao && okPts(e.corrimao.pts, 2)) {
        var pc = pontos(e.corrimao.pts);
        fino(finos, poe(g, 'polyline', { points: pc, fill: 'none', 'stroke-opacity': 0.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: 'translate(0.03 0.03)' }, { stroke: COR.sombra }), 0.055, 2.4);
        fino(finos, poe(g, 'polyline', { points: pc, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, { stroke: COR.apagado }), 0.055, 2.4);
        fino(finos, poe(g, 'polyline', { points: pc, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, { stroke: COR.louca }), 0.026, 0.9);
      }
      if (seta) {
        var ult = seta[seta.length - 1], ant = seta[seta.length - 2];
        fino(finos, poe(g, 'polyline', { points: pontos(seta), fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, { stroke: COR.tinta }), 0.02, 1.5);
        poe(g, 'circle', { cx: f(seta[0][0]), cy: f(-seta[0][1]), r: 0.035 }, { fill: COR.tinta });
        var ponta = poe(g, 'polygon', { points: '0.03,0 -0.16,-0.085 -0.16,0.085' }, { fill: COR.tinta });
        fixos.push({ el: ponta, x: f(ult[0]), y: f(-ult[1]), giro: f(Math.atan2(-(ult[1] - ant[1]), ult[0] - ant[0]) * 180 / Math.PI), esc: function (s) { return Math.max(1, 7.5 / (0.19 * s)); } });
      }
    }

    function desenharVaso(g, pt, ang) {
      var giro = ' rotate(' + f(ang) + ')';
      var gs = poe(g, 'g', { transform: 'translate(' + f(pt[0] + 0.03) + ' ' + f(-pt[1] + 0.03) + ')' + giro, 'fill-opacity': 0.8 }, { fill: COR.sombra });
      poe(gs, 'rect', { x: -0.17, y: -0.3, width: 0.34, height: 0.14, rx: 0.035 });
      poe(gs, 'ellipse', { cx: 0, cy: 0.02, rx: 0.15, ry: 0.2 });
      var gv = poe(g, 'g', { transform: 'translate(' + f(pt[0]) + ' ' + f(-pt[1]) + ')' + giro, 'class': 'pl-vaso' }, { fill: COR.louca, stroke: COR.apagado });
      poe(gv, 'rect', hl(1, { x: -0.17, y: -0.3, width: 0.34, height: 0.14, rx: 0.035 }));      // caixa acoplada (ang 0 = para o norte)
      poe(gv, 'ellipse', hl(1, { cx: 0, cy: 0.02, rx: 0.15, ry: 0.2 }));                         // bacia
      poe(gv, 'ellipse', hl(0.8, { cx: 0, cy: 0.045, rx: 0.09, ry: 0.128 }), { fill: COR.banho });   // assento
      poe(gv, 'circle', { cx: 0, cy: -0.23, r: 0.021 }, { fill: COR.apagado, stroke: 'none' });   // botão da descarga
    }

    function desenharMovel(g, m) {
      if (!m || !okPts(m.pts, 1)) { return; }
      var p = m.pts, tipo = m.tipo || 'caixa', e = m.estilo, x0, x1, y0, y1, w, h, cx, cy, n, k;
      if (tipo === 'vaso') { desenharVaso(g, p[0], +m.ang || 0); return; }
      if (p.length < 2) { return; }
      x0 = Math.min(p[0][0], p[1][0]); x1 = Math.max(p[0][0], p[1][0]); y0 = Math.min(p[0][1], p[1][1]); y1 = Math.max(p[0][1], p[1][1]);
      w = x1 - x0; h = y1 - y0; cx = (x0 + x1) / 2; cy = (y0 + y1) / 2;
      if (tipo === 'pia') {
        sombra(g, p, Math.min(w, h) * 0.14);
        forma(g, p, Math.min(w, h) * 0.14, hl(1, { 'class': 'pl-pia' }), { fill: COR.louca, stroke: COR.apagado });
        if (p.length === 2) {
          poe(g, 'ellipse', hl(0.9, { cx: f(cx), cy: f(-cy), rx: f(w * 0.33), ry: f(h * 0.33) }), { fill: COR.banho, stroke: COR.apagado });       // cuba
          poe(g, 'circle', { cx: f(cx), cy: f(-cy), r: f(Math.min(w, h) * 0.04) }, { fill: COR.apagado });                                       // ralo
          /* torneira: no lado da pia mais perto de uma parede */
          var cand = [[0, 1, h / 2], [0, -1, h / 2], [-1, 0, w / 2], [1, 0, w / 2]], melhor = cand[0], md = Infinity, d;
          for (k = 0; k < 4; k++) { d = distParede(cx + cand[k][0] * cand[k][2], cy + cand[k][1] * cand[k][2]); if (d < md - 1e-6) { md = d; melhor = cand[k]; } }
          var bx = cx + melhor[0] * (melhor[2] - 0.045), by = cy + melhor[1] * (melhor[2] - 0.045);
          fino(finos, linha(g, [bx, by], [bx - melhor[0] * 0.085, by - melhor[1] * 0.085], { 'stroke-linecap': 'round' }, { stroke: COR.apagado }), 0.022, 0.9);
          poe(g, 'circle', { cx: f(bx), cy: f(-by), r: 0.024 }, { fill: COR.apagado });
        }
      } else if (tipo === 'boxe') {
        var poly = p.length >= 3 ? p : [[x0, y0], [x0, y1], [x1, y1], [x1, y0]], sg = areaAssinada(poly) > 0 ? 1 : -1, bx0 = 0, by0 = 0, quina = null;
        n = poly.length;
        poe(g, 'polygon', { points: pontos(poly), 'fill-opacity': 0.1, 'class': 'pl-boxe' }, { fill: COR.azul });
        var naParede = poly.map(function (q, i) { return encostaParede(q, poly[(i + 1) % n]); });
        for (k = 0; k < n; k++) {
          bx0 += poly[k][0] / n; by0 += poly[k][1] / n;
          if (!quina && naParede[k] && naParede[(k + n - 1) % n]) { quina = poly[k]; }
          /* lado que não encosta em parede = vidro: faixa azul translúcida com duas linhas */
          if (!naParede[k]) { poe(g, 'polygon', hl(1, { points: faixa(poly[k], poly[(k + 1) % n], 0, sg * 0.036), 'fill-opacity': 0.3 }), { fill: COR.azul, stroke: COR.azul }); }
        }
        poe(g, 'circle', hl(0.9, { cx: f(bx0), cy: f(-by0), r: 0.045 }), { fill: COR.louca, stroke: COR.apagado });      // ralo
        poe(g, 'circle', { cx: f(bx0), cy: f(-by0), r: 0.014 }, { fill: COR.apagado });
        if (quina) {                                                                                                  // chuveiro, no canto das paredes
          var uq = vet(quina, [bx0, by0]), qx = quina[0] + uq.x * Math.min(0.24, uq.L * 0.5), qy = quina[1] + uq.y * Math.min(0.24, uq.L * 0.5);
          poe(g, 'circle', hl(0.9, { cx: f(qx), cy: f(-qy), r: 0.075 }), { fill: COR.louca, stroke: COR.apagado });
          poe(g, 'circle', hl(0.8, { cx: f(qx), cy: f(-qy), r: 0.035, fill: 'none' }), { stroke: COR.apagado });
        }
      } else if (tipo === 'deck') {
        sombra(g, p, 0, 0.07, 1);
        /* o grupo põe a origem do padrão no canto do deck: as réguas começam inteiras na borda */
        var gd = poe(g, 'g', { transform: 'translate(' + f(x0) + ' ' + f(-y1) + ')' });
        poe(gd, 'rect', hl(1, { width: f(w), height: f(h), fill: P_DECK, 'class': 'pl-deck' }), { stroke: COR.madeira2 });
      } else if (tipo === 'piscina') {
        var rr = Math.min(0.14, w / 4, h / 4), id = pre + 'd' + (nDin++);
        forma(poe(defsDin, 'clipPath', { id: id }), p, rr);
        forma(g, p, rr, { fill: P_AGUA, 'class': 'pl-piscina' });
        var gi = poe(g, 'g', { 'clip-path': 'url(#' + id + ')' });
        forma(gi, p, rr, { fill: 'none', 'stroke-width': 0.11, 'stroke-opacity': 0.9, transform: 'translate(0.045 0.045)' }, { stroke: COR.sombra });   // sombra da borda sobre a água
        var gr = fino(finos, poe(gi, 'g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-opacity': 0.5 }, { stroke: COR.brilho }), 0.028, 1);
        [[0.16, 0.3, 0.26], [0.46, 0.5, 0.36], [0.26, 0.74, 0.22], [0.7, 0.28, 0.16], [0.66, 0.78, 0.2]].forEach(function (q) {            // reflexos suaves
          var len = w * q[2];
          poe(gr, 'path', { d: 'M ' + f(x0 + w * q[0]) + ' ' + f(-(y1 - h * q[1])) + ' q ' + f(len * 0.25) + ' -0.05 ' + f(len * 0.5) + ' 0 t ' + f(len * 0.5) + ' 0' });
        });
        fino(finos, forma(g, p, rr, { fill: 'none' }, { stroke: COR.azul }), 0.07, 2);                                                          // borda
        forma(g, p, rr, hl(0.8, { fill: 'none', 'stroke-opacity': 0.5 }), { stroke: COR.brilho });
      } else if (tipo === 'painel') {
        sombra(g, p, 0, 0.025, 0.7);
        forma(g, p, 0, hl(1, { 'fill-opacity': 0.92, 'class': 'pl-painel' }), { fill: COR.madeira, stroke: COR.pedra });
      } else if (tipo === 'pilar') {
        sombra(g, p, 0, SOMBRA, 0.85);
        forma(g, p, 0, null, { fill: COR.parede });
      } else if (e === 'branco') {                         // louça grande (tanque): corpo + cuba + ralo
        sombra(g, p, 0.04);
        forma(g, p, 0.04, hl(1), { fill: COR.louca, stroke: COR.apagado });
        if (p.length === 2 && w > 0.2 && h > 0.2) {
          poe(g, 'rect', hl(0.9, { x: f(x0 + w * 0.12), y: f(-y1 + h * 0.14), width: f(w * 0.76), height: f(h * 0.72), rx: f(Math.min(w, h) * 0.16) }), { fill: COR.banho, stroke: COR.apagado });
          poe(g, 'circle', { cx: f(cx), cy: f(-cy), r: f(Math.min(w, h) * 0.05) }, { fill: COR.apagado });
        }
      } else if (e === 'escuro') {                         // móvel escuro (rack)
        sombra(g, p, 0.02, 0.035, 1);
        forma(g, p, 0.02, hl(1, { 'fill-opacity': 0.88 }), { fill: COR.tinta, stroke: COR.tinta });
        if (p.length === 2 && w > 0.12 && h > 0.12) { poe(g, 'rect', hl(0.8, { x: f(x0 + 0.04), y: f(-y1 + 0.04), width: f(w - 0.08), height: f(h - 0.08), rx: 0.015, fill: 'none', 'stroke-opacity': 0.22 }), { stroke: COR.brilho }); }
      } else if (e === 'tracejado') {                      // contorno do que não é da casa ou não é fixo
        forma(g, p, 0.03, hl(1, { 'fill-opacity': 0.45, 'stroke-dasharray': '5 4', 'stroke-opacity': 0.8 }), { fill: COR.piso, stroke: COR.apagado });
      } else if (e === 'espelho') {
        forma(g, p, 0, hl(0.8, { 'fill-opacity': 0.45 }), { fill: COR.azul, stroke: COR.azul });
      } else if (e === 'torneira' && p.length === 2) {
        poe(g, 'ellipse', { cx: f(cx), cy: f(-cy), rx: f(w / 2), ry: f(h / 2) }, { fill: COR.azul });
      } else if (e === 'papel' && p.length === 2) {
        linha(g, w >= h ? [x0, cy] : [cx, y0], w >= h ? [x1, cy] : [cx, y1], hl(1.6, { 'stroke-linecap': 'round', 'stroke-dasharray': '2 5' }), { stroke: COR.pedra });
      } else {                                              // caixa comum: bancada, armário, console...
        sombra(g, p, 0.03);
        forma(g, p, 0.03, null, { fill: COR.piso });
        forma(g, p, 0.03, hl(1, { 'fill-opacity': e === 'base' ? 0.32 : 0.18, 'class': 'pl-caixa' }), { fill: COR.apagado, stroke: COR.apagado });
        if (p.length === 2 && w > 0.3 && h > 0.3) {         // friso interno: dá a espessura do tampo
          poe(g, 'rect', hl(0.8, { x: f(x0 + 0.035), y: f(-y1 + 0.035), width: f(w - 0.07), height: f(h - 0.07), rx: 0.015, fill: 'none', 'stroke-opacity': 0.35 }), { stroke: COR.apagado });
        }
      }
      if (m.texto && p.length === 2) {
        rotulo(gTextosMoveis, cx, cy, String(m.texto), 11, tipo === 'piscina' ? 700 : 400, tipo === 'piscina' || e === 'escuro' ? COR.tinta : COR.apagado, h > w * 1.3 ? -90 : 0, true);
      }
    }

    /* ---- textos: rótulos soltos e nomes dos cômodos ----
       Nenhum texto de cômodo cruza parede nem outro texto. A cada mudança de zoom (sem redesenhar o andar) cada nome
       escolhe o maior arranjo que cabe DENTRO do polígono do seu cômodo; os rótulos soltos vêm depois e só aparecem
       onde sobra lugar. Tudo em px de tela (sem o deslocamento do arraste). */
    var gTextosMoveis = null, rots = [], bordasReg = {}, bordasTodas = [];
    var Q_MIN = 9 / 13;            // nome nunca menor que 9 px na tela
    var Q_MIN_AREA = 0.78;         // com a linha da área (10,5 px de base), nunca menor que ≈ 8 px
    var REPETE_PX = 170;           // rótulo que repete o nome de uma área: só a esta distância de outro igual

    /* bordas que os textos não podem cruzar: por região (as dela e as de quem fica dentro dela) e todas juntas */
    function prepararBordas(a) {
      var regs = regioesDe(a), proprias, areas, centros;
      bordasReg = {}; bordasTodas = [];
      proprias = regs.map(function (r) {
        var p = r.pts, n = p.length, l = [], k;
        for (k = 0; k < n; k++) { l.push([p[k][0], -p[k][1], p[(k + 1) % n][0], -p[(k + 1) % n][1]]); }
        return l;
      });
      areas = regs.map(function (r) { return G.area(r); });
      centros = regs.map(function (r) { return G.centro(r); });
      regs.forEach(function (r, i) {
        var l = proprias[i].slice(), folga = (a.areas || []).indexOf(r) >= 0 ? 0.07 : T + 0.01, j;
        for (j = 0; j < regs.length; j++) {
          if (j !== i && areas[j] < areas[i] && G.contem(r, centros[j][0], centros[j][1])) { l = l.concat(proprias[j]); }
        }
        bordasReg[r.id] = l;
        proprias[i].forEach(function (b) { bordasTodas.push([b[0], b[1], b[2], b[3], folga]); });   // por fora há a parede (ou a mureta)
      });
    }

    /* texto solto: tamanho do croqui (tam px = tam cm) acompanhando o zoom, mas nunca menor que 8,5 px na tela; quando
       teria de crescer demais para ficar legível, ou não cabe onde está, some até a pessoa aproximar.
       `de` = id da área cujo nome este rótulo repete (extensão do dados.js). */
    function rotulo(pai, x, y, s, tam, peso, cor, giro, centrado, de) {
      var lin = String(s).split('\n'), g = poe(pai, 'g', de ? { 'data-de': de } : null), nc = 1, w = 0, k, y0, t, reg, ang;
      tam = tam > 0 ? +tam : 11; peso = peso > 0 ? +peso : 400; giro = +giro || 0;
      t = texto(g, '', tam, peso, cor, FONTE, { 'text-anchor': 'middle' });
      y0 = centrado ? tam * 0.35 - (lin.length - 1) * tam * 0.6 : 0;
      for (k = 0; k < lin.length; k++) {
        nc = Math.max(nc, lin[k].length);
        w = Math.max(w, largTexto(lin[k], FONTE, tam, peso));
        poe(t, 'tspan', { x: 0, y: f(y0 + k * tam * 1.2) }).textContent = lin[k];
      }
      reg = regiaoEm(x, y); ang = giro * Math.PI / 180;
      rots.push({ el: g, x: x, y: y, giro: giro, cos: Math.cos(ang), sen: Math.sin(ang), tam: tam, w: w,
        topo: y0 - 0.78 * tam, base: y0 + (lin.length - 1) * 1.2 * tam + 0.24 * tam,
        emax: peso >= 600 ? limitar(24 / nc, 1.7, 3.4) : 1.7, pxMax: Math.max(15, tam * 1.25),
        bordas: reg ? bordasReg[reg.id] : null, de: de || null, forte: peso >= 600 ? 1 : 0, ordem: rots.length, vis: null,
        palavra: /[0-9A-Za-zÀ-ÿ]/.test(s) ? 1 : 0 });
    }
    function arranjarRotulos(s) {
      var postos = [], iguais = {}, i, j, e, nat, px, kk, hw, hh, cyl, cx, cy, ok, b, m, lista, ex, ey, dx, dy, x0, y0, x1, y1, c;
      for (i = 0; i < nomes.length; i++) {
        c = nomes[i].caixa;
        if (c) { postos.push(c); (iguais[nomes[i].id] = iguais[nomes[i].id] || []).push([(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]); }
      }
      for (i = 0; i < rots.length; i++) {
        e = rots[i]; nat = e.tam * s / 100; ok = nat * e.emax >= 8.5;
        if (ok) {
          px = limitar(nat, 8.5, e.pxMax); kk = px / e.tam;
          hw = e.w * kk / 2; hh = (e.base - e.topo) * kk / 2; cyl = (e.base + e.topo) * kk / 2;
          cx = e.x * s - e.sen * cyl; cy = -e.y * s + e.cos * cyl;                    // meio da caixa do texto, já girada
          /* não cruza parede: dentro de um cômodo, as bordas dele; do lado de fora, todas, com a espessura da parede */
          lista = e.bordas || bordasTodas;
          for (j = 0; j < lista.length && ok; j++) {
            b = lista[j]; m = e.bordas ? 1.5 : b[4] * s + 1;
            dx = b[0] * s - cx; dy = b[1] * s - cy; x0 = dx * e.cos + dy * e.sen; y0 = -dx * e.sen + dy * e.cos;
            dx = b[2] * s - cx; dy = b[3] * s - cy; x1 = dx * e.cos + dy * e.sen; y1 = -dx * e.sen + dy * e.cos;
            if (segRet(x0, y0, x1, y1, -hw - m, -hh - m, hw + m, hh + m)) { ok = false; }
          }
        }
        if (ok) {
          /* nem outro texto (nomes primeiro, depois os rótulos por ordem de importância) */
          ex = Math.abs(e.cos) * hw + Math.abs(e.sen) * hh + 0.5; ey = Math.abs(e.sen) * hw + Math.abs(e.cos) * hh + 0.5;
          for (j = 0; j < postos.length && ok; j++) {
            b = postos[j];
            if (cx - ex < b[2] && cx + ex > b[0] && cy - ey < b[3] && cy + ey > b[1]) { ok = false; }
          }
        }
        if (ok && e.de) {
          /* repetição do nome de uma área (VARANDA, TERRAÇO): só longe do nome e das outras repetições */
          lista = iguais[e.de] = iguais[e.de] || [];
          for (j = 0; j < lista.length && ok; j++) {
            dx = cx - lista[j][0]; dy = cy - lista[j][1];
            if (dx * dx + dy * dy < REPETE_PX * REPETE_PX) { ok = false; }
          }
          if (ok) { lista.push([cx, cy]); }
        }
        if (!ok) { if (e.vis !== false) { e.el.style.display = 'none'; e.vis = false; } e.caixa = null; continue; }
        e.caixa = [cx - ex, cy - ey, cx + ex, cy + ey];
        postos.push(e.caixa);
        if (e.vis !== true) { e.el.style.display = ''; e.vis = true; }
        e.el.setAttribute('transform', 'translate(' + f(e.x) + ' ' + f(-e.y) + ')' + (e.giro ? ' rotate(' + e.giro + ')' : '') + ' scale(' + (kk / s).toPrecision(6) + ')');
      }
    }

    function desenharTextos(a) {
      var CORES = { tinta: COR.tinta, apagado: COR.apagado, azul: COR.azul, ocre: COR.ocre, pedra: COR.pedra };
      var gR = poe(gTextos, 'g', { 'class': 'pl-rotulos' }, HALO);
      tentar(function () {
        (a.rotulos || []).forEach(function (r) {
          if (!r || !okPts(r.pts, 1) || r.texto === undefined || r.texto === null) { return; }
          rotulo(gR, r.pts[0][0], r.pts[0][1], String(r.texto), r.tam, r.peso, CORES[r.cor] || COR.apagado, r.rot, false, typeof r.de === 'string' ? r.de : null);
        });
      });
      /* ordem de importância: palavras antes de símbolos (setas), negrito antes, repetições de nome depois, maiores antes */
      rots.sort(function (p, q) { return (q.palavra - p.palavra) || (q.forte - p.forte) || ((p.de ? 1 : 0) - (q.de ? 1 : 0)) || (q.tam - p.tam) || (p.ordem - q.ordem); });
      tentar(function () { desenharNomes(a); });
      tentar(function () {
        /* indicador de norte, pequeno e de tamanho fixo na tela, no canto de cima à esquerda da planta (y = norte = para cima) */
        var c = caixaAtual || calcCaixa(a);
        if (!c) { return; }
        var g = poe(gTextos, 'g', { 'class': 'pl-norte' });
        var gi = poe(g, 'g', { transform: 'translate(14 27)' });
        poe(gi, 'circle', { r: 12.5, 'fill-opacity': 0.82, 'stroke-width': 1, 'stroke-opacity': 0.5 }, { fill: COR.piso, stroke: COR.apagado });
        poe(gi, 'path', { d: 'M0 -9.5L4.7 6.3L0 3Z' }, { fill: COR.tinta });
        poe(gi, 'path', { d: 'M0 -9.5L-4.7 6.3L0 3Z', 'stroke-width': 0.9, 'stroke-linejoin': 'round' }, { fill: COR.piso, stroke: COR.tinta });
        texto(gi, 'N', 9, 700, COR.tinta, FONTE, { x: 0, y: -16, 'text-anchor': 'middle' });
        fixos.push({ el: g, x: f(c.x0), y: f(-c.y1), giro: 0, esc: function (sc) { return 1 / sc; } });
      });
    }

    /* nome do cômodo (em --pl-fonte, negrito, caixa alta com leve espaçamento) + área (em --pl-fonte-num) + selo de
       observações, no centro(). A cada zoom o nome escolhe, nesta ordem, o que cabe dentro do polígono:
       uma linha → duas (ou uma palavra por linha) → fonte menor, até 9 px → sem a linha da área → o nome inteiro em pé
       (lido de baixo para cima: é o que cabe em cômodo estreito, como a circulação e o corredor) → sigla → escondido. */
    function desenharNomes(a) {
      var gN = poe(gTextos, 'g', { 'class': 'pl-nomes', 'text-anchor': 'middle' }, HALO);
      regioesDe(a).forEach(function (r) {
        var c = G.centro(r), A = G.area(r), bs = bordasReg[r.id] || [];
        var nome = String(r.nome === undefined || r.nome === null ? r.id : r.nome).toLocaleUpperCase();
        var inteiro = nome.replace(/\s*\n\s*/g, ' ').replace(/^\s+|\s+$/g, ''), pal = inteiro.split(/\s+/);
        var duas = nome.indexOf('\n') >= 0 ? nome.split(/\s*\n\s*/) : quebrar(inteiro), sg = sigla(inteiro), textos = [[inteiro]];
        if (duas && duas.length > 1) { textos.push(duas); }
        if (pal.length > 2 && !(duas && duas.length === pal.length)) { textos.push(pal); }        // uma palavra por linha
        var nObs = 0;
        try { nObs = Math.max(0, Math.round(+G.obsContar(estado, andarId, r.id) || 0)); } catch (e) { nObs = 0; }
        var g = poe(gN, 'g', { 'class': 'pl-nome', 'data-regiao': r.id });
        function variante(lin, classe) {
          var gv = poe(g, 'g', classe ? { 'class': classe } : null, { display: 'none' }), w = 0, ws = [];
          lin.forEach(function (ln, k) {
            var t = texto(gv, ln, 13, 700, COR.tinta, FONTE, { x: 0, y: k * 15 });
            t.style.setProperty('letter-spacing', '0.04em');
            var wl = largTexto(ln, FONTE, 13, 700) + ln.length * 0.52;
            ws.push(wl); w = Math.max(w, wl);
          });
          return { g: gv, n: lin.length, w: w, w1: ws[0] };
        }
        var vs = textos.map(function (lin) { return variante(lin, null); });
        var vSig = sg ? variante([sg], 'pl-sigla') : null, todas = vSig ? vs.concat([vSig]) : vs;
        var sArea = (Math.round(A * 10) / 10).toFixed(1).replace('.', ',') + ' m²';
        var tA = texto(g, sArea, 10.5, 500, COR.apagado, FONTE_NUM, { x: 0, y: 0, 'class': 'pl-area' });
        var wA = largTexto(sArea, FONTE_NUM, 10.5, 500);
        var gS = null, wS = 0;
        if (nObs > 0) {
          var sObs = nObs > 99 ? '99+' : String(nObs);
          wS = Math.max(16, largTexto(sObs, FONTE_NUM, 9.5, 700) + 9);
          gS = poe(g, 'g', { 'class': 'pl-selo', 'data-obs': nObs }, { stroke: 'none' });
          poe(gS, 'path', { d: 'M 2.5 12 L 1.5 17.5 L 8 13 Z' }, { fill: COR.tinta });                 // rabinho do balão
          poe(gS, 'rect', { x: 0, y: 0, width: f2(wS), height: 14, rx: 5 }, { fill: COR.tinta });
          texto(gS, sObs, 9.5, 700, COR.piso, FONTE_NUM, { x: f2(wS / 2), y: 10.4 });
        }
        /* lugares possíveis: o centro() e, se lá não couber bem, mais para o "meio gordo" do cômodo */
        var polo = poloDe(r.pts, c), lugares = [], meio;
        if (G.contem(r, c[0], c[1]) || !polo) { lugares.push([c[0], c[1]]); }
        if (polo && (!lugares.length || Math.abs(polo[0] - c[0]) + Math.abs(polo[1] - c[1]) > 0.12)) {
          meio = [(c[0] + polo[0]) / 2, (c[1] + polo[1]) / 2];
          if (lugares.length && G.contem(r, meio[0], meio[1])) { lugares.push(meio); }
          lugares.push(polo);
        }
        var V_SELO = { g: null, n: 0, w: 0, w1: 0 };
        var item = { id: r.id, caixa: null, vis: null };
        /* a caixa do texto (em px de tela) com o nome em `lug`, ou null se ela encosta em alguma borda.
           `faixas`: guarda também a faixa junto às paredes de cima e de baixo, onde ficam as etiquetas de medida */
        var nProprias = r.pts.length;
        function cabe(lug, vv, q, comArea, selo, s, faixas, giro) {
          var W = Math.max(vv.w, comArea ? wA : 0) * q, H = (vv.n * 15 + (comArea ? 13 : 0)) * q, m = 2.5, my, k, b, t0;
          var x0 = -W / 2, x1 = W / 2, y0 = -H / 2 + 1.5 * q, y1 = H / 2 - 2 * q, cx = lug[0] * s, cy = -lug[1] * s;
          if (vv === V_SELO) { x0 = -wS * q / 2; x1 = wS * q / 2; y0 = -8 * q; y1 = 9.5 * q; }                           // só o selo
          else if (selo === 1) { x1 = Math.max(x1, (vv.w1 / 2 + 4 + wS) * q); y0 = Math.min(y0, -H / 2 - 2 * q); }  // selo à direita da 1ª linha
          else if (selo === 2) { y0 -= 19 * q; x0 = Math.min(x0, -wS * q / 2); x1 = Math.max(x1, wS * q / 2); }      // selo em cima
          if (giro) { t0 = x0; x0 = y0; y0 = -x1; x1 = y1; y1 = -t0; }                                               // em pé (-90°): (x, y) vai para (y, -x)
          x0 += cx; x1 += cx; y0 += cy; y1 += cy;
          for (k = 0; k < bs.length; k++) {
            b = bs[k]; my = faixas && k < nProprias && Math.abs(b[1] - b[3]) < 1e-6 ? ETQ_ALT + 9 : m;
            if (segRet(b[0] * s, b[1] * s, b[2] * s, b[3] * s, x0 - m, y0 - my, x1 + m, y1 + my)) { return null; }
          }
          return [x0, y0, x1, y1];
        }
        item.arranjar = function (s) {
          var q0 = limitar(Math.sqrt(A) * s / 150, 0.76, 0.92), passos = [], q, res = null, k, t;      // nomes discretos: de ~10 a ~12 px
          for (q = q0; q > Q_MIN + 0.005; q *= 0.955) { passos.push(q); }
          passos.push(Q_MIN);
          /* o maior tamanho (acima de `piso`) em que esta variante cabe neste lugar */
          function maiorQ(lug, vv, comArea, piso, faixas, giro) {
            var iq, is, cx, qq;
            for (iq = 0; iq < passos.length; iq++) {
              qq = passos[iq];
              if (qq <= piso || (comArea && qq < Q_MIN_AREA - 1e-9)) { return null; }
              for (is = gS ? 1 : 0; is <= (gS ? 2 : 0); is++) {
                cx = cabe(lug, vv, qq, comArea, is, s, faixas, giro);
                if (cx) { return { v: vv, q: qq, lug: lug, selo: is, area: comArea, caixa: cx, giro: !!giro }; }
              }
            }
            return null;
          }
          /* entre as variantes: primeiro no centro(); menos linhas ganha no empate; mudar de lugar só se render ≥ 8 % */
          function tenta(vars, comArea, faixas, giro) {
            var melhor = null, il, iv;
            for (il = 0; il < lugares.length; il++) {
              for (iv = 0; iv < vars.length; iv++) {
                t = maiorQ(lugares[il], vars[iv], comArea, melhor ? melhor.q * (il ? 1.08 : 1) : 0, faixas, giro);
                if (t) { melhor = t; }
              }
              if (melhor && melhor.q >= q0 - 1e-9) { break; }
            }
            return melhor;
          }
          /* onde há etiquetas de medida, o nome primeiro tenta caber sem ocupar a faixa delas (em cima e embaixo) */
          var faixas = modoAtual === 'medidas' || (modoAtual === 'paredes' && (r.id === selReg || (selLado && selLado.regiaoId === r.id)));
          /* o nome inteiro vale mais que a sigla ("CIR.", "B.SUÍ" não dizem nada a quem não desenhou a planta): deitado,
             depois em pé; com a faixa das etiquetas livre, depois sem ela (a etiqueta que topar com o nome desliza ou vira
             bolinha); a sigla só entra quando o nome inteiro não cabe de jeito nenhum */
          res = MOSTRAR_AREA ? tenta(vs, true, faixas) : null;
          if (!res) { res = tenta(vs, false, faixas); }
          if (!res) { res = tenta(vs, false, faixas, true); }
          if (!res && faixas) { res = tenta(vs, false, false) || tenta(vs, false, false, true); }
          if (!res && vSig) { res = tenta([vSig], false, faixas) || (faixas ? tenta([vSig], false, false) : null); }
          if (!res && gS) { res = tenta([V_SELO], false, false); }                 // nem a sigla coube: fica só o selo das observações
          if (!res) {
            if (item.vis !== false) { g.style.display = 'none'; item.vis = false; }
            item.caixa = null;
            return;
          }
          if (item.vis !== true) { g.style.display = ''; item.vis = true; }
          var vv = res.v, H = vv.n * 15 + (res.area ? 13 : 0), y0 = -H / 2 + 11.5;
          for (k = 0; k < todas.length; k++) { todas[k].g.style.display = todas[k] === vv ? '' : 'none'; }
          if (vv.g) { vv.g.setAttribute('transform', 'translate(0 ' + f2(y0) + ')'); }
          tA.style.display = res.area ? '' : 'none';
          tA.setAttribute('y', f2(y0 + (vv.n - 1) * 15 + 13.5));
          if (gS) { gS.setAttribute('transform', vv === V_SELO ? 'translate(' + f2(-wS / 2) + ' -8)' : (res.selo === 2 ? 'translate(' + f2(-wS / 2) + ' ' + f2(y0 - 28.5) + ')' : 'translate(' + f2(vv.w1 / 2 + 4) + ' ' + f2(y0 - 13.5) + ')')); }
          g.setAttribute('transform', 'translate(' + f(res.lug[0]) + ' ' + f(-res.lug[1]) + ')' + (res.giro ? ' rotate(-90)' : '') + ' scale(' + (res.q / s).toPrecision(6) + ')');
          if (res.giro) { g.setAttribute('data-giro', '1'); } else { g.removeAttribute('data-giro'); }
          item.caixa = res.caixa;
        };
        nomes.push(item);
      });
    }

    /* seleção: contorno e véu no cômodo/área escolhido */
    function desenharSelecao() {
      limpar(gSel); finosSel = [];
      var a = andarVisivel(), r = a && selReg !== null ? regiaoPorId(a, selReg) : null;
      if (!r) { return; }
      poe(gSel, 'polygon', { points: pontos(r.pts), 'fill-opacity': 0.1, 'class': 'pl-sel-veu' }, { fill: COR.sel });
      fino(finosSel, poe(gSel, 'polygon', { points: pontos(r.pts), fill: 'none', 'stroke-linejoin': 'round', 'class': 'pl-sel-contorno' }, { stroke: COR.sel }), SEL_M, SEL_PX);
    }

    /* ================================================================ etiquetas de medida */
    function construirEtiquetas() {
      limpar(gEtq); etqs = []; livs = [];
      var a = andarVisivel();
      if (!a) { return; }
      var gLiv = poe(gEtq, 'g', { 'class': 'pl-livres' }, { 'pointer-events': 'none' });      // por baixo das etiquetas de medida; nunca recebe toque
      /* 'medidas': todas as regiões; 'ver' e 'paredes': só a região escolhida. Em 'paredes' o toque escolhe parede,
         então a etiqueta não responde; nos outros modos, tocar nela abre a medida. */
      var interativo = modoAtual !== 'paredes';
      var regs = regioesDe(a);
      if (modoAtual !== 'medidas') { regs = regs.filter(function (r) { return r.id === selReg || (selLado && r.id === selLado.regiaoId); }); }
      var medidas = (estado && estado.medidas) || {};
      regs.forEach(function (r, ordem) {
        var ls;
        try { ls = G.lados(r); } catch (e) { ls = rLados(r); }
        ls.forEach(function (L) {
          if (!L || !(L.comp >= ETQ_MIN - 1e-9)) { return; }
          var nf = G.normalFora(r, L.i);
          var tx = (L.b[0] - L.a[0]) / L.comp, ty = (L.b[1] - L.a[1]) / L.comp;
          var mx = (L.a[0] + L.b[0]) / 2, my = (L.a[1] + L.b[1]) / 2;
          /* o que escrever: o comprimento do desenho (≈) ou, se a medida está confirmada, o valor anotado, que num lado
             inclinado é o único que vale (o desenho não acompanha). Planta.modelo.medida() entrega isso pronto. */
          var med = medidas[G.chave(andarId, r.id, L.i)], inf = null;
          if (!previaAndar && Planta.modelo && typeof Planta.modelo.medida === 'function') {
            try { inf = Planta.modelo.medida(estado, andarId, r.id, L.i); } catch (e) { inf = null; }
          }
          var conf = inf ? !!inf.confirmada : !!(med && med.confirmada);
          var valor = !conf ? L.comp : (inf && isFinite(inf.valor) ? +inf.valor : (med && isFinite(med.valor) ? +med.valor : L.comp));
          var desat = !conf && !!(med && med.desatualizada);            // valor digitado que deixou de bater com o desenho
          var soAnotada = !!(med && med.so), temNota = !!(med && med.nota);
          if (conf && !soAnotada && L.eixo && Math.abs(valor - L.comp) > 0.03) { conf = false; desat = true; valor = L.comp; }   // rede de segurança para a mesma situação
          var s = String(G.formatar(valor)), partes = /^(.*\d)(\D*)$/.exec(s), num = partes ? partes[1] : s, uni = partes ? partes[2] : '';
          uni = '';                                                    // cota em metros, sem escrever a unidade: cabe em parede pequena
          var wt = largTexto((conf ? '' : '≈') + num, FONTE_NUM, ETQ_FONTE, conf ? 700 : 500);
          var w = Math.ceil(wt + 9 + (conf || desat ? 10 : 0)), h = ETQ_ALT;
          var ang = Math.atan2(-ty, tx) * 180 / Math.PI;              // ao longo do lado, sem ficar de cabeça para baixo
          if (ang >= 90 - 1e-6) { ang -= 180; } else if (ang < -90 - 1e-6) { ang += 180; }
          var g = poe(gEtq, 'g', { 'class': 'pl-etq' + (conf ? ' pl-etq-ok' : (desat ? ' pl-etq-desat' : ' pl-etq-est')), 'data-regiao': r.id, 'data-lado': L.i });
          var gi = poe(g, 'g', { transform: 'rotate(' + f(ang) + ')' });
          if (interativo) {
            g.style.setProperty('cursor', 'pointer');
            g.__pl = { tipo: 'etq', regiaoId: r.id, i: L.i };
            var lw = Math.max(w, ETQ_TOQUE_L), lh = Math.max(h, ETQ_TOQUE_A);
            poe(gi, 'rect', { x: -lw / 2, y: -lh / 2, width: lw, height: lh, fill: 'transparent', 'class': 'pl-etq-toque' }, { 'pointer-events': 'all' });
          } else {
            g.style.setProperty('pointer-events', 'none');
          }
          /* pílula com sombra leve; estimada: discreta, com ≈; confirmada: contorno e selo verdes com o visto;
             desatualizada: como a estimada, com contorno e um "!" na cor de aviso */
          poe(gi, 'rect', { x: -w / 2, y: -h / 2 + 1, width: w, height: h, rx: h / 2, 'fill-opacity': 0.6 }, { fill: COR.sombra });
          var tx0;
          if (conf) {
            poe(gi, 'rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: h / 2 }, { fill: COR.chipBg });
            poe(gi, 'rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: h / 2, 'fill-opacity': 0.12, 'stroke-width': 1.5 }, { fill: COR.ok, stroke: COR.ok });
            tx0 = poe(gi, 'text', { x: -5, y: 3.2, 'text-anchor': 'middle' }, { 'font-family': FONTE_NUM, 'font-size': ETQ_FONTE + 'px', 'font-weight': '700' });
            poe(tx0, 'tspan', null, { fill: COR.chipFg }).textContent = num;
            if (uni) { poe(tx0, 'tspan', { 'fill-opacity': 0.7 }, { fill: COR.chipFg }).textContent = uni; }
            poe(gi, 'circle', { cx: f2(w / 2 - 7), cy: 0, r: 4.6 }, { fill: COR.ok });
            poe(gi, 'path', { d: 'M -2.1 0.2 l 1.6 1.6 l 2.8 -3.4', fill: 'none', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'class': 'pl-etq-visto',
              transform: 'translate(' + f2(w / 2 - 7) + ' 0) rotate(' + f(-ang) + ')' }, { stroke: COR.chipBg });          // o visto fica em pé mesmo na etiqueta deitada
          } else {
            poe(gi, 'rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: h / 2, 'fill-opacity': 0.95, 'stroke-width': desat ? 1.4 : 1 }, { fill: COR.chipBg, stroke: desat ? COR.alerta : COR.chipBorda });
            tx0 = poe(gi, 'text', { x: desat ? -5 : 0, y: 3.2, 'text-anchor': 'middle' }, { 'font-family': FONTE_NUM, 'font-size': ETQ_FONTE + 'px', 'font-weight': '500' });
            poe(tx0, 'tspan', null, { fill: COR.apagado }).textContent = '≈';
            poe(tx0, 'tspan', { 'fill-opacity': 0.9 }, { fill: COR.chipFg }).textContent = num;
            if (uni) { poe(tx0, 'tspan', null, { fill: COR.apagado }).textContent = uni; }
            if (desat) {
              poe(gi, 'circle', { cx: f2(w / 2 - 7), cy: 0, r: 4.6 }, { fill: COR.alerta });
              poe(gi, 'path', { d: 'M 0 -2.4 v 2.7 M 0 2.3 v 0.1', fill: 'none', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'class': 'pl-etq-aviso',
                transform: 'translate(' + f2(w / 2 - 7) + ' 0) rotate(' + f(-ang) + ')' }, { stroke: COR.chipBg });
            }
          }
          /* ponto de toque: aparece no lugar da etiqueta enquanto ela não cabe no zoom atual */
          var gp = null;
          if (interativo) {
            gp = poe(gEtq, 'g', { 'class': 'pl-etq-ponto' + (conf ? ' pl-etq-ponto-ok' : ''), 'data-regiao': r.id, 'data-lado': L.i }, { display: 'none', cursor: 'pointer' });
            gp.__pl = { tipo: 'etq', regiaoId: r.id, i: L.i };
            poe(gp, 'circle', { r: 15, fill: 'transparent', 'class': 'pl-etq-toque' }, { 'pointer-events': 'all' });
            poe(gp, 'circle', { r: 4.4, cy: 0.8, 'fill-opacity': 0.5 }, { fill: COR.sombra });
            poe(gp, 'circle', { r: 3.9, 'stroke-width': 1.4 }, { fill: conf ? COR.ok : COR.chipBg, stroke: conf ? COR.chipBg : (desat ? COR.alerta : COR.sel) });
            if (!conf) { poe(gp, 'circle', { r: 1.3 }, { fill: desat ? COR.alerta : COR.sel }); }
          }
          if (temNota) { poe(gi, 'circle', { cx: f2(-w / 2 + 1), cy: f2(-h / 2 + 1), r: 2.6, 'stroke-width': 1, 'class': 'pl-etq-nota' }, { fill: COR.sel, stroke: COR.chipBg }); }   // bolinha no canto: tem anotação escrita
          var rad = ang * Math.PI / 180;
          etqs.push({ g: g, gp: gp, pvis: null, mx: mx, my: my, nix: -nf[0], niy: -nf[1], tx: tx, ty: ty, comp: L.comp,
            prof: raio(r.pts, mx, my, -nf[0], -nf[1], L.i), w: w, h: h, ca: Math.abs(Math.cos(rad)), sa: Math.abs(Math.sin(rad)),
            conf: conf, desat: desat, sel: r.id === selReg, ordem: ordem * 1000 + L.i, vis: null, regiaoId: r.id, i: L.i });
        });
      });
      etqs.sort(function (p, q) {
        return (q.sel - p.sel) || (q.conf - p.conf) || (q.desat - p.desat) || (q.comp - p.comp) || (p.ordem - q.ordem);
      });
      tentar(function () { construirLivres(a, gLiv); });
    }

    /* Parede livre (medida útil para encostar móvel): só no cômodo escolhido, nos modos 'ver' e 'medidas', e só nos
       lados em que porta, porta de correr, vão ou folha de porta tira parede (lado inteiro livre = a própria medida).
       Cada trecho livre ganha um fio ao longo da parede, por dentro, e a etiqueta pequena "livre 1,82". */
    function construirLivres(a, gLiv) {
      var m = Planta.modelo, r;
      if (previaAndar || selReg === null || (modoAtual !== 'medidas' && modoAtual !== 'ver') || !m || typeof m.livres !== 'function') { return; }
      r = regiaoPorId(a, selReg);
      if (!r) { return; }
      G.lados(r).forEach(function (L) {
        var inf = null, corta = false, k;
        if (!L || !(L.comp > 0)) { return; }
        try { inf = m.livres(estado, andarId, r.id, L.i); } catch (e) { inf = null; }
        if (!inf || !inf.trechos || !inf.trechos.length) { return; }
        for (k = 0; k < (inf.vaos || []).length; k++) { if (inf.vaos[k].tipo !== 'janela') { corta = true; } }
        if ((inf.folhas || []).length) { corta = true; }
        if (!corta) { return; }
        var nf = G.normalFora(r, L.i), tx = (L.b[0] - L.a[0]) / L.comp, ty = (L.b[1] - L.a[1]) / L.comp;
        var ang = Math.atan2(-ty, tx) * 180 / Math.PI, rad;
        if (ang >= 90 - 1e-6) { ang -= 180; } else if (ang < -90 - 1e-6) { ang += 180; }
        rad = ang * Math.PI / 180;
        inf.trechos.forEach(function (t) {
          var sf = String(G.formatar(t.tam)), partes = /^(.*\d)(\D*)$/.exec(sf), txt = 'livre ' + (partes ? partes[1] : sf);   // mesmo número das medidas, sem a unidade
          var w = Math.ceil(largTexto(txt, FONTE_NUM, LIV_FONTE, 600) + 8), h = LIV_ALT, sm = (t.de + t.ate) / 2;
          var mx = L.a[0] + tx * sm, my = L.a[1] + ty * sm;
          var g = poe(gLiv, 'g', { 'class': 'pl-livre', 'data-regiao': r.id, 'data-lado': L.i, 'data-de': t.de, 'data-tam': t.tam, 'data-texto': txt });
          var fio = poe(g, 'path', hl(1.8, { fill: 'none', 'stroke-linecap': 'round', 'stroke-opacity': 0.85, 'class': 'pl-livre-fio' }), { stroke: COR.livre });
          var ET = { 'font-family': FONTE_NUM, 'font-size': LIV_FONTE + 'px', 'font-weight': '600', fill: COR.livre };
          /* duas formas da mesma etiqueta: numa linha ("livre 1,82") e, para trecho curto, em duas ("livre" em cima do número) */
          function pilula(larg, alt, linhas) {
            var ge = poe(g, 'g', { 'class': 'pl-livre-etq', 'data-texto': txt }, { display: 'none' });
            var gi = poe(ge, 'g', { transform: 'rotate(' + f(ang) + ')' });
            poe(gi, 'rect', { x: -larg / 2, y: -alt / 2, width: larg, height: alt, rx: Math.min(alt / 2, 6), 'fill-opacity': 0.94, 'stroke-width': 0.8, 'stroke-opacity': 0.55 }, { fill: COR.chipBg, stroke: COR.livre });
            linhas.forEach(function (ln, k) { poe(gi, 'text', { x: 0, y: f2(2.8 - (linhas.length - 1) * 4.2 + k * 8.4), 'text-anchor': 'middle' }, ET).textContent = ln; });
            return { el: ge, w: larg, h: alt, vis: null };
          }
          var num = partes ? partes[1] : sf;
          var w2 = Math.ceil(Math.max(largTexto('livre', FONTE_NUM, LIV_FONTE, 600), largTexto(num, FONTE_NUM, LIV_FONTE, 600)) + 7);
          livs.push({ g: g, fio: fio, formas: [pilula(w, h, [txt]), pilula(w2, 20, ['livre', num])],
            ax: L.a[0] + tx * t.de, ay: L.a[1] + ty * t.de, bx: L.a[0] + tx * t.ate, by: L.a[1] + ty * t.ate, mx: mx, my: my,
            nix: -nf[0], niy: -nf[1], tx: tx, ty: ty, tam: t.tam, prof: raio(r.pts, mx, my, -nf[0], -nf[1], L.i),
            ca: Math.abs(Math.cos(rad)), sa: Math.abs(Math.sin(rad)), vis: null });
        });
      });
    }

    /* escolhe, para o zoom atual, onde cada etiqueta fica (do lado de dentro, deslizando ao longo do lado para não
       encostar em outra) ou se some até a pessoa aproximar. Coordenadas em px de tela, sem o deslocamento do arraste. */
    function arranjarEtiquetas(s) {
      if (!etqs.length && !livs.length) { return; }
      var postos = [], i, k, e, ok, bx, by, hx, hy, maxD, d, cx, cy, pos, n;
      for (i = 0; i < nomes.length; i++) {
        n = nomes[i].caixa;
        if (n) { postos.push(n); }
      }
      if (alca && alca.gH) {
        d = arrasto ? arrasto.delta : 0;
        cx = (alca.mx + alca.nf[0] * d) * s; cy = -(alca.my + alca.nf[1] * d) * s;
        postos.push([cx - ALCA_R - 3, cy - ALCA_R - 3, cx + ALCA_R + 3, cy + ALCA_R + 3]);
      }
      /* `soltos`: caixas dos textos soltos do croqui que estão à vista ([..., forte]). A etiqueta procura lugar sem pisar
         em nenhum; depois, sem pisar nos de destaque ("ESCADA", "HALL"); por fim fica onde couber e o texto solto é que
         sai (no fim desta função). `nivel`: 0 = desvia de todos, 1 = só dos de destaque, 2 = de nenhum.
         `pilulas`: as etiquetas postas aqui. */
      var soltos = [], pilulas = [], volta;
      for (i = 0; i < rots.length; i++) { if (rots[i].vis === true && rots[i].caixa) { soltos.push(rots[i].caixa.concat([rots[i].forte])); } }
      function livre(x0, y0, x1, y1, nivel) {
        var j;
        for (j = 0; j < postos.length; j++) {
          if (x0 < postos[j][2] && x1 > postos[j][0] && y0 < postos[j][3] && y1 > postos[j][1]) { return false; }
        }
        if (nivel >= 2) { return true; }
        for (j = 0; j < soltos.length; j++) {
          if (nivel === 1 && !soltos[j][4]) { continue; }
          if (x0 < soltos[j][2] && x1 > soltos[j][0] && y0 < soltos[j][3] && y1 > soltos[j][1]) { return false; }
        }
        return true;
      }
      for (i = 0; i < etqs.length; i++) {
        e = etqs[i]; pos = null;
        ok = e.comp * s >= e.w * 0.8 && e.prof * s >= e.h + 5;
        if (ok) {
          hx = (e.ca * e.w + e.sa * e.h) / 2 + 1.5; hy = (e.sa * e.w + e.ca * e.h) / 2 + 1.5;
          bx = e.mx * s + e.nix * (e.h / 2 + 3); by = -e.my * s - e.niy * (e.h / 2 + 3);
          maxD = Math.max(0, (e.comp * s - e.w) / 2 - 2);
          for (volta = soltos.length ? 0 : 2; volta < 3 && !pos; volta++) {
            for (k = 0; k < 60; k++) {
              d = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 9;
              if (Math.abs(d) > maxD) { if (k % 2 === 0) { break; } continue; }
              cx = bx + e.tx * d; cy = by - e.ty * d;
              if (livre(cx - hx, cy - hy, cx + hx, cy + hy, volta)) { pos = [cx, cy]; postos.push([cx - hx, cy - hy, cx + hx, cy + hy]); pilulas.push(postos[postos.length - 1]); break; }
            }
          }
        }
        if (pos) {
          if (e.vis !== true) { e.g.style.display = ''; e.vis = true; }
          e.g.setAttribute('transform', 'translate(' + (pos[0] / s).toFixed(4) + ' ' + (pos[1] / s).toFixed(4) + ') scale(' + (1 / s).toPrecision(6) + ')');
        } else if (e.vis !== false) { e.g.style.display = 'none'; e.vis = false; }
        /* sem lugar para a etiqueta: um ponto sobre o lado (um pouco para dentro) abre a mesma medida */
        if (e.gp) {
          var pp = null;
          if (!pos) {
            cx = e.mx * s + e.nix * 3; cy = -e.my * s - e.niy * 3;
            if (livre(cx - 3.5, cy - 3.5, cx + 3.5, cy + 3.5, 2)) { pp = [cx, cy]; postos.push([cx - 4.5, cy - 4.5, cx + 4.5, cy + 4.5]); }
          }
          if (pp) {
            if (e.pvis !== true) { e.gp.style.display = ''; e.pvis = true; }
            e.gp.setAttribute('transform', 'translate(' + (pp[0] / s).toFixed(4) + ' ' + (pp[1] / s).toFixed(4) + ') scale(' + (1 / s).toPrecision(6) + ')');
          } else if (e.pvis !== false) { e.gp.style.display = 'none'; e.pvis = false; }
        }
      }
      /* trechos livres, depois de todas as medidas (que têm a preferência): o fio acompanha a parede a LIV_FIO px dela,
         com um tracinho em cada ponta; a etiqueta fica no meio do trecho, na fileira das medidas ou na de trás, e desliza
         ao longo do trecho para não encostar em medida, nome ou outra etiqueta. Se não couber, fica só o fio. */
      var cpx, off, tk, fl, fileiras, x0, y0, x1, y1, fm, jf, desl;
      for (i = 0; i < livs.length; i++) {
        e = livs[i]; cpx = e.tam * s;
        if (cpx < 7) { if (e.vis !== false) { e.g.style.display = 'none'; e.vis = false; } continue; }
        if (e.vis !== true) { e.g.style.display = ''; e.vis = true; }
        off = Math.max(LIV_FIO, Math.max(SEL_M * s, SEL_PX) / 2 + 2.5) / s; tk = 2.5 / s;     // logo depois do contorno da seleção
        x0 = e.ax + e.nix * off; y0 = e.ay + e.niy * off; x1 = e.bx + e.nix * off; y1 = e.by + e.niy * off;
        e.fio.setAttribute('d', 'M' + f(x0 - e.nix * tk) + ' ' + f(-(y0 - e.niy * tk)) + 'L' + f(x0 + e.nix * tk) + ' ' + f(-(y0 + e.niy * tk)) +
          'M' + f(x0) + ' ' + f(-y0) + 'L' + f(x1) + ' ' + f(-y1) +
          'M' + f(x1 - e.nix * tk) + ' ' + f(-(y1 - e.niy * tk)) + 'L' + f(x1 + e.nix * tk) + ' ' + f(-(y1 + e.niy * tk)));
        pos = null; fm = null;
        for (jf = 0; jf < e.formas.length && !pos; jf++) {
          fm = e.formas[jf];
          if (cpx < fm.w * 0.7) { continue; }
          hx = (e.ca * fm.w + e.sa * fm.h) / 2 + 1; hy = (e.sa * fm.w + e.ca * fm.h) / 2 + 1;
          maxD = Math.max(0, (cpx - fm.w) / 2 - 1);
          fileiras = [off * s + 2.5 + fm.h / 2, Math.max(3 + ETQ_ALT, off * s) + 2.5 + fm.h / 2];
          /* ao longo do trecho: o meio, depois de 7 em 7 px para os dois lados e, por fim, as duas pontas */
          desl = [0];
          for (k = 7; k <= maxD; k += 7) { desl.push(k, -k); }
          if (maxD > 0.5 && maxD % 7 > 0.5) { desl.push(maxD, -maxD); }
          for (fl = 0; fl < fileiras.length && !pos; fl++) {
            if (e.prof * s < fileiras[fl] + fm.h / 2 + 3) { break; }
            bx = e.mx * s + e.nix * fileiras[fl]; by = -e.my * s - e.niy * fileiras[fl];
            for (k = 0; k < desl.length; k++) {
              d = desl[k];
              cx = bx + e.tx * d; cy = by - e.ty * d;
              if (livre(cx - hx, cy - hy, cx + hx, cy + hy, 0)) { pos = [cx, cy]; postos.push([cx - hx, cy - hy, cx + hx, cy + hy]); pilulas.push(postos[postos.length - 1]); break; }
            }
          }
        }
        for (jf = 0; jf < e.formas.length; jf++) {
          if (pos && e.formas[jf] === fm) {
            if (fm.vis !== true) { fm.el.style.display = ''; fm.vis = true; }
            fm.el.setAttribute('transform', 'translate(' + (pos[0] / s).toFixed(4) + ' ' + (pos[1] / s).toFixed(4) + ') scale(' + (1 / s).toPrecision(6) + ')');
          } else if (e.formas[jf].vis !== false) { e.formas[jf].el.style.display = 'none'; e.formas[jf].vis = false; }
        }
      }
      /* texto solto do croqui ("ESCADA", "HALL", "bancada"...) que ficou debaixo de uma etiqueta sai da frente */
      for (i = 0; i < rots.length; i++) {
        e = rots[i];
        if (e.vis !== true || !e.caixa) { continue; }
        for (k = 0; k < pilulas.length; k++) {
          if (e.caixa[0] < pilulas[k][2] && e.caixa[2] > pilulas[k][0] && e.caixa[1] < pilulas[k][3] && e.caixa[3] > pilulas[k][1]) { e.el.style.display = 'none'; e.vis = false; break; }
        }
      }
    }

    /* ================================================================ lado selecionado e alça */
    function construirAlca() {
      limpar(gAlca); alca = null; dicas = [];
      var a = andarVisivel();
      if (!a) { return; }
      var r, ls, L, nf, k;
      /* modo paredes: bolinhas no meio dos lados do cômodo selecionado, para mostrar onde tocar */
      if (modoAtual === 'paredes' && selReg !== null && (r = regiaoPorId(a, selReg))) {
        ls = G.lados(r);
        for (k = 0; k < ls.length; k++) {
          if (selLado && selLado.regiaoId === r.id && selLado.i === ls[k].i) { continue; }
          if (!ls[k].eixo || ls[k].comp < 0.3) { continue; }
          dicas.push({ el: poe(gAlca, 'circle', { r: 4.5, 'stroke-width': 1.5, 'class': 'pl-dica-lado' }, { fill: COR.chipBg, stroke: COR.alca, 'pointer-events': 'none' }),
            x: (ls[k].a[0] + ls[k].b[0]) / 2, y: (ls[k].a[1] + ls[k].b[1]) / 2 });
        }
      }
      if (!selLado) { return; }
      r = regiaoPorId(a, selLado.regiaoId);
      if (!r) { return; }
      ls = G.lados(r); L = null;
      for (k = 0; k < ls.length; k++) { if (ls[k].i === selLado.i) { L = ls[k]; break; } }
      if (!L) { return; }
      nf = G.normalFora(r, L.i);
      alca = { regiaoId: r.id, i: L.i, nf: nf, a: [L.a[0], L.a[1]], b: [L.b[0], L.b[1]], mx: (L.a[0] + L.b[0]) / 2, my: (L.a[1] + L.b[1]) / 2, gH: null, chip: null };
      if (arrasto && arrasto.regiaoId === r.id && arrasto.i === L.i) {       // durante o arraste a alça segue o dedo, não a prévia
        alca.a = arrasto.a0; alca.b = arrasto.b0; alca.mx = arrasto.mx0; alca.my = arrasto.my0; alca.nf = arrasto.nf;
      }
      alca.linha = poe(gAlca, 'line', { 'stroke-linecap': 'round', 'class': 'pl-lado-sel' }, { stroke: COR.alca, 'pointer-events': 'none' });
      if (modoAtual !== 'paredes' || !L.eixo) { return; }          // lado inclinado não se move: só o destaque
      var gH = poe(gAlca, 'g', { 'class': 'pl-alca', 'data-regiao': r.id, 'data-lado': L.i }, { cursor: 'grab' });
      gH.__pl = { tipo: 'alca', regiaoId: r.id, i: L.i };
      poe(gH, 'circle', { r: ALCA_R + 4, fill: 'transparent' }, { 'pointer-events': 'all' });
      poe(gH, 'circle', { r: ALCA_R, 'stroke-width': 2.5 }, { fill: COR.alca, stroke: COR.chipBg });
      poe(gH, 'path', { d: 'M -14 0 L 14 0 M -14 0 l 6.5 -6.5 M -14 0 l 6.5 6.5 M 14 0 l -6.5 -6.5 M 14 0 l -6.5 6.5', fill: 'none', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        transform: 'rotate(' + f(Math.atan2(-alca.nf[1], alca.nf[0]) * 180 / Math.PI) + ')' }, { stroke: COR.chipBg });
      alca.gH = gH;
      /* plaquinha com o deslocamento, acima do dedo, só durante o arraste */
      var chip = poe(gAlca, 'g', { 'class': 'pl-alca-delta' }, { 'pointer-events': 'none', display: 'none' });
      var ci = poe(chip, 'g', { transform: 'translate(0 -52)' });
      alca.chipRet = poe(ci, 'rect', { x: -30, y: -12, width: 60, height: 24, rx: 7, 'stroke-width': 1.2 }, { fill: COR.chipBg, stroke: COR.alca });
      alca.chipTxt = texto(ci, '', 12, 700, COR.chipFg, FONTE_NUM, { x: 0, y: 4.3, 'text-anchor': 'middle' });
      alca.chip = chip;
    }
    function arranjarAlca(s) {
      var k, d, ax, ay, bx, by, mx, my, t, w;
      for (k = 0; k < dicas.length; k++) {
        dicas[k].el.setAttribute('transform', 'translate(' + f(dicas[k].x) + ' ' + f(-dicas[k].y) + ') scale(' + (1 / s).toPrecision(6) + ')');
      }
      if (!alca) { return; }
      d = arrasto && arrasto.regiaoId === alca.regiaoId && arrasto.i === alca.i ? arrasto.delta : 0;
      ax = alca.a[0] + alca.nf[0] * d; ay = alca.a[1] + alca.nf[1] * d; bx = alca.b[0] + alca.nf[0] * d; by = alca.b[1] + alca.nf[1] * d;
      mx = alca.mx + alca.nf[0] * d; my = alca.my + alca.nf[1] * d;
      alca.linha.setAttribute('x1', f(ax)); alca.linha.setAttribute('y1', f(-ay)); alca.linha.setAttribute('x2', f(bx)); alca.linha.setAttribute('y2', f(-by));
      alca.linha.setAttribute('stroke-width', f(Math.max(0.06, 4 / s)));
      if (!alca.gH) { return; }
      t = 'translate(' + f(mx) + ' ' + f(-my) + ') scale(' + (1 / s).toPrecision(6) + ')';
      alca.gH.setAttribute('transform', t);
      if (arrasto && arrasto.ativo) {
        alca.chip.style.display = '';
        alca.chip.setAttribute('transform', t);
        t = (d < 0 ? '−' : '+') + Math.abs(Math.round(d * 100)) + ' cm';
        if (alca.chipTxt.textContent !== t) {
          alca.chipTxt.textContent = t;
          w = Math.max(52, largTexto(t, FONTE_NUM, 12, 700) + 16);
          alca.chipRet.setAttribute('x', f2(-w / 2)); alca.chipRet.setAttribute('width', f2(w));
        }
      } else { alca.chip.style.display = 'none'; }
    }

    /* ================================================================ zoom, arraste e redesenho */
    function escalar() {
      var s = v.s, i, e, k, cel;
      for (i = 0; i < finos.length; i++) { larguraFina(finos[i], s); }
      for (i = 0; i < finosSel.length; i++) { larguraFina(finosSel[i], s); }
      for (i = 0; i < padroes.length; i++) {
        e = padroes[i]; cel = e.lado * s;
        e.el.setAttribute('stroke-width', (e.px / s).toPrecision(5));
        e.el.setAttribute('stroke-opacity', f2((e.op === undefined ? 1 : e.op) * limitar((cel - (e.minCel || 3)) / 7, e.minCel ? 0 : 0.2, 1)));
      }
      for (i = 0; i < fixos.length; i++) {
        e = fixos[i]; k = e.esc(s);
        if (!k) { if (e.vis !== false) { e.el.style.display = 'none'; e.vis = false; } continue; }
        if (e.vis === false) { e.el.style.display = ''; e.vis = true; }
        e.el.setAttribute('transform', 'translate(' + e.x + ' ' + e.y + ')' + (e.giro ? ' rotate(' + e.giro + ')' : '') + ' scale(' + k.toPrecision(6) + ')');
      }
      for (i = 0; i < nomes.length; i++) { nomes[i].arranjar(s); }
      arranjarRotulos(s);
      arranjarAlca(s);
      arranjarEtiquetas(s);
    }
    function larguraFina(e, s) {
      e.el.setAttribute('stroke-width', f(Math.max(e.m, e.px / s)));
      if (e.trac) { e.el.setAttribute('stroke-dasharray', f(e.trac[0] / s) + ' ' + f(e.trac[1] / s)); }
    }
    function conter() {
      var c = caixaAtual, m = 56, x0, x1, y0, y1;
      v.s = limitar(v.s, sMin(), S_MAX);
      if (!c || !larg || !alt) { return; }
      x0 = v.tx + c.x0 * v.s; x1 = v.tx + c.x1 * v.s; y0 = v.ty - c.y1 * v.s; y1 = v.ty - c.y0 * v.s;
      if (x1 < m) { v.tx += m - x1; } else if (x0 > larg - m) { v.tx -= x0 - (larg - m); }
      if (y1 < m) { v.ty += m - y1; } else if (y0 > alt - m) { v.ty -= y0 - (alt - m); }
    }
    function aplicar() {
      conter();
      gMundo.setAttribute('transform', 'translate(' + f2(v.tx) + ' ' + f2(v.ty) + ') scale(' + v.s.toPrecision(7) + ')');
      if (v.s !== sDesenhado) { sDesenhado = v.s; escalar(); }      // arraste: só o transform; zoom: também os tamanhos fixos
    }
    function pedirQuadro() {
      if (rafVista) { return; }
      rafVista = requestAnimationFrame(function () { rafVista = 0; if (!destruido) { aplicar(); } });
    }
    function desenhar() {
      if (rafDes) { cancelAnimationFrame(rafDes); rafDes = 0; }
      contDes++;
      var a = andarVisivel();
      finos = []; fixos = []; nomes = []; rots = [];
      limpar(gBase); limpar(gTextos); limpar(gFundo); limpar(defsDin); nDin = 0;
      if (a) {
        tentar(desenharFolha);
        tentar(function () { prepararBordas(a); });
        tentar(function () { desenharTextosAntes(); desenharBase(a); });
        tentar(function () { desenharTextos(a); });
      }
      tentar(desenharSelecao);
      tentar(construirAlca);
      tentar(construirEtiquetas);
      sDesenhado = 0;
      aplicar();
    }
    /* a folha de papel em que a planta está: sombra, papel, grade técnica bem leve e um fio de borda */
    function desenharFolha() {
      var c = caixaAtual;
      if (!c) { return; }
      var r = { x: f(c.x0 - FOLHA), y: f(-c.y1 - FOLHA), width: f(c.x1 - c.x0 + 2 * FOLHA), height: f(c.y1 - c.y0 + 2 * FOLHA), rx: 0.05 };
      poe(gFundo, 'rect', mesclar(r, { transform: 'translate(0.07 0.09)' }), { fill: COR.sombra });
      poe(gFundo, 'rect', mesclar(r, { 'class': 'pl-folha' }), { fill: COR.folha });
      poe(gFundo, 'rect', mesclar(r, { fill: P_GRADE1[0] }));
      poe(gFundo, 'rect', mesclar(r, { fill: P_GRADE1[1] }));
      poe(gFundo, 'rect', mesclar(r, hl(1, { fill: 'none', 'stroke-opacity': 0.3 })), { stroke: COR.apagado });
    }
    function desenharTextosAntes() {
      /* os textos dos móveis são criados enquanto a base é desenhada: o grupo deles precisa existir antes */
      gTextosMoveis = poe(gTextos, 'g', { 'class': 'pl-rotulos-moveis' }, HALO);
    }
    function pedirDesenho() {
      if (rafDes) { return; }
      rafDes = requestAnimationFrame(function () { rafDes = 0; if (!destruido) { desenhar(); } });
    }
    /* refaz só seleção, alça e etiquetas (a planta em si não mudou) */
    function refazerMarcas() {
      tentar(desenharSelecao); tentar(construirAlca); tentar(construirEtiquetas);
      sDesenhado = 0; aplicar();
    }
    function zoomEm(fator, px, py) {
      var s0 = v.s, s1 = limitar(s0 * fator, sMin(), S_MAX);
      if (!(s1 > 0) || s1 === s0) { return; }
      v.tx = px - (px - v.tx) * (s1 / s0); v.ty = py - (py - v.ty) * (s1 / s0); v.s = s1;
      enquadrado = false;
    }
    function enquadrar() {
      var a = andar || previaAndar, c, w, h, lw, lh, s;
      medir();
      if (!a) { return vista; }
      c = caixaAtual || calcCaixa(a);
      if (!c || !(larg > 0 && alt > 0)) { enquadrado = true; return vista; }   // sem tamanho ainda: enquadra quando o svg aparecer
      w = c.x1 - c.x0; h = c.y1 - c.y0;
      lw = Math.max(40, larg - margem.esq - margem.dir); lh = Math.max(40, alt - margem.topo - margem.base);
      s = Math.min(lw / w, lh / h);
      sEnquadre = s;
      v.s = limitar(s, 4, S_MAX);
      v.tx = margem.esq + (lw - w * v.s) / 2 - c.x0 * v.s;
      v.ty = margem.topo + (lh - h * v.s) / 2 + c.y1 * v.s;
      enquadrado = true; jaEnquadrou = true;
      aplicar();
      return vista;
    }

    /* ================================================================ gestos */
    function alvoDe(el) {
      while (el && el !== svg) { if (el.__pl) { return el.__pl; } el = el.parentNode; }
      return null;
    }
    function regiaoEm(x, y) {
      var l = regioesDe(andarVisivel()), i, melhor = null, menor = Infinity, A;
      for (i = 0; i < l.length; i++) {
        if (G.contem(l[i], x, y)) { A = G.area(l[i]); if (A < menor) { menor = A; melhor = l[i]; } }   // a menor que contém = a de dentro
      }
      return melhor;
    }
    function ladoPerto(r, x, y) {
      var ls = G.lados(r), i, d, melhor = null;
      for (i = 0; i < ls.length; i++) {
        d = distSeg(x, y, ls[i].a, ls[i].b);
        if (!melhor || d < melhor.d) { melhor = { i: ls[i].i, d: d }; }
      }
      return melhor;
    }
    function acharToque(x, y) {
      var dentro = regiaoEm(x, y), res = { regiaoId: dentro ? dentro.id : null, i: null }, k, r, l, j, melhor = null;
      var tol = 0.25;
      if (modoAtual === 'paredes') { tol = Math.max(0.25, 22 / v.s); }       // no modo paredes o dedo precisa de mais folga
      if (modoAtual === 'paredes' && selReg !== null && (!dentro || dentro.id !== selReg)) {
        /* toque em cima da parede do cômodo já selecionado (caiu no vizinho ou no miolo da parede): continua nele */
        r = regiaoPorId(andarVisivel(), selReg);
        k = r ? ladoPerto(r, x, y) : null;
        if (k && k.d <= Math.max(T + 0.06, 12 / v.s)) { return { regiaoId: r.id, i: k.i }; }
      }
      if (dentro) {
        k = ladoPerto(dentro, x, y);
        if (k && k.d < tol) { res.i = k.i; }
      } else if (modoAtual === 'paredes') {
        l = regioesDe(andarVisivel());
        for (j = 0; j < l.length; j++) { k = ladoPerto(l[j], x, y); if (k && k.d < tol && (!melhor || k.d < melhor.d)) { melhor = { d: k.d, i: k.i, id: l[j].id }; } }
        if (melhor) { res.regiaoId = melhor.id; res.i = melhor.i; }
      }
      return res;
    }
    function nPonteiros() { var n = 0, k; for (k in ponteiros) { n++; } return n; }
    function tolDe(tipo) { return tipo === 'mouse' ? TOL_MOUSE : TOL_DEDO; }

    /* anel de progresso sob o dedo enquanto conta o tempo de 'segurar' */
    var ANEL_R = 38, ANEL_C = 2 * Math.PI * ANEL_R;
    function anelIniciar(px, py) {
      anelParar(false);
      var g = poe(gSobre, 'g', { 'class': 'pl-anel', transform: 'translate(' + f2(px) + ' ' + f2(py) + ')' }, { display: 'none' });
      var disco = poe(g, 'circle', { r: 10, 'fill-opacity': 0.16 }, { fill: COR.sel });
      poe(g, 'circle', { r: ANEL_R, fill: 'none', 'stroke-width': 5, 'stroke-opacity': 0.22 }, { stroke: COR.sel });
      var arco = poe(g, 'circle', { r: ANEL_R, fill: 'none', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': f2(ANEL_C), 'stroke-dashoffset': f2(ANEL_C), transform: 'rotate(-90)' }, { stroke: COR.sel });
      anel = { g: g, disco: disco, arco: arco, t0: agora(), raf: 0 };
      anelPasso();
    }
    function anelPasso() {
      if (!anel) { return; }
      var t = agora() - anel.t0, p = limitar(t / SEGURAR_MS, 0, 1);
      if (t >= 90) {
        anel.g.style.display = '';
        anel.arco.setAttribute('stroke-dashoffset', f2(ANEL_C * (1 - p)));
        anel.disco.setAttribute('r', f2(10 + (ANEL_R - 10) * p));
      }
      anel.raf = p < 1 ? requestAnimationFrame(anelPasso) : 0;
    }
    function anelParar(disparou) {
      if (!anel) { return; }
      var a = anel; anel = null;
      if (a.raf) { cancelAnimationFrame(a.raf); }
      if (!disparou) { if (a.g.parentNode) { a.g.parentNode.removeChild(a.g); } return; }
      a.g.style.display = '';
      a.arco.setAttribute('stroke-dashoffset', 0);
      a.disco.setAttribute('r', ANEL_R); a.disco.setAttribute('fill-opacity', 0.3);
      a.g.style.setProperty('transition', 'opacity .28s ease-out');
      setTimeout(function () { a.g.style.setProperty('opacity', '0'); }, 60);
      setTimeout(function () { if (a.g.parentNode) { a.g.parentNode.removeChild(a.g); } }, 380);
    }
    function segurarCancelar() {
      if (temporizador) { clearTimeout(temporizador); temporizador = 0; }
      anelParar(false);
    }
    function segurarArmar(gs, regiaoId, w) {
      segurarCancelar();
      anelIniciar(w.px, w.py);
      temporizador = setTimeout(function () {
        temporizador = 0;
        if (gesto !== gs || gs.tipo !== 'pre') { anelParar(false); return; }
        gs.tipo = 'morto';                       // daqui até soltar: nem toque, nem arraste
        anelParar(true);
        try { if (navigator.vibrate) { navigator.vibrate(15); } } catch (e) { /* sem vibração */ }
        emitir('segurar', { regiaoId: regiaoId, x: r3(w.x), y: r3(w.y), clientX: gs.x0, clientY: gs.y0 });
      }, SEGURAR_MS);
    }

    function aoDescer(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) { return; }
      ultimoTipo = e.pointerType || 'mouse';
      try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      ponteiros[e.pointerId] = { x: e.clientX, y: e.clientY };
      var n = nPonteiros(), alvo, w, r;
      if (n === 1) {
        if (gesto && gesto.tipo === 'alca') { alcaTerminar(gesto, true); }
        segurarCancelar();
        alvo = alvoDe(e.target);
        w = paraMundo(e.clientX, e.clientY);
        gesto = { tipo: 'pre', id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: agora(), alvo: alvo, pont: ultimoTipo };
        if (alvo && alvo.tipo === 'alca' && alca && alca.gH) {
          gesto.tipo = 'alca';
          alcaComecar(gesto, e);
        } else {
          r = regiaoEm(w.x, w.y);
          if (!r && alvo && alvo.tipo === 'etq') { r = regiaoPorId(andarVisivel(), alvo.regiaoId); }
          if (r) { segurarArmar(gesto, r.id, w); }
        }
      } else if (n === 2) {
        segurarCancelar();
        if (gesto && (gesto.tipo === 'alca' || gesto.tipo === 'morto')) { return; }   // segundo dedo não atrapalha a alça
        pincaComecar();
      }
    }
    function aoMover(e) {
      var p = ponteiros[e.pointerId], gs = gesto, dx, dy;
      if (!p) { return; }
      p.x = e.clientX; p.y = e.clientY;
      if (!gs) { return; }
      if (gs.tipo === 'pinca') { pincaMover(gs); return; }
      if (e.pointerId !== gs.id) { return; }
      dx = e.clientX - gs.x0; dy = e.clientY - gs.y0;
      if (gs.tipo === 'pre' && dx * dx + dy * dy > tolDe(gs.pont) * tolDe(gs.pont)) {
        segurarCancelar();
        gs.tipo = 'pan'; gs.ax = e.clientX; gs.ay = e.clientY; gs.tx0 = v.tx; gs.ty0 = v.ty;
        svg.style.setProperty('cursor', 'grabbing');
      }
      if (gs.tipo === 'pan') {
        v.tx = gs.tx0 + (e.clientX - gs.ax); v.ty = gs.ty0 + (e.clientY - gs.ay);
        enquadrado = false;
        pedirQuadro();
      } else if (gs.tipo === 'alca') {
        alcaMover(gs, e);
      }
    }
    function aoSubir(e) { soltar(e, false); }
    function aoCancelar(e) { soltar(e, true); }
    function soltar(e, cancelado) {
      var p = ponteiros[e.pointerId], gs = gesto, resto, k;
      if (!p) { return; }
      delete ponteiros[e.pointerId];
      try { svg.releasePointerCapture(e.pointerId); } catch (err) { /* ok */ }
      if (!gs) { return; }
      if (gs.tipo === 'pinca') {
        resto = null;
        for (k in ponteiros) { resto = k; }
        if (resto !== null && nPonteiros() === 1) {
          /* sobrou um dedo: continua como arraste (nunca vira toque) */
          gesto = { tipo: 'pan', id: +resto, x0: ponteiros[resto].x, y0: ponteiros[resto].y, ax: ponteiros[resto].x, ay: ponteiros[resto].y, tx0: v.tx, ty0: v.ty, pont: gs.pont };
        } else if (nPonteiros() === 0) { gesto = null; svg.style.removeProperty('cursor'); }
        return;
      }
      if (e.pointerId !== gs.id) { return; }
      segurarCancelar();
      gesto = null;
      svg.style.removeProperty('cursor');
      if (gs.tipo === 'alca') { alcaTerminar(gs, cancelado, e); }
      else if (gs.tipo === 'pre' && !cancelado) { toque(gs, e); }
    }
    function toque(gs, e) {
      var t = agora(), duplo, w, r;
      duplo = gs.pont === 'mouse' && ultimoToque && t - ultimoToque.t < DUPLO_MS && Math.abs(gs.x0 - ultimoToque.x) < 6 && Math.abs(gs.y0 - ultimoToque.y) < 6;
      ultimoToque = { t: t, x: gs.x0, y: gs.y0 };
      if (duplo) { ultimoToque = null; return; }            // 2º clique de um duplo clique: quem responde é o 'dblclick'
      if (gs.alvo && gs.alvo.tipo === 'etq') { emitir('medida', { regiaoId: gs.alvo.regiaoId, i: gs.alvo.i }); return; }
      if (gs.alvo && gs.alvo.tipo === 'alca') { return; }
      w = paraMundo(gs.x0, gs.y0);
      r = acharToque(w.x, w.y);
      emitir('toque', { regiaoId: r.regiaoId, i: r.i, x: r3(w.x), y: r3(w.y), clientX: gs.x0, clientY: gs.y0 });
    }
    function aoDuplo(e) {
      if (ultimoTipo === 'touch') { return; }
      var alvo = alvoDe(e.target), w, r;
      if (alvo) { return; }
      w = paraMundo(e.clientX, e.clientY);
      r = regiaoEm(w.x, w.y);
      if (!r) { return; }
      e.preventDefault();
      segurarCancelar();
      emitir('segurar', { regiaoId: r.id, x: r3(w.x), y: r3(w.y), clientX: e.clientX, clientY: e.clientY });
    }

    /* ---- pinça ---- */
    function pincaComecar() {
      var ids = [], k, a, b, r;
      for (k in ponteiros) { ids.push(k); }
      a = ponteiros[ids[0]]; b = ponteiros[ids[1]];
      r = svg.getBoundingClientRect();
      gesto = { tipo: 'pinca', a: ids[0], b: ids[1], pont: 'touch', rx: r.left, ry: r.top,
        d0: Math.max(8, Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y))),
        cx0: (a.x + b.x) / 2 - r.left, cy0: (a.y + b.y) / 2 - r.top, s0: v.s, tx0: v.tx, ty0: v.ty };
    }
    function pincaMover(gs) {
      var a = ponteiros[gs.a], b = ponteiros[gs.b], d, cx, cy, s, k;
      if (!a || !b) { return; }
      d = Math.max(8, Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)));
      cx = (a.x + b.x) / 2 - gs.rx; cy = (a.y + b.y) / 2 - gs.ry;
      s = limitar(gs.s0 * d / gs.d0, sMin(), S_MAX); k = s / gs.s0;
      v.s = s; v.tx = cx - (gs.cx0 - gs.tx0) * k; v.ty = cy - (gs.cy0 - gs.ty0) * k;
      enquadrado = false;
      pedirQuadro();
    }

    /* ---- alça de parede ---- */
    function alcaComecar(gs, e) {
      gs.cx = e.clientX; gs.cy = e.clientY; gs.raf = 0; gs.emitiu = false; gs.andou = false;
      arrasto = { regiaoId: alca.regiaoId, i: alca.i, nf: [alca.nf[0], alca.nf[1]], a0: alca.a, b0: alca.b, mx0: alca.mx, my0: alca.my, delta: 0, ativo: false };
      gs.arr = arrasto;
      if (alca.gH) { alca.gH.style.setProperty('cursor', 'grabbing'); }
    }
    function alcaMover(gs, e) {
      var dx = e.clientX - gs.x0, dy = e.clientY - gs.y0, tol = gs.pont === 'mouse' ? 3 : 6;
      gs.cx = e.clientX; gs.cy = e.clientY;
      if (!gs.andou) {
        if (dx * dx + dy * dy <= tol * tol) { return; }
        gs.andou = true; gs.arr.ativo = true;
        gs.w0 = paraMundo(e.clientX, e.clientY);          // o deslocamento conta a partir daqui: começa em 0, sem pulo
      }
      if (!gs.raf) { gs.raf = requestAnimationFrame(function () { gs.raf = 0; if (gesto === gs) { alcaPasso(gs, false); } }); }
    }
    function alcaDelta(gs) {
      var w = paraMundo(gs.cx, gs.cy);
      return Math.round(((w.x - gs.w0.x) * gs.arr.nf[0] + (w.y - gs.w0.y) * gs.arr.nf[1]) * 100) / 100 || 0;
    }
    function alcaPasso(gs) {
      var d = alcaDelta(gs);
      if (d === gs.arr.delta && gs.emitiu) { return; }
      gs.arr.delta = d;
      arranjarAlca(v.s);
      gs.emitiu = true;
      emitir('arrastar', { regiaoId: gs.arr.regiaoId, i: gs.arr.i, delta: d, fim: false });
      if (rafDes) { desenhar(); }               // o app chamou previa(): desenha já, no mesmo quadro
    }
    function alcaTerminar(gs, cancelado) {
      var d = 0, antes = contDes, dados;
      if (gs.raf) { cancelAnimationFrame(gs.raf); gs.raf = 0; }
      if (gs.andou && !cancelado) { d = alcaDelta(gs); }
      if (arrasto === gs.arr) { arrasto = null; }
      if (gs.andou) {
        dados = { regiaoId: gs.arr.regiaoId, i: gs.arr.i, delta: d, fim: true };
        if (cancelado) { dados.cancelado = true; }
        emitir('arrastar', dados);
        if (previaAndar) { previaAndar = null; antes = contDes; }     // o app não limpou a prévia: limpa aqui
      }
      if (!destruido && contDes === antes) { desenhar(); }            // se o app já chamou definir(), não redesenha de novo
    }

    /* ---- roda do mouse, menu de contexto, toque nativo ---- */
    function aoRodar(e) {
      e.preventDefault();
      var d = e.deltaY, r;
      if (e.deltaMode === 1) { d *= 16; } else if (e.deltaMode === 2) { d *= 400; }
      r = svg.getBoundingClientRect();
      zoomEm(Math.exp(-limitar(d, -600, 600) * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
      pedirQuadro();
    }
    function barrar(e) { e.preventDefault(); }
    function aoRedimensionar() {
      var l0 = larg, a0 = alt;
      medir();
      if (!(larg > 0 && alt > 0) || destruido) { return; }
      if (!jaEnquadrou || enquadrado) { if (andar) { enquadrar(); } return; }
      if (l0 > 0 && a0 > 0 && (l0 !== larg || a0 !== alt)) { v.tx += (larg - l0) / 2; v.ty += (alt - a0) / 2; aplicar(); }
    }
    function aoPerderFoco() {
      /* a janela perdeu o foco no meio de um gesto: zera tudo sem emitir toque */
      var gs = gesto;
      segurarCancelar();
      gesto = null; ponteiros = {};
      svg.style.removeProperty('cursor');
      if (gs && gs.tipo === 'alca') { alcaTerminar(gs, true); }
    }
    function aoFontes() {
      if (destruido) { return; }
      cacheLarg = {};
      if (andarVisivel()) { desenhar(); }
    }

    var OUV = [
      ['pointerdown', aoDescer], ['pointermove', aoMover], ['pointerup', aoSubir], ['pointercancel', aoCancelar],
      ['wheel', aoRodar, { passive: false }], ['contextmenu', barrar], ['dblclick', aoDuplo], ['selectstart', barrar],
      ['touchmove', barrar, { passive: false }], ['gesturestart', barrar], ['gesturechange', barrar], ['dragstart', barrar]
    ];
    OUV.forEach(function (o) { svg.addEventListener(o[0], o[1], o[2] || false); });
    window.addEventListener('blur', aoPerderFoco);
    var obsTam = null;
    if (window.ResizeObserver) { obsTam = new ResizeObserver(aoRedimensionar); obsTam.observe(svg); }
    else { window.addEventListener('resize', aoRedimensionar); }
    if (document.fonts) {
      if (document.fonts.ready && document.fonts.ready.then) { document.fonts.ready.then(aoFontes); }
      if (document.fonts.addEventListener) { document.fonts.addEventListener('loadingdone', aoFontes); }
    }

    /* ================================================================ API */
    var vista = {
      definir: function (est, id) {
        var a = acharAndar(est, id);
        estado = est || null; andarId = id; andar = a; previaAndar = null;
        caixaAtual = a ? calcCaixa(a) : null;
        svg.setAttribute('aria-label', a && a.nome ? 'Planta: ' + a.nome : 'Planta');
        if (!svg.getAttribute('role')) { svg.setAttribute('role', 'img'); }
        if (!jaEnquadrou && a) { medir(); if (larg > 0 && alt > 0) { enquadrar(); } }
        desenhar();
        return vista;
      },
      enquadrar: enquadrar,
      modo: function (m) {
        if (m === undefined) { return modoAtual; }
        if (!MODOS[m] || m === modoAtual) { return vista; }
        modoAtual = m;
        refazerMarcas();
        return vista;
      },
      selecionar: function (regiaoId) {
        regiaoId = regiaoId === undefined ? null : regiaoId;
        if (regiaoId === selReg) { return vista; }
        selReg = regiaoId;
        refazerMarcas();
        return vista;
      },
      selecionarLado: function (regiaoId, i) {
        var novo = (regiaoId === null || regiaoId === undefined || i === null || i === undefined || !isFinite(i)) ? null : { regiaoId: regiaoId, i: +i };
        if ((!novo && !selLado) || (novo && selLado && novo.regiaoId === selLado.regiaoId && novo.i === selLado.i)) { return vista; }
        selLado = novo;
        refazerMarcas();
        return vista;
      },
      previa: function (andarProvisorio) {
        andarProvisorio = andarProvisorio || null;
        if (andarProvisorio === previaAndar && !andarProvisorio) { return vista; }
        previaAndar = andarProvisorio;
        pedirDesenho();                 // no máximo um redesenho por quadro
        return vista;
      },
      on: function (ev, fn) {
        if (typeof fn === 'function') { (ouvintes[ev] = ouvintes[ev] || []).push(fn); }
        return vista;
      },
      off: function (ev, fn) {
        var l = ouvintes[ev] || [], k = l.indexOf(fn);
        if (!fn) { delete ouvintes[ev]; } else if (k >= 0) { l.splice(k, 1); }
        return vista;
      },
      zoom: function (fator) {
        medir();
        if (isFinite(fator) && fator > 0) { zoomEm(+fator, larg / 2, alt / 2); aplicar(); }
        return vista;
      },
      /* extras (fora do contrato, descritos em notas/b.md) */
      margem: function (m) { margem = lerMargem(m); if (enquadrado && jaEnquadrou) { enquadrar(); } return vista; },
      /* leva a planta até a região caber inteira na parte livre da tela (aproxima; só afasta se ela não aparecia toda); desfocar() volta ao
         enquadramento de antes se foi o focar() que saiu dele */
      focar: function (regiaoId) {
        var a = andarVisivel(), r = a ? regiaoPorId(a, regiaoId) : null, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, k, lw, lh, w, h, s, folga = 0.32;
        medir();
        if (!r || !r.pts || !(larg > 0 && alt > 0)) { return vista; }
        for (k = 0; k < r.pts.length; k++) { x0 = Math.min(x0, r.pts[k][0]); x1 = Math.max(x1, r.pts[k][0]); y0 = Math.min(y0, r.pts[k][1]); y1 = Math.max(y1, r.pts[k][1]); }
        x0 -= folga; y0 -= folga; x1 += folga; y1 += folga; w = x1 - x0; h = y1 - y0;
        lw = Math.max(40, larg - margem.esq - margem.dir); lh = Math.max(40, alt - margem.topo - margem.base);
        s = limitar(Math.min(lw / w, lh / h), sMin(), S_MAX);
        if (!(s > v.s * 1.06)) {                       // já está perto o bastante: só garante que a região aparece inteira
          var ex = x0 * v.s + v.tx, ey = -y1 * v.s + v.ty;
          if (ex >= margem.esq - 2 && ex + w * v.s <= margem.esq + lw + 2 && ey >= margem.topo - 2 && ey + h * v.s <= margem.topo + lh + 2) { return vista; }
          s = Math.min(v.s, s);
        }
        if (enquadrado) { focado = true; }
        v.s = s;
        v.tx = margem.esq + (lw - w * s) / 2 - x0 * s;
        v.ty = margem.topo + (lh - h * s) / 2 + y1 * s;
        enquadrado = false;
        aplicar();
        return vista;
      },
      desfocar: function () { if (focado) { focado = false; enquadrar(); } return vista; },
      escala: function () { return v.s; },
      /* põe o ponto (x, y) da planta no meio da tela, opcionalmente com `escala` px por metro */
      centrar: function (x, y, escala) {
        medir();
        if (isFinite(escala) && escala > 0) { v.s = limitar(+escala, sMin(), S_MAX); }
        if (isFinite(x) && isFinite(y)) { v.tx = larg / 2 - x * v.s; v.ty = alt / 2 + y * v.s; }
        enquadrado = false;
        aplicar();
        return vista;
      },
      paraMundo: function (clientX, clientY) { var w = paraMundo(clientX, clientY); return { x: w.x, y: w.y }; },
      paraTela: paraTela,
      destruir: function () {
        if (destruido) { return; }
        destruido = true;
        segurarCancelar();
        if (rafVista) { cancelAnimationFrame(rafVista); }
        if (rafDes) { cancelAnimationFrame(rafDes); }
        if (gesto && gesto.raf) { cancelAnimationFrame(gesto.raf); }
        gesto = null; ponteiros = {}; arrasto = null;
        OUV.forEach(function (o) { svg.removeEventListener(o[0], o[1], o[2] || false); });
        window.removeEventListener('blur', aoPerderFoco);
        window.removeEventListener('resize', aoRedimensionar);
        if (obsTam) { obsTam.disconnect(); }
        if (document.fonts && document.fonts.removeEventListener) { document.fonts.removeEventListener('loadingdone', aoFontes); }
        if (raiz.parentNode) { raiz.parentNode.removeChild(raiz); }
        for (var k in ESTILO_SVG) { if (estiloAntes[k]) { svg.style.setProperty(k, estiloAntes[k]); } else { svg.style.removeProperty(k); } }
        svg.style.removeProperty('cursor');
        if (viewBoxAntes !== null) { svg.setAttribute('viewBox', viewBoxAntes); }
        ouvintes = {};
      }
    };
    return vista;
  }

  Planta.desenho = { criar: criar };
})(window.Planta);
