
/* =====================================================================================================
   8. INTERFACE do passeio (tudo dentro do contêiner): controle de andar, botões, lista de cômodos, minimapa
   ===================================================================================================== */
var CSS_3D = [
  '.p3d{position:absolute;inset:0;overflow:hidden;background:#0d1622;color:var(--pl-chip-fg,#131b26);font-family:var(--pl-fonte,"Segoe UI",Roboto,Arial,sans-serif);font-size:14px;line-height:1.25;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;touch-action:none}',
  '.p3d *{box-sizing:border-box}',
  '.p3d-tela{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}',
  '.p3d-chip,.p3d-bt{background:var(--pl-chip-bg,#fff);color:var(--pl-chip-fg,#131b26);border:1px solid var(--pl-chip-borda,#7b8996);border-radius:var(--pl-raio,8px);box-shadow:var(--pl-ui-sombra-1,0 1px 3px rgba(0,0,0,.25))}',
  '.p3d-topo{position:absolute;top:max(10px,env(safe-area-inset-top,0px));left:max(12px,env(safe-area-inset-left,0px));max-width:calc(100% - 150px);padding:7px 11px;display:flex;flex-direction:column;gap:1px;pointer-events:none}',
  '.p3d-topo b{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.p3d-topo span{font-size:12px;color:var(--pl-apagado,#515d6b);font-family:var(--pl-fonte-num,ui-monospace,Menlo,Consolas,monospace)}',
  '.p3d-lado{position:absolute;top:max(10px,env(safe-area-inset-top,0px));right:max(12px,env(safe-area-inset-right,0px));display:flex;flex-direction:column;align-items:flex-end;gap:8px}',
  '.p3d-mapa{width:108px;height:108px;display:block;border-radius:var(--pl-raio,8px);border:1px solid var(--pl-chip-borda,#7b8996);background:var(--pl-papel,#fbfcfd);box-shadow:var(--pl-ui-sombra-1,0 1px 3px rgba(0,0,0,.25))}',
  '.p3d-bt{min-width:108px;min-height:44px;padding:0 12px 0 10px;display:flex;align-items:center;gap:8px;font:inherit;font-weight:600;cursor:pointer;text-align:left}',
  '.p3d-bt svg{width:20px;height:20px;flex:none}',
  '.p3d-bt:active{background:var(--pl-papel-2,#edf1f4)}',
  '.p3d-bt:focus-visible,.p3d-item:focus-visible{outline:3px solid var(--pl-foco,#0b5bd3);outline-offset:2px}',
  '.p3d-bt[disabled]{opacity:.5;cursor:default}',
  '.p3d-manche{position:absolute;left:max(18px,env(safe-area-inset-left,0px));bottom:calc(22px + env(safe-area-inset-bottom,0px));width:124px;height:124px;border-radius:50%;background:rgba(255,255,255,.2);border:2px solid rgba(255,255,255,.72);box-shadow:0 2px 12px rgba(0,0,0,.35),inset 0 0 0 1px rgba(0,0,0,.25);touch-action:none;cursor:grab}',
  '.p3d-pino{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:var(--pl-chip-bg,#fff);border:1px solid var(--pl-chip-borda,#7b8996);box-shadow:0 2px 6px rgba(0,0,0,.4);pointer-events:none}',
  '.p3d-pino::after{content:"";position:absolute;inset:17px;border-radius:50%;background:var(--pl-sel,#d4460c)}',
  '.p3d-dica{position:absolute;left:50%;bottom:calc(164px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);max-width:min(88%,360px);padding:9px 14px;text-align:center;font-size:13.5px;pointer-events:none;transition:opacity .4s}',
  '.p3d-refino{position:absolute;left:0;bottom:0;height:3px;width:0;background:var(--pl-sel,#d4460c);opacity:.85;transition:opacity .5s;pointer-events:none}',
  '.p3d-lista{position:absolute;left:max(8px,env(safe-area-inset-left,0px));right:max(8px,env(safe-area-inset-right,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));max-height:min(70%,460px);overflow:auto;padding:12px;background:var(--pl-papel,#fbfcfd);color:var(--pl-tinta,#131b26);border:1px solid var(--pl-linha,#d5dbe1);border-radius:12px;box-shadow:var(--pl-ui-sombra-3,0 12px 32px rgba(0,0,0,.3));touch-action:pan-y}',
  '.p3d-lista h3{margin:10px 2px 6px;font-size:12.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--pl-apagado,#515d6b)}',
  '.p3d-lista h3:first-of-type{margin-top:0}',
  '.p3d-cab{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}.p3d-cab b{font-size:16px}',
  '.p3d-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px}',
  '.p3d-item{min-height:44px;padding:6px 10px;border:1px solid var(--pl-borda,#7b8996);border-radius:var(--pl-raio,8px);background:var(--pl-papel-3,#fff);color:inherit;font:inherit;font-weight:500;text-align:left;cursor:pointer}',
  '.p3d-item[aria-current="true"]{border-color:var(--pl-sel,#d4460c);box-shadow:inset 0 0 0 1px var(--pl-sel,#d4460c);font-weight:700}',
  '.p3d-espera{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;background:var(--pl-mesa,#e3e8ed);color:var(--pl-tinta,#131b26)}',
  '.p3d-espera b{font-size:18px}.p3d-espera span{font-size:14px;color:var(--pl-apagado,#515d6b);max-width:30em}',
  '.p3d-barra{width:min(260px,70%);height:6px;border-radius:3px;background:var(--pl-linha,#d5dbe1);overflow:hidden}.p3d-barra i{display:block;height:100%;width:0;background:var(--pl-sel,#d4460c);transition:width .2s}',
  '.p3d [hidden]{display:none!important}',
  '@media (min-width:760px){.p3d-lista{left:auto;width:380px;top:max(10px,env(safe-area-inset-top,0px));bottom:auto;right:max(132px,env(safe-area-inset-right,0px))}.p3d-manche{opacity:.75}}',
  '@media (max-width:520px){.p3d-bt{min-width:0;padding:0 11px 0 9px;gap:7px}.p3d-mapa{width:96px;height:96px}.p3d-manche{width:116px;height:116px}}',
  '@media (max-height:520px){.p3d-lado{flex-direction:row;flex-wrap:wrap;justify-content:flex-end;max-width:72%}.p3d-mapa{width:84px;height:84px}}'
].join('\n');
var ICO = {
  subir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4v-4h4v-4h4V8h4"/><path d="M5 10l4-4m0 0v3.5M9 6H5.5"/></svg>',
  descer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h4v4h4v4h4v4h4"/><path d="M15 5l4 4m0 0h-3.5M19 9V5.5"/></svg>',
  lista: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 5h7v6H4zM13 5h7v9h-7zM4 13h7v6H4zM13 16h7v3h-7z"/></svg>',
  noite: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  dia: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
  nivel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 19v-4M10 19V11M15 19V8M20 19V4"/></svg>',
  sofa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"/><path d="M6 17v2M18 17v2"/></svg>'
};
var NOME_NIVEL = { auto: 'Auto', alta: 'Alta', media: 'Média', baixa: 'Leve' };
function criarInterface(cont, acao) {
  function el(tag, cls, pai, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; if (pai) pai.appendChild(e); return e; }
  var raiz = el('div', 'p3d', cont); raiz.setAttribute('data-p3d', '1');
  el('style', '', raiz).textContent = CSS_3D;
  var tela = el('canvas', 'p3d-tela', raiz); tela.id = 'p3d-tela'; tela.tabIndex = 0; tela.setAttribute('aria-label', 'Passeio 3D pelo apartamento');
  var topo = el('div', 'p3d-topo p3d-chip', raiz), tNome = el('b', '', topo), tAndar = el('span', '', topo); topo.hidden = true;
  var lado = el('div', 'p3d-lado', raiz), mapa = el('canvas', 'p3d-mapa', lado); mapa.id = 'p3d-mapa'; mapa.setAttribute('aria-label', 'Mapa do andar com a sua posição');
  function botao(id, ico, txt, fn) { var b = el('button', 'p3d-bt', lado, ICO[ico] + '<span></span>'); b.type = 'button'; b.id = id; b.lastChild.textContent = txt; b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b; }
  var bSubir = botao('p3d-subir', 'subir', 'Subir', function () { acao('andar'); }), bLista = botao('p3d-comodos', 'lista', 'Cômodos', function () { abrirLista(lista.hidden); });
  var bDia = botao('p3d-dia', 'noite', 'Noite', function () { acao('dia'); }), bSofa = botao('p3d-sofas', 'sofa', 'Sofás', function () { acao('sofa'); }), bNivel = botao('p3d-qualidade', 'nivel', 'Qualidade', function () { acao('nivel'); });
  var manche = el('div', 'p3d-manche', raiz), pino = el('div', 'p3d-pino', manche); manche.id = 'p3d-manche'; manche.setAttribute('role', 'application'); manche.setAttribute('aria-label', 'Controle de andar: arraste para andar');
  var dica = el('div', 'p3d-dica p3d-chip', raiz); dica.textContent = 'Arraste a tela para olhar · use o controle redondo para andar'; dica.hidden = true;
  var refino = el('div', 'p3d-refino', raiz);
  var lista = el('div', 'p3d-lista', raiz); lista.id = 'p3d-lista'; lista.hidden = true; lista.setAttribute('role', 'dialog'); lista.setAttribute('aria-label', 'Ir para um cômodo');
  var espera = el('div', 'p3d-espera', raiz), eTit = el('b', '', espera), eTxt = el('span', '', espera), eBarra = el('div', 'p3d-barra', espera), eFill = el('i', '', eBarra), eBt = el('button', 'p3d-bt', espera, '<span></span>'); eBt.type = 'button'; eBt.hidden = true; eBt.style.minWidth = '0';
  var ui = { raiz: raiz, tela: tela, entrada: null, casa: null, P: null };
  [lado, manche, lista].forEach(function (e) { e.hidden = true; });

  ui.espera = function (titulo, texto, fr) { espera.hidden = false; eTit.textContent = titulo; eTxt.textContent = texto || ''; eBarra.hidden = fr === undefined || fr === null; if (!eBarra.hidden) eFill.style.width = Math.round(clamp(fr, 0, 1) * 100) + '%'; eBt.hidden = true; };
  ui.erro = function (titulo, texto, rotulo, fn) {
    ui.espera(titulo, texto, null); [lado, manche, lista, topo, dica].forEach(function (e) { e.hidden = true; });
    if (rotulo) { eBt.hidden = false; eBt.firstChild.textContent = rotulo; eBt.onclick = fn; }
  };
  ui.pronto = function (primeira) { espera.hidden = true; lado.hidden = false; manche.hidden = false; topo.hidden = false; if (primeira) { dica.hidden = false; dica.style.opacity = '1'; setTimeout(sumirDica, 9000); } };
  function sumirDica() { if (dica.hidden) return; dica.style.opacity = '0'; setTimeout(function () { dica.hidden = true; }, 450); }
  ui.comodo = function (nome, andarNome) { if (nome !== undefined) tNome.textContent = nome || 'Passagem'; tAndar.textContent = andarNome || ''; marcarAtual(); };
  ui.andar = function (indice, total) { var desce = indice > 0; bSubir.firstChild.outerHTML = ICO[desce ? 'descer' : 'subir']; bSubir.lastChild.textContent = desce ? 'Descer' : 'Subir'; bSubir.hidden = total < 2; bSubir.setAttribute('aria-label', desce ? 'Descer para o 1º andar pela escada' : 'Subir para o 2º andar pela escada'); desenharMapa(true); };
  ui.noite = function (noite) { bDia.firstChild.outerHTML = ICO[noite ? 'dia' : 'noite']; bDia.lastChild.textContent = noite ? 'Dia' : 'Noite'; bDia.setAttribute('aria-label', noite ? 'Mudar para o dia' : 'Mudar para a noite'); };
  ui.nivel = function (pedido, efetivo, reduzida) {                     // reduzida: o aparelho não deu conta e o passeio baixou a carga sozinho
    var t = pedido === 'auto' ? 'Auto · ' + NOME_NIVEL[efetivo] + (reduzida ? ' −' : '') : NOME_NIVEL[pedido] + (efetivo !== pedido || (reduzida && pedido !== 'baixa') ? ' ↓' : '');
    bNivel.lastChild.textContent = t; bNivel.setAttribute('aria-label', 'Qualidade da imagem: ' + NOME_NIVEL[pedido] + (reduzida ? ' (reduzida para este aparelho)' : '') + '. Toque para mudar');
  };
  ui.sofa = function (modelo, ha) { bSofa.lastChild.textContent = modelo ? 'Sofá: ' + NOME_SOFA[modelo].toLowerCase() : 'Sem sofá'; bSofa.hidden = !ha; bSofa.setAttribute('aria-label', 'Sofás: ' + NOME_SOFA[modelo] + '. Toque para trocar o modelo'); };
  ui.progresso = function (f) { if (f >= 1) { refino.style.opacity = '0'; refino.style.width = '100%'; } else { refino.style.opacity = f > 0.02 ? '.85' : '0'; refino.style.width = Math.round(f * 100) + '%'; } };

  /* ---- lista de cômodos ---- */
  function marcarAtual() { var its = lista.querySelectorAll('.p3d-item'), j, P = ui.P; for (j = 0; j < its.length; j++) its[j].setAttribute('aria-current', P && its[j].getAttribute('data-andar') === String(P.andar) && its[j].getAttribute('data-id') === P.regiao ? 'true' : 'false'); }
  function abrirLista(sim) { lista.hidden = !sim; bLista.setAttribute('aria-expanded', sim ? 'true' : 'false'); if (sim) { marcarAtual(); var p = lista.querySelector('.p3d-item'); if (p && p.focus) try { p.focus({ preventScroll: true }); } catch (e) { /* ok */ } } }
  ui.definirCasa = function (casa, P) {
    ui.casa = casa; ui.P = P; ui.entrada = P.entrada; lista.textContent = '';
    var cab = el('div', 'p3d-cab', lista), fe; el('b', '', cab).textContent = 'Ir para…'; fe = el('button', 'p3d-bt', cab, '<span>Fechar</span>'); fe.type = 'button'; fe.id = 'p3d-lista-fechar'; fe.style.minWidth = '0'; fe.addEventListener('click', function () { abrirLista(false); });
    casa.an.forEach(function (A, i) {
      el('h3', '', lista).textContent = A.nome; var g = el('div', 'p3d-grade', lista);
      A.regioes.forEach(function (r) { var b = el('button', 'p3d-item', g); b.type = 'button'; b.textContent = r.nome; b.setAttribute('data-andar', String(i)); b.setAttribute('data-id', r.id); b.addEventListener('click', function () { abrirLista(false); acao('ir', { andar: i, id: r.id }); }); });
    });
    desenharMapa(true);
  };

  /* ---- minimapa ---- */
  var mUlt = { x: 1e9, y: 0, yaw: 0, andar: -1 }, mFundo = null, mT = 0;
  function cor(nome, reserva) { var v = ''; try { v = getComputedStyle(raiz).getPropertyValue(nome); } catch (e) { /* ok */ } return (v && v.trim()) || reserva; }
  function desenharMapa(forcar) {
    var P = ui.P, casa = ui.casa; if (!P || !casa || lado.hidden && !forcar) return;
    var A = casa.an[P.andar], agora = Date.now(); if (!A) return;
    if (!forcar && (agora - mT < 90 || (Math.abs(P.x - mUlt.x) + Math.abs(P.y - mUlt.y) < 0.04 && Math.abs(P.yaw - mUlt.yaw) < 0.03 && P.andar === mUlt.andar))) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), cw = mapa.clientWidth || 108, W = Math.round(cw * dpr), g, c = A.caixa, e = (W - 12 * dpr) / Math.max(c.x1 - c.x0, c.y1 - c.y0), ox = (W - (c.x1 - c.x0) * e) / 2, oy = (W - (c.y1 - c.y0) * e) / 2;
    function X(x) { return ox + (x - c.x0) * e; } function Y(y) { return oy + (c.y1 - y) * e; }
    if (mapa.width !== W) { mapa.width = W; mapa.height = W; mFundo = null; }
    if (!mFundo || mUlt.andar !== P.andar || forcar) {
      mFundo = doc.createElement('canvas'); mFundo.width = W; mFundo.height = W; g = mFundo.getContext('2d');
      g.fillStyle = cor('--pl-papel', '#fbfcfd'); g.fillRect(0, 0, W, W);
      function poli(p) { g.beginPath(); p.forEach(function (q, j) { if (j) g.lineTo(X(q[0]), Y(q[1])); else g.moveTo(X(q[0]), Y(q[1])); }); g.closePath(); }
      A.areas.forEach(function (r) { poli(r.pts); g.fillStyle = cor('--pl-ext', '#ece5cf'); g.fill(); });
      g.lineJoin = 'miter'; g.strokeStyle = cor('--pl-parede', '#1e2734'); g.lineWidth = Math.max(1.5, 2 * casa.T * e);
      A.comodos.forEach(function (r) { if (!r.interno) { poli(r.pts); g.stroke(); } });
      A.comodos.forEach(function (r) { if (!r.interno) { poli(r.pts); g.fillStyle = r.piso === 0 ? cor('--pl-banho', '#e0ebf2') : cor('--pl-piso', '#fff'); g.fill(); } });
      A.comodos.forEach(function (r) { if (r.interno) { poli(r.pts); g.stroke(); g.fillStyle = cor('--pl-banho', '#e0ebf2'); g.fill(); } });
      g.strokeStyle = cor('--pl-piso', '#fff'); g.lineWidth = Math.max(2, 2 * casa.T * e + 1);
      A.vaos.forEach(function (v) { if (v.tipo === 'janela') return; g.beginPath(); g.moveTo(X(v.a[0]), Y(v.a[1])); g.lineTo(X(v.b[0]), Y(v.b[1])); g.stroke(); });
      if (casa.esc) { g.fillStyle = cor('--pl-grade', '#c6ced6'); (P.andar ? casa.esc.vao : [casa.esc.B1, casa.esc.C, casa.esc.B2]).forEach(function (r) { g.fillRect(X(r.x0), Y(r.y1), (r.x1 - r.x0) * e, (r.y1 - r.y0) * e); }); }
      if (casa.piscina && casa.piscina.andar === P.andar) { var r = casa.piscina.r; g.fillStyle = cor('--pl-agua', '#9fd0e8'); g.fillRect(X(r.x0), Y(r.y1), (r.x1 - r.x0) * e, (r.y1 - r.y0) * e); }
    }
    g = mapa.getContext('2d'); g.drawImage(mFundo, 0, 0);
    var px = X(P.x), py = Y(P.y), a = -P.yaw, rr = 5 * dpr;
    g.fillStyle = cor('--pl-sel', '#d4460c'); g.globalAlpha = 0.22; g.beginPath(); g.moveTo(px, py); g.arc(px, py, 22 * dpr, a - 0.6, a + 0.6); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.beginPath(); g.arc(px, py, rr, 0, 6.3); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5 * dpr; g.stroke();
    mUlt.x = P.x; mUlt.y = P.y; mUlt.yaw = P.yaw; mUlt.andar = P.andar; mT = agora;
  }
  ui.mapa = desenharMapa;

  /* ---- entrada: manche (toque), arrastar para olhar, teclado ---- */
  var mId = null, olhar = {}, ligado = false;
  function manchePos(e) {
    var r = manche.getBoundingClientRect(), R = r.width / 2, dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R), d = hyp(dx, dy), lim = R - 16, k = d > lim ? lim / d : 1, nx, ny, m;
    dx *= k; dy *= k; pino.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    nx = dx / lim; ny = -dy / lim; m = hyp(nx, ny);
    if (m < 0.14) { nx = ny = 0; } else { k = (m - 0.14) / 0.86 / m; nx *= k; ny *= k; }
    if (ui.entrada) { ui.entrada.jx = nx; ui.entrada.jy = ny; }
  }
  function mancheSolta() { mId = null; pino.style.transform = ''; if (ui.entrada) { ui.entrada.jx = 0; ui.entrada.jy = 0; } }
  manche.addEventListener('pointerdown', function (e) { if (mId !== null) return; mId = e.pointerId; try { manche.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } manchePos(e); sumirDica(); e.preventDefault(); e.stopPropagation(); });
  manche.addEventListener('pointermove', function (e) { if (e.pointerId === mId) { manchePos(e); e.preventDefault(); } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { manche.addEventListener(t, function (e) { if (e.pointerId === mId) mancheSolta(); }); });
  tela.addEventListener('pointerdown', function (e) { olhar[e.pointerId] = [e.clientX, e.clientY]; try { tela.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } if (!lista.hidden) abrirLista(false); sumirDica(); if (e.pointerType === 'mouse') { try { tela.focus({ preventScroll: true }); } catch (x2) { /* ok */ } } e.preventDefault(); });
  tela.addEventListener('pointermove', function (e) {
    var o = olhar[e.pointerId]; if (!o || !ui.entrada) return;
    var k = e.pointerType === 'mouse' ? 0.0042 : 0.0052; ui.entrada.olharX += (e.clientX - o[0]) * k; ui.entrada.olharY += (e.clientY - o[1]) * k; o[0] = e.clientX; o[1] = e.clientY; e.preventDefault();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { tela.addEventListener(t, function (e) { delete olhar[e.pointerId]; }); });
  tela.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  raiz.addEventListener('wheel', function (e) { if (lista.hidden || !lista.contains(e.target)) e.preventDefault(); }, { passive: false });
  var MAPA_TECLA = { KeyW: 'f', ArrowUp: 'f', KeyS: 't', ArrowDown: 't', KeyA: 'e', KeyD: 'd', ArrowLeft: 'ge', ArrowRight: 'gd', ShiftLeft: 'c', ShiftRight: 'c' };
  function tecla(e, baixo) {
    var k = MAPA_TECLA[e.code], t = e.target, en = ui.entrada;
    if (!k || !en || !ligado || e.ctrlKey || e.metaKey || e.altKey) return;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
    if (t && t.tagName === 'BUTTON' && k !== 'c' && !raiz.contains(t)) return;
    en.teclas[k] = baixo; en.frente = (en.teclas.f ? 1 : 0) - (en.teclas.t ? 1 : 0); en.lado = (en.teclas.d ? 1 : 0) - (en.teclas.e ? 1 : 0); en.giro = (en.teclas.ge ? 1 : 0) - (en.teclas.gd ? 1 : 0); en.correr = !!en.teclas.c;
    if (k !== 'c') { e.preventDefault(); sumirDica(); }
  }
  function tBaixo(e) { if (e.code === 'Escape' && !lista.hidden) { abrirLista(false); return; } tecla(e, true); }
  function tCima(e) { tecla(e, false); }
  function soltarTudo() { var en = ui.entrada; olhar = {}; mancheSolta(); if (en) { en.teclas = {}; en.frente = en.lado = en.giro = 0; en.correr = false; en.olharX = en.olharY = 0; } }
  ui.ligar = function (sim) {
    if (sim === ligado) return; ligado = sim;
    if (sim) { window.addEventListener('keydown', tBaixo); window.addEventListener('keyup', tCima); window.addEventListener('blur', soltarTudo); }
    else { window.removeEventListener('keydown', tBaixo); window.removeEventListener('keyup', tCima); window.removeEventListener('blur', soltarTudo); soltarTudo(); abrirLista(false); if (doc.pointerLockElement === tela && doc.exitPointerLock) doc.exitPointerLock(); }
  };
  ui.destruir = function () { ui.ligar(false); if (raiz.parentNode) raiz.parentNode.removeChild(raiz); };
  return ui;
}
