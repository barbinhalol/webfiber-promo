/* IMITAÇÃO do js/tresd.js (agente D), só para testar o tests/e2e.js enquanto o 3D de verdade (agente E) não existe:
   um <canvas> WebGL com um chão e uma caixa por cômodo, e o evento 'pronto'. */
window.Planta = window.Planta || {};
(function () {
  'use strict';
  var ouvintes = [], r = null, cena, cam, quadro = 0, caixa = null;
  function emitir(e) { ouvintes.forEach(function (f) { try { f(e); } catch (x) { /* segue */ } }); }
  function montar(estado) {
    cena = new THREE.Scene(); cena.background = new THREE.Color(0xdfe9ee);
    cena.add(new THREE.HemisphereLight(0xffffff, 0x777777, 1));
    estado.andares.forEach(function (a, k) {
      a.comodos.concat(a.areas).forEach(function (c, j) {
        var xs = c.pts.map(function (p) { return p[0]; }), ys = c.pts.map(function (p) { return p[1]; });
        var w = Math.max.apply(null, xs) - Math.min.apply(null, xs), d = Math.max.apply(null, ys) - Math.min.apply(null, ys);
        var m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL((j * 0.13 + k * 0.4) % 1, 0.5, 0.6) }));
        m.position.set(Math.min.apply(null, xs) + w / 2, k * 2.75, -(Math.min.apply(null, ys) + d / 2)); cena.add(m);
      });
    });
  }
  function passo() { if (!quadro) { return; } r.render(cena, cam); quadro = requestAnimationFrame(passo); }
  Planta.tresd = {
    abrir: function (el, estado) {
      caixa = el;
      if (typeof THREE === 'undefined') { el.textContent = 'O Croqui 3D não abriu: o motor gráfico não carregou.'; emitir({ tipo: 'erro', motivo: 'sem-three' }); return; }
      try {
        if (!r) {
          r = new THREE.WebGLRenderer({ antialias: true }); el.appendChild(r.domElement);
          r.domElement.style.cssText = 'display:block;width:100%;height:100%';
          cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100); cam.position.set(3, 9, 9); cam.lookAt(3, 0, -3.5);
        }
        var b = el.getBoundingClientRect(); r.setSize(Math.max(50, b.width), Math.max(50, b.height), false); cam.aspect = Math.max(50, b.width) / Math.max(50, b.height); cam.updateProjectionMatrix();
        montar(estado);
        if (!quadro) { quadro = requestAnimationFrame(passo); }
        setTimeout(function () { emitir({ tipo: 'pronto' }); }, 300);
      } catch (e) { el.textContent = 'O Croqui 3D não abriu neste aparelho.'; emitir({ tipo: 'erro', motivo: String(e) }); }
    },
    atualizar: function (estado) { if (r) { montar(estado); } },
    fechar: function () { if (quadro) { cancelAnimationFrame(quadro); quadro = 0; } },
    aoEvento: function (fn) { if (typeof fn === 'function') { ouvintes.push(fn); } }
  };
})();
