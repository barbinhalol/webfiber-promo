/* IMITAÇÃO (agente C) de js/modelo.js — segue os nomes do contrato, com lógica simplificada. */
window.Planta = window.Planta || {};
(function (P) {
  'use strict';
  var M = {};
  var MIN = 0.30;
  function r3(v) { return Math.round(v * 1000) / 1000; }
  M.clonar = function (e) { return JSON.parse(JSON.stringify(e)); };
  M.novoEstado = function (base) { return { versaoBase: base.versao, andares: M.clonar(base.andares), medidas: {}, obs: {} }; };
  M.andar = function (e, id) { for (var k = 0; k < e.andares.length; k++) if (e.andares[k].id === id) return e.andares[k]; return null; };
  M.regioes = function (a) { return (a.comodos || []).concat(a.areas || []); };
  M.regiao = function (a, id) { var rs = M.regioes(a); for (var k = 0; k < rs.length; k++) if (rs[k].id === id) return rs[k]; return null; };
  M.lados = function (reg) {
    var n = reg.pts.length, out = [];
    for (var i = 0; i < n; i++) {
      var a = reg.pts[i], b = reg.pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1];
      var eixo = Math.abs(dy) < 1e-6 ? 'x' : (Math.abs(dx) < 1e-6 ? 'y' : null);
      out.push({ i: i, a: a.slice(), b: b.slice(), comp: r3(Math.sqrt(dx * dx + dy * dy)), eixo: eixo, fixo: eixo === 'x' ? a[1] : (eixo === 'y' ? a[0] : null) });
    }
    return out;
  };
  function areaSinal(pts) { var s = 0; for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  M.area = function (reg) { return Math.abs(areaSinal(reg.pts)); };
  M.contem = function (reg, x, y) {
    var p = reg.pts, d = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
    }
    return d;
  };
  M.centro = function (reg) {
    if (reg.rotulo && reg.rotulo.pts && reg.rotulo.pts[0] && M.contem(reg, reg.rotulo.pts[0][0], reg.rotulo.pts[0][1])) return reg.rotulo.pts[0].slice();
    var x = 0, y = 0; reg.pts.forEach(function (p) { x += p[0]; y += p[1]; }); return [x / reg.pts.length, y / reg.pts.length];
  };
  M.cadaPonto = function (andar, fn) {
    (function anda(o, dono) {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(function (x) { anda(x, dono); }); return; }
      Object.keys(o).forEach(function (k) {
        if (k === 'pts' && Array.isArray(o[k])) o[k].forEach(function (p) { fn(p, o); });
        else anda(o[k], o);
      });
    })(andar, andar);
  };
  M.caixa = function (andar) {
    var c = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    M.cadaPonto(andar, function (p) { c.x0 = Math.min(c.x0, p[0]); c.y0 = Math.min(c.y0, p[1]); c.x1 = Math.max(c.x1, p[0]); c.y1 = Math.max(c.y1, p[1]); });
    return c;
  };
  M.chave = function (andarId, regiaoId, i) { return andarId + ':' + regiaoId + ':' + i; };
  M.normalFora = function (reg, i) {
    var n = reg.pts.length, a = reg.pts[i], b = reg.pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1;
    var s = areaSinal(reg.pts) > 0 ? 1 : -1;      // anti-horário: fora fica à direita do sentido
    return [s * dy / L, -s * dx / L];
  };
  function valido(andar) {
    var rs = M.regioes(andar);
    for (var k = 0; k < rs.length; k++) { var ls = M.lados(rs[k]); for (var j = 0; j < ls.length; j++) if (ls[j].comp < MIN - 1e-9) return false; }
    return true;
  }
  function deslocar(estado, andarId, ax, corte, sinal, desloc, modo, faixa, ambos) {
    var ids = ambos ? estado.andares.map(function (a) { return a.id; }) : [andarId];
    var copias = {};
    for (var k = 0; k < ids.length; k++) {
      var c = M.clonar(M.andar(estado, ids[k]));
      M.cadaPonto(c, function (p) {
        var v = p[ax];
        if (modo === 'so-parede') {
          var o = p[1 - ax];
          if (Math.abs(v - corte) <= 0.17 && o >= faixa[0] - 0.17 && o <= faixa[1] + 0.17) p[ax] = r3(v + desloc);
        } else if (sinal > 0 ? v >= corte - 0.02 : v <= corte + 0.02) p[ax] = r3(v + desloc);
      });
      if (!valido(c)) return false;
      copias[ids[k]] = c;
    }
    estado.andares = estado.andares.map(function (a) { return copias[a.id] || a; });
    return true;
  }
  M.definirMedida = function (estado, chave, m) { estado.medidas[chave] = { valor: m.valor, confirmada: !!m.confirmada }; };
  M.esticar = function (estado, andarId, regiaoId, i, novoComp, opts) {
    opts = opts || {};
    var reg = M.regiao(M.andar(estado, andarId), regiaoId), l = M.lados(reg)[i];
    if (!l.eixo) return { ok: false, motivo: 'inclinado', delta: 0 };
    if (!(novoComp >= MIN)) return { ok: false, motivo: 'curto', delta: 0 };
    var ax = l.eixo === 'x' ? 0 : 1, anc = (P.BASE && P.BASE.ancora) || [0, 0];
    var ponta = opts.ponta && opts.ponta !== 'auto' ? opts.ponta : (Math.abs(l.a[ax] - anc[ax]) > Math.abs(l.b[ax] - anc[ax]) ? 'a' : 'b');
    var pm = ponta === 'a' ? l.a : l.b, po = ponta === 'a' ? l.b : l.a, sinal = pm[ax] >= po[ax] ? 1 : -1;
    var delta = r3(novoComp - l.comp);
    var faixa = [Math.min(l.a[1 - ax], l.b[1 - ax]) - 50, Math.max(l.a[1 - ax], l.b[1 - ax]) + 50];
    if (delta !== 0 && !deslocar(estado, andarId, ax, pm[ax], sinal, delta * sinal, opts.modo || 'empurrar', faixa, opts.ambos)) return { ok: false, motivo: 'curto', delta: 0 };
    M.definirMedida(estado, M.chave(andarId, regiaoId, i), { valor: r3(novoComp), confirmada: true });
    return { ok: true, delta: delta };
  };
  M.moverParede = function (estado, andarId, regiaoId, i, delta, opts) {
    opts = opts || {};
    var reg = M.regiao(M.andar(estado, andarId), regiaoId), l = M.lados(reg)[i];
    if (!l.eixo) return { ok: false, motivo: 'inclinado', delta: 0 };
    var n = M.normalFora(reg, i), ax = l.eixo === 'x' ? 1 : 0, sinal = n[ax] >= 0 ? 1 : -1;
    var faixa = [Math.min(l.a[1 - ax], l.b[1 - ax]), Math.max(l.a[1 - ax], l.b[1 - ax])];
    if (!deslocar(estado, andarId, ax, l.fixo, sinal, delta * sinal, opts.modo || 'empurrar', faixa, opts.ambos)) return { ok: false, motivo: 'curto', delta: 0 };
    return { ok: true, delta: delta };
  };
  function kObs(a, r) { return a + ':' + r; }
  var seq = 0;
  M.obsAdicionar = function (estado, andarId, regiaoId, texto) {
    var nota = { id: 'n' + (Date.now() * 10 + (seq++ % 10)), texto: String(texto), criada: new Date().toISOString(), editada: null };
    (estado.obs[kObs(andarId, regiaoId)] = estado.obs[kObs(andarId, regiaoId)] || []).push(nota);
    return nota;
  };
  M.obsEditar = function (estado, andarId, regiaoId, notaId, texto) {
    (estado.obs[kObs(andarId, regiaoId)] || []).forEach(function (n) { if (n.id === notaId) { n.texto = String(texto); n.editada = new Date().toISOString(); } });
  };
  M.obsRemover = function (estado, andarId, regiaoId, notaId) {
    var k = kObs(andarId, regiaoId);
    estado.obs[k] = (estado.obs[k] || []).filter(function (n) { return n.id !== notaId; });
    if (!estado.obs[k].length) delete estado.obs[k];
  };
  M.obsListar = function (estado, andarId, regiaoId) {
    var out = [];
    Object.keys(estado.obs || {}).forEach(function (k) {
      var p = k.split(':');
      if (andarId && p[0] !== andarId) return;
      if (regiaoId && p[1] !== regiaoId) return;
      var a = M.andar(estado, p[0]), r = a && M.regiao(a, p[1]);
      (estado.obs[k] || []).forEach(function (n) { out.push({ andarId: p[0], regiaoId: p[1], nomeRegiao: r ? r.nome : p[1], nota: n }); });
    });
    out.sort(function (x, y) { return x.nota.criada < y.nota.criada ? 1 : (x.nota.criada > y.nota.criada ? -1 : 0); });
    return out;
  };
  M.obsContar = function (estado, andarId, regiaoId) { return ((estado.obs || {})[kObs(andarId, regiaoId)] || []).length; };
  M.Historico = function (limite) {
    limite = limite || 60;
    var passado = [], futuro = [];
    return {
      guardar: function (e) { passado.push(M.clonar(e)); if (passado.length > limite) passado.shift(); futuro = []; },
      desfazer: function (atual) { if (!passado.length) return null; futuro.push(M.clonar(atual)); return passado.pop(); },
      refazer: function (atual) { if (!futuro.length) return null; passado.push(M.clonar(atual)); return futuro.pop(); },
      podeDesfazer: function () { return passado.length > 0; },
      podeRefazer: function () { return futuro.length > 0; }
    };
  };
  M.serializar = function (e) { return { geometria: { versaoBase: e.versaoBase, andares: M.clonar(e.andares) }, anotacoes: { medidas: M.clonar(e.medidas || {}), obs: M.clonar(e.obs || {}) } }; };
  M.restaurar = function (base, g, a) {
    var e = M.novoEstado(base);
    if (g && g.versaoBase === base.versao && Array.isArray(g.andares)) e.andares = M.clonar(g.andares);
    if (a) { e.medidas = M.clonar(a.medidas || {}); e.obs = M.clonar(a.obs || {}); }
    return e;
  };
  M.formatar = function (m) { return (Math.round(m * 100) / 100).toFixed(2).replace('.', ',') + ' m'; };
  M.ler = function (t) {
    var s = String(t == null ? '' : t).trim().toLowerCase(), m = s.match(/^(\d+(?:[.,]\d+)?)\s*(m|cm)?$/);
    if (!m) return null;
    var v = parseFloat(m[1].replace(',', '.'));
    if (!isFinite(v) || v <= 0) return null;
    if (m[2] === 'cm' || (!m[2] && v > 20)) v = v / 100;
    return Math.round(v * 1000) / 1000;
  };
  M.motivoTexto = function (c) { return ({ inclinado: 'Esta parede é inclinada: a medida fica só anotada.', curto: 'Assim uma parede ficaria com menos de 30 cm.' })[c] || null; };
  P.modelo = M;
})(window.Planta);
