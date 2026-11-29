
/* =====================================================================================================
   9. API pública: Planta.tresd.abrir / atualizar / fechar / aoEvento
   ===================================================================================================== */
var S3 = { cont: null, ui: null, motor: null, passeio: null, casa: null, estado: null, pendente: null, aberto: false, carregando: false, pronto: false, erro: null,
  ouvintes: [], noite: false, pedido: 'auto', andarPedido: 0, primeira: true, obs: null, fraco: false };
function emitir(ev) {
  var ui = S3.ui, c = S3.casa;
  if (ui && c && S3.passeio) {
    if (ev.tipo === 'comodo') ui.comodo(ev.nome, c.an[S3.passeio.andar] ? c.an[S3.passeio.andar].nome : '');
    if (ev.tipo === 'andar') { ui.andar(S3.passeio.andar, c.an.length); ui.comodo(null, ev.nome); }
  }
  S3.ouvintes.slice().forEach(function (fn) { try { fn(ev); } catch (e) { /* o ouvinte é de outro módulo */ } });
}
function indiceAndar(estado, andarId) { var a = (estado && estado.andares) || [], i; for (i = 0; i < a.length && i < 2; i++) if (a[i] && a[i].id === andarId) return i; return 0; }
function falha(titulo, texto, erro) {
  S3.carregando = false; S3.erro = { titulo: titulo, texto: texto };
  if (S3.ui) S3.ui.erro(titulo, texto);
  emitir({ tipo: 'erro', mensagem: titulo, detalhe: erro ? String(erro && erro.message || erro) : '' });
}
function instalarCasa(estado) {
  var casa = levantarCasa(estado), tc, tv;
  casa.campo = calcularCampos(casa);
  luminarias(casa);
  tv = new T3.CanvasTexture(atlasLuminarias(casa)); tv.flipY = false; tv.minFilter = tv.magFilter = T3.LinearFilter; tv.generateMipmaps = false;
  montarCasa(casa);
  tc = new T3.DataTexture(casa.campo.dados, casa.campo.W * 2, casa.campo.H, T3.RGBAFormat); tc.minFilter = tc.magFilter = T3.LinearFilter; tc.generateMipmaps = false; tc.needsUpdate = true;
  S3.motor.retirarCasa(); S3.motor.definirCasa(casa, tc, tv);
  S3.casa = casa; S3.passeio.definirCasa(casa); S3.ui.definirCasa(casa, S3.passeio);
  return casa;
}
function acao(nome, d) {
  var P = S3.passeio, M = S3.motor, k;
  if (!S3.pronto || !P || !M) return;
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
function carregar() {
  var ui = S3.ui, passos, i = 0, total, M;
  S3.carregando = true; S3.erro = null;
  ui.espera('Montando o apartamento em 3D…', 'Na primeira vez leva alguns segundos.', 0);
  T3 = window.THREE;
  if (!T3 || !T3.WebGLRenderer) return falha('O passeio 3D não carregou', 'O componente de 3D não chegou a este aparelho. Confira a internet e abra a aba de novo. A planta continua na aba Croqui.');
  try {
    if (T3.ColorManagement) T3.ColorManagement.legacyMode = false;
    S3.fraco = (navigator.maxTouchPoints || 0) > 0 && Math.min(window.screen.width || 9999, window.screen.height || 9999) < 900;
    criarUniformes();
    M = S3.motor = criarMotor(ui.tela);
  } catch (e) {
    S3.motor = null;
    return falha('Este aparelho não consegue mostrar o 3D', 'O navegador não liberou os gráficos 3D (WebGL 2). Tente em outro navegador ou aparelho. A planta continua na aba Croqui.', e);
  }
  M.teto = 'alta'; M.nivel = S3.fraco ? 'media' : 'alta';
  ui.tela.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (S3.motor) { S3.motor.contexto = false; S3.motor.parar(); } S3.pronto = false; S3.erro = { titulo: 'O 3D foi pausado pelo aparelho', texto: 'Faltou memória de vídeo. Toque no botão para montar de novo.' }; ui.erro(S3.erro.titulo, S3.erro.texto, 'Montar o 3D de novo', reiniciar); });
  passos = etapasMateriais(S3.fraco ? 512 : 1024);
  passos.push(function () { S3.passeio = criarPasseio(M, emitir); M.aoQuadro = function (dt) { S3.passeio.quadro(dt); S3.ui.mapa(); }; M.aoProgresso = ui.progresso; M.aoNivel = ui.nivel; });
  passos.push(function () { instalarCasa(S3.pendente || S3.estado); S3.pendente = null; });
  passos.push(function () { M.definirEntorno(criarEntorno(S3.casa, S3.fraco ? 512 : 1024)); });
  passos.push(function () { medir(); M.qualidade(S3.pedido); M.definirNoite(S3.noite); S3.passeio.inicio(S3.andarPedido); S3.passeio.quadro(0); S3.passeio.ambiente(); M.exposicao = M.exposicaoAlvo; M.aquecer(); });
  total = passos.length;
  (function proximo() {
    if (S3.ui !== ui) return;                                           // a interface foi desmontada no meio do caminho
    try { passos[i](); } catch (e) { if (window.console) console.error('[tresd]', e); return falha('Não foi possível montar o 3D', 'Algo deu errado ao montar a cena. Volte para a aba Croqui e tente de novo.', e); }
    i++; ui.espera('Montando o apartamento em 3D…', i < total - 3 ? 'Preparando os materiais…' : 'Levantando as paredes…', i / total);
    if (i < total) { setTimeout(proximo, 12); return; }
    S3.carregando = false; S3.pronto = true;
    ui.noite(S3.noite); ui.nivel(S3.pedido, M.nivel); ui.andar(S3.passeio.andar, S3.casa.an.length); ui.pronto(S3.primeira); S3.primeira = false;
    if (S3.pendente) { var p = S3.pendente; S3.pendente = null; atualizar(p); }
    retomar(); emitir({ tipo: 'pronto' });
  })();
}
function desmontar() {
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
  if (S3.erro && S3.ui) { carregar(); return; }                           // tenta de novo (por exemplo, o three.js chegou depois)
  if (!S3.carregando) carregar();
}
function atualizar(estado) {
  if (!estado) return;
  S3.estado = estado;
  if (!S3.pronto) { S3.pendente = estado; return; }
  var P = S3.passeio, antes = { x: P.x, y: P.y, andar: P.andar, yaw: P.yaw, pitch: P.pitch, escada: P.escada };
  try {
    instalarCasa(estado);
    if (S3.motor.entorno && S3.motor.entorno.predio) S3.motor.entorno.predio(S3.casa);
    S3.motor.definirNoite(S3.noite);
    if (antes.andar < S3.casa.an.length && !antes.escada && P.livreEm(antes.andar, antes.x, antes.y)) P.colocar(antes.andar, antes.x, antes.y, antes.yaw, antes.pitch); else P.inicio(Math.min(antes.andar, S3.casa.an.length - 1));
    S3.ui.andar(P.andar, S3.casa.an.length); P.quadro(0); P.ambiente(); S3.motor.sujar(true);
  } catch (e) { if (window.console) console.error('[tresd]', e); falha('Não foi possível atualizar o 3D', 'A planta mudou de um jeito que o 3D não conseguiu acompanhar. Volte para a aba Croqui.', e); }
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
      return { pronto: S3.pronto, aberto: S3.aberto, carregando: S3.carregando, erro: S3.erro, noite: S3.noite, pedido: S3.pedido,
        nivel: M ? M.nivel : null, ativo: M ? M.ativo() : false, amostra: M ? M.amostra : 0, refinado: M ? M.pronto() : false, quadros: M ? M.quadros : 0, exposicao: M ? M.exposicao : 0, ms: M ? M.emaMs : 0,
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
    qualidade: function (q) { S3.pedido = q; S3.motor.qualidade(q); },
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
    interno: { analisarAndar: analisarAndar, analisarEscada: analisarEscada, levantarCasa: levantarCasa, S3: S3 }
  },
  _interno: { analisarAndar: analisarAndar, analisarEscada: analisarEscada, deslocar: deslocar, menosRet: menosRet, poligonoVisivel: poligonoVisivel }
};
if (typeof module !== 'undefined' && module.exports) module.exports = Planta.tresd;
})(typeof window !== 'undefined' ? window : globalThis);
