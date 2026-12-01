/* Planta.modelo — lógica pura do editor de planta (sem DOM). Dono: agente A.
 * Script comum de navegador que também carrega em Node (module.exports = Planta.modelo).
 * Coordenadas em metros, x para o leste, y para o norte. Toda coordenada mora num array `pts`.
 *
 * As duas operações de geometria (esticar e moverParede) têm dois modos:
 *   'empurrar'   corta a planta numa linha e desloca tudo que está do lado de lá; só estica o que o corte atravessa;
 *   'so-parede'  anda só uma linha de parede (as duas faces), ao longo do lado e das paredes coladas nele.
 * Nos dois: cômodos e áreas são mexidos ponto a ponto; aberturas, móveis e escadas nunca mudam de tamanho (andam
 * inteiros, acompanham a parede em que estão encostados e são empurrados pela parede que avança sobre eles);
 * tudo é validado depois e, se não passar, cada ponto volta exatamente ao valor de antes.
 * Decisões onde o contrato era omisso: ver notas/a.md. Testes: node tests/modelo.test.js
 *
 * Parede livre (medida útil para encostar móvel): livres(estado, andarId, regiaoId, i) devolve, para o lado i,
 *   { total, livre, maior, trechos: [{ de, ate, tam }], vaos: [{ id, tipo, nome, de, ate, tam }], folhas: [{ id, nome, de, ate, tam }],
 *     escadas: [{ id, de, ate, tam }] }
 * com distâncias em metros ao longo do lado, a partir de pts[i]. Sai tudo do DESENHO (medida anotada não entra na conta).
 *   vaos    aberturas que estão nesta parede; tipo 'porta' | 'correr' | 'vao' (passagem sem folha) | 'janela';
 *   folhas  portas de OUTRA parede cuja folha, aberta, fica encostada neste lado (dobradiça junto do canto);
 *   escadas trechos em que uma escada do andar encosta neste lado por dentro do cômodo (caixas do croqui a até 8 cm);
 *   trechos o que sobra depois de tirar portas, portas de correr, vãos, folhas e escada (janela não tira: móvel baixo
 *           cabe debaixo); trecho com menos de 5 cm não conta; livre = soma dos trechos; maior = o maior deles.
 * Móveis fixos encostados na parede não entram na conta. Testes: node tests/livres.test.js */
