/* Planta.arm — salvamento (agente C).
 *
 * Dois documentos: 'planta/geometria' ({ versaoBase, andares }) e 'planta/anotacoes' ({ medidas, obs }).
 * Nuvem  = capacidade `db` do Artifact (await window.claude.use('db')).
 * Reserva = localStorage (um espelho por documento), sempre com try/catch.
 *
 * Regras seguidas aqui:
 *  - salvar() junta rajadas (1 s) e só grava quando o conteúdo mudou (comparação canônica, com as chaves em ordem);
 *  - uma escrita por vez por documento: a seguinte só sai quando a anterior terminou;
 *  - nada é escrito dentro do callback de snapshot nem ao carregar. Única exceção, de propósito: uma mudança
 *    que a pessoa fez numa visita anterior e que nunca chegou à nuvem (espelho com `pendente`) é enviada depois de carregar;
 *  - snapshots com hasPendingWrites (ou fromCache) são ignorados, e o eco das próprias escritas não vira "mudança de outro aparelho";
 *  - o carregamento tem limite de 10 s: se estourar, a página abre com o espelho deste aparelho (ou com a base) e avisa;
 *  - `set` recusado com invalid_argument = a pessoa não pode escrever: vira somente leitura e a tela volta ao que está salvo.
 */
window.Planta = window.Planta || {};
(function (P) {
  'use strict';

  var CAMINHOS = { geometria: 'planta/geometria', anotacoes: 'planta/anotacoes' };
  var NOMES = ['geometria', 'anotacoes'];
  var PREFIXO = 'planta-editor:v1:';
  var cfg = P.armConfig || {};                       // só para testes: { juntarMs, limiteCargaMs, limiteEscritaMs }
  var JUNTAR_MS = cfg.juntarMs != null ? cfg.juntarMs : 1000;
  var LIMITE_CARGA_MS = cfg.limiteCargaMs != null ? cfg.limiteCargaMs : 10000;
  var LIMITE_ESCRITA_MS = cfg.limiteEscritaMs != null ? cfg.limiteEscritaMs : 15000;
  var MAX_BYTES = 250 * 1024;                        // o documento aceita até 256 KiB
  var ESPERAS = [5000, 15000, 30000, 60000];         // novas tentativas depois de falha de conexão

  var db = null;
  var onde = 'aparelho';          // 'nuvem' quando o banco respondeu
  var podeEscrever = true;
  var carregando = false;
  var prometido = null;
  var localOk = true;             // o localStorage aceitou a última gravação
  var problema = null;            // null | { estado: 'erro'|'sem-conexao', motivo }
  var ultimoEmitido = '';
  var ouvintesMudar = [], ouvintesEstado = [];
  var timerLocal = null;

  var partes = {};
  NOMES.forEach(function (nome) {
    partes[nome] = {
      nome: nome,
      ref: null,                  // referência do documento na nuvem
      cancelar: null,             // função que desliga o onSnapshot
      atual: null,                // objeto mais recente que este aparelho conhece
      canonAtual: null,
      canonNuvem: null,           // último conteúdo que se sabe estar na nuvem (null = documento ainda não existe)
      sincronizado: false,        // a nuvem já respondeu para este documento
      base: null,                 // marca do conteúdo da nuvem em que as mudanças locais se apoiam
      pendente: false,            // há mudança local que ainda não chegou à nuvem
      timer: null, escrevendo: false, conferir: false, tentativas: 0, reassinou: 0
    };
  });

  /* ---------- utilidades ---------- */

  function clonar(o) { return o == null ? null : JSON.parse(JSON.stringify(o)); }
  /* na nuvem cada documento é { v: 1, json: '<objeto em texto>' }: a planta tem listas dentro de listas (pts), que um banco de documentos pode recusar */
  function embrulhar(o) { return { v: 1, json: JSON.stringify(o) }; }
  function desembrulhar(d) { if (d && typeof d.json === 'string') { try { return JSON.parse(d.json); } catch (e) { return null; } } return d == null ? null : clonar(d); }

  // Texto canônico: mesmas chaves em ordem alfabética, para comparar sem depender da ordem em que o banco devolve.
  function canon(v) {
    if (v === null || v === undefined) return 'null';
    if (typeof v !== 'object') return JSON.stringify(v) || 'null';
    if (Array.isArray(v)) { var a = []; for (var i = 0; i < v.length; i++) a.push(canon(v[i])); return '[' + a.join(',') + ']'; }
    var ks = Object.keys(v).sort(), o = [];
    for (var k = 0; k < ks.length; k++) if (v[ks[k]] !== undefined) o.push(JSON.stringify(ks[k]) + ':' + canon(v[ks[k]]));
    return '{' + o.join(',') + '}';
  }

  function marca(c) {             // resumo curto de um texto canônico (FNV-1a de 32 bits + tamanho)
    if (c == null) return null;
    var h = 0x811c9dc5;
    for (var i = 0; i < c.length; i++) { h ^= c.charCodeAt(i); h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0; }
    return h.toString(16) + ':' + c.length;
  }

  function tamanho(texto) {
    try { return new Blob([texto]).size; } catch (e) { return texto.length * 2; }
  }

  function esperar(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

  function comLimite(promessa, ms, valorSeEstourar) {
    return new Promise(function (ok, falha) {
      var t = setTimeout(function () { ok(valorSeEstourar); }, ms);
      Promise.resolve(promessa).then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); falha(e); });
    });
  }

  function codigo(e) { return (e && typeof e === 'object' && e.code) ? String(e.code) : 'unavailable'; }
  function semAcesso(c) { return c === 'revoked' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed'; }

  /* ---------- espelho neste aparelho ---------- */

  function lerLocal(nome) {
    try {
      var t = window.localStorage.getItem(PREFIXO + nome);
      if (!t) return null;
      var o = JSON.parse(t);
      if (o && typeof o === 'object' && o.dados && typeof o.dados === 'object' && !Array.isArray(o.dados)) return o;
    } catch (e) { /* sem acesso ao armazenamento, ou conteúdo estragado: segue sem espelho */ }
    return null;
  }

  function gravarLocal(nome) {
    var p = partes[nome];
    try {
      if (p.atual == null) window.localStorage.removeItem(PREFIXO + nome);
      else window.localStorage.setItem(PREFIXO + nome, JSON.stringify({ v: 1, dados: p.atual, pendente: !!p.pendente, base: p.base || null, em: new Date().toISOString() }));
      localOk = true;
    } catch (e) { localOk = false; }
    return localOk;
  }

  /* ---------- avisos para a página ---------- */

  function emitirEstado() {
    var ocupado = !!timerLocal, e;
    NOMES.forEach(function (n) { var p = partes[n]; if (p.escrevendo || p.timer) ocupado = true; });
    if (carregando) return;
    if (problema && problema.estado === 'erro') e = 'erro';
    else if (ocupado && !(problema && problema.estado === 'sem-conexao')) e = 'salvando';
    else if (problema) e = problema.estado;
    else if (onde === 'aparelho' && !localOk) e = 'erro';
    else e = 'salvo';
    var motivo = problema ? problema.motivo : (e === 'erro' ? 'aparelho' : null);
    var chave = e + '|' + onde + '|' + podeEscrever + '|' + motivo;
    if (chave === ultimoEmitido) return;
    ultimoEmitido = chave;
    var detalhe = { onde: onde, podeEscrever: podeEscrever, motivo: motivo };
    ouvintesEstado.slice().forEach(function (fn) { try { fn(e, detalhe); } catch (err) { relatar(err); } });
  }

  function avisarMudanca(nome, objeto, motivo) {
    if (carregando) return;                         // durante a carga quem entrega os dados é o resultado de iniciar()
    var dados = { parte: nome, objeto: clonar(objeto), motivo: motivo || 'outro-aparelho' };
    ouvintesMudar.slice().forEach(function (fn) { try { fn(dados); } catch (err) { relatar(err); } });
  }

  function relatar(err) { try { if (window.console && console.error) console.error('[Planta.arm]', err); } catch (e) { /* nada */ } }

  /* ---------- juntar anotações de dois lados (nunca perder observação) ---------- */

  function mesclarAnotacoes(remoto, local) {
    remoto = remoto || {}; local = local || {};
    var out = {}, k;
    for (k in remoto) if (Object.prototype.hasOwnProperty.call(remoto, k)) out[k] = clonar(remoto[k]);
    for (k in local) if (Object.prototype.hasOwnProperty.call(local, k) && k !== 'medidas' && k !== 'obs') out[k] = clonar(local[k]);
    out.medidas = {};
    [remoto.medidas, local.medidas].forEach(function (m) {
      if (m && typeof m === 'object') for (var c in m) if (Object.prototype.hasOwnProperty.call(m, c)) out.medidas[c] = clonar(m[c]);
    });
    out.obs = {};
    var ro = (remoto.obs && typeof remoto.obs === 'object') ? remoto.obs : {}, lo = (local.obs && typeof local.obs === 'object') ? local.obs : {};
    var chaves = {};
    Object.keys(ro).forEach(function (c) { chaves[c] = 1; }); Object.keys(lo).forEach(function (c) { chaves[c] = 1; });
    Object.keys(chaves).forEach(function (c) {
      var porId = {}, ordem = [];
      function quando(n) { return String((n && (n.editada || n.criada)) || ''); }
      [ro[c], lo[c]].forEach(function (lista, deLocal) {
        if (!Array.isArray(lista)) return;
        lista.forEach(function (n) {
          if (!n || typeof n !== 'object' || n.id == null) return;
          var id = String(n.id);
          if (!porId[id]) { porId[id] = clonar(n); ordem.push(id); }
          else if (quando(n) > quando(porId[id]) || (deLocal && quando(n) === quando(porId[id]))) porId[id] = clonar(n);
        });
      });
      if (!ordem.length) return;
      ordem.sort(function (a, b) { var x = String(porId[a].criada || ''), y = String(porId[b].criada || ''); return x < y ? -1 : (x > y ? 1 : 0); });
      out.obs[c] = ordem.map(function (id) { return porId[id]; });
    });
    return out;
  }

  /* ---------- chegada de conteúdo da nuvem (carga inicial, carga atrasada e mudança de outro aparelho) ---------- */

  function adotar(p, objeto, motivo) {
    p.atual = clonar(objeto);
    p.canonAtual = objeto == null ? null : canon(objeto);
    gravarLocal(p.nome);
    avisarMudanca(p.nome, p.atual, motivo);
  }

  function receber(nome, remoto) {
    var p = partes[nome];
    var cRem = remoto == null ? null : canon(remoto);
    if (p.sincronizado && cRem === p.canonNuvem) return;          // nada novo (inclusive o eco do que este aparelho gravou)
    p.canonNuvem = cRem;
    p.sincronizado = true;
    var mRem = marca(cRem);

    if (!p.pendente) {                                            // este aparelho não tem nada por enviar
      p.base = mRem;
      if (cRem !== p.canonAtual) adotar(p, remoto);                // inclusive "não há nada salvo": volta à base
      else gravarLocal(nome);
      return;
    }
    if (cRem === p.canonAtual) {                                  // a nuvem já tem exatamente o que está aqui
      p.pendente = false; p.base = mRem; gravarLocal(nome); return;
    }
    if (remoto == null) { agendar(nome); return; }                // a nuvem está vazia: o que há aqui sobe
    if (nome === 'anotacoes') {                                   // junta as observações dos dois lados
      var junto = mesclarAnotacoes(remoto, p.atual), cJunto = canon(junto);
      p.base = mRem;
      p.pendente = cJunto !== cRem;
      if (cJunto !== p.canonAtual) adotar(p, junto, 'juntado'); else gravarLocal(nome);
      if (p.pendente) agendar(nome);
      return;
    }
    if (p.base === mRem) { agendar(nome); return; }               // a nuvem continua como estava quando a mudança foi feita: ela sobe
    p.pendente = false; p.base = mRem;                            // a geometria mudou em outro lugar nesse meio-tempo: vale a da nuvem
    if (p.timer) { clearTimeout(p.timer); p.timer = null; }
    adotar(p, remoto, 'nuvem-venceu');
  }

  /* ---------- escrita na nuvem ---------- */

  function agendar(nome, ms) {
    var p = partes[nome];
    if (!db || !p.ref || !podeEscrever) return;
    if (p.timer) clearTimeout(p.timer);
    p.timer = setTimeout(function () { p.timer = null; descarregar(nome); }, ms == null ? JUNTAR_MS : ms);
  }

  function descarregar(nome) {
    var p = partes[nome];
    if (!db || !p.ref || !podeEscrever || !p.pendente) { emitirEstado(); return; }
    if (p.escrevendo) return;                                     // uma escrita por vez: quando a atual terminar, confere de novo
    if (!p.sincronizado) { emitirEstado(); return; }              // sem saber o que há na nuvem, não escreve por cima
    var c = p.canonAtual, objeto = p.atual;
    if (c == null || c === p.canonNuvem) { p.pendente = false; gravarLocal(nome); emitirEstado(); return; }
    if (tamanho(c) > MAX_BYTES) { problema = { estado: 'erro', motivo: 'grande' }; emitirEstado(); return; }

    p.escrevendo = true;
    emitirEstado();
    var lento = setTimeout(function () {                          // a escrita não voltou: avisa, mas continua esperando por ela
      if (p.escrevendo) { problema = { estado: 'sem-conexao', motivo: 'lento' }; emitirEstado(); }
    }, LIMITE_ESCRITA_MS);

    gravarComNovaTentativa(p, objeto).then(function () {
      clearTimeout(lento);
      p.escrevendo = false; p.tentativas = 0;
      p.canonNuvem = c; p.base = marca(c);
      if (p.canonAtual === c) p.pendente = false;
      gravarLocal(nome);
      if (problema && problema.estado === 'sem-conexao') problema = null;
      if (problema && problema.motivo === 'cheio') problema = null;
      if (p.conferir) { p.conferir = false; lerUmaVez(p).then(emitirEstado, emitirEstado); }
      if (p.pendente) agendar(nome, 0); else emitirEstado();
    }, function (e) {
      clearTimeout(lento);
      p.escrevendo = false; p.conferir = false;
      falhaDeEscrita(p, codigo(e));
    });
  }

  function gravarComNovaTentativa(p, objeto) {
    return p.ref.set(embrulhar(objeto)).then(null, function (e) {
      if (codigo(e) !== 'unavailable') throw e;
      return esperar(300 + Math.random() * 600).then(function () { return p.ref.set(embrulhar(objeto)); });   // uma nova tentativa, com pequena espera
    });
  }

  function falhaDeEscrita(p, c) {
    if (c === 'invalid_argument' || c === 'transform_error') {    // a pessoa não pode escrever aqui
      virarSomenteLeitura();
      return;
    }
    if (semAcesso(c)) { perderNuvem(); return; }
    if (c === 'quota_exceeded') { problema = { estado: 'erro', motivo: 'cheio' }; emitirEstado(); return; }
    problema = { estado: 'sem-conexao', motivo: c };              // unavailable, resource_exhausted ou código desconhecido
    var espera = ESPERAS[Math.min(p.tentativas, ESPERAS.length - 1)];
    p.tentativas++;
    agendar(p.nome, espera);
    emitirEstado();
  }

  function virarSomenteLeitura() {
    podeEscrever = false;
    problema = { estado: 'erro', motivo: 'somente-leitura' };
    NOMES.forEach(function (n) {
      var p = partes[n];
      if (p.timer) { clearTimeout(p.timer); p.timer = null; }
      if (!p.pendente) return;
      p.pendente = false;
      if (p.sincronizado) {                                       // a tela volta ao que está de fato salvo
        var salvo = p.canonNuvem == null ? null : JSON.parse(p.canonNuvem);
        if (p.canonNuvem !== p.canonAtual) adotar(p, salvo, 'somente-leitura'); else gravarLocal(n);
      }
    });
    emitirEstado();
  }

  function perderNuvem() {                                        // o acesso ao banco foi retirado: segue só neste aparelho
    NOMES.forEach(function (n) {
      var p = partes[n];
      if (p.timer) { clearTimeout(p.timer); p.timer = null; }
      if (p.cancelar) { try { p.cancelar(); } catch (e) { /* nada */ } p.cancelar = null; }
      p.ref = null;
      gravarLocal(n);
    });
    db = null; onde = 'aparelho'; problema = null;
    emitirEstado();
  }

  /* ---------- ligação com a nuvem ---------- */

  function assinar(p) {
    if (!p.ref || p.cancelar) return;
    try {
      p.cancelar = p.ref.onSnapshot(function (snap) {
        try {
          var meta = (snap && snap.metadata) || {};
          if (meta.hasPendingWrites || meta.fromCache) return;    // escrita desta própria página, ou cópia ainda não confirmada
          var dados = snap.exists ? desembrulhar(snap.data()) : null;
          if (p.escrevendo) {                                     // chegou algo no meio de uma escrita: confere quando ela terminar
            if ((dados == null ? null : canon(dados)) !== p.canonNuvem) p.conferir = true;
            return;
          }
          receber(p.nome, dados);
          if (problema && problema.estado === 'sem-conexao' && !p.escrevendo) { problema = null; NOMES.forEach(function (n) { if (partes[n].pendente) agendar(n, 0); }); }
          emitirEstado();
          aoSincronizar();
        } catch (err) { relatar(err); }
      }, function (e) {
        p.cancelar = null;
        var c = codigo(e);
        if (semAcesso(c)) { perderNuvem(); aoSincronizar(); return; }
        if (c === 'invalid_argument') { relatar(e); return; }
        if (p.reassinou < 5) {                                    // a ligação caiu: assina de novo mais tarde
          p.reassinou++;
          setTimeout(function () { if (db && p.ref) assinar(p); }, 15000 * p.reassinou);
        }
      });
    } catch (err) { relatar(err); }
  }

  function lerUmaVez(p) {
    if (!p.ref) return Promise.resolve();
    function tentar() { return p.ref.get().then(function (snap) { if (!db) return; receber(p.nome, snap.exists ? desembrulhar(snap.data()) : null); }); }
    return tentar().then(null, function (e) {
      var c = codigo(e);
      if (semAcesso(c)) { perderNuvem(); return; }
      if (c !== 'unavailable') { relatar(e); return; }
      return esperar(300 + Math.random() * 600).then(tentar).then(null, function () { /* fica por conta do onSnapshot */ });
    });
  }

  var avisarSincronia = [];
  function tudoSincronizado() { return !db || NOMES.every(function (n) { return partes[n].sincronizado; }); }
  function aoSincronizar() { if (tudoSincronizado()) { var fs = avisarSincronia; avisarSincronia = []; fs.forEach(function (f) { f(); }); } }

  function conferirPermissao() {                                  // se a plataforma já souber que a pessoa só lê, nem deixa editar
    try {
      if (!window.claude || typeof window.claude.use !== 'function') return Promise.resolve();
      return comLimite(Promise.resolve(window.claude.use('user')).then(function (user) {
        if (!user || typeof user.can !== 'function') return null;
        return user.can('data.write');
      }), 1500, null).then(function (pode) { if (pode === false) podeEscrever = false; }, function () { /* sem resposta: decide na primeira escrita */ });
    } catch (e) { return Promise.resolve(); }
  }

  function conectar() {
    var pedido;
    try { pedido = (window.claude && typeof window.claude.use === 'function') ? window.claude.use('db') : null; } catch (e) { pedido = null; }
    return Promise.resolve(pedido).then(function (banco) {
      if (!banco || typeof banco.doc !== 'function') return;      // sem nuvem: fica só neste aparelho
      try { NOMES.forEach(function (n) { partes[n].ref = banco.doc(CAMINHOS[n]); }); }
      catch (e) { relatar(e); NOMES.forEach(function (n) { partes[n].ref = null; }); return; }
      db = banco; onde = 'nuvem';
      var permissao = conferirPermissao();
      NOMES.forEach(function (n) { assinar(partes[n]); });
      var leituras = Promise.all(NOMES.map(function (n) { return lerUmaVez(partes[n]); }));
      var sincronia = new Promise(function (ok) { avisarSincronia.push(ok); });
      leituras.then(aoSincronizar, aoSincronizar);
      return Promise.all([sincronia, permissao]);
    }, function (e) { relatar(e); });
  }

  /* ---------- interface pública ---------- */

  function resultado(estourou) {
    return {
      geometria: clonar(partes.geometria.atual),
      anotacoes: clonar(partes.anotacoes.atual),
      onde: onde,
      podeEscrever: podeEscrever,
      estourou: !!estourou                                        // extra: o limite de 10 s venceu antes de a nuvem responder
    };
  }

  function iniciar() {
    if (prometido) return prometido;
    carregando = true;
    NOMES.forEach(function (n) {                                  // espelho deste aparelho (última versão vista aqui)
      var p = partes[n], m = lerLocal(n);
      if (m) { p.atual = m.dados; p.canonAtual = canon(m.dados); p.pendente = !!m.pendente; p.base = m.base || null; }
    });
    prometido = new Promise(function (resolver) {
      var feito = false;
      function terminar(estourou) {
        if (feito) return;
        feito = true; clearTimeout(limite);
        carregando = false;
        if (estourou) problema = { estado: 'sem-conexao', motivo: 'carga' };
        resolver(resultado(estourou));
        setTimeout(function () {                                  // depois que a página recebeu os dados
          emitirEstado();
          NOMES.forEach(function (n) { if (partes[n].pendente && partes[n].sincronizado) agendar(n); });
        }, 0);
      }
      var limite = setTimeout(function () { terminar(true); }, LIMITE_CARGA_MS);
      conectar().then(function () {
        if (feito && problema && problema.motivo === 'carga') { problema = null; emitirEstado(); NOMES.forEach(function (n) { if (partes[n].pendente) agendar(n); }); }
        terminar(false);
      }, function (e) { relatar(e); terminar(false); });
    });
    return prometido;
  }

  function salvar(nome, objeto) {
    var p = partes[nome];
    if (!p || objeto == null || typeof objeto !== 'object' || !podeEscrever) return;
    var c = canon(objeto);
    if (c === p.canonAtual) return;                               // só quando mudou
    p.atual = clonar(objeto); p.canonAtual = c;
    p.pendente = true;                                            // ainda não está na nuvem (se um dia houver nuvem, sobe)
    gravarLocal(nome);                                            // o espelho é gravado na hora: fechar a página não perde nada
    if (db && p.ref) {
      if (problema && problema.estado === 'erro' && problema.motivo !== 'somente-leitura') problema = null;
      agendar(nome);
    } else {
      if (timerLocal) clearTimeout(timerLocal);
      timerLocal = setTimeout(function () { timerLocal = null; emitirEstado(); }, Math.min(JUNTAR_MS, 350));
    }
    emitirEstado();
  }

  function descarregarTudo() {                                    // envia já o que estiver esperando (página indo para o fundo)
    NOMES.forEach(function (n) {
      var p = partes[n];
      if (p.timer && p.tentativas === 0) { clearTimeout(p.timer); p.timer = null; descarregar(n); }
    });
  }

  try {
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') descarregarTudo(); });
    window.addEventListener('pagehide', descarregarTudo);
    window.addEventListener('online', function () {
      if (problema && problema.motivo === 'offline') problema = null;
      NOMES.forEach(function (n) { var p = partes[n]; if (p.pendente && !p.escrevendo) { p.tentativas = 0; agendar(n, 0); } });
      emitirEstado();
    });
    window.addEventListener('offline', function () {
      if (db && !problema) { problema = { estado: 'sem-conexao', motivo: 'offline' }; emitirEstado(); }
    });
    window.addEventListener('storage', function (ev) {            // outra aba deste mesmo aparelho (só quando não há nuvem)
      if (db || carregando || !ev || !ev.key || ev.key.indexOf(PREFIXO) !== 0) return;
      var nome = ev.key.slice(PREFIXO.length), p = partes[nome];
      if (!p) return;
      var m = lerLocal(nome);
      if (!m) return;
      var c = canon(m.dados);
      if (c === p.canonAtual) return;
      p.atual = m.dados; p.canonAtual = c; p.pendente = !!m.pendente; p.base = m.base || null;
      avisarMudanca(nome, p.atual, 'outra-aba');
    });
  } catch (e) { /* ambiente sem janela (testes em Node) */ }

  P.arm = {
    iniciar: iniciar,
    salvar: salvar,
    aoMudar: function (fn) { if (typeof fn === 'function') ouvintesMudar.push(fn); },
    aoEstado: function (fn) { if (typeof fn === 'function') ouvintesEstado.push(fn); },
    // extras (fora do contrato, só leitura/diagnóstico):
    descarregar: descarregarTudo,
    situacao: function () {
      return { onde: onde, podeEscrever: podeEscrever, carregando: carregando,
        pendente: NOMES.filter(function (n) { return partes[n].pendente; }),
        escrevendo: NOMES.filter(function (n) { return partes[n].escrevendo; }) };
    },
    _canon: canon,
    _mesclarAnotacoes: mesclarAnotacoes
  };
})(window.Planta);
