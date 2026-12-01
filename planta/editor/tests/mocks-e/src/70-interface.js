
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
  '.p3d-folha{position:absolute;left:max(8px,env(safe-area-inset-left,0px));right:max(8px,env(safe-area-inset-right,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));max-height:min(50%,410px);overflow:auto;padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px;background:var(--pl-papel,#fbfcfd);color:var(--pl-tinta,#131b26);border:1px solid var(--pl-linha,#d5dbe1);border-radius:12px;box-shadow:var(--pl-ui-sombra-3,0 12px 32px rgba(0,0,0,.3));touch-action:pan-y}',
  '.p3d-folha .p3d-cab{margin-bottom:0}.p3d-tit{display:flex;flex-direction:column;gap:1px;min-width:0}.p3d-tit span{font-size:12.5px;color:var(--pl-apagado,#515d6b)}',
  '.p3d-x{min-width:44px!important;width:44px;padding:0;justify-content:center;flex:none}.p3d-folha .p3d-cab{gap:6px}.p3d-folha .p3d-tit{flex:1 1 auto}',
  '.p3d-seg,.p3d-acoes,.p3d-rod{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.p3d-seg .p3d-item,.p3d-acoes .p3d-item{flex:1 1 0;text-align:center;white-space:nowrap}',
  '.p3d-cats{display:flex;gap:6px;overflow-x:auto;touch-action:pan-x;padding-bottom:2px;flex:none}.p3d-cats .p3d-item{flex:none;white-space:nowrap}',
  '.p3d-folha .p3d-cab,.p3d-folha .p3d-seg,.p3d-folha .p3d-acoes,.p3d-folha .p3d-rod{flex:none}.p3d-folha .p3d-grade{flex:1 1 auto;min-height:96px;overflow-y:auto;touch-action:pan-y;padding:1px}',
  '.p3d-item[aria-pressed="true"],.p3d-bt[aria-pressed="true"]{border-color:var(--pl-sel,#d4460c);box-shadow:inset 0 0 0 2px var(--pl-sel,#d4460c);font-weight:700}',
  '.p3d-item[disabled]{opacity:.45;cursor:default}',
  '.p3d-cores{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:6px;flex:none}',
  '.p3d-cor{min-width:44px;height:44px;padding:0;border-radius:8px;border:1px solid rgba(0,0,0,.4);cursor:pointer}',
  '.p3d-cor[aria-pressed="true"]{outline:3px solid var(--pl-sel,#d4460c);outline-offset:1px}',
  '.p3d-nomecor{font-weight:600}.p3d-txt{margin:0;font-size:13.5px}',
  '.p3d-folha .p3d-corpeca{display:flex;gap:6px;overflow-x:auto;touch-action:pan-x;grid-template-rows:none}.p3d-corpeca .p3d-cor{flex:0 0 44px}',
  '.p3d-rotulo{position:absolute;transform:translate(-50%,-100%);padding:4px 9px;font-size:12.5px;font-weight:600;white-space:nowrap;pointer-events:none}',
  '.p3d-regua{display:flex;align-items:center;gap:8px;flex:none}.p3d-regua input{flex:1 1 auto;min-width:0;height:44px;margin:0;accent-color:var(--pl-sel,#d4460c);touch-action:none;cursor:pointer}.p3d-regua b{min-width:3.4em;text-align:right;font-family:var(--pl-fonte-num,ui-monospace,Menlo,Consolas,monospace)}',
  '.p3d-acoes .p3d-seta{flex:0 0 44px;min-width:44px;padding:0;font-size:19px;line-height:1}',
  '.p3d-peca{display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 4px;min-height:92px;text-align:center;font-size:12px;line-height:1.15;font-weight:500}.p3d-peca img{width:60px;height:60px;flex:none;border-radius:6px;background:var(--pl-papel-2,#edf1f4)}.p3d-folha .p3d-grade{grid-template-columns:repeat(auto-fill,minmax(84px,1fr))}',
  '.p3d-com-folha .p3d-manche{bottom:calc(var(--p3d-folha,0px) + 14px + env(safe-area-inset-bottom,0px))}',
  '.p3d-com-folha .p3d-dica{bottom:calc(var(--p3d-folha,0px) + 150px + env(safe-area-inset-bottom,0px))}',
  '.p3d [hidden]{display:none!important}',
  '@media (min-width:760px){.p3d-lista{left:auto;width:380px;top:max(10px,env(safe-area-inset-top,0px));bottom:auto;right:max(132px,env(safe-area-inset-right,0px))}.p3d-manche{opacity:.75}.p3d-folha{left:auto;width:430px;right:max(12px,env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px))}.p3d-com-folha .p3d-manche{bottom:calc(22px + env(safe-area-inset-bottom,0px))}}',
  /* tela estreita: os botões viram só ícones, em duas colunas debaixo do mapa (o nome continua no rótulo de acessibilidade) */
  '@media (max-width:520px){.p3d-bt{min-width:0;padding:0 11px 0 9px;gap:7px}.p3d-mapa{width:96px;height:96px}.p3d-manche{width:116px;height:116px}.p3d-lado{width:96px;flex-direction:row;flex-wrap:wrap;justify-content:flex-end;gap:8px}.p3d-lado .p3d-bt{width:44px;min-width:44px;padding:0;justify-content:center;position:relative}.p3d-lado .p3d-bt span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}}',
  /* celular: as folhas ficam baixas (a paleta em duas fileiras que rolam de lado, o catálogo em duas linhas que rolam), para sobrar tela para tocar nas paredes e nos móveis */
  '@media (max-width:520px),(max-height:700px){.p3d-cores{grid-template-columns:none;grid-auto-flow:column;grid-template-rows:repeat(2,44px);grid-auto-columns:44px;overflow-x:auto;touch-action:pan-x;padding-bottom:2px}.p3d-folha .p3d-grade{display:flex;gap:6px;overflow-x:auto;overflow-y:hidden;touch-action:pan-x;min-height:100px;flex:none;padding-bottom:2px}.p3d-folha .p3d-grade .p3d-item{flex:0 0 132px}.p3d-folha .p3d-grade .p3d-peca{flex:0 0 86px}.p3d-folha{max-height:min(53%,344px)}.p3d-tit span{font-size:12px}}',
  /* celular deitado (janela baixa): botões só com ícone em duas colunas finas à direita, mapa menor, manche menor, dica embaixo no meio, e a folha vira um painel de lado */
  '@media (max-height:520px){.p3d-lado{width:92px;max-width:none;flex-direction:row;flex-wrap:wrap;justify-content:flex-end;gap:4px;top:max(8px,env(safe-area-inset-top,0px))}.p3d-mapa{width:72px;height:72px}.p3d-lado .p3d-bt{width:44px;min-width:44px;padding:0;justify-content:center;position:relative}.p3d-lado .p3d-bt span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.p3d-manche,.p3d-com-folha .p3d-manche{width:104px;height:104px;bottom:calc(12px + env(safe-area-inset-bottom,0px))}.p3d-dica,.p3d-com-folha .p3d-dica{left:calc(50% + 12px);bottom:calc(10px + env(safe-area-inset-bottom,0px));max-width:min(42%,330px);font-size:12.5px;padding:6px 10px}.p3d-folha{left:auto;right:calc(104px + max(12px,env(safe-area-inset-right,0px)));top:max(8px,env(safe-area-inset-top,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));width:min(48%,330px);max-height:none}.p3d-topo{padding:5px 9px}.p3d-folha .p3d-grade{display:grid;overflow-x:hidden;overflow-y:auto;touch-action:pan-y;max-height:none;min-height:52px;flex:1 1 auto}}',
  /* tela cheia (quem liga é o app, por Planta.tresd.foco): só a imagem, o controle de andar e a tela de espera; o canto de cima à direita fica livre para o botão do app */
  '@media (max-height:520px){.p3d-com-folha .p3d-dica{left:max(8px,env(safe-area-inset-left,0px));top:calc(64px + env(safe-area-inset-top,0px));bottom:auto;transform:none;text-align:left;max-width:calc(100% - 136px - min(48%,330px))}}',   // deitado com folha aberta: o aviso vai para o lado livre, não cobre a folha
  '.p3d-foco .p3d-topo,.p3d-foco .p3d-lado,.p3d-foco .p3d-dica,.p3d-foco .p3d-lista,.p3d-foco .p3d-folha,.p3d-foco .p3d-refino,.p3d-foco .p3d-rotulo{display:none!important}',
  '.p3d-foco .p3d-espera{padding-top:max(76px,calc(env(safe-area-inset-top,0px) + 70px))}'
].join('\n');
var ICO = {
  subir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4v-4h4v-4h4V8h4"/><path d="M5 10l4-4m0 0v3.5M9 6H5.5"/></svg>',
  descer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h4v4h4v4h4v4h4"/><path d="M15 5l4 4m0 0h-3.5M19 9V5.5"/></svg>',
  lista: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 5h7v6H4zM13 5h7v9h-7zM4 13h7v6H4zM13 16h7v3h-7z"/></svg>',
  noite: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  dia: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
  nivel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 19v-4M10 19V11M15 19V8M20 19V4"/></svg>',
  sofa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"/><path d="M6 17v2M18 17v2"/></svg>',
  pintar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3.5" width="14" height="6" rx="1.5"/><path d="M17 6.5h3.5V12H12v3.5"/><rect x="10.5" y="15.5" width="3" height="5.5" rx="1"/></svg>',
  fechar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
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
  var bDia = botao('p3d-dia', 'noite', 'Noite', function () { acao('dia'); }), bPintar = botao('p3d-pintar', 'pintar', 'Pintar', function () { acao('modo', 'pintar'); }), bMoveis = botao('p3d-moveis', 'sofa', 'Móveis', function () { acao('modo', 'moveis'); });
  var bNivel = botao('p3d-qualidade', 'nivel', 'Qualidade', function () { acao('nivel'); });
  bLista.setAttribute('aria-label', 'Cômodos: ir direto para um cômodo'); [[bSubir, 'Subir ou descer pela escada'], [bLista, 'Cômodos'], [bDia, 'Dia ou noite'], [bPintar, 'Pintar paredes'], [bMoveis, 'Móveis'], [bNivel, 'Qualidade da imagem']].forEach(function (q) { q[0].title = q[1]; }); bPintar.setAttribute('aria-label', 'Pintar paredes'); bMoveis.setAttribute('aria-label', 'Móveis: pôr, mudar de lugar e tirar'); bPintar.setAttribute('aria-pressed', 'false'); bMoveis.setAttribute('aria-pressed', 'false');
  var folha = el('div', 'p3d-folha', raiz); folha.id = 'p3d-folha'; folha.hidden = true; folha.setAttribute('role', 'dialog');
  var manche = el('div', 'p3d-manche', raiz), pino = el('div', 'p3d-pino', manche); manche.id = 'p3d-manche'; manche.setAttribute('role', 'application'); manche.setAttribute('aria-label', 'Controle de andar: arraste para andar');
  var dica = el('div', 'p3d-dica p3d-chip', raiz); dica.textContent = 'Arraste a tela para olhar · use o controle redondo para andar'; dica.hidden = true;
  var refino = el('div', 'p3d-refino', raiz);
  var lista = el('div', 'p3d-lista', raiz); lista.id = 'p3d-lista'; lista.hidden = true; lista.setAttribute('role', 'dialog'); lista.setAttribute('aria-label', 'Ir para um cômodo');
  var espera = el('div', 'p3d-espera', raiz), eTit = el('b', '', espera), eTxt = el('span', '', espera), eBarra = el('div', 'p3d-barra', espera), eFill = el('i', '', eBarra), eBt = el('button', 'p3d-bt', espera, '<span></span>'); eBt.type = 'button'; eBt.hidden = true; eBt.style.minWidth = '0';
  var ui = { raiz: raiz, tela: tela, entrada: null, casa: null, P: null };
  [lado, manche, lista].forEach(function (e) { e.hidden = true; });

  /* ---- folha de baixo dos modos Pintar e Móveis (etapa 2) ---- */
  function medirFolha() { raiz.style.setProperty('--p3d-folha', folha.hidden ? '0px' : (folha.offsetHeight + 8) + 'px'); if (folha.hidden) raiz.classList.remove('p3d-com-folha'); else raiz.classList.add('p3d-com-folha'); }
  function cabFolha(titulo, sub, hist) {                                // hist: [há o que desfazer, há o que refazer] → botões ↶ ↷ ao lado do X
    folha.textContent = ''; folha.setAttribute('aria-label', titulo);
    var cab = el('div', 'p3d-cab', folha), t = el('div', 'p3d-tit', cab), fe;
    el('b', '', t).textContent = titulo; if (sub) el('span', '', t).textContent = sub;
    if (hist) [['p3d-desfazer', '↶', 'Desfazer a última mudança da decoração', 'deco-desfazer', hist[0]], ['p3d-refazer', '↷', 'Refazer', 'deco-refazer', hist[1]]].forEach(function (q) {
      var b = el('button', 'p3d-bt p3d-x', cab); b.type = 'button'; b.id = q[0]; b.textContent = q[1]; b.style.fontSize = '20px'; b.setAttribute('aria-label', q[2]); b.title = q[2]; b.disabled = !q[4];
      b.addEventListener('click', function (e) { e.stopPropagation(); acao(q[3]); });
    });
    fe = el('button', 'p3d-bt p3d-x', cab, ICO.fechar); fe.type = 'button'; fe.id = 'p3d-folha-fechar'; fe.setAttribute('aria-label', 'Fechar'); fe.addEventListener('click', function () { acao('modo', null); });
  }
  function item(pai, id, txt, fn) { var b = el('button', 'p3d-item', pai); b.type = 'button'; if (id) b.id = id; b.textContent = txt; b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b; }
  ui.modo = function (m) { bPintar.setAttribute('aria-pressed', m === 'pintar' ? 'true' : 'false'); bMoveis.setAttribute('aria-pressed', m === 'moveis' ? 'true' : 'false'); if (!m) { folha.hidden = true; medirFolha(); } else abrirLista(false); };
  ui.folhaPintar = function (d, hist) {                                // d: null (falta escolher a parede) | { nome, fora, todo, cor }; hist: [há o que desfazer, há o que refazer]
    var seg, g, rod, b;
    folha.hidden = false; cabFolha('Pintar', d ? d.nome : 'Escolha uma parede', hist || [false, false]);
    if (!d) { el('p', 'p3d-txt', folha).textContent = 'Toque numa parede para escolher a cor dela. Azulejo, piso e teto não são pintados.'; medirFolha(); return; }
    seg = el('div', 'p3d-seg', folha);
    b = item(seg, 'p3d-so-parede', 'Só esta parede', function () { acao('pintar-alvo', false); }); b.setAttribute('aria-pressed', d.todo ? 'false' : 'true');
    b = item(seg, 'p3d-comodo-todo', d.fora ? 'A fachada toda' : 'O cômodo todo', function () { acao('pintar-alvo', true); }); b.setAttribute('aria-pressed', d.todo ? 'true' : 'false');
    g = el('div', 'p3d-cores', folha);
    PALETA.forEach(function (c) {
      var bc = el('button', 'p3d-cor', g); bc.type = 'button'; bc.style.background = c[2]; bc.setAttribute('data-cor', c[0]); bc.setAttribute('aria-label', c[1]); bc.title = c[1]; bc.setAttribute('aria-pressed', d.cor === c[0] ? 'true' : 'false');
      bc.addEventListener('click', function (e) { e.stopPropagation(); acao('pintar-cor', c[0]); });
    });
    rod = el('div', 'p3d-rod', folha); item(rod, 'p3d-cor-original', 'Voltar à cor original', function () { acao('pintar-cor', ''); });
    el('span', 'p3d-nomecor', rod).textContent = d.cor && COR[d.cor] ? COR[d.cor][1] : 'Cor original';
    medirFolha();
  };
  ui.folhaMoveis = function (d) {                                      // d: { cat, sofa, originais, sel: null | { nome, modelo } }
    var r, cs, g, b;
    folha.hidden = false;
    if (d.sel && d.sel.levar) {                                        // "Levar para…": os outros cômodos do andar
      cabFolha(d.sel.nome, 'Levar para qual cômodo?'); g = el('div', 'p3d-grade', folha);
      d.sel.levar.forEach(function (c) { item(g, '', c[1], function () { acao('movel-levar', c[0]); }).setAttribute('data-levar', c[0]); });
      item(el('div', 'p3d-rod', folha), 'p3d-levar-voltar', 'Voltar', function () { acao('movel-levar'); });
      medirFolha(); return;
    }
    if (d.sel) {
      cabFolha(d.sel.nome, d.sel.tipo === 'parede' ? 'Arraste ao longo da parede; as setas sobem e descem' : d.sel.tipo === 'teto' ? 'Arraste para mudar de lugar no teto' : 'Arraste pelo chão para mudar de lugar', d.desfaz);
      var tp = d.sel.tipo, par = tp === 'parede';
      r = el('div', 'p3d-acoes', folha);
      if (!par) {
        b = item(r, 'p3d-girar-e', '↺', function () { acao('movel-girar', 15); }); b.className += ' p3d-seta'; b.setAttribute('aria-label', 'Girar 15 graus para a esquerda'); b.title = 'Girar 15°';
        b = item(r, 'p3d-girar', '↻', function () { acao('movel-girar', -15); }); b.className += ' p3d-seta'; b.setAttribute('aria-label', 'Girar 15 graus para a direita'); b.title = 'Girar 15°';
      }
      item(r, 'p3d-duplicar', 'Duplicar', function () { acao('movel-duplicar'); });
      item(r, 'p3d-remover', 'Remover', function () { acao('movel-remover'); }); item(r, 'p3d-pronto', 'Pronto', function () { acao('movel-soltar'); });
      if (!par) {
        r = el('div', 'p3d-regua', folha); el('span', '', r).textContent = 'Giro';
        var rg = el('input', '', r), val = el('b', '', r); rg.type = 'range'; rg.id = 'p3d-giro'; rg.min = '-180'; rg.max = '180'; rg.step = '5'; rg.value = String(d.sel.giro); rg.setAttribute('aria-label', 'Giro do móvel, de menos 180 a 180 graus'); val.textContent = d.sel.giro + '°';
        rg.addEventListener('input', function () { val.textContent = rg.value + '°'; acao('movel-giro', +rg.value); });
        rg.addEventListener('change', function () { acao('movel-giro-fim'); });
        ['pointerdown', 'pointermove', 'pointerup'].forEach(function (n) { rg.addEventListener(n, function (e) { e.stopPropagation(); }); });
      }
      r = el('div', 'p3d-acoes', folha);
      [['p3d-seta-e', '←', 'Esquerda', [-1, 0]], ['p3d-seta-f', '↑', par ? 'Subir' : 'Afastar', [0, 1]], ['p3d-seta-t', '↓', par ? 'Descer' : 'Aproximar', [0, -1]], ['p3d-seta-d', '→', 'Direita', [1, 0]]].forEach(function (q) {
        b = el('button', 'p3d-item p3d-seta', r); b.type = 'button'; b.id = q[0]; b.textContent = q[1]; b.setAttribute('aria-label', q[2] + ' 1 centímetro'); b.title = q[2] + ' (1 cm)';
        segurar(b, function () { acao('movel-empurra', q[3]); }, function () { acao('movel-empurra-fim'); });
      });
      if (tp === 'chao') item(r, 'p3d-levar', 'Levar para…', function () { acao('movel-levar'); }); if (d.sel.modelo) item(r, 'p3d-modelo', 'Modelo: ' + d.sel.modelo.toLowerCase(), function () { acao('movel-modelo'); });
      if (d.sel.cores) {                                               // amostras de cor da peça (tecido, madeira, laca ou neon)
        r = el('div', 'p3d-cores p3d-corpeca', folha);
        d.sel.cores.forEach(function (c) { var bc = el('button', 'p3d-cor', r); bc.type = 'button'; bc.style.background = c[2]; bc.setAttribute('data-corpeca', c[0]); bc.setAttribute('aria-label', 'Cor: ' + c[1]); bc.title = c[1]; bc.setAttribute('aria-pressed', d.sel.cor === c[0] ? 'true' : 'false'); bc.addEventListener('click', function (e) { e.stopPropagation(); acao('movel-cor', c[0]); }); });
      }
      medirFolha(); return;
    }
    cabFolha('Móveis', 'Toque numa peça para pôr aqui, ou num móvel da casa para mexer nele', d.desfaz);
    cs = el('div', 'p3d-cats', folha); g = el('div', 'p3d-grade', folha);
    CATEGORIAS.forEach(function (c) {
      b = item(cs, '', c[1], function () { acao('movel-cat', c[0]); }); b.setAttribute('data-cat', c[0]); b.setAttribute('aria-pressed', c[0] === d.cat ? 'true' : 'false');
      if (c[0] === d.cat) c[2].forEach(function (k) {
        var bp = item(g, '', '', function () { acao('movel-por', k); }), im = el('img', '', bp); bp.className += ' p3d-peca'; bp.setAttribute('data-peca', k); im.alt = ''; im.width = 60; im.height = 60;
        if (d.minis && d.minis[k]) im.src = d.minis[k]; else im.style.visibility = 'hidden';
        el('span', '', bp).textContent = PECAS[k].nome;
      });
    });
    r = el('div', 'p3d-rod', folha);
    item(r, 'p3d-sofas', d.sofa ? 'Sofás: ' + NOME_SOFA[d.sofa].toLowerCase() : 'Sem sofá', function () { acao('sofa'); }).setAttribute('aria-label', 'Modelo de todos os sofás: ' + NOME_SOFA[d.sofa] + '. Toque para trocar');
    b = item(r, 'p3d-moveis-originais', 'Móveis originais', function () { acao('movel-originais'); }); b.disabled = !!d.originais; b.setAttribute('aria-label', 'Voltar aos móveis originais'); b.title = 'Desfaz a arrumação e volta aos móveis originais';
    medirFolha();
  };
  ui.foco = function (sim) { if (sim) { raiz.classList.add('p3d-foco'); abrirLista(false); } else raiz.classList.remove('p3d-foco'); medirFolha(); };
  var rotulo = el('div', 'p3d-rotulo p3d-chip', raiz); rotulo.hidden = true;
  ui.rotulo = function (t, x, y) {
    if (!t) { rotulo.hidden = true; return; }
    var Lr = lado.getBoundingClientRect(), Rr = raiz.getBoundingClientRect();
    if (!lado.hidden && Lr.width > 0 && x > Lr.left - Rr.left - 74 && y < Lr.bottom - Rr.top + 34) x = Lr.left - Rr.left - 74;   // não cai em cima da coluna de botões
    rotulo.textContent = t; rotulo.hidden = false; rotulo.style.left = clamp(x, 60, Math.max(60, raiz.clientWidth - 60)).toFixed(0) + 'px'; rotulo.style.top = clamp(y, 40, Math.max(40, raiz.clientHeight - 20)).toFixed(0) + 'px'; };
  function segurar(b, fn, fim) {                                        // botão que repete enquanto fica apertado (setas de 1 cm)
    var t = 0, iv = 0;
    function para() { if (t || iv) { clearTimeout(t); clearInterval(iv); t = iv = 0; if (fim) fim(); } }
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); para(); fn(); t = setTimeout(function () { iv = setInterval(fn, 80); }, 380); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { b.addEventListener(n, para); });
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); if (fim) fim(); } });
  }
  ui.miniatura = function (k, url) { var im = folha.querySelector('[data-peca="' + k + '"] img'); if (im) { im.src = url; im.style.visibility = ''; } };
  var tAviso = 0;
  ui.aviso = function (texto) { dica.textContent = texto; dica.hidden = false; dica.style.opacity = '1'; clearTimeout(tAviso); tAviso = setTimeout(sumirDica, 3200); };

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
  /* nos modos Pintar e Móveis: toque curto (sem arrastar) escolhe parede ou móvel; arrastar continua sendo olhar, a não ser que comece em cima do móvel selecionado */
  var toques = {}, pegou = null, tLongo = 0, uTq = null;
  function ndc(e) { var r = tela.getBoundingClientRect(); return [(e.clientX - r.left) / Math.max(r.width, 1) * 2 - 1, -((e.clientY - r.top) / Math.max(r.height, 1) * 2 - 1)]; }
  tela.addEventListener('pointerdown', function (e) {
    var g = ui.gesto, p = ndc(e);
    toques[e.pointerId] = [e.clientX, e.clientY, Date.now()];
    try { tela.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
    if (pegou === null && g && g.pegar && g.pegar(p[0], p[1])) pegou = e.pointerId; else olhar[e.pointerId] = [e.clientX, e.clientY];
    clearTimeout(tLongo);
    if (pegou === null && g && g.longo) tLongo = setTimeout(function () {             // toque longo num móvel: pega para arrastar (com um tremidinho, onde houver)
      var tq = toques[e.pointerId]; if (!tq || tq[3] || pegou !== null) return;
      if (g.longo(p[0], p[1])) { pegou = e.pointerId; delete olhar[e.pointerId]; tq[4] = true; try { if (navigator.vibrate) navigator.vibrate(12); } catch (x3) { /* sem vibração */ } }
    }, 240);
    if (!lista.hidden) abrirLista(false); sumirDica(); if (e.pointerType === 'mouse') { try { tela.focus({ preventScroll: true }); } catch (x2) { /* ok */ } } e.preventDefault();
  });
  tela.addEventListener('pointermove', function (e) {
    var tq0 = toques[e.pointerId]; if (tq0 && !tq0[3] && hyp(e.clientX - tq0[0], e.clientY - tq0[1]) > 8) { tq0[3] = true; clearTimeout(tLongo); }   // mexeu antes dos 240 ms: é olhar em volta
    if (e.pointerId === pegou) { var q = ndc(e); if (ui.gesto) ui.gesto.arrastar(q[0], q[1]); e.preventDefault(); return; }
    var o = olhar[e.pointerId]; if (!o || !ui.entrada) return;
    var k = e.pointerType === 'mouse' ? 0.0042 : 0.0052; ui.entrada.olharX += (e.clientX - o[0]) * k; ui.entrada.olharY += (e.clientY - o[1]) * k; o[0] = e.clientX; o[1] = e.clientY; e.preventDefault();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) {
    tela.addEventListener(t, function (e) {
      var tq = toques[e.pointerId], g = ui.gesto, p;
      delete olhar[e.pointerId]; delete toques[e.pointerId];
      if (e.pointerId === pegou) { pegou = null; if (g) g.soltar(); }
      clearTimeout(tLongo);
      if (t === 'pointerup' && tq && !tq[4] && g && g.toque && hyp(e.clientX - tq[0], e.clientY - tq[1]) < 9 && Date.now() - tq[2] < 700) {
        p = ndc(e);
        if (uTq && !uTq[3] && !(g.ocupado && g.ocupado()) && Date.now() - uTq[2] < 400 && hyp(e.clientX - uTq[0], e.clientY - uTq[1]) < 34 && g.duplo) { uTq = null; g.duplo(p[0], p[1]); }   // toque duplo no chão: andar até lá
        else { uTq = [e.clientX, e.clientY, Date.now(), !!(g.ocupado && g.ocupado())]; g.toque(p[0], p[1]); }   // se o 1º toque foi em modo Pintar ou com móvel selecionado, o par não vira "andar"
      }
    });
  });
  tela.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  raiz.addEventListener('wheel', function (e) { if ((lista.hidden || !lista.contains(e.target)) && (folha.hidden || !folha.contains(e.target))) e.preventDefault(); }, { passive: false });
  var MAPA_TECLA = { KeyW: 'f', ArrowUp: 'f', KeyS: 't', ArrowDown: 't', KeyA: 'e', KeyD: 'd', ArrowLeft: 'ge', ArrowRight: 'gd', ShiftLeft: 'c', ShiftRight: 'c' };
  function tecla(e, baixo) {
    var k = MAPA_TECLA[e.code], t = e.target, en = ui.entrada;
    if (!k || !en || !ligado || e.ctrlKey || e.metaKey || e.altKey) return;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
    if (t && t.tagName === 'BUTTON' && k !== 'c' && !raiz.contains(t)) return;
    en.teclas[k] = baixo; en.frente = (en.teclas.f ? 1 : 0) - (en.teclas.t ? 1 : 0); en.lado = (en.teclas.d ? 1 : 0) - (en.teclas.e ? 1 : 0); en.giro = (en.teclas.ge ? 1 : 0) - (en.teclas.gd ? 1 : 0); en.correr = !!en.teclas.c;
    if (k !== 'c') { e.preventDefault(); sumirDica(); }
  }
  function tBaixo(e) { if (e.code === 'Escape' && !lista.hidden) { abrirLista(false); return; } if (e.code === 'Escape' && !folha.hidden) { acao('modo', null); return; } tecla(e, true); }
  function tCima(e) { tecla(e, false); }
  function soltarTudo() { var en = ui.entrada; olhar = {}; toques = {}; if (pegou !== null) { pegou = null; if (ui.gesto) ui.gesto.soltar(); } mancheSolta(); if (en) { en.teclas = {}; en.frente = en.lado = en.giro = 0; en.correr = false; en.olharX = en.olharY = 0; } }
  ui.ligar = function (sim) {
    if (sim === ligado) return; ligado = sim;
    if (sim) { window.addEventListener('keydown', tBaixo); window.addEventListener('keyup', tCima); window.addEventListener('blur', soltarTudo); }
    else { window.removeEventListener('keydown', tBaixo); window.removeEventListener('keyup', tCima); window.removeEventListener('blur', soltarTudo); soltarTudo(); abrirLista(false); if (doc.pointerLockElement === tela && doc.exitPointerLock) doc.exitPointerLock(); }
  };
  ui.destruir = function () { ui.ligar(false); if (raiz.parentNode) raiz.parentNode.removeChild(raiz); };
  return ui;
}