(function (window) {
  'use strict';
  window.Planta = window.Planta || {};
  var Planta = window.Planta;

  var T_PADRAO = 0.15;      // espessura de parede quando o estado não traz T
  var TOL = 0.0205;         // 0,02 m do contrato + meio milímetro de folga para erro de ponto flutuante
  var RETO = 0.0005;        // diferença máxima para um lado contar como horizontal/vertical
  var MIN_LADO = 0.05;      // nenhum lado de região pode ficar menor que isto (5 cm: cabe um dente de pilar)
  var MIN_COLUNA = 0.05;    // menor largura e menor saliência de uma coluna
  var MAX_COMP = 60;        // medida maior que isto é erro de digitação
  var MIN_CAIXA = 0.10;     // boxe e deck não são esmagados abaixo disto
  var ENCOSTO = 0.06;       // móvel ou escada desenhado a até 6 cm de uma parede conta como encostado nela
  var ESTICA = { boxe: true, deck: true };   // móveis que esticam com a planta; os outros andam inteiros
  var FOLGA_MEDIDA = 0.02;  // medida confirmada continua valendo se o desenho ficar a até 2 cm dela (trena nunca fecha exato)

  function r3(v) { var r = Math.round(v * 1000) / 1000; return r === 0 ? 0 : r; }
  function clonar(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function ehPonto(p) { return Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && isFinite(p[0]) && isFinite(p[1]); }
  function ehPts(v) { return Array.isArray(v) && v.every(ehPonto); }

  // ---------------------------------------------------------------- percurso

  function visitar(obj, dono, grupo, fn) {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) { for (var k = 0; k < obj.length; k++) visitar(obj[k], dono, grupo, fn); return; }
    if (ehPts(obj.pts)) fn(obj.pts, obj, dono, grupo);
    for (var c in obj) if (c !== 'pts' && obj[c] && typeof obj[c] === 'object') visitar(obj[c], dono, grupo, fn);
  }
  // fn(pts, parte, dono, grupo): parte = objeto que guarda o array pts; dono = item do andar (cômodo, abertura, escada...)
  function cadaPts(andar, fn) {
    if (!andar) return;
    for (var g in andar) {
      var lista = andar[g];
      if (!Array.isArray(lista)) continue;
      for (var k = 0; k < lista.length; k++) visitar(lista[k], lista[k], g, fn);
    }
  }
  // fn(ponto, dono, info): dono = objeto que guarda aquele `pts` (o cômodo, o rótulo dele, a caixa da escada...);
  // info = { grupo: 'comodos'|'aberturas'|..., item: o item do andar a que o ponto pertence, pts, k }
  function cadaPonto(andar, fn) {
    cadaPts(andar, function (pts, parte, dono, grupo) {
      for (var k = 0; k < pts.length; k++) fn(pts[k], parte, { grupo: grupo, item: dono, pts: pts, k: k });
    });
  }
  function arredondarAndares(andares) {
    (andares || []).forEach(function (a) { cadaPonto(a, function (p) { p[0] = r3(p[0]); p[1] = r3(p[1]); }); });
    return andares;
  }

  // ---------------------------------------------------------------- estado

  function novoEstado(base) {
    base = base || {};
    return {
      versaoBase: base.versao,
      T: typeof base.T === 'number' ? base.T : T_PADRAO,
      ancora: ehPonto(base.ancora) ? [r3(base.ancora[0]), r3(base.ancora[1])] : [0, 0],
      andares: arredondarAndares(clonar(base.andares || [])),
      medidas: {},
      obs: {},
      deco: null          // decoração do passeio 3D (cores de parede, móveis): quem define o formato é o Planta.tresd
    };
  }
  // A decoração é guardada como veio (JSON puro), com um limite de tamanho para caber no documento das anotações.
  var MAX_DECO = 150000;
  function lerDeco(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    try { var t = JSON.stringify(d); return t && t.length <= MAX_DECO ? JSON.parse(t) : null; } catch (e) { return null; }
  }
  function tDe(estado) { return estado && typeof estado.T === 'number' ? estado.T : (Planta.BASE && typeof Planta.BASE.T === 'number' ? Planta.BASE.T : T_PADRAO); }
  function ancoraDe(estado) {
    if (estado && ehPonto(estado.ancora)) return estado.ancora;
    if (Planta.BASE && ehPonto(Planta.BASE.ancora)) return Planta.BASE.ancora;
    return [0, 0];
  }
  function andar(estado, andarId) {
    var l = (estado && estado.andares) || [];
    for (var k = 0; k < l.length; k++) if (l[k] && l[k].id === andarId) return l[k];
    return null;
  }
  function regioes(a) { return a ? (a.comodos || []).concat(a.areas || []) : []; }
  function regiao(a, regiaoId) {
    var l = regioes(a);
    for (var k = 0; k < l.length; k++) if (l[k] && l[k].id === regiaoId) return l[k];
    return null;
  }
  function chave(andarId, regiaoId, i) { return andarId + ':' + regiaoId + ':' + i; }
  function lerChave(ch) {
    var p = String(ch).split(':');
    if (p.length < 3) return null;
    var i = Number(p[p.length - 1]);
    if (!(i >= 0) || i !== Math.floor(i)) return null;
    return { andarId: p[0], regiaoId: p.slice(1, -1).join(':'), i: i };
  }

  // ---------------------------------------------------------------- geometria

  function areaAssinada(pts) {       // > 0 = anti-horário (com o y para cima)
    var s = 0, n = pts.length;
    for (var i = 0; i < n; i++) { var a = pts[i], b = pts[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
    return s / 2;
  }
  function eixoDe(a, b) {
    if (Math.abs(a[1] - b[1]) < RETO) return 'x';
    if (Math.abs(a[0] - b[0]) < RETO) return 'y';
    return null;
  }
  function lados(reg) {
    var pts = (reg && reg.pts) || [], n = pts.length, l = [];
    if (n < 2) return l;
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n], e = eixoDe(a, b);
      l.push({
        i: i, a: [a[0], a[1]], b: [b[0], b[1]],
        comp: r3(Math.hypot(b[0] - a[0], b[1] - a[1])),
        eixo: e,
        fixo: e === 'x' ? r3(a[1]) : e === 'y' ? r3(a[0]) : null
      });
    }
    return l;
  }
  function area(reg) { return Math.round(Math.abs(areaAssinada((reg && reg.pts) || [])) * 10000) / 10000; }
  function distSeg(x, y, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], d2 = dx * dx + dy * dy;
    var t = d2 > 0 ? ((x - a[0]) * dx + (y - a[1]) * dy) / d2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
  }
  function distBorda(pts, x, y) {
    var m = Infinity, n = pts.length;
    for (var i = 0; i < n; i++) { var d = distSeg(x, y, pts[i], pts[(i + 1) % n]); if (d < m) m = d; }
    return m;
  }
  function dentro(pts, x, y) {       // ponto em polígono (regra par-ímpar); a borda conta como dentro
    var n = pts.length, c = false;
    if (n < 3) return false;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var a = pts[i], b = pts[j];
      if (distSeg(x, y, a, b) < 1e-9) return true;
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function dentroEstrito(pts, x, y) { return dentro(pts, x, y) && distBorda(pts, x, y) > 1e-6; }
  function contem(reg, x, y) { return !!(reg && reg.pts) && dentro(reg.pts, x, y); }
  function centroide(pts) {
    var n = pts.length, A = areaAssinada(pts), cx = 0, cy = 0, i;
    if (Math.abs(A) < 1e-9) { for (i = 0; i < n; i++) { cx += pts[i][0] / n; cy += pts[i][1] / n; } return [cx, cy]; }
    for (i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n], f = a[0] * b[1] - b[0] * a[1];
      cx += (a[0] + b[0]) * f; cy += (a[1] + b[1]) * f;
    }
    return [cx / (6 * A), cy / (6 * A)];
  }
  // Ponto bom para o nome: o rótulo do cômodo se estiver dentro; senão o ponto interno mais folgado
  // (longe das paredes), com leve preferência pelo centro de massa. Sempre cai DENTRO, mesmo em L.
  function centro(reg) {
    var P = (reg && reg.pts) || [];
    if (!P.length) return [0, 0];
    var r = reg.rotulo && reg.rotulo.pts && reg.rotulo.pts[0];
    if (ehPonto(r) && dentro(P, r[0], r[1]) && distBorda(P, r[0], r[1]) > 0.02) return [r[0], r[1]];
    var c = centroide(P);
    if (P.length < 3) return [r3(c[0]), r3(c[1])];
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, i, j;
    for (i = 0; i < P.length; i++) { x0 = Math.min(x0, P[i][0]); x1 = Math.max(x1, P[i][0]); y0 = Math.min(y0, P[i][1]); y1 = Math.max(y1, P[i][1]); }
    function nota(x, y) { return dentro(P, x, y) ? distBorda(P, x, y) - 0.15 * Math.hypot(x - c[0], y - c[1]) : -Infinity; }
    var melhor = [c[0], c[1]], mn = nota(c[0], c[1]);
    function tentar(x, y) { var v = nota(x, y); if (v > mn + 1e-12) { mn = v; melhor = [x, y]; } }
    var N = 24, dx = (x1 - x0) / N, dy = (y1 - y0) / N;
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) tentar(x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy);
    for (var k = 0; k < 5; k++) {
      dx /= 2; dy /= 2;
      var bx = melhor[0], by = melhor[1];
      for (i = -2; i <= 2; i++) for (j = -2; j <= 2; j++) tentar(bx + i * dx, by + j * dy);
    }
    if (mn === -Infinity) {          // polígono degenerado: meio do primeiro lado
      return [r3((P[0][0] + P[1][0]) / 2), r3((P[0][1] + P[1][1]) / 2)];
    }
    return [r3(melhor[0]), r3(melhor[1])];
  }
  function caixa(a) {
    var c = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    cadaPonto(a, function (p) {
      if (p[0] < c.x0) c.x0 = p[0]; if (p[0] > c.x1) c.x1 = p[0];
      if (p[1] < c.y0) c.y0 = p[1]; if (p[1] > c.y1) c.y1 = p[1];
    });
    if (c.x0 === Infinity) return { x0: 0, y0: 0, x1: 0, y1: 0 };
    return c;
  }
  function normalFora(reg, i) {
    var pts = (reg && reg.pts) || [], n = pts.length;
    if (n < 2 || !(i >= 0 && i < n)) return [0, 0];
    var a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-9) return [0, 0];
    var sinal = areaAssinada(pts) >= 0 ? 1 : -1;       // anti-horário: fora fica à direita de quem anda de a para b
    var e = eixoDe(a, b);
    if (e === 'x') return [0, (dx > 0 ? -1 : 1) * sinal];
    if (e === 'y') return [(dy > 0 ? 1 : -1) * sinal, 0];
    var nx = sinal * dy / len, ny = -sinal * dx / len;
    return [nx === 0 ? 0 : nx, ny === 0 ? 0 : ny];
  }

  function orient(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
  function cruzam(a, b, c, d) {      // cruzamento próprio (encostar não conta)
    var E = 1e-9, d1 = orient(c, d, a), d2 = orient(c, d, b), d3 = orient(a, b, c), d4 = orient(a, b, d);
    return ((d1 > E && d2 < -E) || (d1 < -E && d2 > E)) && ((d3 > E && d4 < -E) || (d3 < -E && d4 > E));
  }
  function ehSimples(pts) {
    var n = pts.length;
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (cruzam(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return false;
    }
    return true;
  }
  function sobrepoe(A, B) {          // os interiores se cruzam? (encostar pela borda não conta)
    var na = A.length, nb = B.length, i, j;
    if (na < 3 || nb < 3) return false;
    var ax0 = Infinity, ay0 = Infinity, ax1 = -Infinity, ay1 = -Infinity, bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (i = 0; i < na; i++) { ax0 = Math.min(ax0, A[i][0]); ax1 = Math.max(ax1, A[i][0]); ay0 = Math.min(ay0, A[i][1]); ay1 = Math.max(ay1, A[i][1]); }
    for (j = 0; j < nb; j++) { bx0 = Math.min(bx0, B[j][0]); bx1 = Math.max(bx1, B[j][0]); by0 = Math.min(by0, B[j][1]); by1 = Math.max(by1, B[j][1]); }
    if (ax1 <= bx0 + 1e-9 || bx1 <= ax0 + 1e-9 || ay1 <= by0 + 1e-9 || by1 <= ay0 + 1e-9) return false;
    for (i = 0; i < na; i++) for (j = 0; j < nb; j++) if (cruzam(A[i], A[(i + 1) % na], B[j], B[(j + 1) % nb])) return true;
    function algumDentro(P, Q) {
      var n = P.length;
      for (var k = 0; k < n; k++) {
        var a = P[k], b = P[(k + 1) % n];
        if (dentroEstrito(Q, a[0], a[1]) || dentroEstrito(Q, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) return true;
      }
      var c = centroide(P);
      return dentroEstrito(P, c[0], c[1]) && dentroEstrito(Q, c[0], c[1]);
    }
    return algumDentro(A, B) || algumDentro(B, A);
  }

  // ---------------------------------------------------------------- transação (reversão total)

  function Transacao() {
    var log = [], vistos = new Map();
    return {
      mover: function (pt, p, D) {           // cada ponto anda no máximo uma vez por operação
        if (vistos.has(pt)) return;
        vistos.set(pt, [pt[0], pt[1]]);
        log.push([pt, pt[0], pt[1]]);
        pt[p] = r3(pt[p] + D);
      },
      definir: function (pt, x, y) {
        if (!vistos.has(pt)) vistos.set(pt, [pt[0], pt[1]]);
        log.push([pt, pt[0], pt[1]]);
        pt[0] = r3(x); pt[1] = r3(y);
      },
      moveu: function (pt) { return vistos.has(pt); },
      antigo: function (pt) { return vistos.get(pt) || [pt[0], pt[1]]; },
      desfazer: function () {
        for (var k = log.length - 1; k >= 0; k--) { log[k][0][0] = log[k][1]; log[k][0][1] = log[k][2]; }
        log.length = 0; vistos.clear();
      }
    };
  }

  // Corpos rígidos: aberturas, móveis que não esticam e escadas. Nunca mudam de tamanho: andam inteiros ou ficam.
  function ehRigido(grupo, dono) { return grupo === 'aberturas' || grupo === 'escadas' || (grupo === 'moveis' && !ESTICA[dono && dono.tipo]); }
  // Map item -> { tipo, todos: pontos que andam juntos, ref: pontos que dizem onde o corpo está (na escada, só as caixas) }
  function corposRigidos(a) {
    var mapa = new Map();
    cadaPts(a, function (pts, parte, dono, grupo) {
      if (!ehRigido(grupo, dono)) return;
      var c = mapa.get(dono);
      if (!c) mapa.set(dono, c = { tipo: grupo === 'aberturas' ? 'abertura' : grupo === 'escadas' ? 'escada' : 'movel', todos: [], ref: [] });
      var conta = c.tipo !== 'escada' || (Array.isArray(dono.caixas) && dono.caixas.indexOf(parte) >= 0);
      for (var k = 0; k < pts.length; k++) { c.todos.push(pts[k]); if (conta) c.ref.push(pts[k]); }
    });
    mapa.forEach(function (c) { if (!c.ref.length) c.ref = c.todos; });
    return mapa;
  }
  // A escada é a mesma nos andares: a decisão de andar ou ficar sai da posição dela em todos os andares juntos.
  function refEscadas(andares, p, c, s) {
    var perto = Infinity, longe = -Infinity;
    andares.forEach(function (a) {
      corposRigidos(a).forEach(function (cp) {
        if (cp.tipo !== 'escada') return;
        cp.ref.forEach(function (pt) { var u = s * (pt[p] - c); if (u < perto) perto = u; if (u > longe) longe = u; });
      });
    });
    return perto === Infinity ? null : { perto: perto, longe: longe };
  }
  function ehPoligono(grupo, parte, dono) { return (grupo === 'comodos' || grupo === 'areas') && parte === dono; }

  // Caixas de dois cantos que esticam (boxe, deck) e só tiveram um canto movido não podem virar do avesso
  // nem ser esmagadas: nesse caso a caixa inteira acompanha.
  function protegerCaixas(a, p, D, tx) {
    cadaPts(a, function (pts, parte, dono, grupo) {
      if (pts.length !== 2 || grupo !== 'moveis' || ehRigido(grupo, dono)) return;
      var A = pts[0], B = pts[1], mA = tx.moveu(A), mB = tx.moveu(B);
      if (mA === mB) return;
      var antes = tx.antigo(B)[p] - tx.antigo(A)[p], depois = B[p] - A[p];
      if (Math.abs(antes) < MIN_CAIXA) return;
      if (antes * depois <= 0 || Math.abs(depois) < MIN_CAIXA) tx.mover(mA ? B : A, p, D);
    });
  }

  // Corpos rígidos diante das paredes que andaram. `faces` = faces de região que andaram D no eixo p, com as
  // coordenadas de ANTES: { f, fora (+1/-1: para onde fica o lado de fora do cômodo), lo, hi }.
  // - móvel ou escada dentro do cômodo e encostado na face (até ENCOSTO): acompanha a parede;
  // - abertura numa parede perpendicular com a ponta encostada nessa face (porta ou janela de canto, até ENCOSTO):
  //   acompanha também, para continuar no canto (e voltar com a parede se ela voltar);
  // - qualquer outro corpo que ficaria atravessado pela parede que avança: é empurrado só o necessário.
  function acompanharRigidos(corpos, p, D, faces, tx, T) {
    if (!faces.length) return;
    var q = 1 - p;
    corpos.forEach(function (c) {
      var k, p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
      for (k = 0; k < c.todos.length; k++) if (tx.moveu(c.todos[k])) return;        // já andou nesta operação
      for (k = 0; k < c.ref.length; k++) {
        p0 = Math.min(p0, c.ref[k][p]); p1 = Math.max(p1, c.ref[k][p]); q0 = Math.min(q0, c.ref[k][q]); q1 = Math.max(q1, c.ref[k][q]);
      }
      var folga = c.tipo === 'abertura' ? T + TOL : 0;                  // a abertura mora na parede ao lado do cômodo
      var segue = false, empurra = 0;
      faces.forEach(function (m) {
        if (Math.min(q1, m.hi + folga) - Math.max(q0, m.lo - folga) < Math.min(0.01, q1 - q0)) return;     // não está diante dessa face
        var w1 = m.fora > 0 ? p1 - m.f : m.f - p0;                     // ponto mais perto da face (<= 0: do lado de dentro do cômodo)
        if (w1 > TOL) return;                                          // está do outro lado da face
        var avanco = m.fora * D;                                       // < 0: a parede avança para dentro do cômodo
        if (w1 >= -ENCOSTO - 1e-6) segue = true;                      // folga de ponto flutuante: quem está a exatos 6 cm vai e volta igual
        else if (avanco < 0 && w1 > avanco && Math.abs(avanco - w1) > Math.abs(empurra)) empurra = m.fora * (avanco - w1);
      });
      var d = segue ? D : empurra;
      if (d) for (k = 0; k < c.todos.length; k++) tx.mover(c.todos[k], p, d);
    });
  }
  // faces de região paralelas à linha (constantes no eixo p) cujos dois cantos andaram nesta operação
  function facesMovidas(a, p, tx) {
    var faces = [], q = 1 - p;
    regioes(a).forEach(function (reg) {
      var P = reg.pts || [], m = P.length;
      for (var i = 0; i < m; i++) {
        var A = P[i], B = P[(i + 1) % m];
        if (!tx.moveu(A) || !tx.moveu(B)) continue;
        var a0 = tx.antigo(A), b0 = tx.antigo(B);
        if (Math.abs(a0[p] - b0[p]) >= RETO || Math.abs(a0[q] - b0[q]) < RETO) continue;
        var fora = normalFora(reg, i)[p];
        if (fora) faces.push({ f: a0[p], fora: fora, lo: Math.min(a0[q], b0[q]), hi: Math.max(a0[q], b0[q]) });
      }
    });
    return faces;
  }

  // O corte não rasga parede: se a linha cair dentro da espessura de uma parede deste andar (entre duas faces de região
  // que se olham, a até T uma da outra), ela recua para a face de cá e a parede anda inteira. Acontece quando as paredes
  // dos dois andares não estão exatamente uma em cima da outra.
  function corteSemRasgar(a, p, c, s, T) {
    var q = 1 - p, faces = [];
    regioes(a).forEach(function (reg) {
      var P = reg.pts || [], m = P.length;
      for (var i = 0; i < m; i++) {
        var A = P[i], B = P[(i + 1) % m];
        if (Math.abs(A[p] - B[p]) >= RETO || Math.abs(A[q] - B[q]) < RETO) continue;
        faces.push({ u: s * (A[p] - c), fora: s * normalFora(reg, i)[p], lo: Math.min(A[q], B[q]), hi: Math.max(A[q], B[q]) });
      }
    });
    var lim = 0;
    for (var volta = 0; volta < 4; volta++) {
      var novo = lim;
      faces.forEach(function (F) {
        if (F.fora >= 0 || F.u < lim - TOL) return;                    // face de lá: olha para trás e anda
        faces.forEach(function (N) {
          if (N.fora <= 0 || N.u >= lim - TOL) return;                 // face de cá: olha para a frente e ficaria parada
          if (F.u - N.u > T + TOL || Math.min(F.hi, N.hi) - Math.max(F.lo, N.lo) <= TOL) return;
          if (N.u < novo) novo = N.u;
        });
      });
      if (novo === lim) break;
      lim = novo;
    }
    return lim ? r3(c + s * lim) : c;
  }

  // 'empurrar': corta o andar na linha coord[p] = c e desloca D tudo que está do lado s (>= c - tol se s = +1; <= c + tol se s = -1).
  // Aberturas, móveis e escadas não mudam de tamanho: andam inteiros ou ficam inteiros.
  function aplicarCorte(a, p, c, s, D, tx, T, refEsc) {
    c = corteSemRasgar(a, p, c, s, T);
    var corpos = corposRigidos(a);
    cadaPts(a, function (pts, parte, dono, grupo) {
      if (ehRigido(grupo, dono)) return;
      for (var k = 0; k < pts.length; k++) if (s * (pts[k][p] - c) >= -TOL) tx.mover(pts[k], p, D);
    });
    corpos.forEach(function (cp) {
      var perto = Infinity, longe = -Infinity, k;
      if (cp.tipo === 'escada' && refEsc) { perto = refEsc.perto; longe = refEsc.longe; }
      else for (k = 0; k < cp.ref.length; k++) { var u = s * (cp.ref[k][p] - c); if (u < perto) perto = u; if (u > longe) longe = u; }
      var vai = perto >= -TOL ? true                 // inteiro do lado de lá
        : longe < -TOL ? false                       // inteiro do lado de cá
        : (perto + longe) / 2 >= 0;                  // atravessado pelo corte: decide pelo meio
      if (vai) for (k = 0; k < cp.todos.length; k++) tx.mover(cp.todos[k], p, D);
    });
    acompanharRigidos(corpos, p, D, facesMovidas(a, p, tx), tx, T);
    protegerCaixas(a, p, D, tx);
  }

  // 'so-parede': move a linha de parede coord[p] = f (face do cômodo) e a outra face (até T para fora, sentido nrm),
  // ao longo da extensão do lado e das paredes coladas nele. `sem` = {reg, i} no andar do lado escolhido;
  // null nos outros andares: aí entram as paredes que ficam, em mais da metade do comprimento, em cima do trecho
  // [lo, hi] que andou no andar do lado escolhido. Devolve { lo, hi } do trecho movido, ou null se nada andou.
  function moverLinha(a, sem, p, f, nrm, lo, hi, D, T, tx, ancora) {
    var q = 1 - p, cands = [], k;
    regioes(a).forEach(function (reg) {
      var P = reg.pts || [], m = P.length;
      for (var i = 0; i < m; i++) {
        var A = P[i], B = P[(i + 1) % m];
        if (Math.abs(A[p] - B[p]) >= RETO || Math.abs(A[q] - B[q]) < RETO) continue;      // só lados paralelos à linha
        if (sem) {                                     // mesmo andar: a face do cômodo e a outra face, até T para fora
          var u = nrm * (A[p] - f);
          if (u < -TOL || u > T + TOL) continue;
        } else {                                       // outro andar: é a mesma parede se as espessuras se sobrepõem em MAIS da metade de T
          var fora = normalFora(reg, i)[p] || nrm;       // (metade exata não conta: com T = 10 cm e passos de 5 cm ela acontece a toda hora,
          var comum = Math.min(Math.max(A[p], A[p] + fora * T), Math.max(f, f + nrm * T)) - Math.max(Math.min(A[p], A[p] + fora * T), Math.min(f, f + nrm * T));
          if (comum <= T / 2 + 1e-9) continue;           //  e na dúvida o outro andar fica como está)
        }
        cands.push({ reg: reg, i: i, a: A, b: B, lo: Math.min(A[q], B[q]), hi: Math.max(A[q], B[q]), vai: false });
      }
    });
    function colado(x, y) {
      if (x.reg === y.reg) { var m = x.reg.pts.length; if ((x.i + 1) % m === y.i || (y.i + 1) % m === x.i) return true; }
      return Math.min(x.hi, y.hi) - Math.max(x.lo, y.lo) > TOL;
    }
    function maioria(c) {
      var sobra = Math.min(c.hi, hi) - Math.max(c.lo, lo);
      return sobra > TOL && sobra > 0.5 * (c.hi - c.lo) + 1e-9;
    }
    var fila = [];
    cands.forEach(function (c) { if (sem ? (c.reg === sem.reg && c.i === sem.i) : maioria(c)) { c.vai = true; fila.push(c); } });
    while (fila.length) {
      var x = fila.pop();
      for (k = 0; k < cands.length; k++) if (!cands[k].vai && colado(x, cands[k])) { cands[k].vai = true; fila.push(cands[k]); }
    }
    var grupo = cands.filter(function (c) { return c.vai; });
    if (!grupo.length) return null;
    var LO = Infinity, HI = -Infinity, origens = [], faces = [];
    grupo.forEach(function (g) {
      LO = Math.min(LO, g.lo); HI = Math.max(HI, g.hi); origens.push([g.a[0], g.a[1]], [g.b[0], g.b[1]]);
      faces.push({ f: g.a[p], fora: normalFora(g.reg, g.i)[p] || nrm, lo: g.lo, hi: g.hi });
    });

    // está na parede que anda? = dentro da espessura (até T para fora) de alguma face movida, ao longo da extensão dela
    function naFaixa(v0, v1, q0, q1) {
      for (var j = 0; j < faces.length; j++) {
        var m = faces[j], w0 = m.fora > 0 ? v0 - m.f : m.f - v1, w1 = m.fora > 0 ? v1 - m.f : m.f - v0;
        if (w1 >= -TOL && w0 <= T + TOL && q1 >= m.lo - TOL && q0 <= m.hi + TOL) return true;
      }
      return false;
    }
    var soltos = [], corpos = corposRigidos(a);
    cadaPts(a, function (pts, parte, dono, nomeGrupo) {
      if (ehPoligono(nomeGrupo, parte, dono) || ehRigido(nomeGrupo, dono)) return;
      for (var j = 0; j < pts.length; j++) if (naFaixa(pts[j][p], pts[j][p], pts[j][q], pts[j][q])) soltos.push(pts[j]);
    });
    corpos.forEach(function (cp) {                    // aberturas: andam inteiras se o meio delas está nessa parede
      if (cp.tipo !== 'abertura') return;
      var l = cp.todos, vm = 0, qm = 0;
      l.forEach(function (pt) { vm += pt[p] / l.length; qm += pt[q] / l.length; });
      if (naFaixa(vm, vm, qm, qm)) l.forEach(function (pt) { soltos.push(pt); });
    });
    if (ancora) origens.forEach(function (o) { if (Math.hypot(o[0] - ancora[0], o[1] - ancora[1]) <= TOL) soltos.push(ancora); });
    grupo.forEach(function (g) { tx.mover(g.a, p, D); tx.mover(g.b, p, D); });
    soltos.forEach(function (pt) { tx.mover(pt, p, D); });
    acompanharRigidos(corpos, p, D, faces, tx, T);
    protegerCaixas(a, p, D, tx);
    return { lo: LO, hi: HI };
  }

  // 'so-parede' quando a ponta móvel encosta num lado inclinado (não há linha de parede para andar):
  // move só o canto, mais os cantos da outra face da parede (a menos de T + tol) que não entortam nenhum lado reto.
  function moverCanto(a, pm, q, D, T, tx, ancora) {
    var x0 = pm[0], y0 = pm[1], R = T + TOL, lista = [pm];
    regioes(a).forEach(function (g) {
      var P = g.pts || [], m = P.length;
      for (var k = 0; k < m; k++) {
        var v = P[k];
        if (v === pm || Math.hypot(v[0] - x0, v[1] - y0) > R) continue;
        var ant = P[(k - 1 + m) % m], prox = P[(k + 1) % m];
        if (Math.abs(ant[q] - v[q]) < RETO || Math.abs(prox[q] - v[q]) < RETO) continue;   // entortaria um lado reto
        lista.push(v);
      }
    });
    var origens = lista.map(function (v) { return [v[0], v[1]]; }), soltos = [];
    function colado(pt) { for (var k = 0; k < origens.length; k++) if (Math.hypot(pt[0] - origens[k][0], pt[1] - origens[k][1]) <= TOL) return true; return false; }
    cadaPts(a, function (pts, parte, dono, grupo) {
      if (ehPoligono(grupo, parte, dono) || ehRigido(grupo, dono)) return;
      for (var j = 0; j < pts.length; j++) if (colado(pts[j])) soltos.push(pts[j]);
    });
    if (ancora && colado(ancora)) soltos.push(ancora);
    lista.forEach(function (v) { tx.mover(v, q, D); });
    soltos.forEach(function (v) { tx.mover(v, q, D); });
  }

  // Aberturas em parede inclinada: guardam a posição relativa à parede e são reencaixadas se ela mudar.
  function ancorarInclinadas(a, T) {
    var lista = [];
    ((a && a.aberturas) || []).forEach(function (ab) {
      var P = ab && ab.pts;
      if (!ehPts(P) || P.length !== 2) return;
      var dx = P[1][0] - P[0][0], dy = P[1][1] - P[0][1], len = Math.hypot(dx, dy);
      if (len < 1e-6 || Math.abs(dx) < RETO || Math.abs(dy) < RETO) return;
      var ux = dx / len, uy = dy / len, mx = (P[0][0] + P[1][0]) / 2, my = (P[0][1] + P[1][1]) / 2, melhor = null;
      [a.comodos || [], a.areas || []].forEach(function (regs) {
       if (melhor) return;                              // a parede é de um cômodo, se houver; só na falta vale a borda de uma área
       regs.forEach(function (reg) {
        var R = reg.pts || [], m = R.length;
        for (var i = 0; i < m; i++) {
          var A = R[i], B = R[(i + 1) % m];
          if (eixoDe(A, B)) continue;
          var ex = B[0] - A[0], ey = B[1] - A[1], L = Math.hypot(ex, ey);
          if (L < 1e-6) continue;
          var vx = ex / L, vy = ey / L;
          if (Math.abs(ux * vy - uy * vx) > 0.05) continue;                   // não é paralela
          var t = ((mx - A[0]) * vx + (my - A[1]) * vy) / L;
          if (t < -0.02 || t > 1.02) continue;
          var off = -(mx - A[0]) * vy + (my - A[1]) * vx;                     // distância com sinal, à esquerda de A→B
          if (Math.abs(off) > T + TOL) continue;
          if (!melhor || Math.abs(off) < Math.abs(melhor.off) - 1e-6) {
            melhor = { ab: ab, reg: reg, i: i, t: t, off: off, len: len, sentido: ux * vx + uy * vy >= 0 ? 1 : -1,
              a0: [A[0], A[1]], b0: [B[0], B[1]], p0: [P[0][0], P[0][1]], p1: [P[1][0], P[1][1]] };
          }
        }
       });
      });
      if (melhor) lista.push(melhor);
    });
    return lista;
  }
  function reencaixar(lista, tx) {
    lista.forEach(function (h) {
      var R = h.reg.pts, A = R[h.i], B = R[(h.i + 1) % R.length], P = h.ab.pts;
      if (A[0] === h.a0[0] && A[1] === h.a0[1] && B[0] === h.b0[0] && B[1] === h.b0[1]) {    // parede igual: abertura igual
        if (P[0][0] !== h.p0[0] || P[0][1] !== h.p0[1]) tx.definir(P[0], h.p0[0], h.p0[1]);
        if (P[1][0] !== h.p1[0] || P[1][1] !== h.p1[1]) tx.definir(P[1], h.p1[0], h.p1[1]);
        return;
      }
      var ex = B[0] - A[0], ey = B[1] - A[1], L = Math.hypot(ex, ey);
      if (L < 1e-6) return;
      var vx = ex / L, vy = ey / L;
      var mx = A[0] + h.t * ex - h.off * vy, my = A[1] + h.t * ey + h.off * vx, m = h.sentido * h.len / 2;
      tx.definir(P[0], mx - m * vx, my - m * vy);
      tx.definir(P[1], mx + m * vx, my + m * vy);
    });
  }

  // Retrato das regiões antes da operação, para validar depois.
  function retrato(a) {
    var regs = regioes(a).map(function (reg) {
      var P = (reg.pts || []).map(function (p) { return [p[0], p[1]]; });
      return { reg: reg, pts: P, area: areaAssinada(P), simples: ehSimples(P) };
    });
    // sobreposição só se confere entre cômodos: área externa é o que sobra em volta (um cômodo pode avançar sobre ela)
    var sobre = {}, nc = ((a && a.comodos) || []).length;
    for (var i = 0; i < nc; i++) for (var j = i + 1; j < nc; j++) if (sobrepoe(regs[i].pts, regs[j].pts)) sobre[i + ':' + j] = true;
    return { regs: regs, sobre: sobre, nc: nc };
  }
  // Devolve null se está tudo certo, ou [código, detalhe].
  function validar(retratos) {
    var curto = false, r, i, j, k;
    for (r = 0; r < retratos.length; r++) {
      var regs = retratos[r].regs;
      for (i = 0; i < regs.length; i++) {
        var N = regs[i].reg.pts || [], O = regs[i].pts, n = O.length;
        if (N.length !== n) return ['invalido', 'pontos'];
        regs[i].mudou = false;
        for (k = 0; k < n; k++) if (N[k][0] !== O[k][0] || N[k][1] !== O[k][1]) { regs[i].mudou = true; break; }
        if (!regs[i].mudou) continue;
        for (k = 0; k < n; k++) {
          var ox = O[(k + 1) % n][0] - O[k][0], oy = O[(k + 1) % n][1] - O[k][1];
          var nx = N[(k + 1) % n][0] - N[k][0], ny = N[(k + 1) % n][1] - N[k][1];
          var lo = Math.hypot(ox, oy), ln = Math.hypot(nx, ny);
          if (ln > 1e-9 && ox * nx + oy * ny < -1e-9) return ['invalido', 'virou'];      // o lado virou ao contrário
          if (ln < MIN_LADO - 1e-9 && ln < lo - 1e-9) curto = true;
        }
      }
    }
    if (curto) return ['muito-curto', 'curto'];
    for (r = 0; r < retratos.length; r++) {
      var rs = retratos[r].regs;
      for (i = 0; i < rs.length; i++) {
        if (!rs[i].mudou) continue;
        var P = rs[i].reg.pts, A = areaAssinada(P);
        if (Math.abs(A) < 1e-6 || (A > 0) !== (rs[i].area > 0)) return ['invalido', 'virou'];
        if (rs[i].simples && !ehSimples(P)) return ['invalido', 'cruzou'];
      }
      for (i = 0; i < retratos[r].nc; i++) for (j = i + 1; j < retratos[r].nc; j++) {
        if (!rs[i].mudou && !rs[j].mudou) continue;
        if (!retratos[r].sobre[i + ':' + j] && sobrepoe(rs[i].reg.pts, rs[j].reg.pts)) return ['invalido', 'sobreposto'];
      }
    }
    return null;
  }

  var TEXTOS = {
    'inclinado': 'Esta parede é inclinada: não dá para esticar por ela. A medida pode ficar só anotada.',
    'muito-curto': 'Com essa mudança, algum lado ficaria com menos de 5 cm.',
    'invalido': 'Não deu para aplicar: a planta ficaria com um formato impossível. Confira o valor.',
    'nao-encontrado': 'Não encontrei esse cômodo ou esse lado na planta.'
  };
  var DETALHES = {
    'sobreposto': 'Assim dois cômodos ficariam um por cima do outro. Tente um valor menor ou "A planta toda acompanha".',
    'virou': 'Essa mudança é maior do que o espaço que existe ali: uma parede passaria para o outro lado.',
    'cruzou': 'Essa mudança é maior do que o espaço que existe ali: as paredes se cruzariam.',
    'numero': 'Essa medida não parece certa. Escreva em metros, por exemplo 3,42.',
    'coluna-inclinada': 'Esta parede é inclinada: por enquanto a coluna só entra em parede reta.',
    'coluna-numero': 'Preencha a largura e a saliência da coluna, por exemplo 30 e 20 (centímetros).',
    'coluna-pequena': 'A coluna precisa ter pelo menos 5 cm de largura e 5 cm de saliência.',
    'coluna-nao-cabe': 'A coluna não cabe nessa parede: a largura mais a distância do canto passam do comprimento dela.',
    'coluna-inteira': 'Assim a coluna tomaria a parede inteira. Nesse caso, mova a parede em vez de criar coluna.',
    'coluna-funda': 'A saliência é maior do que o espaço que existe ali. Confira o valor.',
    'coluna-abertura': 'Tem uma porta ou janela nesse trecho da parede. Escolha outro ponto.'
  };
  function motivoTexto(codigo) { return TEXTOS[codigo] || 'Não foi possível aplicar a mudança.'; }
  // motivo = código curto (um dos quatro de TEXTOS); texto = frase pronta para a tela; detalhe = o que exatamente barrou
  function falha(codigo, detalhe) {
    var r = { ok: false, motivo: codigo, texto: DETALHES[detalhe] || motivoTexto(codigo), delta: 0 };
    if (detalhe) r.detalhe = detalhe;
    return r;
  }

  // Comprimento atual de cada lado reto com medida confirmada (para saber quais uma operação desmente).
  function fotoMedidas(estado) {
    var foto = {}, med = (estado && estado.medidas) || {};
    for (var ch in med) {
      if (!med[ch] || med[ch].confirmada !== true || med[ch].so) continue;       // medida só anotada não promete bater com o desenho
      var c = lerChave(ch), a = c && andar(estado, c.andarId), reg = a && regiao(a, c.regiaoId), L = reg && lados(reg)[c.i];
      if (L && L.eixo) foto[ch] = L.comp;
    }
    return foto;
  }
  function conferirMedidas(estado, foto, menos) {
    var fora = [];
    for (var ch in foto) {
      if (ch === menos) continue;
      var c = lerChave(ch), a = andar(estado, c.andarId), reg = a && regiao(a, c.regiaoId), L = reg && lados(reg)[c.i];
      if (!L || Math.abs(L.comp - foto[ch]) <= 0.0005) continue;                           // esta operação não mexeu nele
      if (Math.abs(L.comp - estado.medidas[ch].valor) <= FOLGA_MEDIDA + 1e-9) continue;    // mexeu, mas segue dentro da folga
      estado.medidas[ch].confirmada = false;       // o valor medido fica guardado; só deixa de valer como confirmado
      estado.medidas[ch].desatualizada = true;
      fora.push(ch);
    }
    return fora;
  }

  // Roda fn(tx) com reversão total: se a validação falhar, todo ponto volta exatamente ao valor anterior.
  function executar(estado, alvo, fn, conferir) {
    var T = tDe(estado);
    var antes = alvo.map(retrato);
    var ganchos = alvo.map(function (a) { return ancorarInclinadas(a, T); });
    var tx = Transacao(), motivo = null;
    try {
      fn(tx, T);
      ganchos.forEach(function (g) { reencaixar(g, tx); });
      motivo = validar(antes);
      if (!motivo && conferir && !conferir()) motivo = ['invalido', 'nao-atingiu'];
    } catch (e) { motivo = ['invalido', 'falha']; }
    if (motivo) { tx.desfazer(); return motivo; }
    return null;
  }
  function outrosAndares(estado, a, opts) {
    if (opts && opts.ambos === false) return [];        // padrão: os dois andares andam juntos
    return (estado.andares || []).filter(function (x) { return x && x !== a; });
  }

  function pontaAuto(estado, andarId, regiaoId, i) {
    var a = andar(estado, andarId), reg = a && regiao(a, regiaoId), L = reg && lados(reg)[i];
    if (!L) return null;
    var anc = ancoraDe(estado);
    var da = Math.hypot(L.a[0] - anc[0], L.a[1] - anc[1]), db = Math.hypot(L.b[0] - anc[0], L.b[1] - anc[1]);
    return da > db + 1e-9 ? 'a' : 'b';
  }

  function esticar(estado, andarId, regiaoId, i, novoComp, opts) {
    opts = opts || {};
    var a = andar(estado, andarId), reg = a && regiao(a, regiaoId), ls = reg ? lados(reg) : [], L = ls[i];
    if (!L) return falha('nao-encontrado');
    if (!L.eixo) return falha('inclinado');
    var novo = typeof novoComp === 'string' ? ler(novoComp) : novoComp;
    if (typeof novo !== 'number' || !isFinite(novo) || novo <= 0 || novo > MAX_COMP) return falha('invalido', 'numero');
    novo = r3(novo);
    if (novo < MIN_LADO - 1e-9 && novo < L.comp) return falha('muito-curto');
    var ch = chave(andarId, regiaoId, i), delta = r3(novo - L.comp);
    if (delta === 0) { definirMedida(estado, ch, { valor: L.comp, confirmada: true }); return { ok: true, delta: 0, desconfirmadas: [] }; }

    var modo = opts.modo === 'so-parede' ? 'so-parede' : 'empurrar';
    var n = reg.pts.length, q = L.eixo === 'x' ? 0 : 1;
    var ponta = opts.ponta === 'a' || opts.ponta === 'b' ? opts.ponta : pontaAuto(estado, andarId, regiaoId, i);
    function vizinho(pt) { return pt === 'b' ? (i + 1) % n : (i - 1 + n) % n; }
    function perpendicular(pt) { var e = ls[vizinho(pt)].eixo; return !!e && e !== L.eixo; }
    if (modo === 'so-parede' && opts.ponta !== 'a' && opts.ponta !== 'b' && !perpendicular(ponta)) {
      var outra = ponta === 'a' ? 'b' : 'a';
      if (perpendicular(outra)) ponta = outra;         // prefere a ponta que tem uma parede reta para andar
    }
    var pm = ponta === 'a' ? reg.pts[i] : reg.pts[(i + 1) % n];
    var pf = ponta === 'a' ? reg.pts[(i + 1) % n] : reg.pts[i];
    var s = pm[q] >= pf[q] ? 1 : -1, c = pm[q], D = s * delta;
    // Canto reentrante: a parede em que a ponta encosta fica do lado de cá (atrás da ponta). O corte passa então pela
    // outra face dessa parede, para ela andar inteira (sem engrossar) e levar junto a face do vizinho.
    // Dente de pilar: se o lado é tão curto que o corte recuado alcançaria a outra ponta (lado <= T + tolerância), os dois
    // cantos andariam juntos e a medida não mudaria. Aí não há parede atrás para levar: o corte fica na própria ponta.
    var corte = c;
    if (modo === 'empurrar' && perpendicular(ponta) && normalFora(reg, vizinho(ponta))[q] * s < 0) {
      corte = c - s * tDe(estado);
      if (s * (pf[q] - corte) >= -TOL) corte = c;
    }
    var outros = outrosAndares(estado, a, opts), alvo = [a].concat(outros);
    var anc = ehPonto(estado.ancora) ? estado.ancora : null;
    var foto = fotoMedidas(estado);

    var motivo = executar(estado, alvo, function (tx, T) {
      if (modo === 'empurrar') {
        var esc = refEscadas(alvo, q, corte, s);
        alvo.forEach(function (x) { aplicarCorte(x, q, corte, s, D, tx, T, esc); });
        if (anc && s * (anc[q] - corte) >= -TOL) tx.mover(anc, q, D);
        return;
      }
      if (perpendicular(ponta)) {
        var j = vizinho(ponta), A = reg.pts[j], B = reg.pts[(j + 1) % n], pq = 1 - q;
        var nrm = normalFora(reg, j)[q], lo = Math.min(A[pq], B[pq]), hi = Math.max(A[pq], B[pq]);
        var g = moverLinha(a, { reg: reg, i: j }, q, c, nrm, lo, hi, D, T, tx, anc);
        if (g) outros.forEach(function (x) { moverLinha(x, null, q, c, nrm, g.lo, g.hi, D, T, tx, anc); });
      } else {
        moverCanto(a, pm, q, D, T, tx, anc);
      }
    }, function () { return Math.abs(lados(reg)[i].comp - novo) < 0.0011; });
    if (motivo) return falha(motivo[0], motivo[1]);

    var real = lados(reg)[i].comp;
    definirMedida(estado, ch, { valor: real, confirmada: true });
    return { ok: true, delta: r3(real - L.comp), ponta: ponta, desconfirmadas: conferirMedidas(estado, foto, ch) };
  }

  // Para a interface escolher (ou sugerir) o jeito de aplicar uma medida que menos mexe no que já foi confirmado.
  // Não altera o estado: experimenta cada jeito numa cópia. Devolve, do melhor para o pior:
  // [{ modo, ponta, ambos, ok, motivo?, delta, desconfirmadas: [chaves], n }]  (n = quantas medidas confirmadas mudariam)
  // Em caso de empate vale a ordem natural: o padrão (empurrar, ponta auto, dois andares) vem primeiro.
  function alternativas(estado, andarId, regiaoId, i, novoComp) {
    var auto = pontaAuto(estado, andarId, regiaoId, i), outra = auto === 'a' ? 'b' : 'a';
    var jeitos = [
      { modo: 'empurrar', ponta: auto, ambos: true }, { modo: 'so-parede', ponta: auto, ambos: true },
      { modo: 'empurrar', ponta: outra, ambos: true }, { modo: 'empurrar', ponta: auto, ambos: false },
      { modo: 'so-parede', ponta: auto, ambos: false }, { modo: 'empurrar', ponta: outra, ambos: false },
      { modo: 'so-parede', ponta: outra, ambos: true }, { modo: 'so-parede', ponta: outra, ambos: false }
    ];
    var vistos = {}, saida = [];
    jeitos.forEach(function (j, ordem) {
      var copia = clonar(estado), r = esticar(copia, andarId, regiaoId, i, novoComp, j);
      var item = { modo: j.modo, ponta: j.ponta, ambos: j.ambos, ok: !!r.ok, delta: r.delta || 0, desconfirmadas: r.desconfirmadas || [], n: (r.desconfirmadas || []).length, _o: ordem };
      if (!r.ok) { item.motivo = r.motivo; item.texto = r.texto; }
      else { var g = JSON.stringify(copia.andares); if (vistos[g]) return; vistos[g] = true; }      // jeitos que dão no mesmo desenho: fica o primeiro
      saida.push(item);
    });
    saida.sort(function (x, y) { return (x.ok === y.ok ? 0 : x.ok ? -1 : 1) || (x.n - y.n) || (x._o - y._o); });
    saida.forEach(function (x) { delete x._o; });
    return saida;
  }

  function moverParede(estado, andarId, regiaoId, i, delta, opts) {
    opts = opts || {};
    var a = andar(estado, andarId), reg = a && regiao(a, regiaoId), L = reg && lados(reg)[i];
    if (!L) return falha('nao-encontrado');
    if (!L.eixo) return falha('inclinado');
    var d = Number(delta);
    if (typeof delta !== 'number' || !isFinite(d) || Math.abs(d) > MAX_COMP) return falha('invalido', 'numero');
    d = r3(d);
    if (d === 0) return { ok: true, delta: 0, desconfirmadas: [] };

    var modo = opts.modo === 'so-parede' ? 'so-parede' : 'empurrar';
    var n = reg.pts.length, p = L.eixo === 'x' ? 1 : 0, q = 1 - p;
    var A = reg.pts[i], B = reg.pts[(i + 1) % n], f = A[p];
    var nrm = normalFora(reg, i)[p];
    if (!nrm) return falha('invalido');
    var D = nrm * d, lo = Math.min(A[q], B[q]), hi = Math.max(A[q], B[q]);
    var outros = outrosAndares(estado, a, opts), alvo = [a].concat(outros);
    var anc = ehPonto(estado.ancora) ? estado.ancora : null;
    var foto = fotoMedidas(estado);

    var motivo = executar(estado, alvo, function (tx, T) {
      if (modo === 'empurrar') {
        var esc = refEscadas(alvo, p, f, nrm);
        alvo.forEach(function (x) { aplicarCorte(x, p, f, nrm, D, tx, T, esc); });
        if (anc && nrm * (anc[p] - f) >= -TOL) tx.mover(anc, p, D);
      } else {
        var g = moverLinha(a, { reg: reg, i: i }, p, f, nrm, lo, hi, D, T, tx, anc);
        if (g) outros.forEach(function (x) { moverLinha(x, null, p, f, nrm, g.lo, g.hi, D, T, tx, anc); });
      }
    }, function () { return Math.abs(reg.pts[i][p] - (f + D)) < 0.0011 && Math.abs(reg.pts[(i + 1) % n][p] - (f + D)) < 0.0011; });
    if (motivo) return falha(motivo[0], motivo[1]);
    return { ok: true, delta: d, desconfirmadas: conferirMedidas(estado, foto, null) };
  }


  // ---------------------------------------------------------------- colunas

  // Uma coluna (pilar) é um dente retangular que entra no cômodo a partir de um lado reto. Depois de criada, as faces
  // dela são lados comuns do cômodo: cada uma tem a sua medida e pode ser corrigida como qualquer parede.
  // op = { larg, prof, dist, de } (número = metros; texto sem unidade = centímetros): larg = tamanho ao longo da parede; prof = quanto sai da parede;
  // dist = distância do canto `de` ('a' = começo do lado, 'b' = fim; padrão 'a') até a coluna; 0 = encostada no canto.
  // Não altera nada se não der: devolve { ok: false, motivo, texto }. Se der: { ok: true, face, lados: [índices novos] }.
  // Nos campos da coluna, número sem unidade vale em centímetros ("30" = 30 cm); com unidade vale o que estiver escrito.
  function numColuna(v, aceitaZero) {
    if (typeof v === 'number') return isFinite(v) && (v > 0 || (aceitaZero && v === 0)) ? r3(v) : null;
    if (typeof v !== 'string') return aceitaZero && v == null ? 0 : null;
    var t = v.trim().toLowerCase();
    if (aceitaZero && (t === '' || /^0+(?:[.,]0*)?(?: ?(?:mm|cm|m))?$/.test(t))) return 0;
    if (/^(\d+(?:[.,]\d+)?|[.,]\d+)$/.test(t)) { var n = parseFloat(t.replace(',', '.')); return n > 0 ? r3(n / 100) : null; }
    return ler(t);
  }
  function colineares(a, b, c) { return Math.abs(orient(a, b, c)) < 1e-6; }
  function inserirColuna(estado, andarId, regiaoId, i, op) {
    op = op || {};
    var a = andar(estado, andarId), reg = a && regiao(a, regiaoId), L = reg ? lados(reg)[i] : null;
    if (!L) return falha('nao-encontrado');
    if (!L.eixo) return falha('inclinado', 'coluna-inclinada');
    var larg = numColuna(op.larg, false), prof = numColuna(op.prof, false), dist = numColuna(op.dist, true);
    if (larg == null || prof == null || dist == null || larg > MAX_COMP || prof > MAX_COMP) return falha('invalido', 'coluna-numero');
    if (larg < MIN_COLUNA - 1e-9 || prof < MIN_COLUNA - 1e-9) return falha('invalido', 'coluna-pequena');
    var pts = reg.pts, n = pts.length, comp = L.comp;
    var dA = op.de === 'b' ? comp - dist - larg : dist;
    if (dA < -0.0015 || comp - dA - larg < -0.0015) return falha('invalido', 'coluna-nao-cabe');
    if (dA < MIN_COLUNA) dA = 0;                                   // sobra menor que 5 cm: encosta no canto
    if (comp - dA - larg < MIN_COLUNA) dA = Math.max(0, comp - larg);
    var noA = dA < 1e-6, noB = comp - dA - larg < 1e-6;
    if (noA && noB) return falha('invalido', 'coluna-inteira');
    var A = pts[i], B = pts[(i + 1) % n], Z = pts[(i - 1 + n) % n], X = pts[(i + 2) % n];
    var tx = (B[0] - A[0]) / comp, ty = (B[1] - A[1]) / comp, nf = normalFora(reg, i), nx = -nf[0], ny = -nf[1];
    var Q1 = [A[0] + tx * dA, A[1] + ty * dA], Q2 = [Q1[0] + tx * larg, Q1[1] + ty * larg];
    var P1 = [Q1[0] + nx * prof, Q1[1] + ny * prof], P2 = [Q2[0] + nx * prof, Q2[1] + ny * prof];
    // portas e janelas não podem ficar atrás da coluna: nem as desta parede, nem as da parede ao lado quando a coluna
    // encosta no canto. s = posição ao longo desta parede a partir de A; d = distância para dentro do cômodo.
    var T = tDe(estado), barra = false;
    function cobre(u0, u1, v0, v1) { return Math.max(u0, u1) > v0 + 0.01 && Math.min(u0, u1) < v1 - 0.01; }
    (a.aberturas || []).forEach(function (ab) {
      var p = ab && ab.pts; if (!ehPts(p) || p.length < 2) return;
      var s0 = (p[0][0] - A[0]) * tx + (p[0][1] - A[1]) * ty, s1 = (p[1][0] - A[0]) * tx + (p[1][1] - A[1]) * ty;
      var d0 = (p[0][0] - A[0]) * nx + (p[0][1] - A[1]) * ny, d1 = (p[1][0] - A[0]) * nx + (p[1][1] - A[1]) * ny;
      if (Math.abs(d0 - d1) < 0.02) {                                                   // paralela a esta parede
        if (d0 <= 0.02 && d0 >= -T - 0.02 && cobre(s0, s1, dA, dA + larg)) barra = true;
      } else if (Math.abs(s0 - s1) < 0.02) {                                            // na parede ao lado
        if (noA && s0 <= 0.02 && s0 >= -T - 0.02 && cobre(d0, d1, 0, prof)) barra = true;
        if (noB && s0 >= comp - 0.02 && s0 <= comp + T + 0.02 && cobre(d0, d1, 0, prof)) barra = true;
      }
    });
    if (barra) return falha('invalido', 'coluna-abertura');
    // lista nova: cada ponto guarda o índice antigo do lado que começa nele (para as medidas acompanharem)
    var lista = [], k;
    for (k = 0; k < n; k++) {
      if (k === i) {
        var tiraA = noA && colineares(Z, A, P1), tiraB = noB && colineares(P2, B, X);
        if (noA && tiraA && (Z[0] - A[0]) * nx + (Z[1] - A[1]) * ny > 0 && Math.hypot(Z[0] - A[0], Z[1] - A[1]) < prof + MIN_COLUNA - 1e-9) return falha('invalido', 'coluna-funda');
        if (noB && tiraB && (X[0] - B[0]) * nx + (X[1] - B[1]) * ny > 0 && Math.hypot(X[0] - B[0], X[1] - B[1]) < prof + MIN_COLUNA - 1e-9) return falha('invalido', 'coluna-funda');
        if (!tiraA) lista.push({ p: A, lado: null });
        if (!noA) lista.push({ p: Q1, lado: null });
        lista.push({ p: P1, lado: null, face: true });
        lista.push({ p: P2, lado: tiraB ? (i + 1) % n : null });
        if (!noB) lista.push({ p: Q2, lado: null });
        if (tiraB) k++;                                             // o canto B some: o lado que começava nele agora começa em P2
        continue;
      }
      lista.push({ p: pts[k], lado: k });
    }
    if (noB && lista.length && (i + 1) % n === 0 && lista[0].p === B && colineares(P2, B, X)) lista.shift();     // B era o ponto 0
    var novos = lista.map(function (x) { return [r3(x.p[0]), r3(x.p[1])]; });
    var antes = areaAssinada(pts), depois = areaAssinada(novos);
    if (!ehSimples(novos) || (antes > 0) !== (depois > 0) || Math.abs(Math.abs(antes) - Math.abs(depois) - larg * prof) > 0.002 + 0.002 * (larg + prof)) return falha('invalido', 'coluna-funda');
    for (k = 0; k < novos.length; k++) {
      var q = novos[(k + 1) % novos.length];
      if (Math.hypot(q[0] - novos[k][0], q[1] - novos[k][1]) < MIN_LADO - 1e-9) return falha('invalido', 'coluna-nao-cabe');
    }
    // medidas: as dos lados que mudaram de índice acompanham; a da parede cortada deixa de existir
    var med = estado.medidas || {}, mapa = {}, face = 0, ch, c, guardadas = [];
    lista.forEach(function (x, pos) { if (x.lado != null) mapa[x.lado] = pos; if (x.face) face = pos; });
    for (ch in med) {
      c = lerChave(ch);
      if (!c || c.andarId !== andarId || c.regiaoId !== regiaoId) continue;
      if (mapa[c.i] != null) guardadas.push([mapa[c.i], med[ch]]);
      delete med[ch];
    }
    guardadas.forEach(function (g) { med[chave(andarId, regiaoId, g[0])] = g[1]; });
    pts.length = 0; novos.forEach(function (p) { pts.push(p); });
    var ls = lados(reg);
    guardadas.forEach(function (g) {
      var m = g[1], l2 = ls[g[0]];
      if (m && m.confirmada && !m.so && l2 && l2.eixo && Math.abs(l2.comp - m.valor) > FOLGA_MEDIDA + 1e-9) { m.confirmada = false; m.desatualizada = true; }
    });
    estado.medidas = med;
    var indices = [];
    lista.forEach(function (x, pos) { if (x.lado == null) indices.push(pos); });
    return { ok: true, face: face, lados: indices, delta: 0, desconfirmadas: [] };
  }

  // ---------------------------------------------------------------- medidas anotadas

  // Medida de um lado: { valor, confirmada } e, opcionais, `so` (só anotada: o desenho não muda nem precisa bater com ela)
  // e `nota` (texto curto da pessoa sobre aquela parede, por exemplo "com a porta aberta perde 80 cm").
  var MAX_NOTA = 80;
  function lerNota(t) { return typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTA) : ''; }
  function definirMedida(estado, ch, m) {
    estado.medidas = estado.medidas || {};
    if (!m || typeof m.valor !== 'number' || !isFinite(m.valor)) { delete estado.medidas[ch]; return null; }
    estado.medidas[ch] = { valor: r3(m.valor), confirmada: !!m.confirmada };
    if (m.so) estado.medidas[ch].so = true;                  // só anotada: é a medida da pessoa, o desenho não precisa bater com ela
    var nota = lerNota(m.nota);
    if (nota) estado.medidas[ch].nota = nota;
    return estado.medidas[ch];
  }
  // Volta paredes e colunas ao desenho da base. As medidas que a pessoa digitou continuam, agora só como anotação (o desenho
  // deixa de ter o tamanho delas); só se perdem as de cômodo que tinha coluna, porque nele os lados mudam de número.
  function reiniciar(estado, base) {
    var novo = novoEstado(base), med = estado.medidas || {}, fica = {}, perdidas = 0, ch;
    for (ch in med) {
      var m = med[ch], c = lerChave(ch);
      if (!m || typeof m.valor !== 'number' || !isFinite(m.valor) || !c) continue;
      var a0 = andar(estado, c.andarId), a1 = andar(novo, c.andarId), r0 = a0 && regiao(a0, c.regiaoId), r1 = a1 && regiao(a1, c.regiaoId);
      if (!r0 || !r1 || r0.pts.length !== r1.pts.length || c.i >= r1.pts.length) { perdidas++; continue; }
      fica[ch] = { valor: m.valor, confirmada: true, so: true };
      if (lerNota(m.nota)) fica[ch].nota = lerNota(m.nota);
    }
    estado.andares = novo.andares; estado.ancora = novo.ancora; estado.versaoBase = novo.versaoBase; estado.medidas = fica;
    return { ok: true, medidas: Object.keys(fica).length, perdidas: perdidas };
  }
  // O que mostrar para um lado: a medida confirmada (se houver) ou o comprimento do desenho.
  function medida(estado, andarId, regiaoId, i) {
    var a = andar(estado, andarId), reg = a && regiao(a, regiaoId), L = reg && lados(reg)[i];
    if (!L) return null;
    var m = (estado.medidas || {})[chave(andarId, regiaoId, i)];
    var conf = !!(m && m.confirmada), valor = conf ? m.valor : L.comp;
    return { comp: L.comp, valor: valor, confirmada: conf, so: !!(m && m.so), nota: (m && m.nota) || '', eixo: L.eixo, texto: (conf ? '' : '≈ ') + formatar(valor) };
  }

  // ---------------------------------------------------------------- parede livre (medida útil)

  var MIN_LIVRE = 0.05;     // trecho livre menor que isto não conta
  var FOLGA_VAO = 0.03;     // folga para dizer que a abertura está na espessura desta parede (eixo a T/2 da face)
  var CANTO_FOLHA = 0.15;   // a folha aberta conta como encostada na parede se ficar a até 15 cm dela
  var PARALELO = 0.05;      // seno máximo do ângulo entre duas direções que contam como paralelas
  var ENCOSTO_ESCADA = 0.08; // a escada conta como encostada na parede se a caixa dela ficar a até 8 cm

  // Para onde a folha aponta quando está aberta a 90° (mesma convenção do desenho: parede horizontal -> y + lado;
  // vertical -> x + lado; inclinada -> perpendicular, à esquerda de a→b quando lado = 1).
  function direcaoDaFolha(ab, ux, uy) {
    var lado = ab.lado === -1 ? -1 : 1;
    if (Math.abs(uy) < 1e-6) return [0, lado];
    if (Math.abs(ux) < 1e-6) return [lado, 0];
    return [-uy * lado, ux * lado];
  }
  function livres(estado, andarId, regiaoId, i) {
    var a = andar(estado, andarId), reg = a && regiao(a, regiaoId), L = reg && lados(reg)[i];
    if (!L) return null;
    var A = L.a, comp = Math.hypot(L.b[0] - A[0], L.b[1] - A[1]);
    if (!(comp > 1e-6)) return null;
    var T = tDe(estado), tx = (L.b[0] - A[0]) / comp, ty = (L.b[1] - A[1]) / comp, nf = normalFora(reg, i);
    var vaos = [], folhas = [], escadas = [], cortes = [];
    (a.aberturas || []).forEach(function (ab) {
      var P = ab && ab.pts;
      if (!ehPts(P) || P.length !== 2) return;
      var dx = P[1][0] - P[0][0], dy = P[1][1] - P[0][1], len = Math.hypot(dx, dy);
      if (len < 1e-6) return;
      var ux = dx / len, uy = dy / len, nome = typeof ab.nome === 'string' ? ab.nome : '';
      if (Math.abs(ux * ty - uy * tx) <= PARALELO) {
        // corre junto com este lado: está nesta parede se o eixo dela fica na espessura (do lado de fora, até T)
        var mx = (P[0][0] + P[1][0]) / 2, my = (P[0][1] + P[1][1]) / 2;
        var dn = (mx - A[0]) * nf[0] + (my - A[1]) * nf[1];
        if (dn < -FOLGA_VAO || dn > T + FOLGA_VAO) return;
        var s0 = (P[0][0] - A[0]) * tx + (P[0][1] - A[1]) * ty, s1 = (P[1][0] - A[0]) * tx + (P[1][1] - A[1]) * ty;
        var lo = Math.max(0, Math.min(s0, s1)), hi = Math.min(comp, Math.max(s0, s1));
        if (hi - lo < MIN_LIVRE - 1e-9) return;                       // a projeção cai fora deste lado
        var tipo = ab.tipo === 'porta' ? (ab.vao === true ? 'vao' : 'porta') : ab.tipo === 'correr' ? 'correr' : ab.tipo === 'janela' ? 'janela' : null;
        if (!tipo) return;
        vaos.push({ id: ab.id, tipo: tipo, nome: nome, de: r3(lo), ate: r3(hi), tam: r3(hi - lo) });
        if (tipo !== 'janela') cortes.push([lo, hi]);
        return;
      }
      // porta de outra parede: a folha, aberta, encosta neste lado?
      if (ab.tipo !== 'porta' || ab.vao === true) return;
      var h = ab.dob === 'b' ? P[1] : P[0], fd = direcaoDaFolha(ab, ux, uy);
      if (Math.abs(fd[0] * ty - fd[1] * tx) > PARALELO) return;       // aberta, ela não fica ao longo deste lado
      var d = -((h[0] - A[0]) * nf[0] + (h[1] - A[1]) * nf[1]);       // quanto a folha fica para dentro do cômodo
      if (d < -TOL || d > CANTO_FOLHA) return;
      var sh = (h[0] - A[0]) * tx + (h[1] - A[1]) * ty, sentido = fd[0] * tx + fd[1] * ty;
      var doA = sentido > 0 && sh >= -(T + TOL) && sh <= TOL;         // dobradiça no canto do começo do lado (na parede vizinha)
      var doB = sentido < 0 && sh >= comp - TOL && sh <= comp + T + TOL;
      if (!doA && !doB) return;
      // abre para dentro DESTE cômodo? (o meio da folha, afastado da parede, tem de cair dentro do polígono)
      var qx = h[0] + fd[0] * len / 2, qy = h[1] + fd[1] * len / 2, afasta = Math.max(d, 0.03) - d;
      if (!dentro(reg.pts, qx - nf[0] * afasta, qy - nf[1] * afasta)) return;
      var f0 = doA ? 0 : Math.max(0, comp - len), f1 = doA ? Math.min(comp, len) : comp;
      folhas.push({ id: ab.id, nome: nome, de: r3(f0), ate: r3(f1), tam: r3(f1 - f0) });
      cortes.push([f0, f1]);
    });
    // escada encostada neste lado, por dentro do cômodo (as caixas que aparecem no croqui): o trecho que ela ocupa não é livre
    (a.escadas || []).forEach(function (es) {
      var faixas = [];
      (es && Array.isArray(es.caixas) ? es.caixas : []).forEach(function (c) {
        var Q = c && c.pts;
        if (!ehPts(Q) || Q.length !== 2) return;
        var x0 = Math.min(Q[0][0], Q[1][0]), x1 = Math.max(Q[0][0], Q[1][0]), y0 = Math.min(Q[0][1], Q[1][1]), y1 = Math.max(Q[0][1], Q[1][1]);
        if (!dentro(reg.pts, (x0 + x1) / 2, (y0 + y1) / 2)) return;                    // a caixa não é deste cômodo
        var lo = Infinity, hi = -Infinity, perto = Infinity;
        [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(function (p) {
          var s = (p[0] - A[0]) * tx + (p[1] - A[1]) * ty, d = -((p[0] - A[0]) * nf[0] + (p[1] - A[1]) * nf[1]);
          if (s < lo) lo = s; if (s > hi) hi = s; if (d < perto) perto = d;
        });
        if (perto > ENCOSTO_ESCADA) return;                                           // a caixa não chega nesta parede
        lo = Math.max(0, lo); hi = Math.min(comp, hi);
        if (hi - lo >= MIN_LIVRE - 1e-9) faixas.push([lo, hi]);
      });
      faixas.sort(function (x, y) { return x[0] - y[0]; });
      var junta = [];
      faixas.forEach(function (f) { var u = junta[junta.length - 1]; if (u && f[0] <= u[1] + 0.02) u[1] = Math.max(u[1], f[1]); else junta.push([f[0], f[1]]); });
      junta.forEach(function (f) { escadas.push({ id: es.id, de: r3(f[0]), ate: r3(f[1]), tam: r3(f[1] - f[0]) }); cortes.push([f[0], f[1]]); });
    });
    cortes.sort(function (x, y) { return x[0] - y[0]; });
    var trechos = [], cur = 0, soma = 0, maior = 0;
    function trecho(de, ate) {
      if (ate - de < MIN_LIVRE - 1e-9) return;
      var t = { de: r3(de), ate: r3(ate), tam: r3(ate - de) };
      trechos.push(t); soma += t.tam; if (t.tam > maior) maior = t.tam;
    }
    cortes.forEach(function (c) { if (c[0] > cur) trecho(cur, c[0]); if (c[1] > cur) cur = c[1]; });
    trecho(cur, comp);
    vaos.sort(function (x, y) { return x.de - y.de; });
    folhas.sort(function (x, y) { return x.de - y.de; });
    escadas.sort(function (x, y) { return x.de - y.de; });
    return { total: L.comp, livre: r3(soma), maior: maior, trechos: trechos, vaos: vaos, folhas: folhas, escadas: escadas };
  }

  // ---------------------------------------------------------------- observações

  var ultimoId = 0;
  function chaveObs(andarId, regiaoId) { return andarId + ':' + regiaoId; }
  function agora() { return new Date().toISOString(); }
  function novoId(estado) {
    var t = Date.now();
    if (t <= ultimoId) t = ultimoId + 1;
    var usados = {}, obs = estado.obs || {};
    for (var k in obs) (obs[k] || []).forEach(function (n) { if (n && n.id) usados[n.id] = true; });
    while (usados['n' + t]) t++;
    ultimoId = t;
    return 'n' + t;
  }
  function obsAdicionar(estado, andarId, regiaoId, texto) {
    texto = String(texto == null ? '' : texto).trim();
    if (!texto) return null;
    estado.obs = estado.obs || {};
    var k = chaveObs(andarId, regiaoId), nota = { id: novoId(estado), texto: texto, criada: agora(), editada: null };
    if (!Array.isArray(estado.obs[k])) estado.obs[k] = [];
    estado.obs[k].push(nota);
    return nota;
  }
  function acharNota(estado, andarId, regiaoId, notaId) {
    var l = (estado.obs || {})[chaveObs(andarId, regiaoId)] || [];
    for (var k = 0; k < l.length; k++) if (l[k] && l[k].id === notaId) return { lista: l, k: k };
    return null;
  }
  function obsEditar(estado, andarId, regiaoId, notaId, texto) {
    texto = String(texto == null ? '' : texto).trim();
    var x = acharNota(estado, andarId, regiaoId, notaId);
    if (!x || !texto) return null;                 // texto vazio não apaga: para apagar existe obsRemover
    var nota = x.lista[x.k];
    if (nota.texto !== texto) { nota.texto = texto; nota.editada = agora(); }
    return nota;
  }
  function obsRemover(estado, andarId, regiaoId, notaId) {
    var x = acharNota(estado, andarId, regiaoId, notaId);
    if (!x) return false;
    x.lista.splice(x.k, 1);
    if (!x.lista.length) delete estado.obs[chaveObs(andarId, regiaoId)];
    return true;
  }
  function obsListar(estado, andarId, regiaoId) {
    var saida = [], obs = (estado && estado.obs) || {}, ordem = 0;
    for (var k in obs) {
      var p = k.indexOf(':'), aId = p < 0 ? k : k.slice(0, p), rId = p < 0 ? '' : k.slice(p + 1);
      if (andarId != null && aId !== andarId) continue;
      if (regiaoId != null && rId !== regiaoId) continue;
      var a = andar(estado, aId), reg = a && regiao(a, rId);
      var nome = reg && reg.nome ? String(reg.nome).replace(/\s+/g, ' ').trim() : rId;
      (Array.isArray(obs[k]) ? obs[k] : []).forEach(function (nota) {
        if (nota) saida.push({ andarId: aId, regiaoId: rId, nomeRegiao: nome, nomeAndar: a && a.nome ? a.nome : aId, nota: nota, _o: ordem++ });
      });
    }
    saida.sort(function (x, y) {
      var cx = String(x.nota.criada || ''), cy = String(y.nota.criada || '');
      if (cx !== cy) return cx < cy ? 1 : -1;
      return y._o - x._o;
    });
    saida.forEach(function (x) { delete x._o; });
    return saida;
  }
  function obsContar(estado, andarId, regiaoId) {
    var obs = (estado && estado.obs) || {};
    if (andarId != null && regiaoId != null) { var l = obs[chaveObs(andarId, regiaoId)]; return Array.isArray(l) ? l.length : 0; }
    return obsListar(estado, andarId, regiaoId).length;
  }

  // ---------------------------------------------------------------- desfazer / refazer

  // Guarda cópias. Desfazer e refazer mexem na planta (andares, medidas, âncora); as observações são sempre
  // as do estado atual, para que um "Desfazer" de parede nunca apague um texto escrito depois.
  function Historico(limite) {
    limite = limite > 0 ? Math.floor(limite) : 60;
    var atras = [], frente = [];
    function planta(e) { return JSON.stringify([e.andares, e.medidas || {}, e.ancora || null]); }
    function comObs(e, atual) { e.obs = clonar((atual && atual.obs) || e.obs || {}); return e; }
    function tirar(pilha, atual) {
      var ref = atual ? planta(atual) : null;
      while (pilha.length) { var e = pilha.pop(); if (ref === null || planta(e) !== ref) return e; }   // pula cópias iguais ao que já está na tela
      return null;
    }
    return {
      guardar: function (estado) {
        if (!estado) return;
        var c = clonar(estado);
        if (!atras.length || planta(atras[atras.length - 1]) !== planta(c)) atras.push(c);
        while (atras.length > limite) atras.shift();
        frente.length = 0;
      },
      desfazer: function (atual) {
        var e = tirar(atras, atual);
        if (!e) return null;
        if (atual) frente.push(clonar(atual));
        return comObs(e, atual);
      },
      refazer: function (atual) {
        var e = tirar(frente, atual);
        if (!e) return null;
        if (atual) { atras.push(clonar(atual)); while (atras.length > limite) atras.shift(); }
        return comObs(e, atual);
      },
      podeDesfazer: function () { return atras.length > 0; },
      podeRefazer: function () { return frente.length > 0; },
      limpar: function () { atras.length = 0; frente.length = 0; }
    };
  }

  // ---------------------------------------------------------------- salvar / abrir

  function serializar(estado) {
    return {
      geometria: { versaoBase: estado.versaoBase, andares: clonar(estado.andares || []), ancora: clonar(ancoraDe(estado)) },
      anotacoes: anotacoesDe(estado)
    };
  }
  /* Medidas anotadas e decoração valem só para a planta-base em que foram feitas (a chave da medida é o índice do lado, e a
     decoração guarda posições dentro dos cômodos): ao salvar, cada medida leva `b` e a decoração leva `base` com a versão da
     base; ao abrir, o que for de outra base (ou não tiver a marca) fica de fora. As observações são por cômodo e ficam sempre. */
  function anotacoesDe(estado) {
    var a = { medidas: clonar(estado.medidas || {}), obs: clonar(estado.obs || {}) }, d = lerDeco(estado.deco), k;
    for (k in a.medidas) if (a.medidas[k] && typeof a.medidas[k] === 'object') a.medidas[k].b = estado.versaoBase;
    if (d) { d.base = estado.versaoBase; a.deco = d; }   // só aparece quando existe: quem nunca decorou continua com o documento de antes
    return a;
  }
  function geometriaServe(base, g) {
    if (!g || typeof g !== 'object' || g.versaoBase !== base.versao || !Array.isArray(g.andares)) return false;
    var b = base.andares || [];
    if (g.andares.length !== b.length) return false;
    for (var k = 0; k < b.length; k++) {
      var x = g.andares[k];
      if (!x || typeof x !== 'object' || x.id !== b[k].id || !Array.isArray(x.comodos)) return false;
      var ok = true, salvas = regioes(x), daBase = regioes(b[k]);
      if (salvas.length !== daBase.length) return false;
      salvas.forEach(function (reg, j) {
        if (!reg || !ehPts(reg.pts) || reg.id !== daBase[j].id || reg.pts.length < 3) ok = false;       // o número de pontos pode mudar (colunas)
      });
      if (!ok) return false;
    }
    return true;
  }
  function restaurar(base, geometria, anotacoes) {
    var e = novoEstado(base), k;
    if (geometriaServe(base || {}, geometria)) {
      e.andares = arredondarAndares(clonar(geometria.andares));
      if (ehPonto(geometria.ancora)) e.ancora = [r3(geometria.ancora[0]), r3(geometria.ancora[1])];
      // os nomes vêm sempre da base (a pessoa não os edita na página): renomear um cômodo vale para quem já tinha salvo
      (base.andares || []).forEach(function (b, k) {
        var x = e.andares[k], daBase = regioes(b), salvas = regioes(x);
        if (typeof b.nome === 'string') x.nome = b.nome;
        salvas.forEach(function (reg, j) { if (daBase[j] && typeof daBase[j].nome === 'string') reg.nome = daBase[j].nome; });
      });
    }
    var an = anotacoes && typeof anotacoes === 'object' ? anotacoes : {};
    var med = an.medidas && typeof an.medidas === 'object' ? an.medidas : {};
    for (k in med) {
      var m = med[k];
      if (!m || typeof m.valor !== 'number' || !isFinite(m.valor)) continue;
      if (m.b !== e.versaoBase) continue;             // anotada em outra planta-base: o lado de mesmo índice já não é a mesma parede
      e.medidas[k] = { valor: m.valor, confirmada: !!m.confirmada };
      if (m.desatualizada) e.medidas[k].desatualizada = true;
      if (m.so) e.medidas[k].so = true;
      if (lerNota(m.nota)) e.medidas[k].nota = lerNota(m.nota);
    }
    var obs = an.obs && typeof an.obs === 'object' ? an.obs : {};
    for (k in obs) {                                  // observações nunca se perdem, mesmo de cômodo que não existe mais
      var lista = Array.isArray(obs[k]) ? obs[k] : [obs[k]], boas = [];
      lista.forEach(function (n, idx) {
        if (typeof n === 'string') n = { texto: n };
        if (!n || typeof n.texto !== 'string' || !n.texto.trim()) return;
        boas.push({ id: n.id ? String(n.id) : 'n' + k.replace(/[^a-z0-9]/gi, '') + idx, texto: n.texto, criada: n.criada || null, editada: n.editada || null });
      });
      if (boas.length) e.obs[k] = boas;
    }
    e.deco = lerDeco(an.deco);
    if (e.deco) { if (e.deco.base !== e.versaoBase) e.deco = null; else delete e.deco.base; }   // decoração de outra planta-base não serve
    // medida confirmada só continua confirmada se o desenho bate com ela (lados retos; os inclinados são só anotação)
    for (k in e.medidas) {
      if (!e.medidas[k].confirmada || e.medidas[k].so) continue;
      var c = lerChave(k), a = c && andar(e, c.andarId), reg = a && regiao(a, c.regiaoId), L = reg && lados(reg)[c.i];
      if (L && L.eixo && Math.abs(L.comp - e.medidas[k].valor) > FOLGA_MEDIDA + 1e-9) { e.medidas[k].confirmada = false; e.medidas[k].desatualizada = true; }
    }
    return e;
  }

  // ---------------------------------------------------------------- números à brasileira

  function formatar(m) {
    if (typeof m !== 'number' || !isFinite(m)) return '—';
    var v = Math.round((Math.abs(m) + 1e-9) * 100) / 100;
    return (m < 0 && v > 0 ? '-' : '') + v.toFixed(2).replace('.', ',') + ' m';
  }
  function formatarArea(m2) {
    if (typeof m2 !== 'number' || !isFinite(m2)) return '—';
    return (Math.round((m2 + 1e-9) * 10) / 10).toFixed(1).replace('.', ',') + ' m²';
  }
  // '3,4' '3.40' '3,40 m' '3m40' -> metros; '340 cm' e '3400 mm' convertem; número > 20 sem unidade = centímetros.
  function ler(texto) {
    if (typeof texto === 'number') texto = String(texto);
    if (typeof texto !== 'string') return null;
    var s = texto.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^[≈~]\s*/, '');
    if (!s) return null;
    var v, m = /^(\d+) ?m ?(\d\d)(?: ?cm)?$/.exec(s);            // 3m40
    if (m) v = Number(m[1]) + Number(m[2]) / 100;
    else {
      m = /^(\d+(?:[.,]\d+)?|[.,]\d+) ?(mm|cm|m|mil[ií]metros?|cent[ií]metros?|metros?)?\.?$/.exec(s);
      if (!m) return null;
      var n = parseFloat(m[1].replace(',', '.')), u = m[2] || '';
      if (u === 'mm' || u.indexOf('mil') === 0) v = n / 1000;
      else if (u === 'cm' || u.indexOf('cent') === 0) v = n / 100;
      else if (u) v = n;
      else v = n > 20 ? n / 100 : n;
    }
    if (!isFinite(v) || v <= 0) return null;
    return r3(v);
  }

  Planta.modelo = {
    T: T_PADRAO, TOL: 0.02, MIN_LADO: MIN_LADO, FOLGA_MEDIDA: FOLGA_MEDIDA,
    novoEstado: novoEstado, clonar: clonar, andar: andar, regiao: regiao, regioes: regioes,
    lados: lados, area: area, centro: centro, contem: contem, caixa: caixa, cadaPonto: cadaPonto,
    chave: chave, lerChave: lerChave, normalFora: normalFora,
    esticar: esticar, moverParede: moverParede, inserirColuna: inserirColuna, MIN_COLUNA: MIN_COLUNA, pontaAuto: pontaAuto, alternativas: alternativas, motivoTexto: motivoTexto,
    definirMedida: definirMedida, medida: medida, MAX_NOTA: MAX_NOTA, reiniciar: reiniciar, livres: livres,
    obsAdicionar: obsAdicionar, obsEditar: obsEditar, obsRemover: obsRemover, obsListar: obsListar, obsContar: obsContar,
    Historico: Historico, serializar: serializar, restaurar: restaurar, lerDeco: lerDeco, MAX_DECO: MAX_DECO,
    formatar: formatar, formatarArea: formatarArea, ler: ler
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Planta.modelo;
})(typeof window !== 'undefined' ? window : globalThis);
