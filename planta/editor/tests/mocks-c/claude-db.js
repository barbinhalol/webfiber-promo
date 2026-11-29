/* IMITAÇÃO (agente C) da capacidade `db` do Artifact, para testar js/armazenamento.js no navegador.
   Guarda os documentos no localStorage sob '__fakedb:' para que duas abas do mesmo contexto se enxerguem
   (o evento 'storage' faz o papel do snapshot remoto). Opções em window.__FAKE_DB__:
     { atraso: ms, recusar: true (set rejeita invalid_argument), mudo: true (use('db') nunca responde), semBanco: true } */
(function () {
  var op = window.__FAKE_DB__ || {};
  var PRE = '__fakedb:';
  var escritas = [];
  window.__fakeDbEscritas = escritas;
  function ler(c) { try { var t = localStorage.getItem(PRE + c); return t ? JSON.parse(t) : undefined; } catch (e) { return undefined; } }
  function snap(c, pend) { var d = ler(c); return { id: c.split('/').pop(), exists: d !== undefined, data: function () { return d === undefined ? undefined : Object.freeze(JSON.parse(JSON.stringify(d))); }, metadata: { fromCache: false, hasPendingWrites: !!pend } }; }
  function espera(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  var ouvintes = {};
  function avisar(c, pend) { (ouvintes[c] || []).forEach(function (f) { try { f(snap(c, pend)); } catch (e) { console.error(e); } }); }
  window.addEventListener('storage', function (ev) { if (ev.key && ev.key.indexOf(PRE) === 0) avisar(ev.key.slice(PRE.length), false); });
  var db = {
    doc: function (c) {
      if (c.split('/').length % 2) throw new TypeError('caminho de documento precisa de número par de segmentos');
      return {
        id: c.split('/').pop(), path: c,
        get: function () { return espera(op.atraso || 20).then(function () { return snap(c, false); }); },
        set: function (dados) {
          if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return Promise.reject({ code: 'invalid_argument', message: 'corpo' });
          var registro = { caminho: c, inicio: Date.now(), fim: null, bytes: JSON.stringify(dados).length };
          escritas.push(registro);
          if (op.recusar) return espera(op.atraso || 20).then(function () { registro.fim = Date.now(); throw { code: 'invalid_argument', message: 'sem permissão' }; });
          if (op.offline) return espera(op.atraso || 20).then(function () { registro.fim = Date.now(); throw { code: 'unavailable', message: 'fora do ar' }; });
          var copia = JSON.parse(JSON.stringify(dados));
          return espera(op.atraso || 20).then(function () {
            localStorage.setItem(PRE + c, JSON.stringify(copia));
            registro.fim = Date.now();
            avisar(c, true);                 // latência compensada: a própria escrita, ainda "pendente"
            setTimeout(function () { avisar(c, false); }, 15);   // confirmação
          });
        },
        onSnapshot: function (fn) {
          (ouvintes[c] = ouvintes[c] || []).push(fn);
          setTimeout(function () { fn(snap(c, false)); }, (op.atraso || 20) + 10);
          return function () { ouvintes[c] = (ouvintes[c] || []).filter(function (x) { return x !== fn; }); };
        }
      };
    }
  };
  window.claude = {
    use: function (nome) {
      if (op.mudo) return new Promise(function () {});
      if (nome === 'db') return espera(10).then(function () { return op.semBanco ? null : db; });
      if (nome === 'user') return espera(10).then(function () { return { can: function () { return Promise.resolve(op.podeEscrever === undefined ? null : op.podeEscrever); } }; });
      return Promise.resolve(null);
    }
  };
})();
