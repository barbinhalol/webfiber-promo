/* Imitação mínima de Planta.modelo, só com o que o desenho usa (e um moverParede bem simples para a página de teste).
   NÃO é o modelo de verdade (esse é js/modelo.js, do agente A). */
window.Planta = window.Planta || {};
(function (Planta) {
  'use strict';
  function assinada(p) { var s = 0, i, n = p.length; for (i = 0; i < n; i++) { s += p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1]; } return s / 2; }
  var M = {
    _mock: true,
    novoEstado: function (base) { return { versaoBase: base.versao, andares: JSON.parse(JSON.stringify(base.andares)), medidas: {}, obs: {} }; },
    clonar: function (e) { return JSON.parse(JSON.stringify(e)); },
    andar: function (estado, id) { return estado.andares.filter(function (a) { return a.id === id; })[0] || null; },
    regioes: function (andar) { return (andar.comodos || []).concat(andar.areas || []); },
    regiao: function (andar, id) { return M.regioes(andar).filter(function (r) { return r.id === id; })[0] || null; },
    lados: function (r) {
      return r.pts.map(function (a, i) {
        var b = r.pts[(i + 1) % r.pts.length], dx = b[0] - a[0], dy = b[1] - a[1];
        var eixo = Math.abs(dy) < 1e-6 ? 'x' : Math.abs(dx) < 1e-6 ? 'y' : null;
        return { i: i, a: a, b: b, comp: Math.hypot(dx, dy), eixo: eixo, fixo: eixo === 'x' ? a[1] : eixo === 'y' ? a[0] : null };
      });
    },
    area: function (r) { return Math.abs(assinada(r.pts)); },
    contem: function (r, x, y) {
      var p = r.pts, n = p.length, d = false, i, j;
      for (i = 0, j = n - 1; i < n; j = i++) {
        if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) { d = !d; }
      }
      return d;
    },
    centro: function (r) {
      var q = r.rotulo && r.rotulo.pts && r.rotulo.pts[0];
      if (q && M.contem(r, q[0], q[1])) { return [q[0], q[1]]; }
      var x = 0, y = 0; r.pts.forEach(function (p) { x += p[0]; y += p[1]; });
      return [x / r.pts.length, y / r.pts.length];
    },
    caixa: function (andar) {
      var c = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      M.cadaPonto(andar, function (p) { c.x0 = Math.min(c.x0, p[0]); c.x1 = Math.max(c.x1, p[0]); c.y0 = Math.min(c.y0, p[1]); c.y1 = Math.max(c.y1, p[1]); });
      return c;
    },
    cadaPonto: function (andar, fn) {
      (function v(o, dono) {
        if (!o || typeof o !== 'object') { return; }
        if (Array.isArray(o)) { o.forEach(function (x) { v(x, dono); }); return; }
        Object.keys(o).forEach(function (k) { if (k === 'pts') { o[k].forEach(function (p) { fn(p, o); }); } else { v(o[k], o); } });
      })(andar, andar);
    },
    chave: function (a, r, i) { return a + ':' + r + ':' + i; },
    normalFora: function (r, i) {
      var a = r.pts[i], b = r.pts[(i + 1) % r.pts.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      return assinada(r.pts) > 0 ? [dy / L, -dx / L] : [-dy / L, dx / L];
    },
    formatar: function (m) { return m.toFixed(2).replace('.', ',') + ' m'; },
    obsContar: function (estado, andarId, regiaoId) { var l = estado && estado.obs && estado.obs[andarId + ':' + regiaoId]; return l ? l.length : 0; },
    /* bem simples: move só os dois pontos do lado (não empurra vizinhos) */
    moverParede: function (estado, andarId, regiaoId, i, delta) {
      var r = M.regiao(M.andar(estado, andarId), regiaoId), L = M.lados(r)[i], n = M.normalFora(r, i);
      if (!L.eixo) { return { ok: false, motivo: 'inclinado', delta: 0 }; }
      [L.a, L.b].forEach(function (p) { p[0] = Math.round((p[0] + n[0] * delta) * 1000) / 1000; p[1] = Math.round((p[1] + n[1] * delta) * 1000) / 1000; });
      return { ok: true, delta: delta };
    }
  };
  Planta.modelo = M;
})(window.Planta);
