
/* =====================================================================================================
   9. API pública: Planta.tresd.abrir / atualizar / fechar / aoEvento
   ===================================================================================================== */
var S3 = { cont: null, ui: null, motor: null, passeio: null, casa: null, estado: null, pendente: null, aberto: false, carregando: false, pronto: false, erro: null,
  ouvintes: [], noite: false, sofa: 1, pedido: 'auto', forcar: false, andarPedido: 0, primeira: true, obs: null, fraco: false, tarefa: null, refazendo: null, fase: '', fatias: { pior: 0, onde: '' } };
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
  var casa = yield* levantarCasa(estado), tc, tv, atlas;
  if (prog) prog(0.4);
  casa.campo = yield* calcularCampos(casa);
  if (prog) prog(0.8);
  luminarias(casa); yield;
  atlas = yield* atlasLuminarias(casa);
  montarCasa(casa); yield;
  tv = new T3.CanvasTexture(atlas); tv.flipY = false; tv.minFilter = tv.magFilter = T3.LinearFilter; tv.generateMipmaps = false;
  tc = new T3.DataTexture(casa.campo.dados, casa.campo.W * 2, casa.campo.H, T3.RGBAFormat); tc.minFilter = tc.magFilter = T3.LinearFilter; tc.generateMipmaps = false; tc.needsUpdate = true;
  S3.motor.retirarCasa(); S3.motor.definirCasa(casa, tc, tv);
  S3.casa = casa; S3.passeio.definirCasa(casa); S3.ui.definirCasa(casa, S3.passeio);
  aplicarSofas();
  if (prog) prog(1);
  return casa;
}
/* a escolha do sofá fica guardada no aparelho (se o navegador deixar; sem isso, vale o padrão) */
function lerSofa() { try { var v = window.localStorage.getItem('planta.tresd.sofa'); if (v !== null && /^[0-3]$/.test(v)) S3.sofa = +v; } catch (e) { /* sem armazenamento: segue com o padrão */ } }
function guardarSofa() { try { window.localStorage.setItem('planta.tresd.sofa', String(S3.sofa)); } catch (e) { /* idem */ } }
function aplicarSofas() {
  var c = S3.casa, r; if (!c || !S3.motor) return;
  r = construirItens(c, { sofa: S3.sofa });
  c.colisao = c.colisaoBase.map(function (b, i) { return b.concat(r.segs[i] || []); });
  S3.motor.definirSofas(r.grupo);
  if (S3.ui) S3.ui.sofa(S3.sofa, c.itens.some(function (it) { return PECAS[it.k] && PECAS[it.k].sofa; }));
}
function acao(nome, d) {
  var P = S3.passeio, M = S3.motor, k;
  if (!S3.pronto || !P || !M) return;
  if (nome === 'sofa') { S3.sofa = typeof d === 'number' ? d : (S3.sofa + 1) % 4; guardarSofa(); aplicarSofas(); P.desencalhar(); }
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
  S3.ui = null; S3.motor = null; S3.passeio = null; S3.casa = null; S3.pronto = false; S3.carregando = false; S3.erro = null;
}
function reiniciar() { var c = S3.cont, e = S3.estado, a = S3.aberto; desmontar(); S3.cont = null; if (a && c) abrir(c, e, {}); }
function abrir(cont, estado, opc) {
  if (!cont || !doc) return;
  if (estado) S3.estado = estado;
  S3.aberto = true;
  var ai = indiceAndar(S3.estado, opc && opc.andarId);
  if (S3.cont !== cont || !S3.ui) {
    desmontar(); S3.cont = cont; S3.andarPedido = ai;
    S3.ui = criarInterface(cont, acao);
    if (window.ResizeObserver) { S3.obs = new window.ResizeObserver(function () { if (S3.aberto) medir(); }); S3.obs.observe(cont); }
  }
  if (S3.pronto) {
    if (opc && opc.andarId && S3.passeio && S3.passeio.andar !== ai && !S3.passeio.escada) S3.passeio.inicio(ai);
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
Planta.tresd = {
  abrir: abrir, atualizar: atualizar, fechar: fechar,
  aoEvento: function (fn) { if (typeof fn === 'function') S3.ouvintes.push(fn); },
  /* ganchos de teste e depuração (não fazem parte do contrato) */
  depurar: {
    estado: function () {
      var P = S3.passeio, M = S3.motor;
      return { pronto: S3.pronto, aberto: S3.aberto, carregando: S3.carregando, erro: S3.erro, noite: S3.noite, pedido: S3.pedido, sofa: S3.sofa,
        mobilia: S3.casa ? S3.casa.mobilia : [], itens: S3.casa ? S3.casa.itens : [],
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
