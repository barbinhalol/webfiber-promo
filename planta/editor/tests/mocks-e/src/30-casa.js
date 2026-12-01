
/* =====================================================================================================
   4. A CASA: do estado para as malhas (paredes com vãos, pisos, tetos, esquadrias, escada, guardas, móveis)
   ===================================================================================================== */
function graus(tx, ty) { return Math.atan2(ty, tx) * 180 / Math.PI; }
function construirCasa(estado) {
  var base = Planta.BASE || {}, T = base.T || 0.15, andares = ((estado && estado.andares) || []).slice(0, 2), O = new Obra(), an = [], k;
  for (k = 0; k < andares.length; k++) an.push(analisarAndar(andares[k] || {}, T));
  var esc = an.length > 1 ? analisarEscada(andares[0], andares[1], an[0], an[1]) : null;
  var casa = { an: an, esc: esc, T: T, obra: O, lampadas: [], colisao: [], luz: [], blocos: [], decks: [], espelhos: [], paredoes: [], mobilia: [], folgas: [], itens: [], tintas: [], apoios: [[], [], []], piscina: null, cobertura: null };
  an.forEach(function (A, i) { casa.colisao[i] = A.colisao.slice(); casa.luz[i] = A.luz.slice(); casa.decks[i] = []; casa.blocos[i] = []; });
  function zDe(i) { return i * ALT.andar; }
  if (esc && esc.sob && (esc.sob.leque || esc.sob.lance.length)) (function () {      // base 3: a luz da sala chega à escada toda; quem fecha é a parede atrás do lance
    var r = { x0: Math.min(esc.B2.x0, esc.C.x0) + 0.004, y0: Math.min(esc.B2.y0, esc.C.y0) + 0.004, x1: Math.max(esc.B2.x1, esc.C.x1) - 0.004, y1: Math.max(esc.B2.y1, esc.C.y1) - 0.004 }, out = [];
    casa.luz[0].forEach(function (g) {
      var dx = g[2] - g[0], dy = g[3] - g[1], t0 = 0, t1 = 1, k, p, q, c = [[-dx, g[0] - r.x0], [dx, r.x1 - g[0]], [-dy, g[1] - r.y0], [dy, r.y1 - g[1]]], fora = false;
      for (k = 0; k < 4; k++) { p = c[k][0]; q = c[k][1]; if (Math.abs(p) < 1e-9) { if (q < 0) fora = true; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p); }
      if (fora || t0 >= t1) { out.push(g); return; }
      if (t0 * hyp(dx, dy) > 0.02) out.push([g[0], g[1], g[0] + dx * t0, g[1] + dy * t0]);
      if ((1 - t1) * hyp(dx, dy) > 0.02) out.push([g[0] + dx * t1, g[1] + dy * t1, g[2], g[3]]);
    });
    casa.luz[0] = out;
  })();
  function retSeg(r, dest) { dest.push([r.x0, r.y0, r.x1, r.y0], [r.x1, r.y0, r.x1, r.y1], [r.x1, r.y1, r.x0, r.y1], [r.x0, r.y1, r.x0, r.y0]); }
  function ocupado(i, x, y, folga) {                                // parede ou móvel alto neste ponto?
    if (an[i].solido(x, y)) return true;
    for (var j = 0, b; j < casa.blocos[i].length; j++) { b = casa.blocos[i][j]; if (b.poli ? pontoEmPoli(b.poli, x, y) : noRet(b, x, y, -(folga || 0))) return true; }
    return false;
  }

  /* ---------- pisos, tetos e cobertura ---------- */
  function uvPiso(ch, ox, oy) {
    var e = ESC[ch], q = Math.SQRT1_2;
    if (ch === 'pvar') return function (x, y) { return [(x + y) * q * e, (y - x) * q * e]; };
    return function (x, y) { return [(x - ox) * e, (y - oy) * e]; };
  }
  function pisos(A, i) {
    var zb = zDe(i), temCima = i + 1 < an.length;
    A.comodos.forEach(function (c) {
      var ch = c.piso === 30 ? 'p30' : c.piso === 0 ? 'liso' : 'p40', chao = [c.pts], teto = [c.pts], topo = [c.capa];
      if (!c.interno) A.comodos.forEach(function (o) { if (o.interno) { chao = menosRet(chao, o.fcx); teto = menosRet(teto, o.fcx); } });
      if (esc && i === 1) esc.vao.forEach(function (r) { chao = menosRet(chao, r); });
      if (esc && i === 0) { esc.vao.forEach(function (r) { teto = menosRet(teto, r); }); teto = menosRet(teto, esc.B2); }   // sob o 2º lance o teto é o forro da escada
      var fs = esc && i === 1 && esc.forroSup && esc.forroSup.reg === c.id ? esc.forroSup : null, rb;
      if (fs) {                                                      // forro rebaixado por cima do vão e do corredor (fotos): chapa mais baixa e a testeira
        rb = { x0: Math.max(fs.ret.x0, c.cx.x0), y0: Math.max(fs.ret.y0, c.cx.y0), x1: Math.min(fs.ret.x1, c.cx.x1), y1: Math.min(fs.ret.y1, c.cx.y1) };
        teto = menosRet(teto, rb); O.de('teto').chapa(retPts(rb), zb + fs.z, false, uvPiso('pint', 0, 0));
        O.de('teto').pano(fs.borda[0][0], fs.borda[0][1], fs.borda[1][0], fs.borda[1][1], zb + fs.z, zb + ALT.pe, zb + fs.z, zb + ALT.pe, -esc.u2[0], -esc.u2[1], ESC.pint, 0, zb);
      }
      chao.forEach(function (p) { O.de(ch).chapa(p, zb, true, uvPiso(ch, 0, 0.9)); });
      teto.forEach(function (p) { O.de('teto').chapa(p, zb + ALT.pe, false, uvPiso('pint', 0, 0)); });
      if (i > 0) {                                                   // lado de baixo da laje, só onde o andar de cima passa do de baixo (balanço)
        var sub = [c.capa]; an[i - 1].comodos.forEach(function (o) { sub = menosRet(sub, o.fcx); });
        sub.forEach(function (p) { O.de('conc').chapa(p, zb - ALT.laje + 0.004, false, uvPiso('conc', 0, 0)); });
      }
      if (temCima) an[i + 1].comodos.forEach(function (o) { topo = menosRet(topo, o.fcx); });
      topo.forEach(function (p) { O.de('conc').chapa(p, zb + ALT.andar - (temCima ? 0.03 : 0), true, uvPiso('conc', 0, 0)); });
    });
    A.areas.forEach(function (a) {
      var ch = a.tipo === 'terraco' ? 'ppedra' : 'pvar';
      O.de(ch).chapa(a.pts, zb, true, uvPiso(ch, a.cx.x0, a.cx.y0));
      O.de('conc').chapa(a.pts, zb - ALT.laje + 0.02 - (i ? 0 : 0.15), false, uvPiso('conc', 0, 0));          // lado de baixo da laje
      if (a.tipo === 'varanda') {                                    // a varanda é coberta (fotos): forro branco e a laje por cima
        a.coberta = true;
        O.de('teto').chapa(a.pts, zb + ALT.pe, false, uvPiso('pint', 0, 0)); O.de('conc').chapa(a.pts, zb + ALT.andar - 0.035, true, uvPiso('conc', 0, 0));
      }
    });
    if (!temCima && A.comodos.length) {                              // beiral da cobertura
      var cx = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      A.comodos.forEach(function (c) { cx.x0 = Math.min(cx.x0, c.fcx.x0); cx.y0 = Math.min(cx.y0, c.fcx.y0); cx.x1 = Math.max(cx.x1, c.fcx.x1); cx.y1 = Math.max(cx.y1, c.fcx.y1); });
      casa.cobertura = { x0: cx.x0 - 0.25, y0: cx.y0 - 0.02, x1: cx.x1 + 0.25, y1: cx.y1 + 0.25, z0: zb + ALT.andar, z1: zb + ALT.andar + 0.13 };
      O.de('guarda').caixa(casa.cobertura.x0, casa.cobertura.y0, casa.cobertura.z0, casa.cobertura.x1, casa.cobertura.y1, casa.cobertura.z1, ESC.pint);
    }
  }

  /* ---------- paredes: cada face vira panos verticais, recortados nos vãos ---------- */
  function topoFace(f, s, zT, i) {                                   // debaixo do 2º lance a parede para no forro da escada
    if (i !== 0 || !esc || !f.frente) return zT;
    var x = f.a[0] + f.tx * s, y = f.a[1] + f.ty * s;
    if (noRet(pegada, x, y, -0.004)) {                                // base 3: parede que atravessa a escada por dentro (a escada passa por cima de outros cômodos)
      if (noRet(esc.C, x, y) || f.frente === esc.cm) return -9;      // no leque não sobra nada dela acima do piso; e a do próprio cômodo da escada fica toda dentro do vão fechado debaixo do lance
      return Math.max(0.3, Math.min(zT, esc.forro(esc.s2(x, y)) - (f.frente === esc.cm ? 0.03 : 0)));
    }
    if (noRet(esc.B2, x - f.nx * T / 2, y - f.ny * T / 2) || (f.frente.interno && noRet(esc.B2, x + f.nx * 0.04, y + f.ny * 0.04)))   // parede debaixo do lance, ou parede do cômodo que fica debaixo dele (o azulejo do lavabo não sobe pela escada)
      return Math.max(0.3, Math.min(zT, esc.forro(esc.s2(x, y)) - 0.03));                                                          // a faixa em dente de serra cobre o encontro
    return zT;
  }
  var pegada = esc ? { x0: Math.min(esc.B2.x0, esc.C.x0), y0: Math.min(esc.B2.y0, esc.C.y0), x1: Math.max(esc.B2.x1, esc.C.x1), y1: Math.max(esc.B2.y1, esc.C.y1) } : null;   // leque + 2º lance
  /* fachada do andar de cima: onde não há parede do andar de baixo por baixo dela (balanço), desce até cobrir a borda da laje */
  function apoiada(i, x, y) { return i < 1 || an[i - 1].solido(x, y) || !!an[i - 1].comodoEm(x, y); }
  function paredes(A, i) {
    var zb = zDe(i);
    A.faces.forEach(function (f) {
      var ext = !f.frente, ch = ext ? 'pext' : f.frente.piso === 0 ? 'azulB' : f.frente.piso === 30 ? 'azul' : 'pint', m = O.de(ch), e = ESC[ch];
      var pmx = (f.a[0] + f.b[0]) / 2 + f.nx * 0.12, pmy = (f.a[1] + f.b[1]) / 2 + f.ny * 0.12, daArea = ext && !!A.areaEm(pmx, pmy);   // fachada que dá para a varanda/terraço
      var zA = ext ? (i === 0 ? -0.3 : zb) : zb - (i ? ALT.laje : 0), zT = ext ? zb + ALT.andar : zb + ALT.pe;
      var u0 = f.a[0] * f.tx + f.a[1] * f.ty, cortes = [0, f.comp], j, n, s0, s1, sm, o, t0, t1, ax, ay, bx, by, vIni = m.n;
      f.vaos.forEach(function (q) { cortes.push(q.s0, q.s1); });
      if (i === 0 && esc && !ext) [[esc.B2.x0, 0], [esc.B2.x1, 0], [esc.B2.y0, 1], [esc.B2.y1, 1], [esc.C.x0, 0], [esc.C.x1, 0], [esc.C.y0, 1], [esc.C.y1, 1]].forEach(function (Lr) {
        var tt = Lr[1] ? f.ty : f.tx, s; if (Math.abs(tt) < 1e-6) return;
        [0, -0.004, 0.004].forEach(function (dq) { s = (Lr[0] + dq - f.a[Lr[1]]) / tt; if (s > 0.002 && s < f.comp - 0.002) cortes.push(s); });     // ± 4 mm: a parede que é a própria borda da escada fica de fora do recorte
      });
      if (ext && i > 0) { var sq, ap0 = apoiada(i, f.a[0] - f.nx * T / 2, f.a[1] - f.ny * T / 2), ap1;       // onde o apoio de baixo começa e acaba
        for (sq = 0.05; sq < f.comp; sq += 0.05) { ap1 = apoiada(i, f.a[0] + f.tx * sq - f.nx * T / 2, f.a[1] + f.ty * sq - f.ny * T / 2); if (ap1 !== ap0) { cortes.push(sq - 0.025); ap0 = ap1; } } }
      cortes.sort(function (p, q) { return p - q; });
      if (i === 0 && esc && !ext) {                                    // sobra menos de um palmo de parede à vista (o resto ficou dentro da escada): não é parede
        var visto = 0; for (j = 0; j + 1 < cortes.length; j++) if (topoFace(f, (cortes[j] + cortes[j + 1]) / 2, zT, i) > zA + 0.01) visto += cortes[j + 1] - cortes[j];
        if (visto < 0.08) return;
      }
      for (j = 0; j + 1 < cortes.length; j++) {
        s0 = cortes[j]; s1 = cortes[j + 1]; if (s1 - s0 < 0.002) continue;
        sm = (s0 + s1) / 2; o = null;
        for (n = 0; n < f.vaos.length; n++) if (sm > f.vaos[n].s0 && sm < f.vaos[n].s1) o = f.vaos[n];
        t0 = topoFace(f, s0 + 0.001, zT, i); t1 = topoFace(f, s1 - 0.001, zT, i);
        if (Math.max(t0, t1) <= zA + 0.01) continue;                    // parede que não existe aqui (por dentro do leque da escada)
        ax = f.a[0] + f.tx * s0; ay = f.a[1] + f.ty * s0; bx = f.a[0] + f.tx * s1; by = f.a[1] + f.ty * s1;
        var zA2 = ext && i > 0 && !apoiada(i, f.a[0] + f.tx * sm - f.nx * T / 2, f.a[1] + f.ty * sm - f.ny * T / 2) ? zb - ALT.laje : zA;
        if (!o) m.pano(ax, ay, bx, by, zA2, t0, zA2, t1, f.nx, f.ny, e, u0 + s0, zb);
        else {
          if (zb + o.v.z0 > zA2 + 0.002) m.pano(ax, ay, bx, by, zA2, zb + o.v.z0, zA2, zb + o.v.z0, f.nx, f.ny, e, u0 + s0, zb);
          if (zb + o.v.z1 < Math.min(t0, t1) - 0.002) m.pano(ax, ay, bx, by, zb + o.v.z1, t0, zb + o.v.z1, t1, f.nx, f.ny, e, u0 + s0, zb);
        }
      }
      if (m.n === vIni) return;                                        // nada desenhado: não é parede de pintar nem de pendurar
      /* unidade de pintura (etapa 2): os vértices desta face na malha do material, para trocar a cor sem remontar a casa;
         as faces de azulejo entram só para barrar o toque (não se pintam) */
      casa.tintas.push({ andar: i, reg: ext ? '#fora' : f.frente.id, a: f.a, b: f.b, n: [f.nx, f.ny], comp: f.comp, z0: zA, z1: zT, ch: ch, v0: vIni, v1: m.n, pinta: ch === 'pint' || ch === 'pext',
        vaos: f.vaos.map(function (q) { return [q.s0, q.s1, zb + q.v.z0, zb + q.v.z1]; }) });
      /* rodapé nos cômodos de piso 40 (banheiros e cozinha têm azulejo até o chão) */
      if (daArea || (!ext && f.frente.piso !== 0 && f.frente.piso !== 30)) {       // rodapé branco (por fora, a faixa de cerâmica das fotos)
        var livre = [], s = 0, r = O.de('rodape');
        f.vaos.forEach(function (q) { if (q.v.tipo === 'janela') return; var g = q.v.tipo === 'porta' ? 0.06 : 0; if (q.s0 - g - s > 0.03) livre.push([s, q.s0 - g]); s = Math.max(s, q.s1 + g); });
        if (f.comp - s > 0.03) livre.push([s, f.comp]);
        r.em(f.a[0], f.a[1], zb, graus(f.tx, f.ty));
        livre.forEach(function (q) { if (topoFace(f, (q[0] + q[1]) / 2, 9, i) > 0.5) r.caixa(q[0], 0, 0, q[1], 0.013, 0.075, 1, 1 | 2 | 8 | 32); });
        r.em();
      }
      /* roda-teto de gesso (meia-cana chanfrada) no encontro da parede com o teto */
      if (!ext && topoFace(f, 0.001, zT, i) >= zT && topoFace(f, f.comp - 0.001, zT, i) >= zT && topoFace(f, f.comp / 2, zT, i) >= zT) {
        var gs = O.de('teto'), h0 = ALT.pe - 0.055, h1 = ALT.pe - 0.012, d1 = 0.012, d2 = 0.05;
        gs.em(f.a[0], f.a[1], zb, graus(f.tx, f.ty));
        gs.face([0, d1, h0], [f.comp, d1, h0], [f.comp, d1, h0 - 0.02], [0, d1, h0 - 0.02], [0, 1, 0], ESC.pint);
        gs.face([0, d1, h0], [f.comp, d1, h0], [f.comp, d2, h1], [0, d2, h1], [0, 1, -1], ESC.pint);
        gs.face([0, d2, h1], [f.comp, d2, h1], [f.comp, d2, ALT.pe], [0, d2, ALT.pe], [0, 1, 0], ESC.pint);
        gs.face([0, 0, h0 - 0.02], [f.comp, 0, h0 - 0.02], [f.comp, d1, h0 - 0.02], [0, d1, h0 - 0.02], [0, 0, -1], ESC.pint);
        gs.em();
      }
    });
  }

  /* ---------- vãos: requadro, soleira/peitoril e esquadria ---------- */
  function puxador(m, x, y0, esp) {                                  // maçaneta de alavanca nas duas faces da folha (x ao longo da folha, y a espessura)
    [[y0 + esp, 1], [y0, -1]].forEach(function (q) {
      var y = q[0], s = q[1];
      m.caixa(x - 0.024, Math.min(y, y + s * 0.007), 0.972, x + 0.024, Math.max(y, y + s * 0.007), 1.028, 1);
      m.caixa(x - 0.008, Math.min(y, y + s * 0.05), 0.992, x + 0.008, Math.max(y, y + s * 0.05), 1.008, 1);
      m.caixa(x - 0.12, Math.min(y + s * 0.036, y + s * 0.05), 0.992, x + 0.008, Math.max(y + s * 0.036, y + s * 0.05), 1.008, 1);
    });
  }
  function porta(v, i, loc) {
    if (v.ab.vao) { (casa.portasAbertas = casa.portasAbertas || {})[v.id] = -1; return; }       // vão sem folha (base 3): só o requadro e a soleira, que já foram feitos
    var zb = zDe(i), L = v.larg, d0 = v.d0, d1 = v.d1, z1 = v.z1, e = 0.022, f = 0.012, ab = v.ab, chF = v.trancada ? 'mad' : 'laca', em = v.trancada ? ESC.mad : 1, A = loc(O.de(chF));
    /* marco (forra o requadro) e guarnição nas duas faces */
    A.bloco(0, d0 - f, 0, e, d1 + f, z1, 0.003, em, true); A.bloco(L - e, d0 - f, 0, L, d1 + f, z1, 0.003, em, true); A.bloco(e, d0 - f, z1 - e, L - e, d1 + f, z1, 0.003, em);
    [d1, d0 - f].forEach(function (y) {
      A.bloco(-0.055, y, 0, -0.001, y + f, z1 + 0.055, 0.003, em, true); A.bloco(L + 0.001, y, 0, L + 0.055, y + f, z1 + 0.055, 0.003, em, true); A.bloco(-0.001, y, z1 + 0.001, L + 0.001, y + f, z1 + 0.055, 0.003, em);
    });
    A.em();
    /* folha: gira na ponta `dob` e abre para o lado `lado` (mesma regra do croqui: parede horizontal -> y + lado; vertical -> x + lado) */
    var dobB = ab.dob === 'b', hx = dobB ? L - e - 0.003 : e + 0.003, Lf = L - 2 * e - 0.006, esp = 0.036, hz = z1 - e - 0.006;
    var horiz = Math.abs(v.ty) < 0.02, vert = Math.abs(v.tx) < 0.02, lado = ab.lado === -1 ? -1 : 1;
    var D = horiz ? [0, lado] : vert ? [lado, 0] : [v.nx * lado, v.ny * lado], sl = D[0] * v.nx + D[1] * v.ny >= 0 ? 1 : -1, ys = sl > 0 ? d1 : d0;
    var H = [v.a[0] + v.tx * hx + v.nx * ys, v.a[1] + v.ty * hx + v.ny * ys], tc = dobB ? [-v.tx, -v.ty] : [v.tx, v.ty], Dn = [v.nx * sl, v.ny * sl];
    var cz = tc[0] * Dn[1] - tc[1] * Dn[0] >= 0 ? 1 : -1, a0 = graus(tc[0], tc[1]), abre = 0;      // cz > 0: abre girando no sentido anti-horário
    if (v.trancada) casa.colisao[i].push([v.a[0], v.a[1], v.b[0], v.b[1]]);                         // porta de entrada: fechada
    else {
      /* 88° como no croqui; se a folha cair em cima de um móvel ou ficar solta no meio da passagem, tenta encostada na parede (172°), 135° e 60° */
      /* e a folha aberta não pode ficar na frente de OUTRA porta (a do lavabo tapava a de entrada): nesse caso fica entreaberta (20°) */
      var cand = [88, 172, 135, 60, 45, 20], melhor = null, c, q, a, dx, dy, bate, solta, px, py;
      var naFrenteDeOutra = function (x, y) {
        return an[i].vaos.some(function (o) {
          if (o === v || o.tipo === 'janela') return false;
          var s = (x - o.a[0]) * o.tx + (y - o.a[1]) * o.ty, dn = (x - o.a[0]) * o.nx + (y - o.a[1]) * o.ny;
          return s > 0.03 && s < o.larg - 0.03 && Math.abs(dn) < 0.95;
        });
      };
      for (c = 0; c < cand.length && melhor === null; c++) {
        a = (a0 + cz * cand[c]) * Math.PI / 180; dx = Math.cos(a); dy = Math.sin(a); bate = false;
        for (q = 0.22; q <= 1.001; q += 0.13) if (ocupado(i, H[0] + dx * Lf * q, H[1] + dy * Lf * q, 0.05) || (cand[c] > 20 && q > 0.3 && naFrenteDeOutra(H[0] + dx * Lf * q, H[1] + dy * Lf * q))) bate = true;
        if (bate) continue;
        solta = true;
        [[1.12, 0], [1.25, 0], [1.42, 0], [0.9, 0.16], [0.9, -0.16], [0.9, 0.3], [0.9, -0.3]].forEach(function (o) {
          px = H[0] + dx * Lf * o[0] - dy * o[1]; py = H[1] + dy * Lf * o[0] + dx * o[1]; if (ocupado(i, px, py, 0)) solta = false;
        });
        if (cand[c] === 88 && solta) continue;
        melhor = cand[c];
      }
      abre = melhor === null ? 88 : melhor;
    }
    (casa.portasAbertas = casa.portasAbertas || {})[v.id] = abre;       // para conferir nos testes
    var F = O.de(chF).em(H[0], H[1], zb, a0 + cz * abre), M = O.de('inox').em(H[0], H[1], zb, a0 + cz * abre), y0 = cz > 0 ? -esp : 0;
    F.bloco(0, y0, 0.008, Lf, y0 + esp, hz, 0.003, em);
    if (v.trancada) {                                                // porta de entrada: madeira com frisos horizontais e puxador vertical comprido
      var Nf = O.de('nogueira').em(H[0], H[1], zb, a0), k;
      for (k = 1; k < 5; k++) { Nf.caixa(0.012, y0 - 0.0015, hz * k / 5 - 0.004, Lf - 0.012, y0, hz * k / 5 + 0.004, 1); Nf.caixa(0.012, y0 + esp, hz * k / 5 - 0.004, Lf - 0.012, y0 + esp + 0.0015, hz * k / 5 + 0.004, 1); }
      Nf.em();
      [[y0 + esp, 1], [y0, -1]].forEach(function (q) {
        var y = q[0], sg = q[1], x = Lf - 0.11;
        M.caixa(x - 0.012, Math.min(y + sg * 0.045, y + sg * 0.07), 0.72, x + 0.012, Math.max(y + sg * 0.045, y + sg * 0.07), 1.62, 1);
        [0.82, 1.52].forEach(function (z) { M.caixa(x - 0.008, Math.min(y, y + sg * 0.05), z - 0.008, x + 0.008, Math.max(y, y + sg * 0.05), z + 0.008, 1); });
      });
    } else puxador(M, Lf - 0.065, y0, esp);
    F.em(); M.em();
  }
  function folhaVidro(al, vd, x0, x1, y, zA, zB, mont, esp, travessa) {   // folha de alumínio com vidro, no referencial do vão; travessa = altura da barra do meio
    al.caixa(x0, y - esp / 2, zA, x0 + mont, y + esp / 2, zB, 1); al.caixa(x1 - mont, y - esp / 2, zA, x1, y + esp / 2, zB, 1);
    al.caixa(x0 + mont, y - esp / 2, zA, x1 - mont, y + esp / 2, zA + mont, 1); al.caixa(x0 + mont, y - esp / 2, zB - mont, x1 - mont, y + esp / 2, zB, 1);
    if (travessa) al.caixa(x0 + mont, y - esp / 2, travessa - mont / 2, x1 - mont, y + esp / 2, travessa + mont / 2, 1);
    vd.quad([x0 + mont, y, zA + mont], [x1 - mont, y, zA + mont], [x1 - mont, y, zB - mont], [x0 + mont, y, zB - mont], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  /* moldura branca por fora (como nas fotos da varanda e do terraço): só nas faces viradas para fora do apartamento */
  function molduraFora(v, loc, z0, z1, comBase) {
    var m = loc(O.de('laca')), L = v.larg, w = 0.085, f = 0.022;
    [[v.ladoP, v.d1, 1], [v.ladoN, v.d0, -1]].forEach(function (o) {
      if (o[0] && o[0].comodo) return;
      var ya = o[2] > 0 ? o[1] : o[1] - f, yb = ya + f;
      m.caixa(-w, ya, z0 - (comBase ? w : 0), 0, yb, z1 + w, 1); m.caixa(L, ya, z0 - (comBase ? w : 0), L + w, yb, z1 + w, 1); m.caixa(0, ya, z1, L, yb, z1 + w, 1);
    });
    m.em();
  }
  function correr(v, i, loc) {
    var L = v.larg, z1 = v.z1, al = loc(O.de('alu')), vd = loc(O.de('vidroFume')), p = 0.045, pr = 0.055, w = (L - 2 * p) / 2 + 0.03;
    al.caixa(0, -pr, 0, p, pr, z1, 1); al.caixa(L - p, -pr, 0, L, pr, z1, 1); al.caixa(p, -pr, z1 - p, L - p, pr, z1, 1); al.caixa(p, -pr, 0, L - p, pr, 0.02, 1);
    folhaVidro(al, vd, p, p + w, -0.026, 0.02, z1 - p, 0.05, 0.028, 1.02);                    // folha fixa
    folhaVidro(al, vd, p + 0.05, p + 0.05 + w, 0.026, 0.02, z1 - p, 0.05, 0.028, 1.02);       // a outra folha correu para cima da fixa: metade do vão fica aberta
    O.de('ferro').em(v.a[0], v.a[1], zDe(i), graus(v.tx, v.ty)).caixa(p + 0.05 + w - 0.036, 0.04, 0.96, p + 0.05 + w - 0.014, 0.052, 1.1, 1); O.de('ferro').em();
    al.em(); vd.em();
    if (v.externa) molduraFora(v, loc, 0, z1, false);
    casa.colisao[i].push([v.a[0], v.a[1], v.a[0] + v.tx * v.q0, v.a[1] + v.ty * v.q0]);    // a metade com vidro barra a passagem
  }
  function janela(v, i, loc) {
    var L = v.larg, z0 = v.z0, z1 = v.z1, al = loc(O.de('alu')), vd = loc(O.de('vidro')), p = 0.035, pr = 0.045, m;
    al.caixa(0, -pr, z0, p, pr, z1, 1); al.caixa(L - p, -pr, z0, L, pr, z1, 1); al.caixa(p, -pr, z1 - p, L - p, pr, z1, 1); al.caixa(p, -pr, z0, L - p, pr, z0 + p, 1);
    if (L >= ALT.janelinhaLarg) { m = L / 2; folhaVidro(al, vd, p, m + 0.02, -0.02, z0 + p, z1 - p, 0.035, 0.024); folhaVidro(al, vd, m - 0.02, L - p, 0.02, z0 + p, z1 - p, 0.035, 0.024); }
    else folhaVidro(al, vd, p, L - p, 0, z0 + p, z1 - p, 0.03, 0.024);
    al.em(); vd.em();
    if (v.externa) molduraFora(v, loc, z0, z1, true);
  }
  function vaosDe(A, i) {
    var zb = zDe(i);
    A.vaos.forEach(function (v) {
      var L = v.larg, d0 = v.d0, d1 = v.d1, z0 = v.z0, z1 = v.z1, ang = graus(v.tx, v.ty), P = O.de('pint'), ep = ESC.pint, es = ESC.gran;
      function loc(m) { return m.em(v.a[0], v.a[1], zb, ang); }
      loc(P);
      P.quad([0, d0, z0], [0, d1, z0], [0, d1, z1], [0, d0, z1], [1, 0, 0], [[d0 * ep, z0 * ep], [d1 * ep, z0 * ep], [d1 * ep, z1 * ep], [d0 * ep, z1 * ep]]);
      P.quad([L, d0, z0], [L, d1, z0], [L, d1, z1], [L, d0, z1], [-1, 0, 0], [[d0 * ep, z0 * ep], [d1 * ep, z0 * ep], [d1 * ep, z1 * ep], [d0 * ep, z1 * ep]]);
      P.quad([0, d0, z1], [L, d0, z1], [L, d1, z1], [0, d1, z1], [0, 0, -1], [[0, d0 * ep], [L * ep, d0 * ep], [L * ep, d1 * ep], [0, d1 * ep]]);
      P.em();
      var S = loc(O.de('soleira'));
      if (v.tipo === 'janela') S.bloco(-0.015, d0 - 0.025, z0 - 0.03, L + 0.015, d1 + 0.025, z0, 0.005, es);
      else S.quad([0, d0, 0.004], [L, d0, 0.004], [L, d1, 0.004], [0, d1, 0.004], [0, 0, 1], [[0, d0 * es], [L * es, d0 * es], [L * es, d1 * es], [0, d1 * es]]);
      S.em();
      if (v.tipo === 'porta') porta(v, i, loc); else if (v.tipo === 'correr') correr(v, i, loc); else janela(v, i, loc);
    });
  }

  /* ---------- guardas: mureta, vidro, parede de pedra, parede alta (polilinhas com cantos em meia-esquadria) ---------- */
  function faixa(pts, esp) {                                         // contornos esquerdo e direito de uma polilinha
    var n = pts.length, L = [], R = [], i, a, b, c, d1x, d1y, d2x, d2y, l, mx, my, k;
    for (i = 0; i < n; i++) {
      a = pts[Math.max(0, i - 1)]; b = pts[i]; c = pts[Math.min(n - 1, i + 1)];
      d1x = b[0] - a[0]; d1y = b[1] - a[1]; l = hyp(d1x, d1y); if (l < 1e-6) { d1x = c[0] - b[0]; d1y = c[1] - b[1]; l = hyp(d1x, d1y) || 1; } d1x /= l; d1y /= l;
      d2x = c[0] - b[0]; d2y = c[1] - b[1]; l = hyp(d2x, d2y); if (l < 1e-6) { d2x = d1x; d2y = d1y; l = 1; } d2x /= l; d2y /= l;
      mx = -(d1y + d2y); my = d1x + d2x; l = hyp(mx, my) || 1; mx /= l; my /= l;
      k = (esp / 2) / Math.max(0.35, mx * -d1y + my * d1x);
      L.push([b[0] + mx * k, b[1] + my * k]); R.push([b[0] - mx * k, b[1] - my * k]);
    }
    return { L: L, R: R };
  }
  function muro(pts, zA, zB, esp, ch, chCapa, capaAlt, capaSobra) {
    var F = faixa(pts, esp), m = O.de(ch), e = ESC[ch] || 1, u = 0, i, l, n = pts.length, C, ec;
    for (i = 0; i + 1 < n; i++) {
      l = hyp(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      m.pano(F.L[i][0], F.L[i][1], F.L[i + 1][0], F.L[i + 1][1], zA, zB, zA, zB, -(pts[i + 1][1] - pts[i][1]) / l, (pts[i + 1][0] - pts[i][0]) / l, e, u, zA);
      m.pano(F.R[i][0], F.R[i][1], F.R[i + 1][0], F.R[i + 1][1], zA, zB, zA, zB, (pts[i + 1][1] - pts[i][1]) / l, -(pts[i + 1][0] - pts[i][0]) / l, e, u, zA);
      u += l;
    }
    m.face([F.L[0][0], F.L[0][1], zA], [F.R[0][0], F.R[0][1], zA], [F.R[0][0], F.R[0][1], zB], [F.L[0][0], F.L[0][1], zB], [pts[0][0] - pts[1][0], pts[0][1] - pts[1][1], 0], e);
    m.face([F.L[n - 1][0], F.L[n - 1][1], zA], [F.R[n - 1][0], F.R[n - 1][1], zA], [F.R[n - 1][0], F.R[n - 1][1], zB], [F.L[n - 1][0], F.L[n - 1][1], zB], [pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1], 0], e);
    if (!chCapa) { for (i = 0; i + 1 < n; i++) m.face([F.L[i][0], F.L[i][1], zB], [F.L[i + 1][0], F.L[i + 1][1], zB], [F.R[i + 1][0], F.R[i + 1][1], zB], [F.R[i][0], F.R[i][1], zB], [0, 0, 1], e); return; }
    C = faixa(pts, esp + 2 * capaSobra); m = O.de(chCapa); ec = ESC[chCapa] || 1;
    for (i = 0; i + 1 < n; i++) {
      var a = [C.L[i][0], C.L[i][1]], b = [C.L[i + 1][0], C.L[i + 1][1]], c = [C.R[i + 1][0], C.R[i + 1][1]], d = [C.R[i][0], C.R[i][1]], z2 = zB + capaAlt;
      m.face([a[0], a[1], z2], [b[0], b[1], z2], [c[0], c[1], z2], [d[0], d[1], z2], [0, 0, 1], ec);
      m.face([a[0], a[1], zB], [b[0], b[1], zB], [c[0], c[1], zB], [d[0], d[1], zB], [0, 0, -1], ec);
      m.face([a[0], a[1], zB], [b[0], b[1], zB], [b[0], b[1], z2], [a[0], a[1], z2], [a[0] - d[0], a[1] - d[1], 0], ec);
      m.face([d[0], d[1], zB], [c[0], c[1], zB], [c[0], c[1], z2], [d[0], d[1], z2], [d[0] - a[0], d[1] - a[1], 0], ec);
      if (i === 0) m.face([a[0], a[1], zB], [d[0], d[1], zB], [d[0], d[1], z2], [a[0], a[1], z2], [pts[0][0] - pts[1][0], pts[0][1] - pts[1][1], 0], ec);
      if (i === n - 2) m.face([b[0], b[1], zB], [c[0], c[1], zB], [c[0], c[1], z2], [b[0], b[1], z2], [pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1], 0], ec);
    }
  }
  function guardaVidro(pts, zb) {                                    // vidro esverdeado entre montantes, com corrimão de alumínio branco
    var vd = O.de('vidroVerde'), ix = O.de('laca'), i, a, b, l, tx, ty, n, j, s0, s1, ang;
    muro(pts, zb - (zb > 0 ? ALT.laje : 0.3), zb + 0.07, 0.12, 'mureta', 'soleira', 0.02, 0.012);
    for (i = 0; i + 1 < pts.length; i++) {
      a = pts[i]; b = pts[i + 1]; l = hyp(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue; tx = (b[0] - a[0]) / l; ty = (b[1] - a[1]) / l; ang = graus(tx, ty);
      n = Math.max(1, Math.round(l / 1.25)); vd.em(a[0], a[1], zb, ang); ix.em(a[0], a[1], zb, ang);
      for (j = 0; j < n; j++) {
        s0 = l * j / n + 0.035; s1 = l * (j + 1) / n - 0.035;
        vd.quad([s0, 0, 0.13], [s1, 0, 0.13], [s1, 0, ALT.vidro - 0.07], [s0, 0, ALT.vidro - 0.07], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        ix.caixa(s0, -0.012, 0.11, s1, 0.012, 0.135, 1); ix.caixa(s0, -0.012, ALT.vidro - 0.075, s1, 0.012, ALT.vidro - 0.05, 1);
      }
      for (j = 0; j <= n; j++) ix.caixa(l * j / n - 0.024, -0.024, 0.09, l * j / n + 0.024, 0.024, ALT.vidro - 0.03, 1);
      vd.em(); ix.em();
      ix.tubo([a[0], a[1], zb + ALT.vidro], [b[0], b[1], zb + ALT.vidro], 0.036, 12);
    }
  }
  /* ponta de varanda fechada: o croqui marca "vidro" até a parede do prédio, mas nas fotos o último trecho, curto e encostado
     na parede, é parede cheia (é onde ficam as arandelas e o sofá de fibra). Devolve os trechos com o tipo que vale. */
  function trechosDe(A, g) {
    var pts = g.pts, n = pts.length, out = [], k, fim, a, b, l, toca;
    if (g.tipo !== 'vidro' || n < 3) return [{ tipo: g.tipo, pts: pts }];
    function curto(i0, i1, ponta) {
      a = pts[i0]; b = pts[i1]; l = hyp(b[0] - a[0], b[1] - a[1]); if (l > 2.0 || l < 0.4) return false;       // base 3: a ponta da varanda mede 1,86 m (continua fechada, como nas fotos)
      var e = pts[ponta], dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l, s = ponta === i1 ? 1 : -1;
      toca = A.solido(e[0] + dx * s * 0.05, e[1] + dy * s * 0.05) || A.solido(e[0] + dx * s * 0.05 - dy * 0.05, e[1] + dy * s * 0.05 + dx * 0.05) || A.solido(e[0] + dx * s * 0.05 + dy * 0.05, e[1] + dy * s * 0.05 - dx * 0.05);
      return toca;
    }
    k = curto(0, 1, 0) ? 1 : 0; fim = curto(n - 2, n - 1, n - 1) ? n - 2 : n - 1;
    if (k) out.push({ tipo: 'parede', pts: [pts[0], pts[1]], ponta: true });
    if (fim > k) out.push({ tipo: 'vidro', pts: pts.slice(k, fim + 1) });
    if (fim < n - 1) out.push({ tipo: 'parede', pts: [pts[n - 2], pts[n - 1]], ponta: true });
    return out;
  }
  function guardas(A, i) {
    var zb = zDe(i), saia = zb - (i ? ALT.laje : 0.3);                 // a guarda desce para cobrir a borda da laje (sem invadir o cômodo de baixo)
    (A.andar.guardas || []).forEach(function (g0) {
      if (!g0 || !g0.pts || g0.pts.length < 2) return;
      var coberta = null, pm = g0.pts[0], q = g0.pts[1], mx = (pm[0] + q[0]) / 2, my = (pm[1] + q[1]) / 2;
      A.areas.forEach(function (ar) { if (ar.coberta && distPoli(ar.pts, mx, my) < 0.2) coberta = ar; });
      trechosDe(A, g0).forEach(function (g) {
        var alto = coberta ? zb + ALT.pe : 0;                          // em área coberta, parede vai até o teto
        if (g.tipo === 'vidro') guardaVidro(g.pts, zb);
        else if (g.tipo === 'pedra') muro(g.pts, saia, alto || zb + ALT.pedra, 0.2, 'pedra', alto ? null : 'soleira', 0.04, 0.02);
        else if (g.tipo === 'parede') { muro(g.pts, saia, alto || zb + ALT.parede, 0.15, 'pext', alto ? null : 'conc', 0.04, 0.015); casa.paredoes.push({ pts: g.pts, andar: i, topo: alto || zb + ALT.parede, coberta: !!alto, ponta: !!g.ponta }); }
        else muro(g.pts, saia, zb + ALT.mureta - 0.03, 0.12, 'mureta', 'soleira', 0.03, 0.022);
        for (var j = 0; j + 1 < g.pts.length; j++) {
          casa.colisao[i].push([g.pts[j][0], g.pts[j][1], g.pts[j + 1][0], g.pts[j + 1][1]]);
          if (g.tipo === 'pedra' || g.tipo === 'parede') casa.luz[i].push([g.pts[j][0], g.pts[j][1], g.pts[j + 1][0], g.pts[j + 1][1]]);
        }
      });
      if (coberta) muro(g0.pts, zb + ALT.pe - 0.28, zb + ALT.andar, 0.16, 'mureta');   // viga de borda da laje que cobre a varanda
    });
  }

  /* ---------- escada (como na foto): degraus e espelhos de cerâmica com fita antiderrapante, fechada em branco por baixo,
     corrimão de tubo branco com montantes e uma barra intermediária ---------- */
  function escada() {
    var e = esc, P = e.P, h = e.h, n1 = e.n1, nw = e.nw, n2 = e.n2, W1 = e.W1, W2 = e.W2, r1 = e.len1 / n1, r2 = e.len2 / n2;
    var cer = O.de('p40'), gd = O.de('guarda'), tt = O.de('teto'), fita = O.de('borracha'), tb = O.de('laca'), fe = O.de('ferro'), ec = ESC.p40, ep = ESC.pint, i, j, z, kb0, kb1, a, b, s, s1, nariz = 0.02, pe = 0.03;
    function cx(a0, b0, c0, a1, b1, c1) { var p = P(a0, b0, c0), q = P(a1, b1, c1); return { x0: Math.min(p[0], q[0]), y0: Math.min(p[1], q[1]), x1: Math.max(p[0], q[0]), y1: Math.max(p[1], q[1]) }; }
    function p3(ka, kb, kc, zz) { var p = P(ka, kb, kc); return [p[0], p[1], zz]; }
    var nU1 = [e.u1[0], e.u1[1], 0], nU2 = [e.u2[0], e.u2[1], 0], nD2 = [e.d2[0], e.d2[1], 0];
    function neg(v) { return [-v[0], -v[1], -v[2]]; }
    var modoParede = ESCADA.paredeSobLance, altC = ESCADA.alturaCorrimao;
    function antiderrapante(c, dir, zz, comp) {                     // fita preta no piso do degrau: centro c, ao longo de dir
      if (!ESCADA.fita) return;
      var hx = dir[0] * comp / 2, hy = dir[1] * comp / 2, wx = -dir[1] * 0.024, wy = dir[0] * 0.024;
      fita.face([c[0] - hx - wx, c[1] - hy - wy, zz + 0.002], [c[0] + hx - wx, c[1] + hy - wy, zz + 0.002], [c[0] + hx + wx, c[1] + hy + wy, zz + 0.002], [c[0] - hx + wx, c[1] - hy + wy, zz + 0.002], [0, 0, 1], 1);
    }
    function uvc(x, y) { return [x * ec, (y - 0.9) * ec]; }
    /* 1º lance */
    for (i = 1; i <= n1; i++) {
      z = i * h; kb0 = -e.len1 + (i - 1) * r1; kb1 = -e.len1 + i * r1;
      cer.face(p3(0, kb0, 0, z - h), p3(W1, kb0, 0, z - h), p3(W1, kb0, 0, z - pe), p3(0, kb0, 0, z - pe), neg(nU2), ec);
      a = cx(0, kb0 - nariz, 0, W1, kb1, 0); cer.caixa(a.x0, a.y0, z - pe, a.x1, a.y1, z, ec);
      antiderrapante(P(W1 / 2, kb0 + 0.065), e.u1, z, 0.3);
      if (modoParede !== 'aberta') gd.face(p3(0, kb0, 0, 0), p3(0, kb1, 0, 0), p3(0, kb1, 0, modoParede === 'teto' ? ALT.pe : z - pe), p3(0, kb0, 0, modoParede === 'teto' ? ALT.pe : z - pe), neg(nU1), ep);     // fechado por baixo, do lado da sala
    }
    /* leque do canto */
    var angs = [0].concat(e.leq).concat([Math.PI / 2]), ac = Math.atan2(W2, W1);
    function borda(an2) { var t = Math.tan(an2); return an2 >= Math.PI / 2 - 1e-6 ? [0, W2] : t * W1 <= W2 ? [W1, W1 * t] : [W2 / t, W2]; }
    for (j = 1; j <= nw; j++) {
      z = (n1 + j) * h; a = borda(angs[j - 1]); b = borda(angs[j]);
      var poly = [P(0, 0), P(a[0], a[1])]; if (angs[j - 1] < ac - 1e-6 && angs[j] > ac + 1e-6) poly.push(P(W1, W2)); poly.push(P(b[0], b[1]));
      cer.chapa(poly, z, true, uvc);
      var ca = Math.cos(angs[j - 1]), sa = Math.sin(angs[j - 1]), nr = [e.u1[0] * sa - e.u2[0] * ca, e.u1[1] * sa - e.u2[1] * ca, 0], dr = [e.u1[0] * ca + e.u2[0] * sa, e.u1[1] * ca + e.u2[1] * sa], rr = Math.min(W1, W2) * 0.6;
      cer.face(p3(0, 0, 0, z - h), p3(a[0], a[1], 0, z - h), p3(a[0], a[1], 0, z), p3(0, 0, 0, z), nr, ec);
      antiderrapante([e.piv[0] + dr[0] * rr - nr[0] * 0.075, e.piv[1] + dr[1] * rr - nr[1] * 0.075], dr, z, 0.26);
    }
    /* 2º lance, último espelho, forro inclinado e a viga na chegada */
    for (i = 1; i <= n2; i++) {
      z = (n1 + nw + i) * h; kb0 = (i - 1) * r2; kb1 = i * r2;
      cer.face(p3(0, 0, kb0, z - h), p3(0, W2, kb0, z - h), p3(0, W2, kb0, z - pe), p3(0, 0, kb0, z - pe), neg(nD2), ec);
      a = cx(0, 0, kb0 - nariz, 0, W2, kb1); cer.caixa(a.x0, a.y0, z - pe, a.x1, a.y1, z, ec);
      antiderrapante(P(0, W2 / 2, kb0 + 0.065), e.u2, z, 0.3);
    }
    z = (n1 + nw + n2) * h;
    cer.face(p3(0, 0, e.len2, z), p3(0, W2, e.len2, z), p3(0, W2, e.len2, ALT.andar), p3(0, 0, e.len2, ALT.andar), neg(nD2), ec);
    var f0 = e.forro(0), f1 = e.forro(e.len2);
    tt.face(p3(0, 0, 0, f0), p3(0, W2, 0, f0), p3(0, W2, e.len2, f1), p3(0, 0, e.len2, f1), [0, 0, -1], ep);
    tt.face(p3(0, 0, e.len2, f1), p3(0, W2, e.len2, f1), p3(0, W2, e.len2, ALT.pe), p3(0, 0, e.len2, ALT.pe), nD2, ep);
    /* parede do fundo, por cima do 2º lance: onde o cômodo de baixo (lavabo) e as paredes dele param no forro da escada, a parede
       continua pintada até o teto (sem isso ficava uma fresta para a rua no encontro das paredes) */
    (function () {
      var cob = [], ini = null, k, N = Math.ceil(e.len2 / 0.01), sa, livre, pm = O.de('pint'), cmE = an[0].comodoEm((e.C.x0 + e.C.x1) / 2, (e.C.y0 + e.C.y1) / 2);
      function fecha(a0, b0) {
        var v0 = pm.n, pa = P(0, W2, a0), pb = P(0, W2, b0);
        pm.face(p3(0, W2, a0, Math.max(0, e.forro(a0) - 0.06)), p3(0, W2, b0, Math.max(0, e.forro(b0) - 0.06)), p3(0, W2, b0, ALT.pe), p3(0, W2, a0, ALT.pe), neg(nU2), ESC.pint);
        if (cmE) casa.tintas.push({ andar: 0, reg: cmE.id, a: pa, b: pb, n: [-e.u2[0], -e.u2[1]], comp: Math.abs(b0 - a0), z0: Math.max(0, e.forro((a0 + b0) / 2) - 0.06), z1: ALT.pe, ch: 'pint', v0: v0, v1: pm.n, pinta: true, vaos: [] });   // pinta junto com a parede do fundo da sala
      }
      an[0].faces.forEach(function (f) {
        if (!f.frente || f.frente.interno || f.nx * e.u2[0] + f.ny * e.u2[1] > -0.98) return;
        if (Math.abs((f.a[0] - e.piv[0]) * e.u2[0] + (f.a[1] - e.piv[1]) * e.u2[1] - W2) > 0.03) return;
        var fa = e.s2(f.a[0], f.a[1]), fb = e.s2(f.b[0], f.b[1]); cob.push([Math.min(fa, fb) - 0.002, Math.max(fa, fb) + 0.002]);
      });
      for (k = 0; k <= N; k++) {
        sa = Math.min(e.len2, k * 0.01); a = P(0, W2 + 0.05, sa + 0.005);
        livre = k < N && an[0].solido(a[0], a[1]) && !cob.some(function (c) { return sa + 0.005 >= c[0] && sa + 0.005 <= c[1]; });
        if (livre && ini === null) ini = sa;
        if (!livre && ini !== null) { fecha(ini, sa); ini = null; }
      }
    })();
    /* lateral do 2º lance, virada para a sala (fotos): faixa branca saliente com o topo em dente de serra e a borda de baixo reta, em
       diagonal (ESCADA.faixa abaixo dos narizes); a parede debaixo fica recuada e só existe até essa faixa. Acima dos degraus é tudo aberto. */
    var sal = ESCADA.saliencia, zBx = e.zFaixa, zt0, zt1, hl = e.hall;
    function pS(kc, zz) { var p = P(0, -sal, kc); return [p[0], p[1], zz]; }
    if (modoParede !== 'aberta') for (i = 1; i <= n2; i++) {
      kb0 = (i - 1) * r2; kb1 = i * r2; zt1 = modoParede === 'teto' ? ALT.andar : (n1 + nw + i) * h; zt0 = modoParede === 'teto' ? ALT.andar : (n1 + nw + i - 1) * h;
      gd.face(pS(kb0, zBx(kb0)), pS(kb1, zBx(kb1)), pS(kb1, zt1), pS(kb0, zt1), neg(nU2), ep);                                   // face da faixa
      gd.face(pS(kb0, zt1), pS(kb1, zt1), p3(0, 0, kb1, zt1), p3(0, 0, kb0, zt1), [0, 0, 1], ep);                                // topo do dente
      gd.face(pS(kb0, zt0), pS(kb0, zt1), p3(0, 0, kb0, zt1), p3(0, 0, kb0, zt0), neg(nD2), ep);                                 // frente do dente
      gd.face(pS(kb0, zBx(kb0)), pS(kb1, zBx(kb1)), p3(0, 0, kb1, zBx(kb1)), p3(0, 0, kb0, zBx(kb0)), [0, 0, -1], ep);           // borda de baixo
    }
    if (modoParede !== 'aberta') { gd.face(pS(0, zBx(0)), pS(0, zc0s()), p3(0, 0, 0, zc0s()), p3(0, 0, 0, zBx(0)), neg(nD2), ep); }
    function zc0s() { return (n1 + nw) * h; }
    for (s = 0; s < e.len2 - 1e-6; s += 0.05) {                         // onde não há cômodo embaixo (entre o lavabo e o leque), a parede recuada vai do chão à faixa
      s1 = Math.min(s + 0.05, e.len2); a = P(0, 0.075, (s + s1) / 2);
      if (modoParede === 'aberta' || an[0].solido(a[0], a[1])) continue;
      gd.face(p3(0, 0, s, 0), p3(0, 0, s1, 0), p3(0, 0, s1, zBx(s1) + 0.02), p3(0, 0, s, zBx(s) + 0.02), neg(nU2), ep);
    }
    /* fim do lance e hall (fotos): a faixa chega na altura do forro rebaixado do hall e segue reta até a parede; o forro do hall é liso */
    if (hl && modoParede !== 'aberta') {
      z = hl.z;
      gd.face(pS(e.len2, z), pS(hl.s1, z), pS(hl.s1, ALT.pe), pS(e.len2, ALT.pe), neg(nU2), ep);
      gd.face(pS(e.len2, (n1 + nw + n2) * h), pS(e.len2, ALT.pe), p3(0, 0, e.len2, ALT.pe), p3(0, 0, e.len2, (n1 + nw + n2) * h), neg(nD2), ep);
      if (hl.s0 > e.len2 + 0.005) gd.face(pS(e.len2, z), pS(hl.s0, z), p3(0, 0, hl.s0, z), p3(0, 0, e.len2, z), [0, 0, -1], ep);
      tt.face(pS(hl.s0, z), pS(hl.s1, z), p3(0, hl.D, hl.s1, z), p3(0, hl.D, hl.s0, z), [0, 0, -1], ep);
    }
    /* ---- base 3: a escada não encosta na parede do fundo e passa por cima do banheiro e do lavabo. Onde o cômodo da escada não tem
       parede própria, fecha-se a caixa: parede atrás do lance e do leque (do degrau ao teto: a "parede dos quadros" da foto), o lado do
       leque e o fim do vão debaixo do lance. Do lado dos cômodos de baixo: forro inclinado (o do próprio lance) e a parede por cima dele;
       debaixo do leque, baixo demais, fica fechado até o chão. ---- */
    (function () {
      var pm = O.de('pint'), sob = e.sob || { lance: [], leque: null }, cm = e.cm, A0 = an[0], angC = Math.atan2(W2, W1), lim, k, v0, zmin, q, pa, pb, zl;
      if (!cm) return;
      function meu(ka, kb, kc) { var p = P(ka, kb, kc); return A0.comodoEm(p[0], p[1]) === cm; }
      function quebras(a, b, f) { var o = [a], t, v = f(a + 0.004), w; for (t = a + 0.01; t < b - 0.004; t += 0.01) { w = f(t); if (w !== v) { o.push(t - 0.005); v = w; } } o.push(b); return o; }
      function unir(l1, l2, a, b) { return l1.concat(l2).filter(function (t) { return t >= a - 1e-6 && t <= b + 1e-6; }).sort(function (x, y) { return x - y; }); }
      function unidade(reg, pA, pB, nrm, z0, ini, ch, padrao) { if (pm.n > ini || ch) casa.tintas.push({ andar: 0, reg: reg.id, a: pA, b: pB, n: nrm, comp: hyp(pB[0] - pA[0], pB[1] - pA[1]), z0: z0, z1: ALT.pe, ch: ch || 'pint', v0: ini, v1: ch ? ini : pm.n, pinta: !ch, vaos: [], padrao: padrao || '' }); }
      /* parede de trás (kb = W2), do lado da escada: do leque (ka de W1 a 0) e depois do lance (kc de 0 a len2) */
      v0 = pm.n; zmin = 9;
      lim = [0]; for (j = 1; j <= nw; j++) if (angs[j] > angC + 1e-6 && angs[j] < Math.PI / 2 - 1e-6) lim.push(W2 / Math.tan(angs[j])); lim.push(W1);
      lim = unir(lim, quebras(0, W1, function (t) { return meu(t, W2 - 0.03); }), 0, W1);
      for (k = lim.length - 1; k > 0; k--) {
        q = (lim[k] + lim[k - 1]) / 2; if (lim[k] - lim[k - 1] < 0.003 || meu(q, W2 - 0.03)) continue;
        zl = e.altura(P(q, W2 - 0.01)[0], P(q, W2 - 0.01)[1]); zl = Math.max(0, (zl === null ? (n1 + nw) * h : Math.ceil(zl / h - 1e-6) * h) - 0.02); zmin = Math.min(zmin, zl);
        pm.face(p3(lim[k], W2, 0, zl), p3(lim[k - 1], W2, 0, zl), p3(lim[k - 1], W2, 0, ALT.pe), p3(lim[k], W2, 0, ALT.pe), neg(nU2), ep);
      }
      lim = [0]; for (i = 1; i <= n2; i++) lim.push(i * r2);
      lim = unir(lim, quebras(0, e.len2, function (t) { return meu(0, W2 - 0.03, t); }), 0, e.len2);
      for (k = 0; k + 1 < lim.length; k++) {
        q = (lim[k] + lim[k + 1]) / 2; if (lim[k + 1] - lim[k] < 0.003 || meu(0, W2 - 0.03, q)) continue;
        zl = (n1 + nw + Math.min(n2, Math.floor(q / r2) + 1)) * h - 0.02; zmin = Math.min(zmin, zl);
        pm.face(p3(0, W2, lim[k], zl), p3(0, W2, lim[k + 1], zl), p3(0, W2, lim[k + 1], ALT.pe), p3(0, W2, lim[k], ALT.pe), neg(nU2), ep);
      }
      unidade(cm, P(W1, W2), P(0, W2, e.len2), [-e.u2[0], -e.u2[1]], zmin, v0, '', 'preto');   // fotos: a parede atrás da escada é preta
      /* lado do leque (ka = W1), onde a parede do cômodo acaba antes do canto */
      v0 = pm.n; zmin = 9;
      lim = [0]; for (j = 1; j <= nw; j++) if (angs[j] < angC - 1e-6) lim.push(W1 * Math.tan(angs[j])); lim.push(W2);
      lim = unir(lim, quebras(0, W2, function (t) { return meu(W1 - 0.03, t); }), 0, W2);
      for (k = 0; k + 1 < lim.length; k++) {
        q = (lim[k] + lim[k + 1]) / 2; if (lim[k + 1] - lim[k] < 0.003 || meu(W1 - 0.03, q)) continue;
        zl = e.altura(P(W1 - 0.01, q)[0], P(W1 - 0.01, q)[1]); zl = Math.max(0, (zl === null ? n1 * h : Math.ceil(zl / h - 1e-6) * h) - 0.02); zmin = Math.min(zmin, zl);
        pm.face(p3(W1, lim[k], 0, zl), p3(W1, lim[k + 1], 0, zl), p3(W1, lim[k + 1], 0, ALT.pe), p3(W1, lim[k], 0, ALT.pe), neg(nU1), ep);
        if (pa === undefined) pa = lim[k]; pb = lim[k + 1];
      }
      if (pa !== undefined) unidade(cm, P(W1, pa), P(W1, pb), [-e.u1[0], -e.u1[1]], zmin, v0, '', 'preto');
      /* fim do lance: fecha o vão debaixo dele onde dá para o cômodo (o resto é parede) */
      v0 = pm.n; pa = undefined;
      lim = quebras(0, W2, function (t) { var p = P(0, t, e.len2 + 0.03); return A0.solido(p[0], p[1]); });
      for (k = 0; k + 1 < lim.length; k++) {
        q = P(0, (lim[k] + lim[k + 1]) / 2, e.len2 + 0.03); if (lim[k + 1] - lim[k] < 0.003 || A0.solido(q[0], q[1])) continue;
        pm.face(p3(0, lim[k], e.len2, 0), p3(0, lim[k + 1], e.len2, 0), p3(0, lim[k + 1], e.len2, ALT.pe), p3(0, lim[k], e.len2, ALT.pe), nD2, ep);
        if (pa === undefined) pa = lim[k]; pb = lim[k + 1];
      }
      if (pa !== undefined) unidade(cm, P(0, pa, e.len2), P(0, pb, e.len2), [e.d2[0], e.d2[1]], 0, v0);
      /* lado dos cômodos de baixo */
      function chDe(r) { return r.piso === 0 ? 'azulB' : r.piso === 30 ? 'azul' : 'pint'; }
      sob.lance.forEach(function (o) {
        var ch = chDe(o.reg), m = O.de(ch), ini = m.n;
        m.face(p3(0, W2, o.kc0, e.forro(o.kc0)), p3(0, W2, o.kc1, e.forro(o.kc1)), p3(0, W2, o.kc1, ALT.pe), p3(0, W2, o.kc0, ALT.pe), nU2, ESC[ch]);
        casa.tintas.push({ andar: 0, reg: o.reg.id, a: P(0, W2, o.kc1), b: P(0, W2, o.kc0), n: [e.u2[0], e.u2[1]], comp: o.kc1 - o.kc0, z0: e.forro(o.kc0), z1: ALT.pe, ch: ch, v0: ini, v1: m.n, pinta: ch === 'pint', vaos: [] });
      });
      if (sob.leque) (function (o) {
        var ch = chDe(o.reg), m = O.de(ch), ini = m.n, f0 = e.forro(0);
        m.face(p3(0, W2, 0, 0), p3(W1, W2, 0, 0), p3(W1, W2, 0, ALT.pe), p3(0, W2, 0, ALT.pe), nU2, ESC[ch]);
        casa.tintas.push({ andar: 0, reg: o.reg.id, a: P(0, W2), b: P(W1, W2), n: [e.u2[0], e.u2[1]], comp: W1, z0: 0, z1: ALT.pe, ch: ch, v0: ini, v1: m.n, pinta: ch === 'pint', vaos: [] });
        q = P(W1 + 0.05, (o.kb + W2) / 2);
        if (A0.comodoEm(q[0], q[1]) === o.reg) { ini = m.n; m.face(p3(W1, o.kb, 0, 0), p3(W1, W2, 0, 0), p3(W1, W2, 0, ALT.pe), p3(W1, o.kb, 0, ALT.pe), nU1, ESC[ch]);
          casa.tintas.push({ andar: 0, reg: o.reg.id, a: P(W1, W2), b: P(W1, o.kb), n: [e.u1[0], e.u1[1]], comp: W2 - o.kb, z0: 0, z1: ALT.pe, ch: ch, v0: ini, v1: m.n, pinta: ch === 'pint', vaos: [] }); }
        q = P(0, (o.kb + W2) / 2, 0.05);
        if (A0.comodoEm(q[0], q[1]) === o.reg) m.face(p3(0, o.kb, 0, 0), p3(0, W2, 0, 0), p3(0, W2, 0, f0), p3(0, o.kb, 0, f0), nD2, ESC[ch]);
      })(sob.leque);
      casa.luz[0].push([P(W1, 0)[0], P(W1, 0)[1], P(W1, W2)[0], P(W1, W2)[1]], [P(W1, W2)[0], P(W1, W2)[1], P(0, W2, e.len2)[0], P(0, W2, e.len2)[1]]);
    })();
    /* corrimãos (fotos): no 2º lance, barra branca chata e larga que sai alta de um montante em cima do leque e chega baixa num montante
       curto perto do meio do lance (ela é menos inclinada que os degraus), com uma barra fina paralela; no 1º lance, peça separada:
       montante no piso (sapata preta) e um tubo redondo grosso e curto até o canto */
    function poste(p, alt, semBase) { tb.caixa(p[0] - 0.017, p[1] - 0.017, p[2], p[0] + 0.017, p[1] + 0.017, p[2] + alt - 0.01, 1, 15); if (!semBase) fe.caixa(p[0] - 0.034, p[1] - 0.034, p[2], p[0] + 0.034, p[1] + 0.034, p[2] + 0.012, 1, 47); }
    function barraChata(pa, pb, perp, larg, alt) {                   // barra de seção retangular entre dois pontos [x, y, z]: `larg` na horizontal, `alt` na vertical
      var hx = perp[0] * larg / 2, hy = perp[1] * larg / 2;
      function c(p, sx, sz) { return [p[0] + hx * sx, p[1] + hy * sx, p[2] + sz * alt / 2]; }
      tb.face(c(pa, -1, -1), c(pb, -1, -1), c(pb, -1, 1), c(pa, -1, 1), [-perp[0], -perp[1], 0], 1); tb.face(c(pa, 1, -1), c(pb, 1, -1), c(pb, 1, 1), c(pa, 1, 1), [perp[0], perp[1], 0], 1);
      tb.face(c(pa, -1, 1), c(pb, -1, 1), c(pb, 1, 1), c(pa, 1, 1), [0, 0, 1], 1); tb.face(c(pa, -1, -1), c(pb, -1, -1), c(pb, 1, -1), c(pa, 1, -1), [0, 0, -1], 1);
      tb.face(c(pa, -1, -1), c(pa, 1, -1), c(pa, 1, 1), c(pa, -1, 1), [pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]], 1); tb.face(c(pb, -1, -1), c(pb, 1, -1), c(pb, 1, 1), c(pb, -1, 1), [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], 1);
    }
    function grade(pontos, alt, passoPoste, semBase) {              // guarda de tubo (vão do 2º andar): pontos [[x, y, z do piso], ...]
      var k, q, n, t, pa, pb, l;
      for (k = 0; k + 1 < pontos.length; k++) {
        pa = pontos[k]; pb = pontos[k + 1]; l = hyp(pb[0] - pa[0], pb[1] - pa[1]); if (l < 0.02) continue;
        tb.tubo([pa[0], pa[1], pa[2] + alt], [pb[0], pb[1], pb[2] + alt], 0.025, 12); tb.tubo([pa[0], pa[1], pa[2] + alt * 0.52], [pb[0], pb[1], pb[2] + alt * 0.52], 0.012, 6);
        n = Math.max(1, Math.round(l / passoPoste));
        for (q = k ? 1 : 0; q <= n; q++) { t = q / n; poste([pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t], alt, semBase); }
      }
    }
    var Bp = ESCADA.barra, Tp = ESCADA.tubo, gr = Math.max(0.03, e.g2 * 0.5 + 0.02), zc = (n1 + nw) * h, sP1 = 0.02, iP2 = clamp(Math.round(Bp.poste2 * n2), 1, n2 - 1), sP2 = (iP2 - 0.18) * r2;
    function zBar(kc) { return zc + Bp.alto + (kc - sP1) * Bp.inclinacao; }                                                     // topo da barra chata
    var sFim = sP2 + Bp.sobra + 0.1; while (sFim > sP2 + 0.05 && zBar(sFim) > ALT.pe - 0.08) sFim -= 0.02;                         // termina antes de bater no teto
    var B0 = p3(0, gr, sP1, zc), B2p = p3(0, gr, sP2, zc + iP2 * h);
    poste(B0, zBar(sP1) - Bp.espessura - B0[2] + 0.01, true); poste(B2p, zBar(sP2) - Bp.espessura - B2p[2] + 0.01, true);
    barraChata(p3(0, gr, sP1 - Bp.sobra, zBar(sP1 - Bp.sobra) - Bp.espessura / 2), p3(0, gr, sFim, zBar(sFim) - Bp.espessura / 2), e.u2, Bp.largura, Bp.espessura);
    tb.tubo([B0[0], B0[1], zBar(sP1) - Bp.fina], [B2p[0], B2p[1], Math.max(zBar(sP2) - Bp.fina, B2p[2] + 0.05)], 0.011, 6);
    var A0 = p3(e.g1 * 0.5 + 0.02, -e.len1 - 0.1, 0, 0), A1 = p3(e.g1 * 0.5 + 0.02, -0.06, 0, 0), LA = hyp(A1[0] - A0[0], A1[1] - A0[1]);
    poste(A0, Tp.alto + 0.01); tb.tubo([A0[0] - e.d1[0] * 0.05, A0[1] - e.d1[1] * 0.05, Tp.alto - 0.05 * Tp.inclinacao], [A1[0], A1[1], Tp.alto + LA * Tp.inclinacao], Tp.raio, 16);
    /* bordas da laje em volta do vão (onde não há parede nem a chegada da escada) */
    e.vao.forEach(function (r, kk) {
      retPts(r).forEach(function (p, ii, arr) {
        var q = arr[(ii + 1) % 4], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = q[1] - p[1], ny = -(q[0] - p[0]), nl = hyp(nx, ny) || 1, outra = false;
        nx /= nl; ny /= nl;
        e.vao.forEach(function (o, jj) { if (jj !== kk && noRet(o, mx + nx * 0.03, my + ny * 0.03)) outra = true; });
        if (outra || an[1].solido(mx + nx * 0.06, my + ny * 0.06) || !an[1].comodoEm(mx + nx * 0.06, my + ny * 0.06)) return;
        if (distSeg(mx, my, e.pt.topo0[0], e.pt.topo0[1], e.pt.exT[0], e.pt.exT[1]) < 0.05) return;
        gd.pano(p[0], p[1], q[0], q[1], ALT.pe, ALT.andar, ALT.pe, ALT.andar, -nx, -ny, ep, 0, 0);
      });
    });
    /* guarda-corpo do vão no 2º andar (polilinha do croqui): o mesmo corrimão de tubo */
    if (e.corrimao) {
      (function (G) {                                                // fotos: montantes brancos com sapata preta, corrimão branco largo e duas barras intermediárias
        var pts = e.corrimao, n = pts.length, k, q, a, b, l, tx, ty, np, zb = ALT.andar, zt = zb + G.alto;
        for (k = 0; k + 1 < n; k++) {
          a = pts[k]; b = pts[k + 1]; l = hyp(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue; tx = (b[0] - a[0]) / l; ty = (b[1] - a[1]) / l;
          var s0 = k === 0 ? -G.sobra : -G.largura / 2, s1 = k === n - 2 ? l + G.sobra : l + G.largura / 2;          // nas pontas livres o corrimão passa um pouco do montante; nos cantos, fecha com o vizinho
          barraChata([a[0] + tx * s0, a[1] + ty * s0, zt - G.espessura / 2], [a[0] + tx * s1, a[1] + ty * s1, zt - G.espessura / 2], [-ty, tx], G.largura, G.espessura);
          G.barras.forEach(function (fr) { barraChata([a[0], a[1], zb + G.alto * fr], [b[0], b[1], zb + G.alto * fr], [-ty, tx], 0.018, 0.03); });
          np = Math.max(1, Math.round(l / G.passo));
          for (q = k ? 1 : 0; q <= np; q++) poste([a[0] + (b[0] - a[0]) * q / np, a[1] + (b[1] - a[1]) * q / np, zb], G.alto - G.espessura + 0.01);
        }
      })(ESCADA.guardaSup);
      for (i = 0; i + 1 < e.corrimao.length; i++) casa.colisao[1].push([e.corrimao[i][0], e.corrimao[i][1], e.corrimao[i + 1][0], e.corrimao[i + 1][1]]);
    }
    e.barra1.forEach(function (sg) { casa.colisao[0].push(sg); });
    e.barra2.forEach(function (sg) { casa.colisao[1].push(sg); });
  }

  casa._ = { pisos: pisos, paredes: paredes, vaosDe: vaosDe, guardas: guardas, escada: escada, ocupado: ocupado, zDe: zDe, retSeg: retSeg, muro: muro };
  return casa;
}
