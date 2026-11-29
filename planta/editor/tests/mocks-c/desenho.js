/* IMITAÇÃO (agente C) de js/desenho.js — desenho mínimo em SVG que segue a interface do contrato. */
window.Planta = window.Planta || {};
(function (P) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  function no(tag, attrs, pai) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (pai) pai.appendChild(e); return e; }
  P.desenho = {
    criar: function (svg, opts) {
      var M = P.modelo, T = (opts && opts.T) || 0.15;
      var estado = null, andarId = null, modo = 'ver', sel = null, selLado = null, previa = null;
      var esc = 50, ox = 0, oy = 0;          // tela = (x*esc + ox, -y*esc + oy)
      var ouvintes = {};
      var raiz = no('g', {}, svg), sobre = no('g', {}, svg);
      svg.style.touchAction = 'none';
      function emitir(ev, d) { (ouvintes[ev] || []).forEach(function (f) { f(d); }); }
      function tela(p) { return [p[0] * esc + ox, -p[1] * esc + oy]; }
      function mundo(cx, cy) { var r = svg.getBoundingClientRect(); return [(cx - r.left - ox) / esc, -(cy - r.top - oy) / esc]; }
      function pts(l) { return l.map(function (p) { var t = tela(p); return t[0].toFixed(1) + ',' + t[1].toFixed(1); }).join(' '); }
      function andar() { return estado && M.andar(estado, andarId); }
      function desenhar() {
        while (raiz.firstChild) raiz.removeChild(raiz.firstChild);
        while (sobre.firstChild) sobre.removeChild(sobre.firstChild);
        var a = previa || andar(); if (!a) return;
        var rs = M.regioes(a);
        rs.forEach(function (r) { no('polygon', { points: pts(r.pts), fill: 'none', stroke: 'var(--pl-parede, #222)', 'stroke-width': 2 * T * esc, 'stroke-linejoin': 'miter' }, raiz); });
        rs.forEach(function (r) {
          no('polygon', { points: pts(r.pts), fill: r.tipo ? 'var(--pl-ext, #eee)' : (r.piso === 0 ? 'var(--pl-banho, #eef)' : 'var(--pl-piso, #fff)'), stroke: sel === r.id ? 'var(--pl-sel, #d40)' : 'none', 'stroke-width': 3, 'data-regiao': r.id }, raiz);
          var c = tela(M.centro(r)), n = M.obsContar(estado, andarId, r.id);
          var t = no('text', { x: c[0], y: c[1], 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: 'var(--pl-tinta, #111)', 'pointer-events': 'none' }, raiz);
          t.textContent = String(r.nome).replace(/\n/g, ' ') + (n ? ' (' + n + ')' : '');
          var t2 = no('text', { x: c[0], y: c[1] + 15, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--pl-apagado, #666)', 'pointer-events': 'none' }, raiz);
          t2.textContent = M.area(r).toFixed(1).replace('.', ',') + ' m²';
        });
        if (previa) return;
        rs.forEach(function (r) {
          M.lados(r).forEach(function (l) {
            var n = M.normalFora(r, l.i), meio = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2];
            if (selLado && selLado.regiaoId === r.id && selLado.i === l.i) {
              no('line', { x1: tela(l.a)[0], y1: tela(l.a)[1], x2: tela(l.b)[0], y2: tela(l.b)[1], stroke: 'var(--pl-sel, #d40)', 'stroke-width': 4 }, sobre);
              if (modo === 'paredes') {
                var h = tela(meio), alca = no('circle', { cx: h[0], cy: h[1], r: 14, fill: 'var(--pl-alca, #d40)', stroke: '#fff', 'stroke-width': 2, 'data-alca': r.id + ':' + l.i, style: 'cursor:grab' }, sobre);
                ligarAlca(alca, r, l, n);
              }
            }
            if (modo === 'medidas' && l.comp >= 0.35) {
              var p = tela([meio[0] - n[0] * 0.3, meio[1] - n[1] * 0.3]), med = estado.medidas[M.chave(andarId, r.id, l.i)], conf = med && med.confirmada;
              var g = no('g', { 'data-medida': r.id + ':' + l.i, style: 'cursor:pointer' }, sobre);
              no('rect', { x: p[0] - 34, y: p[1] - 14, width: 68, height: 28, rx: 4, fill: 'var(--pl-chip-bg, #fff)', stroke: conf ? 'var(--pl-ok, #060)' : 'var(--pl-chip-borda, #777)' }, g);
              var tx = no('text', { x: p[0], y: p[1] + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'var(--pl-fonte-num, monospace)', fill: 'var(--pl-chip-fg, #111)' }, g);
              tx.textContent = (conf ? '' : '≈ ') + M.formatar(l.comp) + (conf ? ' ✓' : '');
              g.addEventListener('click', function (ev) { ev.stopPropagation(); emitir('medida', { regiaoId: r.id, i: l.i }); });
              g.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
            }
          });
        });
      }
      function ligarAlca(alca, r, l, n) {
        alca.addEventListener('pointerdown', function (ev) {
          ev.stopPropagation(); ev.preventDefault();
          var x0 = ev.clientX, y0 = ev.clientY, ult = 0;
          try { alca.setPointerCapture(ev.pointerId); } catch (e) {}
          function mover(e2) { ult = Math.round((((e2.clientX - x0) * n[0] - (e2.clientY - y0) * n[1]) / esc) * 100) / 100; emitir('arrastar', { regiaoId: r.id, i: l.i, delta: ult, fim: false }); }
          function soltar() { alca.removeEventListener('pointermove', mover); alca.removeEventListener('pointerup', soltar); alca.removeEventListener('pointercancel', soltar); emitir('arrastar', { regiaoId: r.id, i: l.i, delta: ult, fim: true }); }
          alca.addEventListener('pointermove', mover); alca.addEventListener('pointerup', soltar); alca.addEventListener('pointercancel', soltar);
        });
      }
      function acertar(x, y) {
        var a = andar(); if (!a) return { regiaoId: null, i: null };
        var rs = M.regioes(a), achou = null, lado = null, melhor = 0.25;
        rs.forEach(function (r) { if (!achou && M.contem(r, x, y)) achou = r; });
        if (achou) M.lados(achou).forEach(function (l) {
          var dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], L2 = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((x - l.a[0]) * dx + (y - l.a[1]) * dy) / L2));
          var d = Math.sqrt(Math.pow(x - (l.a[0] + t * dx), 2) + Math.pow(y - (l.a[1] + t * dy), 2));
          if (d < melhor) { melhor = d; lado = l.i; }
        });
        return { regiaoId: achou ? achou.id : null, i: lado };
      }
      var toque = null;
      svg.addEventListener('pointerdown', function (ev) {
        toque = { x: ev.clientX, y: ev.clientY, ox: ox, oy: oy, moveu: false, segurou: false };
        toque.timer = setTimeout(function () {
          if (!toque || toque.moveu) return;
          toque.segurou = true;
          var w = mundo(toque.x, toque.y), h = acertar(w[0], w[1]);
          if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) {} }
          if (h.regiaoId) emitir('segurar', { regiaoId: h.regiaoId, x: w[0], y: w[1], clientX: toque.x, clientY: toque.y });
        }, 500);
      });
      svg.addEventListener('pointermove', function (ev) {
        if (!toque || toque.segurou) return;
        var dx = ev.clientX - toque.x, dy = ev.clientY - toque.y;
        if (!toque.moveu && Math.sqrt(dx * dx + dy * dy) > 10) { toque.moveu = true; clearTimeout(toque.timer); }
        if (toque.moveu) { ox = toque.ox + dx; oy = toque.oy + dy; desenhar(); }
      });
      function fimToque(ev) {
        if (!toque) return;
        clearTimeout(toque.timer);
        var t = toque; toque = null;
        if (t.moveu || t.segurou || ev.type === 'pointercancel') return;
        var w = mundo(ev.clientX, ev.clientY); emitir('toque', acertar(w[0], w[1]));
      }
      svg.addEventListener('pointerup', fimToque); svg.addEventListener('pointercancel', fimToque);
      svg.addEventListener('dblclick', function (ev) { var w = mundo(ev.clientX, ev.clientY), h = acertar(w[0], w[1]); if (h.regiaoId) emitir('segurar', { regiaoId: h.regiaoId, x: w[0], y: w[1], clientX: ev.clientX, clientY: ev.clientY }); });
      svg.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
      svg.addEventListener('wheel', function (ev) { ev.preventDefault(); vista.zoom(ev.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
      var vista = {
        definir: function (e, id) { estado = e; andarId = id; desenhar(); },
        enquadrar: function () {
          var a = andar(); if (!a) return;
          var c = M.caixa(a), r = svg.getBoundingClientRect(), m = 0.6;
          esc = Math.min(r.width / (c.x1 - c.x0 + 2 * m), r.height / (c.y1 - c.y0 + 2 * m)) || 50;
          ox = r.width / 2 - ((c.x0 + c.x1) / 2) * esc; oy = r.height / 2 + ((c.y0 + c.y1) / 2) * esc; desenhar();
        },
        modo: function (m) { modo = m; desenhar(); },
        selecionar: function (id) { sel = id || null; desenhar(); },
        selecionarLado: function (id, i) { selLado = (id == null) ? null : { regiaoId: id, i: i }; desenhar(); },
        previa: function (a) { previa = a || null; desenhar(); },
        zoom: function (f) { var r = svg.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2; ox = cx - (cx - ox) * f; oy = cy - (cy - oy) * f; esc *= f; desenhar(); },
        on: function (ev, fn) { (ouvintes[ev] = ouvintes[ev] || []).push(fn); }
      };
      return vista;
    }
  };
})(window.Planta);
