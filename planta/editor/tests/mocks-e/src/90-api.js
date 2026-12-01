
/* =====================================================================================================
   9. API pública: Planta.tresd.abrir / atualizar / fechar / aoEvento
   ===================================================================================================== */
var S3 = { cont: null, ui: null, motor: null, passeio: null, casa: null, estado: null, pendente: null, aberto: false, carregando: false, pronto: false, erro: null,
  ouvintes: [], noite: false, sofa: 1, pedido: 'auto', forcar: false, andarPedido: 0, primeira: true, obs: null, fraco: false, tarefa: null, refazendo: null, fase: '', fatias: { pior: 0, onde: '' },
  deco: null, itens: [], sel: null, pint: null, pego: null, modo: null, cat: 'sala', assinatura: '', matMarca: null, hist: [], refaz: [], ultimo: '', motivo: '', levar: false, minis: {}, bomba: 0, seq: 0, emCima: '', canto: false, matBase: null };
function assinar(estado) { try { return JSON.stringify(estado.andares); } catch (e) { return ''; } }   // só a geometria: se não mudou, não remonta a casa
function emitir(ev) {
  var ui = S3.ui, c = S3.casa;
  if (ui && c && S3.passeio) {
    if (ev.tipo === 'comodo') ui.comodo(ev.nome, c.an[S3.passeio.andar] ? c.an[S3.passeio.andar].nome : '');
    if (ev.tipo === 'andar') { ui.andar(S3.passeio.andar, c.an.length); ui.comodo(undefined, ev.nome); }
  }
  S3.ouvintes.slice().forEach(function (fn) { try { fn(ev); } catch (e) { /* o ouvinte é de outro módulo */ } });
}
function indiceAndar(estado, andarId) { var a = (estado && estado.andares) || [], i; for (i = 0; i < a.length && i < 2; i++) if (a[i] && a[i].id === andarId) return i; return 0; }
function falha(titulo, texto, erro) {
  S3.carregando = false; S3.erro = { titulo: titulo, texto: texto };
  if (S3.ui) S3.ui.erro(titulo, texto);
  emitir({ tipo: 'erro', mensagem: titulo, detalhe: erro ? String(erro && erro.message || erro) : '' });
}
/* roda um gerador em fatias curtas (≈ 12 ms), devolvendo a vez à página entre elas; pausa enquanto a aba 3D está fechada */
function rodar(gen, fim, erro) {
  var t = { cancelada: false };
  (function fatia() {
    var r;
    if (t.cancelada) return;
    if (!S3.aberto) { setTimeout(fatia, 160); return; }
    var t0 = agoraMs(), t1, t2;
    PRAZO = t0 + 12;
    try {
      do { t1 = agoraMs(); r = gen.next(); t2 = agoraMs(); if (t2 - t1 > S3.fatias.pior) { S3.fatias.pior = Math.round(t2 - t1); S3.fatias.onde = S3.fase; } } while (!r.done && r.value !== 'espera' && t2 < PRAZO);
    } catch (e) { PRAZO = Infinity; if (window.console) console.error('[tresd]', e); erro(e); return; }
    PRAZO = Infinity;
    if (r.done) fim(r.value); else setTimeout(fatia, r.value === 'espera' && t2 - t0 < 1 ? 5 : 0);   // 'espera': a placa ainda está ocupada com a fatia anterior
  })();
  return t;
}
/* monta a casa fora da cena e só no fim troca a antiga pela nova (a tela nunca fica pela metade) */
function* instalarCasa(estado, prog) {
  var ass = assinar(estado), casa = yield* levantarCasa(estado), tc, tv, atlas;
  if (prog) prog(0.4);
  casa.campo = yield* calcularCampos(casa);
  if (prog) prog(0.8);
  luminarias(casa); yield;
  atlas = yield* atlasLuminarias(casa);
  montarCasa(casa); yield;
  tv = new T3.CanvasTexture(atlas); tv.flipY = false; tv.minFilter = tv.magFilter = T3.LinearFilter; tv.generateMipmaps = false;
  tc = new T3.DataTexture(casa.campo.dados, casa.campo.W * 2, casa.campo.H, T3.RGBAFormat); tc.minFilter = tc.magFilter = T3.LinearFilter; tc.generateMipmaps = false; tc.needsUpdate = true;
  S3.motor.retirarCasa(); S3.motor.definirCasa(casa, tc, tv);
  S3.casa = casa; S3.assinatura = ass; S3.passeio.definirCasa(casa); S3.ui.definirCasa(casa, S3.passeio);
  agruparTintas(casa); if (!S3.deco) definirDeco(null);
  S3.sel = null; S3.pint = null; S3.pego = null; resolverItens(); aplicarItens(); aplicarCores(); folhaDoModo();   // decoração: cores e móveis por cima da casa nova
  if (prog) prog(1);
  return casa;
}
/* a escolha do sofá fica guardada no aparelho (se o navegador deixar; sem isso, vale o padrão) */
function lerSofa() { try { var v = window.localStorage.getItem('planta.tresd.sofa'); if (v !== null && /^[0-3]$/.test(v)) S3.sofa = +v; } catch (e) { /* sem armazenamento: segue com o padrão */ } }
function guardarSofa() { try { window.localStorage.setItem('planta.tresd.sofa', String(S3.sofa)); } catch (e) { /* idem */ } }
function acao(nome, d) {
  var P = S3.passeio, M = S3.motor, k;
  if (!S3.pronto || !P || !M || !S3.casa) return;
  if (acaoDeco(nome, d)) { M.sujar(); return; }
  if (nome === 'sofa') {                                                  // o modelo vale para todos os sofás sem modelo próprio; vai no deco (e no aparelho, de reserva)
    S3.sofa = typeof d === 'number' ? ((d % 4) + 4) % 4 : (S3.sofa + 1) % 4; S3.deco.sofa = S3.sofa; guardarSofa();
    if (S3.sel && PECAS[S3.sel.k].sofa && !FAZ_SOFA[S3.sel.m || S3.sofa]) S3.sel = null;
    aplicarItens(); P.desencalhar(); emitirDeco(); folhaDoModo();
  }
  if (nome === 'andar') P.trocarAndar();
  else if (nome === 'ir') P.irPara(d.andar, d.id);
  else if (nome === 'dia') { S3.noite = !S3.noite; M.definirNoite(S3.noite); S3.ui.noite(S3.noite); P.ambiente(); M.exposicao = M.exposicaoAlvo; }
  else if (nome === 'nivel') { k = ['auto', 'alta', 'media', 'baixa']; S3.pedido = k[(k.indexOf(S3.pedido) + 1) % k.length]; M.qualidade(S3.pedido); }
  M.sujar();
}
function medir() { var c = S3.cont; if (!c || !S3.motor) return; var w = c.clientWidth, h = c.clientHeight; if (w > 4 && h > 4) S3.motor.tamanho(w, h); }
function retomar() {
  if (!S3.pronto || !S3.aberto) return;
  S3.ui.ligar(true); medir(); S3.motor.iniciar();
}
function* montagem(ui) {
  var M, S, ent, P;
  function esp(texto, fr) { S3.fase = texto + ' ' + Math.round(fr * 100) + '%'; ui.espera('Montando o passeio…', texto, fr); }
  S3.fraco = (navigator.maxTouchPoints || 0) > 0 && Math.min(window.screen.width || 9999, window.screen.height || 9999) < 900;
  S = S3.fraco ? 512 : 1024;
  esp('Preparando os materiais…', 0.02); yield;
  yield* fazerMateriais(S, function (f) { esp('Preparando os materiais…', 0.02 + f * 0.5); });
  M = S3.motor;
  P = S3.passeio = criarPasseio(M, emitir);
  M.aoQuadro = function (dt) { S3.passeio.quadro(dt); S3.ui.mapa(); }; M.aoProgresso = ui.progresso; M.aoNivel = ui.nivel;
  esp('Levantando as paredes…', 0.54); yield;
  definirDeco((S3.pendente || S3.estado || {}).deco);
  yield* instalarCasa(S3.pendente || S3.estado, function (f) { esp('Levantando as paredes…', 0.54 + f * 0.2); }); S3.pendente = null;
  esp('Plantando a vista…', 0.76); yield;
  ent = yield* criarEntorno(S3.casa, S); M.definirEntorno(ent); yield;
  medir(); M.qualidade(S3.pedido, S3.forcar); M.definirNoite(S3.noite); yield;
  P.inicio(S3.andarPedido); P.quadro(0); P.ambiente(); M.exposicao = M.exposicaoAlvo;
  esp('Acendendo as luzes…', 0.82); yield;
  yield* M.aquecer(function (f) { esp('Acendendo as luzes…', 0.82 + f * 0.18); });
}
function carregar() {
  var ui = S3.ui;
  S3.carregando = true; S3.erro = null; lerSofa();
  ui.espera('Montando o passeio…', 'Na primeira vez leva alguns segundos.', 0);
  T3 = window.THREE;
  if (!T3 || !T3.WebGLRenderer) return falha('O passeio 3D não carregou', 'O componente de 3D não chegou a este aparelho. Confira a internet e abra a aba de novo. A planta continua na aba Croqui.');
  try {
    var tm = agoraMs();
    if (T3.ColorManagement) T3.ColorManagement.legacyMode = false;
    criarUniformes();
    S3.motor = criarMotor(ui.tela);
    S3.fatias.motor = Math.round(agoraMs() - tm);
  } catch (e) {
    S3.motor = null;
    return falha('Este aparelho não consegue mostrar o 3D', 'O navegador não liberou os gráficos 3D (WebGL 2). Tente em outro navegador ou aparelho. A planta continua na aba Croqui.', e);
  }
  ui.tela.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (S3.tarefa) S3.tarefa.cancelada = true; if (S3.motor) { S3.motor.contexto = false; S3.motor.parar(); } S3.pronto = false; S3.carregando = false; S3.erro = { titulo: 'O 3D foi pausado pelo aparelho', texto: 'Faltou memória de vídeo. Toque no botão para montar de novo.' }; ui.erro(S3.erro.titulo, S3.erro.texto, 'Montar o 3D de novo', reiniciar); });
  S3.tarefa = rodar(montagem(ui), function () {
    var M = S3.motor;
    S3.tarefa = null; S3.carregando = false; S3.pronto = true;
    ui.noite(S3.noite); ui.nivel(S3.pedido, M.nivel, M.grau < 3); ui.andar(S3.passeio.andar, S3.casa.an.length); ui.pronto(S3.primeira); S3.primeira = false;
    if (S3.pendente) { var p = S3.pendente; S3.pendente = null; atualizar(p); }
    retomar(); emitir({ tipo: 'pronto' });
  }, function (e) { S3.tarefa = null; falha('Não foi possível montar o 3D', 'Algo deu errado ao montar a cena. Volte para a aba Croqui e tente de novo.', e); });
}
function desmontar() {
  if (S3.tarefa) { S3.tarefa.cancelada = true; S3.tarefa = null; }
  if (S3.refazendo) { S3.refazendo.cancelada = true; S3.refazendo = null; }
  if (S3.obs) { try { S3.obs.disconnect(); } catch (e) { /* ok */ } S3.obs = null; }
  if (S3.motor) { try { S3.motor.descartar(); } catch (e) { /* ok */ } }
  if (MAT) Object.keys(MAT).forEach(function (k) { if (MAT[k] && MAT[k].dispose) MAT[k].dispose(); });
  if (TEX) Object.keys(TEX).forEach(function (k) { var t = TEX[k]; if (!t) return; if (t.isTexture) t.dispose(); else ['map', 'ro', 'rel'].forEach(function (c) { if (t[c]) t[c].dispose(); }); });
  MAT = null; TEX = null; UNI = null; REMENDOS = null;
  if (S3.ui) S3.ui.destruir();
  if (S3.matMarca) { S3.matMarca.dispose(); S3.matMarca = null; }
  if (S3.matBase) { S3.matBase.dispose(); S3.matBase = null; }
  clearTimeout(S3.bomba); S3.bomba = 0; S3.minis = {};
  S3.ui = null; S3.motor = null; S3.passeio = null; S3.casa = null; S3.pronto = false; S3.carregando = false; S3.erro = null;
  S3.deco = null; S3.itens = []; S3.sel = null; S3.pint = null; S3.pego = null; S3.modo = null; S3.assinatura = ''; S3.hist = []; S3.refaz = []; S3.ultimo = ''; S3.levar = false;
}
function reiniciar() { var c = S3.cont, e = S3.estado, a = S3.aberto; desmontar(); S3.cont = null; if (a && c) abrir(c, e, {}); }
function abrir(cont, estado, opc) {
  if (!cont || !doc) return;
  if (estado) S3.estado = estado;
  S3.aberto = true;
  var ai = indiceAndar(S3.estado, opc && opc.andarId);
  if (S3.cont !== cont || !S3.ui) {
    desmontar(); S3.cont = cont; S3.andarPedido = ai;
    S3.ui = criarInterface(cont, acao); S3.ui.gesto = GESTO; S3.ui.foco(!!S3.foco);
    if (window.ResizeObserver) { S3.obs = new window.ResizeObserver(function () { if (S3.aberto) medir(); }); S3.obs.observe(cont); }
  }
  if (S3.pronto) {
    if (opc && opc.andarId && S3.passeio && S3.passeio.andar !== ai && !S3.passeio.escada) S3.passeio.inicio(ai);
    if (estado && !S3.refazendo && definirDeco(estado.deco)) aplicarDeco();   // a decoração pode ter mudado com a aba fechada (outro aparelho)
    retomar(); return;
  }
  S3.andarPedido = ai;
  if (S3.carregando) return;                                             // a montagem em fatias continua de onde parou
  carregar();                                                            // primeira vez, ou nova tentativa depois de um erro
}
/* a planta mudou: refaz a casa em fatias, sem travar; a casa antiga fica na tela até a nova estar pronta */
function atualizar(estado) {
  if (!estado) return;
  S3.estado = estado;
  if (!S3.pronto) { S3.pendente = estado; return; }
  var mudouDeco = definirDeco(estado.deco), ass = assinar(estado);
  if (!S3.refazendo && ass && ass === S3.assinatura) { if (mudouDeco) { aplicarDeco(); S3.motor.sujar(true); } return; }   // mesma planta: no máximo troca cores e móveis, sem remontar
  if (S3.refazendo) S3.refazendo.cancelada = true;
  var copia;
  try { copia = JSON.parse(JSON.stringify({ andares: estado.andares })); } catch (e) { copia = estado; }   // a montagem leva alguns quadros: trabalha numa cópia
  S3.refazendo = rodar(instalarCasa(copia), function () {
    var P = S3.passeio, M = S3.motor, a = P.andar;
    S3.refazendo = null;
    if (M.entorno && M.entorno.predio) M.entorno.predio(S3.casa);
    M.definirNoite(S3.noite);
    if (a < S3.casa.an.length && !P.escada && P.livreEm(a, P.x, P.y)) P.colocar(a, P.x, P.y, P.yaw, P.pitch); else P.inicio(Math.min(a, S3.casa.an.length - 1));
    S3.ui.andar(P.andar, S3.casa.an.length); P.quadro(0); P.ambiente(); M.sujar(true);
  }, function (e) { S3.refazendo = null; falha('Não foi possível atualizar o 3D', 'A planta mudou de um jeito que o 3D não conseguiu acompanhar. Volte para a aba Croqui.', e); });
}
function fechar() {
  S3.aberto = false;
  if (S3.motor) S3.motor.parar();
  if (S3.ui) S3.ui.ligar(false);
}
/* tela cheia: o app avisa (ao ligar, ao desligar e depois de cada abrir). Ligado, some tudo menos a imagem, o controle de andar e a tela de
   espera; sai do modo Pintar/Móveis e solta a seleção, para um toque na tela só olhar. Não emite evento: quem manda é o app. */
