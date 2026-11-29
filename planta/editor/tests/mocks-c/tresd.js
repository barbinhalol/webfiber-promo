/* IMITAÇÃO (agente C) de js/tresd.js: só registra as chamadas, para conferir quando a casca chama o quê. */
window.Planta = window.Planta || {};
(function (P) {
  var ouvintes = [], chamadas = [];
  window.__tresd = chamadas;
  function emitir(ev) { ouvintes.forEach(function (f) { f(ev); }); }
  P.tresd = {
    abrir: function (el, estado, op) {
      chamadas.push({ fn: 'abrir', el: el && el.id, andares: estado && estado.andares.length, andarId: op && op.andarId });
      if (!el.querySelector('canvas')) { var c = document.createElement('canvas'); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;background:#234'; el.appendChild(c); }
      setTimeout(function () { emitir({ tipo: 'pronto' }); }, 30);
    },
    atualizar: function (estado) { chamadas.push({ fn: 'atualizar', medidas: Object.keys(estado.medidas || {}).length, obs: Object.keys(estado.obs || {}).length }); },
    fechar: function () { chamadas.push({ fn: 'fechar' }); },
    aoEvento: function (fn) { chamadas.push({ fn: 'aoEvento' }); ouvintes.push(fn); },
    _emitir: emitir
  };
})(window.Planta);