function foco(ligado) {
  S3.foco = !!ligado;
  if (S3.foco && S3.pronto && S3.motor && S3.casa && (S3.modo || S3.sel || S3.pint)) { try { trocarModo(null); } catch (e) { S3.modo = null; S3.sel = null; S3.pint = null; } }
  if (S3.ui) S3.ui.foco(S3.foco);
}
Planta.tresd = {
  abrir: abrir, atualizar: atualizar, fechar: fechar, foco: foco,
  aoEvento: function (fn) { if (typeof fn === 'function') S3.ouvintes.push(fn); },
  /* ganchos de teste e depuração (não fazem parte do contrato) */
  depurar: {
    estado: function () {
      var P = S3.passeio, M = S3.motor;
      return { pronto: S3.pronto, aberto: S3.aberto, carregando: S3.carregando, erro: S3.erro, noite: S3.noite, pedido: S3.pedido, sofa: S3.sofa,
        mobilia: S3.casa ? S3.casa.mobilia : [], itens: S3.casa ? S3.casa.itens : [], modo: S3.modo, foco: !!S3.foco, minis: Object.keys(S3.minis).filter(function (k) { return S3.minis[k]; }).length, desfaz: [S3.hist.length, S3.refaz.length], destino: P && P.destino ? [P.destino.x, P.destino.y] : null,
        moveis: S3.itens.map(function (it) { return { k: it.k, a: it.a, r: it.r, x: +it.x.toFixed(3), y: +it.y.toFixed(3), g: it.g, w: it.w, d: it.d, m: it.m || 0, c: it.c || '', oculto: !!it.oculto, sel: it === S3.sel, id: it.id, z: +(it.z || 0).toFixed(3), em: it.em || '', pa: it.pa ? 1 : 0, h: it.h || 0 }; }),
        fatias: S3.fatias, calibre: M ? M.calibre : '', nivel: M ? M.nivel : null, grau: M ? M.grau : -1, custo: M ? Math.round(M.custo) : 0, tela: M ? M.tela() : null, atualizando: !!S3.refazendo,
        ativo: M ? M.ativo() : false, amostra: M ? M.amostra : 0, refinado: M ? M.pronto() : false, quadros: M ? M.quadros : 0, exposicao: M ? M.exposicao : 0, ms: M ? M.emaMs : 0,
        pos: P ? { x: P.x, y: P.y, z: P.z, h: P.h, andar: P.andar, escada: P.escada, yaw: P.yaw, pitch: P.pitch, regiao: P.regiao } : null,
        memoria: M ? { geometrias: M.renderer.info.memory.geometries, texturas: M.renderer.info.memory.textures, chamadas: M.renderer.info.render.calls, triangulos: M.renderer.info.render.triangles } : null,
        lampadas: S3.casa ? S3.casa.lampadas.map(function (l) { return { x: l.x, y: l.y, andar: l.andar, reg: l.reg, tipo: l.tipo, sempre: l.sempre }; }) : [] };
    },
    colocar: function (andar, x, y, yawGraus, pitchGraus) { S3.passeio.colocar(andar, x, y, yawGraus === undefined || yawGraus === null ? undefined : yawGraus * Math.PI / 180, (pitchGraus || 0) * Math.PI / 180); S3.passeio.quadro(0); S3.passeio.ambiente(); S3.motor.exposicao = S3.motor.exposicaoAlvo; S3.motor.sujar(); },
    camera: function (x, y, z, alvoX, alvoY, alvoZ) {                     // câmera livre (vista de fora): desliga o passeio até o próximo colocar()
      var M = S3.motor, f = M.aoQuadro; M.aoQuadro = null; M.camera.position.set(x, z, -y); M.camera.lookAt(alvoX, alvoZ, -alvoY); M.camera.updateMatrixWorld(); M.exposicaoAlvo = M.exposicao = S3.noite ? 1.6 : 0.62; M.reflLigado = false; M.aguaVista = false; M.sujar();
      S3.depurarSolta = function () { M.aoQuadro = f; };
    },
    passeio: function () { if (S3.depurarSolta) { S3.depurarSolta(); S3.depurarSolta = null; } },
    noite: function (sim) { if (S3.noite !== !!sim) acao('dia'); },
    sofa: function (modelo) { acao('sofa', modelo); },
    /* etapa 2: decoração */
    deco: function () { return JSON.parse(JSON.stringify(S3.deco)); },
    paredes: function () { return S3.casa.grupos.map(function (G, i) { var u = G.us[0], at = null, a; S3.casa.grupo.children.forEach(function (m) { if (m.name === u.ch) at = m.geometry.attributes.color; }); a = at ? at.array : [1, 1, 1];
      return { i: i, andar: G.andar, reg: G.reg, n: G.n, p: [+G.p[0].toFixed(3), +G.p[1].toFixed(3)], L: +G.L.toFixed(3), cor: G.cor, faces: G.us.length, rgb: [+a[u.v0 * 3].toFixed(3), +a[u.v0 * 3 + 1].toFixed(3), +a[u.v0 * 3 + 2].toFixed(3)] }; }); },
    paraTela: function (x, y, z) { var M = S3.motor, r = S3.ui.tela.getBoundingClientRect(), v = new T3.Vector3(x, z, -y).project(M.camera); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, frente: v.z < 1 }; },
    pegar: function (id) { var it = S3.itens.filter(function (i) { return i.id === id && !i.oculto; })[0]; if (!it) return false; if (S3.modo !== 'moveis') trocarModo('moveis'); S3.sel = it; aplicarItens(); folhaDoModo(); return true; },   // o mesmo que tocar na peça
    moverSel: function (x, y) { var ok = S3.sel ? moverSel(x, y) : false; if (ok) { desenharSel(); mudouItem(S3.sel); } return { ok: ok, motivo: S3.motivo, x: S3.sel && S3.sel.x, y: S3.sel && S3.sel.y, r: S3.sel && S3.sel.r }; },
    /* conferência para os testes: peça de parede fora da parede, passando do teto ou em cima de porta/janela; peça de apoio no ar;
       móvel de chão na frente de janela mais baixa que ele. Devolve a lista dos problemas (vazia = tudo certo) */
    conferir: function () {
      var casa = S3.casa, out = [];
      S3.itens.forEach(function (it) {
        var pc = PECAS[it.k], A = casa.an[it.a], h = it.h || (pc && pc.alt) || 0, zb = it.a * ALT.andar, u, q, e, P = [], i, j, nu, nv, reg;
        if (it.oculto || !pc || !A) return;
        if (it.pa) {
          u = faceDaParede(casa, it.a, it.x - it.pn[0] * it.d / 2, it.y - it.pn[1] * it.d / 2, it.pn);
          if (!u) { out.push([it.id, it.k, 'sem parede']); return; }
          q = (it.x - u.a[0]) * u.t[0] + (it.y - u.a[1]) * u.t[1];
          if (q - it.w / 2 < -0.005 || q + it.w / 2 > u.comp + 0.005) out.push([it.id, it.k, 'passa da ponta da parede']);
          if (it.z < 0 || zb + it.z + h > u.z1 + 0.005) out.push([it.id, it.k, 'passa do teto']);
          if (u.vaos.some(function (v) { return q + it.w / 2 > v[0] + 0.005 && q - it.w / 2 < v[1] - 0.005 && zb + it.z + h > v[2] + 0.005 && zb + it.z < v[3] - 0.005; })) out.push([it.id, it.k, 'em cima de porta ou janela']);
          return;
        }
        if (pc.teto) { reg = A.regiaoEm(it.x, it.y); if (!reg || !reg.comodo || Math.abs(it.z + pc.alt - ALT.pe) > 0.01) out.push([it.id, it.k, 'fora do teto']); return; }
        if ((it.z || 0) > 0) { if (!it.em && !topoDe(casa, it, it.x, it.y, true)) out.push([it.id, it.k, 'no ar']); return; }
        if (pc.chao) return;
        e = eixosItem(it); nu = Math.max(2, Math.ceil(it.w / 0.1)); nv = Math.max(2, Math.ceil(it.d / 0.1));
        for (i = 0; i <= nu; i++) for (j = 0; j <= nv; j++) P.push([it.x + e.l[0] * (i / nu - 0.5) * it.w + e.f[0] * (j / nv - 0.5) * it.d, it.y + e.l[1] * (i / nu - 0.5) * it.w + e.f[1] * (j / nv - 0.5) * it.d]);
        A.vaos.forEach(function (v) {
          if (v.tipo === 'porta' || v.tipo === 'correr' || v.z0 === undefined || v.z0 >= Math.min(pc.alt - 0.02, 1.5)) return;      // portas: quem confere é podeFicar; a regra é para janela baixa (peitoril a menos de 1,5 m) e mais baixa que o móvel
          if (P.some(function (p) { var s = (p[0] - v.a[0]) * v.tx + (p[1] - v.a[1]) * v.ty, d = (p[0] - v.a[0]) * v.nx + (p[1] - v.a[1]) * v.ny; return s > 0.02 && s < v.larg - 0.02 && Math.abs(d) < 0.5; })) out.push([it.id, it.k, 'na frente da janela ' + v.id]);
        });
      });
      return out;
    },
    cabem: function () { return S3.itens.map(function (it) { return [it.k, it.r, podeFicar(S3.casa, it, null), podeFicar(S3.casa, it, S3.itens)]; }); },
    /* sobe para a placa tudo o que existe na cena (para contar geometrias e texturas sem depender do que está à vista) */
    subirTudo: function () { var M = S3.motor, f = M.forcar, g, r, n = 0; M.forcar = true; g = M.aquecer(); do { r = g.next(); n++; } while (!r.done && n < 200000); M.forcar = f; M.sujar(true); return M.renderer.info.memory; },
    /* de onde a pessoa começa em cada andar, que cômodos e áreas se alcançam andando? (com os móveis e sofás atuais) */
    alcance: function () {
      var c = S3.casa, P = S3.passeio, out = [];
      c.an.forEach(function (A, i) {
        var ini = i === 0 ? null : c.esc ? c.esc.cima : null, v = null, r, falta;
        if (i === 0) { A.vaos.forEach(function (o) { if (o.trancada && !v) v = o; }); ini = v ? [v.mx + v.nx * (v.ladoP ? 1 : -1) * 0.6, v.my + v.ny * (v.ladoP ? 1 : -1) * 0.6] : [P.x, P.y]; }
        if (!ini) ini = (A.regioes[0] && A.regioes[0].rotulo) || [P.x, P.y];
        r = P.alcance(i, ini[0], ini[1]); falta = A.regioes.filter(function (g) { return !r.regioes[g.id]; }).map(function (g) { return g.id; });
        out.push({ andar: A.id, celulas: r.celulas, falta: falta, escada: c.esc ? r.chega(i ? c.esc.cima[0] : c.esc.baixo[0], i ? c.esc.cima[1] : c.esc.baixo[1]) : null,
          portas: A.vaos.filter(function (o) { return o.passa; }).map(function (o) { var q = (o.q0 + o.q1) / 2, a = [o.a[0] + o.tx * q + o.nx * (o.d1 + 0.3), o.a[1] + o.ty * q + o.ny * (o.d1 + 0.3)], b = [o.a[0] + o.tx * q + o.nx * (o.d0 - 0.3), o.a[1] + o.ty * q + o.ny * (o.d0 - 0.3)]; return [o.id, r.chega(a[0], a[1]) && r.chega(b[0], b[1])]; }).filter(function (x) { return !x[1]; }).map(function (x) { return x[0]; }) });
      });
      return out;
    },
    qualidade: function (q, forcar) { S3.pedido = q; S3.forcar = !!forcar; S3.motor.qualidade(q, forcar); },   // forcar: ignora o orçamento de quadro (só para capturas de teste)
    ir: function (andar, id) { return S3.passeio.irPara(andar, id); },
    acao: acao,
    /* anda por script, sem desenhar: vai em linha reta até (x, y) com a mesma colisão do passeio; devolve onde parou */
    andarAte: function (x, y, maxSeg) {
      var P = S3.passeio, en = P.entrada, t = 0, dt = 1 / 30, d, parado = 0, ax = P.x, ay = P.y, naParede = 0, salto = 0, az = P.z + P.h;
      for (; t < (maxSeg || 20); t += dt) {
        d = hyp(x - P.x, y - P.y); if (d < 0.12) break;
        P.yaw = Math.atan2(y - P.y, x - P.x); en.frente = 1; P.quadro(dt);
        if (!P.escada && S3.casa.an[P.andar].solido(P.x, P.y) && !S3.casa.an[P.andar].vaos.some(function (v) { return v.passa && distSeg(P.x, P.y, v.a[0], v.a[1], v.b[0], v.b[1]) < 0.3; })) naParede++;
        salto = Math.max(salto, hyp(P.x - ax, P.y - ay), Math.abs(P.z + P.h - az) > 0.35 ? 9 : 0);
        if (hyp(P.x - ax, P.y - ay) < 0.002) { parado += dt; if (parado > 1.2) break; } else parado = 0;
        ax = P.x; ay = P.y; az = P.z + P.h;
      }
      en.frente = 0; P.vx = P.vy = 0; P.quadro(0);
      return { chegou: hyp(x - P.x, y - P.y) < 0.2, x: +P.x.toFixed(3), y: +P.y.toFixed(3), z: +P.z.toFixed(3), h: P.h, andar: P.andar, escada: P.escada, regiao: P.regiao, t: +t.toFixed(2), naParede: naParede, salto: +salto.toFixed(3) };
    },
    interno: { analisarAndar: analisarAndar, analisarEscada: analisarEscada, S3: S3 }
  },
  _interno: { analisarAndar: analisarAndar, analisarEscada: analisarEscada, deslocar: deslocar, menosRet: menosRet, poligonoVisivel: poligonoVisivel }
};
if (typeof module !== 'undefined' && module.exports) module.exports = Planta.tresd;
})(typeof window !== 'undefined' ? window : globalThis);
