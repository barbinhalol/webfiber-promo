/* Planta — casca da página e interação (agente C).
 *
 * Fluxo de edição: toda mudança é feita por Planta.modelo numa CÓPIA do estado; se deu certo, o estado anterior
 * vai para o Historico, a cópia vira o estado, a vista é redesenhada (vista.definir) e as duas partes de
 * serializar() seguem para Planta.arm.salvar. Desfazer e refazer passam pelo mesmo caminho de salvar.
 * O que a pessoa digita mora em variáveis daqui (rascunhos, edicao), nunca só no DOM: por isso uma mudança
 * vinda de outro aparelho pode redesenhar a tela sem apagar o que está sendo escrito.
 */
window.Planta = window.Planta || {};
(function (P) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var FOLHAS = ['comodo', 'parede', 'obs', 'lista'];
  var CHAVE_PREFS = 'planta-editor:prefs', CHAVE_RASC = 'planta-editor:rascunhos';
  var TXT_LEITURA = 'Você pode ver esta planta, mas não alterar.';
  var I_SETA = ['M9.5 6l6 6-6 6'], I_CERTO = ['M5 12.5l4.5 4.5L19 7.5'];
  var I_LAPIS = ['M4.5 19.5l1-4L16 5l3 3L8.5 18.5z', 'M14 7l3 3'], I_LIXO = ['M5 7.5h14', 'M9.5 7.5V5h5v2.5', 'M7 7.5l.8 12h8.4l.8-12'];

  var M, A, BASE, vista, hist, app, palco;
  var estado = null, andarId = null;
  var pronto = false, podeEscrever = true;
  var abaPrincipal = 'croqui';
  var modo = 'ver';
  var sel = null;                 // { regiaoId, i|null }: cômodo (e lado) selecionado
  var folha = null;               // folha aberta: 'comodo' | 'parede' | 'obs' | 'lista'
  var obsAlvo = null;             // { andarId, regiaoId } da folha de observações
  var edicao = null;              // { notaId, texto }: nota sendo editada
  var apagando = null;            // id da nota esperando confirmação para apagar
  var medida = null;              // { andarId, regiaoId, i, avisado }: diálogo de medida aberto
  var arraste = null;             // { regiaoId, i, delta, quadro }: arraste de parede em andamento
  var refParede = null;           // comprimentos de quando a parede foi escolhida (para mostrar o "era")
  var ajusteParede = { modo: 'empurrar', ambos: true, agora: 'empurrar' };   // modo = escolha da pessoa; agora = o que vale para a parede selecionada
  var situacao = { estado: 'abrindo', onde: 'aparelho', motivo: null };
  var prefs = { dica: false, andar: null };
  var rascunhos = {};             // 'a1:sala' -> texto ainda não guardado
  var tresd = { abriu: false, sujo: false, ouvindo: false, andar: null };
  var avisoTimer = 0, ultimaMargem = '', margemTimer = 0, focoTimer = 0, dicaMedidas = false;
  var entrada = { ativa: false, veu: false, timer: 0, recepcao: false };   // abertura direta no passeio 3D (ver entrar())
  var coluna = null;                // diálogo de coluna aberto: { andarId, regiaoId, i }
  var dedoNaPlanta = { naPlanta: false, tipo: 'mouse', desceu: 0, soltou: 0, evento: 0 };   // último aperto: começou na planta? (barra o "clique fantasma")
  var foco = { ligado: false, auto: false, real: false, rotulo: 0, orientacao: null, giro: 0 };   // tela cheia: ligado; ligou ao deitar o celular; o navegador entrou em tela cheia de verdade

  /* ---------------------------------------------------------------- utilidades */

  function $(id) { return document.getElementById(id); }
  function relatar(e) { try { if (window.console && console.error) console.error('[Planta.app]', e); } catch (x) { /* nada */ } }

  function cria(tag, props, filhos) {
    var e = document.createElement(tag), k, d;
    if (props) for (k in props) {
      if (k === 'classe') e.className = props[k];
      else if (k === 'texto') e.textContent = props[k];
      else if (k === 'dados') { for (d in props[k]) e.dataset[d] = props[k][d]; }
      else if (props[k] === true) e.setAttribute(k, '');
      else if (props[k] !== false && props[k] != null) e.setAttribute(k, props[k]);
    }
    (filhos || []).forEach(function (f) { if (f != null) e.appendChild(typeof f === 'string' ? document.createTextNode(f) : f); });
    return e;
  }
  function svgNo(tag, attrs, pai) {
    var e = document.createElementNS(NS, tag), k;
    for (k in attrs) e.setAttribute(k, attrs[k]);
    if (pai) pai.appendChild(e);
    return e;
  }
  function icone(caminhos, classe) {
    var s = svgNo('svg', { 'class': 'ico' + (classe ? ' ' + classe : ''), viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    caminhos.forEach(function (d) { svgNo('path', { d: d }, s); });
    return s;
  }
  function lerJSON(chave, padrao) { try { var t = window.localStorage.getItem(chave); return t ? JSON.parse(t) : padrao; } catch (e) { return padrao; } }
  function gravarJSON(chave, valor) { try { window.localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* sem armazenamento: segue sem lembrar */ } }
  function idSeguro(t) { return String(t).replace(/[^A-Za-z0-9_-]/g, '_'); }
  // mesma regra do style.css: tela larga, ou celular deitado (largo e baixo) -> painel ao lado em vez de folha de baixo
  function telaLarga() { try { return window.matchMedia('(min-width: 860px), (min-width: 600px) and (max-height: 540px)').matches; } catch (e) { return false; } }
  function larguraDoPainel() { var w = palco ? palco.clientWidth : 1280; return (w < 860) ? Math.min(396, Math.round(w * 0.5)) : 396; }
  function dedo() { try { return window.matchMedia('(hover: none), (pointer: coarse)').matches; } catch (e) { return true; } }
  function baixa() { try { return window.matchMedia('(max-height: 540px)').matches; } catch (e) { return false; } }

  function fmt(m) { return M.formatar(m); }
  function fmtArea(a) {
    if (typeof M.formatarArea === 'function') { try { return M.formatarArea(a); } catch (e) { /* cai no padrão */ } }
    return (Math.round(a * 10) / 10).toFixed(1).replace('.', ',') + ' m²';
  }
  function fmtDif(m) { var c = Math.round(Math.abs(m) * 100); return c >= 100 ? fmt(Math.abs(m)) : c + ' cm'; }
  function fmtData(iso) {
    try {
      var d = new Date(iso);
      if (!iso || isNaN(d.getTime())) return '';
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ de /g, ' ').replace('.', '') +
        ' · ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }
  // "≈ 3,40 m" -> prefixo, número (mono) e unidade (fonte de texto), para a hierarquia ficar clara
  function valorEl(texto, classe) {
    var m = /^(≈\s*)?([\d.,+\-−]+)\s*(.*)$/.exec(String(texto)), e = cria('span', { classe: 'val' + (classe ? ' ' + classe : '') });
    if (!m) { e.textContent = String(texto); return e; }
    if (m[1]) e.appendChild(cria('span', { classe: 'val-p', texto: '≈' }));
    e.appendChild(cria('span', { classe: 'val-n', texto: m[2] }));
    if (m[3]) e.appendChild(cria('span', { classe: 'val-u', texto: m[3] }));
    return e;
  }
  function porValor(el, texto) { el.textContent = ''; if (texto) el.appendChild(valorEl(texto)); }
  function nomeBonito(n) {
    var s = String(n == null ? '' : n).replace(/\s+/g, ' ').trim();
    if (s && s === s.toUpperCase()) s = s.charAt(0) + s.slice(1).toLowerCase();
    return s || 'Espaço';
  }
  function textoMotivo(r) {
    if (r && typeof r.texto === 'string' && r.texto) return r.texto;
    var c = r && r.motivo, t = null;
    if (c === 'somente-leitura') return TXT_LEITURA;
    if (c && typeof M.motivoTexto === 'function') { try { t = M.motivoTexto(c); } catch (e) { t = null; } }
    if (t) return t;
    return ({
      'inclinado': 'Esta parede é inclinada: não dá para mexer nela por aqui. A medida pode ficar só anotada.',
      'muito-curto': 'Com essa mudança, alguma parede ficaria com menos de 5 cm.',
      'curto': 'Com essa mudança, alguma parede ficaria com menos de 5 cm.',
      'invalido': 'Não deu para aplicar: a planta ficaria com um formato impossível. Confira o valor.',
      'nao-encontrado': 'Não encontrei essa parede na planta.',
      'abrindo': 'A planta ainda está abrindo. Tente de novo em um instante.'
    })[c] || 'Não foi possível aplicar essa mudança na planta.';
  }

  /* ---------------------------------------------------------------- estado e desenho */

  function v(nome) {
    if (!vista || typeof vista[nome] !== 'function') return undefined;
    try { return vista[nome].apply(vista, Array.prototype.slice.call(arguments, 1)); } catch (e) { relatar(e); return undefined; }
  }
  function andarAtual() { return M.andar(estado, andarId); }
  function regiaoDe(id, aId) { var a = M.andar(estado, aId || andarId); return (a && id != null) ? M.regiao(a, id) : null; }
  function ladoDe(reg, i) { var ls = reg ? M.lados(reg) : []; return (typeof i === 'number' && ls[i]) ? ls[i] : null; }
  function chaveObs(aId, rId) { return aId + ':' + rId; }

  function reaplicarSelecao() {
    v('selecionar', sel ? sel.regiaoId : null);
    if (sel && sel.i != null) v('selecionarLado', sel.regiaoId, sel.i); else v('selecionarLado', null);
  }
  function redesenhar() { v('definir', estado, andarId); reaplicarSelecao(); }
  function salvar() {
    try { var s = M.serializar(estado); A.salvar('geometria', s.geometria); A.salvar('anotacoes', s.anotacoes); } catch (e) { relatar(e); }
  }
  function assinatura(e) { try { return JSON.stringify(M.serializar(e)); } catch (x) { return String(Math.random()); } }

  // Aplica uma mudança do modelo numa cópia. fn(copia) devolve o resultado do modelo.
  function aplicar(fn, op) {
    op = op || {};
    if (!pronto) return { ok: false, motivo: 'abrindo' };
    if (!podeEscrever) { aviso(TXT_LEITURA, 'erro'); return { ok: false, motivo: 'somente-leitura' }; }
    var copia = M.clonar(estado), r;
    try { r = fn(copia); } catch (e) { relatar(e); return { ok: false, motivo: 'falha' }; }
    if (r === null || r === false || (r && r.ok === false)) return (r && typeof r === 'object') ? r : { ok: false, motivo: 'recusado' };
    var saida = (r && typeof r === 'object') ? r : { ok: true };
    if (assinatura(copia) === assinatura(estado)) return saida;          // nada mudou de fato
    if (op.historico !== false) hist.guardar(estado);
    estado = copia;
    redesenhar();
    salvar();
    mudouPara3d();
    atualizarTela();
    return saida;
  }

  function trocarHistorico(passo, texto) {
    if (!pronto || !podeEscrever) return;
    cancelarArraste();
    var outro = passo < 0 ? hist.desfazer(estado) : hist.refazer(estado);
    if (!outro) { atualizarBarra(); return; }
    outro.deco = estado.deco || null;        // desfazer é das paredes e medidas: a decoração do 3D fica como está
    estado = outro;
    validarSelecao();
    redesenhar();
    salvar();
    mudouPara3d();
    atualizarTela();
    aviso(texto, 'info', 1500);
  }

  function validarSelecao() {
    if (sel && !regiaoDe(sel.regiaoId)) { sel = null; refParede = null; if (folha === 'comodo') fecharFolha(); }
    if (sel && sel.i != null && !ladoDe(regiaoDe(sel.regiaoId), sel.i)) sel.i = null;
    if (obsAlvo && !regiaoDe(obsAlvo.regiaoId, obsAlvo.andarId) && folha === 'obs') fecharFolha();
    if (medida && !ladoDe(regiaoDe(medida.regiaoId, medida.andarId), medida.i)) fecharMedida();
  }

  function selecionar(id, i) {
    var antes = sel;
    sel = (id != null) ? { regiaoId: id, i: (typeof i === 'number') ? i : null } : null;
    if (!sel || !antes || antes.regiaoId !== sel.regiaoId || antes.i !== sel.i) { refParede = null; erroParede(null); }
    reaplicarSelecao();
  }

  /* ---------------------------------------------------------------- nomes e miniaturas dos lados */

  function nomesDosLados(reg) {
    var base = reg.tipo ? 'Lado' : 'Parede', grupos = {};
    var info = M.lados(reg).map(function (l) {
      var n, tipo;
      try { n = M.normalFora(reg, l.i) || [0, 0]; } catch (e) { n = [0, 0]; }
      if (l.eixo === 'x') tipo = n[1] >= 0 ? 'cima' : 'baixo';
      else if (l.eixo === 'y') tipo = n[0] >= 0 ? 'direita' : 'esquerda';
      else tipo = 'inclinada';
      var x = { tipo: tipo, mx: (l.a[0] + l.b[0]) / 2, my: (l.a[1] + l.b[1]) / 2, num: 0 };
      (grupos[tipo] = grupos[tipo] || []).push(x);
      return x;
    });
    Object.keys(grupos).forEach(function (t) {
      var g = grupos[t];
      if (g.length < 2) return;
      g.slice().sort(function (p, q) { return (t === 'direita' || t === 'esquerda') ? (q.my - p.my) : (p.mx - q.mx); })
        .forEach(function (x, k) { x.num = k + 1; });
    });
    var TXT = { cima: ' de cima', baixo: ' de baixo', direita: ' da direita', esquerda: ' da esquerda', inclinada: reg.tipo ? ' inclinado' : ' inclinada' };
    return info.map(function (x) { return base + TXT[x.tipo] + (x.num ? ' ' + x.num : ''); });
  }

  // Desenho pequeno do contorno do cômodo com um lado em destaque.
  function mini(reg, i, tam, svg) {
    var s = svg || svgNo('svg', { 'class': 'mini', 'aria-hidden': 'true' });
    while (s.firstChild) s.removeChild(s.firstChild);
    s.setAttribute('viewBox', '0 0 ' + tam + ' ' + tam);
    var pts = reg.pts || [], x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var folga = 5, esc = Math.min((tam - 2 * folga) / Math.max(x1 - x0, 0.01), (tam - 2 * folga) / Math.max(y1 - y0, 0.01));
    var dx = (tam - (x1 - x0) * esc) / 2, dy = (tam - (y1 - y0) * esc) / 2;
    function t(p) { return [(dx + (p[0] - x0) * esc).toFixed(1), (dy + (y1 - p[1]) * esc).toFixed(1)]; }
    svgNo('polygon', { 'class': 'mini-forma', points: pts.map(function (p) { return t(p).join(','); }).join(' ') }, s);
    if (typeof i === 'number' && pts[i]) {
      var a = t(pts[i]), b = t(pts[(i + 1) % pts.length]);
      svgNo('line', { 'class': 'mini-lado', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, s);
    }
    return s;
  }

  function infoMedida(aId, reg, l) {
    var m = (estado.medidas || {})[M.chave(aId, reg.id, l.i)];
    var conf = !!(m && m.confirmada && typeof m.valor === 'number');
    var valor = conf ? m.valor : l.comp, sub, alerta = false;
    if (conf) sub = 'sua medida';
    else if (m && m.desatualizada && typeof m.valor === 'number') { sub = 'você tinha medido ' + fmt(m.valor); alerta = true; }
    else sub = 'estimada pelo desenho';
    if (conf && Math.abs(m.valor - l.comp) > 0.005) sub += ' · no desenho ≈ ' + fmt(l.comp);
    return { conf: conf, valor: valor, anotada: m && typeof m.valor === 'number' ? m.valor : null, desatualizada: !!(m && m.desatualizada && !conf), texto: (conf ? '' : '≈ ') + fmt(valor), sub: sub, alerta: alerta,
      so: !!(conf && m.so), nota: (m && typeof m.nota === 'string') ? m.nota : '' };
  }

  /* ---------------------------------------------------------------- parede livre (medida útil) */

  // "porta do banho suíte", "porta da cozinha", "porta de entrada": o nome da abertura vem do dados.js, em minúsculas
  var NOME_FEMININO = /^(sala|su[ií]te|cozinha|varanda|circula[cç][aã]o|[aá]rea|lavanderia|copa|despensa|garagem|sacada)(?=\s|$)/i;
  function nomeDaPorta(nome) {
    var n = String(nome == null ? '' : nome).replace(/\s+/g, ' ').trim();
    if (!n) return 'porta';
    if (/^entrada$/i.test(n)) return 'porta de entrada';
    return 'porta ' + (NOME_FEMININO.test(n) ? 'da ' : 'do ') + n;
  }
  function juntar(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]; }
  // Frase curta sobre quanto de parede sobra para encostar móvel naquele lado, e o que tira parede dali.
  // Devolve null quando não há nada a dizer (lado inteiro livre e sem janela). A conta é do modelo, pelo desenho:
  // se a pessoa anotou uma medida diferente da do desenho para esse lado, a frase avisa ("pelo desenho").
  function infoLivre(aId, reg, l) {
    if (typeof M.livres !== 'function') return null;
    var r = null;
    try { r = M.livres(estado, aId, reg.id, l.i); } catch (e) { relatar(e); }
    if (!r) return null;
    var tiram = [], janelas = [];
    (r.vaos || []).forEach(function (x) {
      var t = ' (' + fmt(x.tam) + ')';
      if (x.tipo === 'janela') janelas.push('janela' + t);
      else if (x.tipo === 'correr') tiram.push('porta de correr' + t);
      else if (x.tipo === 'vao') tiram.push('passagem sem porta' + t);
      else tiram.push(nomeDaPorta(x.nome) + t);
    });
    (r.folhas || []).forEach(function (x) { tiram.push('a ' + nomeDaPorta(x.nome) + ' abre encostada aqui (' + fmt(x.tam) + ')'); });
    (r.escadas || []).forEach(function (x) { tiram.push('a escada encosta aqui (' + fmt(x.tam) + ')'); });
    if (!tiram.length && !janelas.length) return null;
    if (!tiram.length) return { titulo: 'Tem ' + juntar(janelas), resto: '', texto: 'Tem ' + juntar(janelas) };
    var m = (estado.medidas || {})[M.chave(aId, reg.id, l.i)];
    var outra = !!(m && m.confirmada && typeof m.valor === 'number' && Math.abs(m.valor - l.comp) > 0.005);      // a medida anotada não é a do desenho
    var trechos = (r.trechos || []).slice().sort(function (p, q) { return q.tam - p.tam; }).map(function (t) { return fmt(t.tam); });
    var titulo = trechos.length ? (outra ? 'Livre pelo desenho: ' : 'Livre: ') + juntar(trechos) : 'Sem parede livre' + (outra ? ' pelo desenho' : '');
    var resto = tiram.concat(janelas).join(' · ');
    return { titulo: titulo, resto: resto, texto: titulo + ' · ' + resto };
  }
  function livreEl(info, classe) {
    var e = cria('span', { classe: classe }, [cria('strong', { texto: info.titulo })]);
    if (info.resto) e.appendChild(document.createTextNode(' · ' + info.resto));
    return e;
  }

  /* ---------------------------------------------------------------- avisos, dica, estado do salvamento */

  function aviso(texto, tipo, ms) {
    var el = $('aviso');
    $('aviso-texto').textContent = texto;
    el.dataset.tipo = tipo || 'info';
    el.hidden = false;
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(function () { el.hidden = true; }, ms || (tipo === 'erro' ? 9000 : 3800));
  }
  function fecharAviso() { clearTimeout(avisoTimer); $('aviso').hidden = true; }

  function textosDeToque() {              // o HTML traz o texto de mouse no painel largo e o de dedo na dica
    if (!dedo()) return;
    $('vazio-titulo').textContent = 'Toque num cômodo da planta';
    $('vazio-1').textContent = 'Um toque mostra as medidas de cada parede. Toque numa medida para anotar a sua; o desenho não muda.';
    $('vazio-2').textContent = 'Segurar o dedo abre as observações daquele espaço.';
  }

  function mostrarDica() {
    if (!dedo()) $('dica-texto').textContent = 'Clique numa medida para anotar a sua. O desenho não muda. Parede pequena aparece como uma bolinha: clique nela ou aproxime a planta.';
    $('dica').hidden = false;
    ajustarMargem();
  }
  function fecharDica() {
    $('dica').hidden = true;
    prefs.dica = true; gravarJSON(CHAVE_PREFS, prefs);
    ajustarMargem();
  }

  function renderEstado() {
    var el = $('estado-salvamento'), e = situacao.estado, cod = e, t, dica;
    if (!pronto) { cod = 'abrindo'; t = 'Abrindo…'; dica = 'Abrindo o que está salvo.'; }
    else if (!podeEscrever) { cod = 'leitura'; t = 'Só para ver'; dica = TXT_LEITURA; }
    else if (e === 'salvando') { t = 'Salvando…'; dica = 'Guardando as mudanças.'; }
    else if (e === 'sem-conexao') { t = 'Sem conexão'; dica = 'As mudanças ficam guardadas neste aparelho e sobem quando a conexão voltar.'; }
    else if (e === 'erro') { t = 'Não salvou'; dica = 'A última mudança não foi salva.'; }
    else {
      cod = 'salvo';
      t = situacao.onde === 'nuvem' ? 'Salvo' : 'Salvo só neste aparelho';
      dica = situacao.onde === 'nuvem' ? 'Tudo salvo.' : 'As mudanças estão guardadas só neste aparelho.';
    }
    el.dataset.estado = cod; el.dataset.onde = situacao.onde;
    el.title = dica;
    if ($('estado-texto').textContent !== t) $('estado-texto').textContent = t;
  }

  function explicarEstado() {
    if (!pronto) return;
    var e = situacao.estado, m = situacao.motivo;
    if (e === 'sem-conexao' && m === 'carga') return;                    // o aviso de abertura já explicou
    if (e === 'sem-conexao') aviso('Sem conexão. Suas mudanças ficam guardadas neste aparelho e sobem quando a conexão voltar.', 'erro');
    else if (e === 'erro' && m === 'grande') aviso('Há texto demais para guardar de uma vez. Apague algumas observações antigas.', 'erro');
    else if (e === 'erro' && m === 'cheio') aviso('O espaço de salvamento está cheio. A última mudança ficou só neste aparelho.', 'erro');
    else if (e === 'erro' && m === 'aparelho') aviso('Este aparelho não deixou guardar as mudanças. Se a página fechar, elas se perdem.', 'erro');
    else if (e === 'erro' && m === 'somente-leitura') aviso('Você pode ver esta planta, mas não alterar. A última mudança não foi salva.', 'erro');
  }

  function virarLeitura() {
    podeEscrever = false;
    app.classList.add('leitura');
    $('faixa-leitura').hidden = false;
    renderEstado();
    atualizarTela();
  }

  /* ---------------------------------------------------------------- abas, andares, modos */

  function marcar(botao, ativo, attr) {
    botao.classList.toggle('ativa', !!ativo);
    botao.setAttribute(attr, ativo ? 'true' : 'false');
  }

  function mudouPara3d() {
    var T = P.tresd;
    if (abaPrincipal === '3d' && tresd.abriu && T && typeof T.atualizar === 'function') { try { T.atualizar(estado); } catch (e) { relatar(e); } }
    else tresd.sujo = true;
  }

  // O passeio 3D avisa quando a pessoa pinta uma parede ou mexe num móvel. O app só guarda (o formato é do Planta.tresd):
  // não entra no desfazer do croqui, não redesenha a planta e não chama atualizar() de volta.
  function guardarDeco(deco) {
    if (!pronto || !podeEscrever) return;
    var novo = typeof M.lerDeco === 'function' ? M.lerDeco(deco) : null;
    if (!novo) { if (deco) relatar(new Error('decoração do 3D recusada (não é um objeto JSON ou passou do tamanho)')); return; }
    try { if (JSON.stringify(estado.deco || null) === JSON.stringify(novo)) return; } catch (e) { /* guarda assim mesmo */ }
    estado.deco = novo;
    salvar();
  }

  function aviso3d(titulo, texto) {
    var cx = $('vista3d'), el = $('vista3d-indisponivel');
    if (!titulo) { if (el && el.parentNode) el.parentNode.removeChild(el); return; }
    if (!el) { el = cria('p', { id: 'vista3d-indisponivel', classe: 'vista3d-aviso' }); cx.appendChild(el); }
    el.textContent = '';
    el.appendChild(cria('strong', { texto: titulo }));
    if (texto) el.appendChild(cria('span', { texto: texto }));
  }

  function irPara(aba) {
    if (aba !== 'croqui' && aba !== '3d') return;
    if (aba === abaPrincipal) return;
    if (aba === '3d' && !pronto) return;
    var T = P.tresd;
    abaPrincipal = aba;
    app.dataset.aba = aba;
    marcarAbas(aba);
    fecharAviso();
    if (aba === '3d') {
      cancelarArraste();
      fecharMedida();
      $('painel-croqui').hidden = true;
      $('vista3d').hidden = false;
      if (!T || typeof T.abrir !== 'function') { aviso3d('O passeio 3D ainda não está disponível', 'Enquanto isso, a planta continua na aba Croqui.'); return; }
      aviso3d(null);
      try {
        if (!tresd.ouvindo && typeof T.aoEvento === 'function') {
          tresd.ouvindo = true;
          T.aoEvento(function (ev) {            // o passeio avisa em que andar a pessoa está; ao voltar, o croqui abre nele
            if (ev && ev.tipo === 'andar' && typeof ev.andarId === 'string') tresd.andar = ev.andarId;
            else if (ev && ev.tipo === 'deco') guardarDeco(ev.deco);
            else if (ev && ev.tipo === 'erro') relatar(ev);
          });
        }
        var jaAbriu = tresd.abriu;
        T.abrir($('vista3d'), estado, { andarId: andarId });
        tresd.abriu = true;
        if (typeof T.foco === 'function') T.foco(foco.ligado);
        if (jaAbriu && tresd.sujo && typeof T.atualizar === 'function') T.atualizar(estado);
        tresd.sujo = false;
      } catch (e) {
        relatar(e);
        aviso3d('Não foi possível abrir o passeio 3D', 'Volte para a aba Croqui e tente de novo.');
      }
    } else {
      if (T && typeof T.fechar === 'function') { try { T.fechar(); } catch (e) { relatar(e); } }
      $('vista3d').hidden = true;
      $('painel-croqui').hidden = false;
      if (tresd.andar && tresd.andar !== andarId && M.andar(estado, tresd.andar)) trocarAndar(tresd.andar);
      tresd.andar = null;
      redesenhar();
      ajustarMargem();
      recepcaoDoCroqui();
    }
  }

  /* ---------------------------------------------------------------- aba de entrada */

  // A página abre direto no passeio 3D. "?aba=croqui" (ou "#aba=croqui") no endereço abre na planta.
  function abaInicial() {
    var q = '';
    try { q = String(location.search || '').replace(/^\?/, '') + '&' + String(location.hash || '').replace(/^#/, ''); } catch (e) { /* sem endereço: vale o padrão */ }
    var m = /(?:^|&)aba=(croqui|3d)(?:&|$)/.exec(q);
    return m ? m[1] : '3d';
  }
  function marcarAbas(aba) {
    marcar($('aba-croqui'), aba === 'croqui', 'aria-selected');
    marcar($('aba-3d'), aba === '3d', 'aria-selected');
  }
  // O que a aba Croqui explica a quem entrou pelo 3D, na primeira vez que ela aparece: a dica grande na primeira
  // visita à página; nas outras, o aviso curto das medidas.
  function recepcaoDoCroqui() {
    if (!entrada.recepcao) return;
    entrada.recepcao = false;
    if (!prefs.dica) mostrarDica();
    else if (modo === 'medidas' && !folha && !dialogoAberto()) avisarMedidas();
  }
  function fimDaEntrada() {
    entrada.ativa = false; entrada.veu = false;
    clearTimeout(entrada.timer);
    app.classList.remove('carregando');
    app.removeEventListener('pointerdown', aoTocarNaEntrada, true);
  }
  function ficarNoCroqui() { marcarAbas('croqui'); recepcaoDoCroqui(); }
  function aoTocarNaEntrada() { if (entrada.ativa && !entrada.veu) fimDaEntrada(); }   // já está usando a planta: o 3D não abre mais sozinho
  /* O passeio chega depois deste script (three.js e tresd.js vêm no fim da página). Até lá o véu "Abrindo…" continua,
     para a planta não piscar antes do 3D. Se passar de 10 s, a planta aparece e o passeio só abre sozinho se a pessoa
     ainda não tocou em nada. Sem passeio (o script ou o three.js não vieram), fica na planta. */
  function entrar() {
    var t0 = Date.now();
    entrada.ativa = true; entrada.veu = true;
    app.classList.add('carregando');
    app.addEventListener('pointerdown', aoTocarNaEntrada, true);
    (function tentar() {
      if (!entrada.ativa) return;
      var T = P.tresd;
      if (T && typeof T.abrir === 'function' && window.THREE) { fimDaEntrada(); irPara('3d'); return; }
      if (document.readyState === 'complete') { fimDaEntrada(); ficarNoCroqui(); return; }
      if (entrada.veu && Date.now() - t0 > 10000) { entrada.veu = false; app.classList.remove('carregando'); ficarNoCroqui(); }
      entrada.timer = setTimeout(tentar, 60);
    })();
  }

  function prepararAndares() {
    var caixa = $('abas-andar');
    (estado.andares || []).forEach(function (a) {
      var b = $('aba-' + a.id);
      if (!b) {
        b = cria('button', { type: 'button', id: 'aba-' + idSeguro(a.id), classe: 'andar-btn', role: 'tab', 'aria-controls': 'palco', dados: { andar: a.id } }, [cria('span', { texto: a.nome || a.id })]);
        caixa.appendChild(b);
      } else if (a.nome) {
        var rot = b.querySelector('span'); if (rot) rot.textContent = a.nome;
      }
    });
    Array.prototype.forEach.call(caixa.querySelectorAll('[data-andar]'), function (b) { if (!M.andar(estado, b.dataset.andar)) b.hidden = true; });
    marcarAndar();
  }
  function marcarAndar() {
    Array.prototype.forEach.call($('abas-andar').querySelectorAll('[data-andar]'), function (b) { marcar(b, b.dataset.andar === andarId, 'aria-selected'); });
  }

  function trocarAndar(id) {
    if (!pronto || id === andarId || !M.andar(estado, id)) return;
    cancelarArraste();
    andarId = id;
    prefs.andar = id; gravarJSON(CHAVE_PREFS, prefs);
    sel = null; refParede = null;
    if (folha === 'comodo' || folha === 'obs') fecharFolha();
    v('desfocar');
    redesenhar();
    v('enquadrar');
    marcarAndar();
    atualizarTela();
  }

  function definirModo(m) {
    if (!pronto || (m !== 'ver' && m !== 'medidas' && m !== 'paredes')) return;
    cancelarArraste();
    fecharAviso();
    modo = m;
    app.dataset.modo = m;
    v('modo', m);
    ['ver', 'medidas', 'paredes'].forEach(function (x) { marcar($('modo-' + x), x === m, 'aria-pressed'); });
    if (m === 'paredes') abrirFolha('parede');
    else if (folha === 'parede') { if (sel) abrirFolha('comodo'); else fecharFolha(); }
    if (m === 'medidas' && !dicaMedidas && !folha) avisarMedidas();
  }
  function avisarMedidas() {
    dicaMedidas = true;
    aviso(dedo() ? 'Toque numa medida para anotar a sua. O desenho não muda. Bolinha = parede pequena.' : 'Clique numa medida para anotar a sua. O desenho não muda. Bolinha = parede pequena.', 'info', 5200);
  }

  function atualizarBarra() {
    var ok = pronto && podeEscrever && hist;
    $('btn-desfazer').disabled = !(ok && hist.podeDesfazer());
    $('btn-refazer').disabled = !(ok && hist.podeRefazer());
    $('btn-reiniciar').disabled = !ok;
    var n = 0;
    if (pronto) { try { n = M.obsListar(estado).length; } catch (e) { n = 0; } }
    var c = $('obs-total');
    c.hidden = !n; c.textContent = n > 99 ? '99+' : String(n);
    $('btn-observacoes').setAttribute('aria-label', n ? 'Observações (' + n + ')' : 'Observações');
    marcar($('btn-observacoes'), folha === 'lista', 'aria-pressed');
  }

  function atualizarTela() {
    atualizarBarra();
    if (folha === 'comodo') renderComodo();
    else if (folha === 'parede') renderParede();
    else if (folha === 'obs') renderObs();
    else if (folha === 'lista') renderLista();
    if (medida) infoDaMedida();
  }

  /* ---------------------------------------------------------------- tela cheia */
  // Esconde tudo o que não é a planta (no 3D fica a imagem e o controle de andar) e deixa um botão pequeno para sair.
  // Deitar o celular liga sozinho; pôr de pé desliga, se foi o celular deitado que ligou. Onde o navegador deixa, o
  // botão pede também a tela cheia de verdade (some a barra do navegador); onde não deixa, fica a da página.
  function definirFoco(ligar, comoAuto) {
    ligar = !!ligar;
    if (ligar === foco.ligado) { if (ligar && !comoAuto) foco.auto = false; return; }
    foco.ligado = ligar; foco.auto = ligar && !!comoAuto;
    app.classList.toggle('foco', ligar);
    app.dataset.foco = ligar ? (foco.auto ? 'auto' : 'sim') : '';
    if (!ligar) delete app.dataset.foco;
    marcar($('btn-tela-cheia'), ligar, 'aria-pressed');
    var b = $('btn-foco-sair');
    b.hidden = !ligar;
    clearTimeout(foco.rotulo);
    if (ligar) { b.classList.add('foco-sair--rotulo'); foco.rotulo = setTimeout(function () { b.classList.remove('foco-sair--rotulo'); }, 3200); }
    else b.classList.remove('foco-sair--rotulo');
    var T = P.tresd;
    if (abaPrincipal === '3d' && T && typeof T.foco === 'function') { try { T.foco(ligar); } catch (e) { relatar(e); } }
    if (abaPrincipal === 'croqui') {
      if (ligar) { fecharAviso(); cancelarArraste(); }
      ultimaMargem = '';
      ajustarMargem(true);
      if (ligar) v('enquadrar');
    }
    if (!ligar) sairTelaCheiaReal();
  }
  function pedirTelaCheiaReal() {
    var el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!f || document.fullscreenElement || document.webkitFullscreenElement) return;
    try {
      var r = f.call(el, { navigationUI: 'hide' });
      if (r && typeof r.catch === 'function') r.catch(function () { /* o navegador não deixou: fica a tela cheia da página */ });
    } catch (e) { /* idem */ }
  }
  function sairTelaCheiaReal() {
    var d = document, f = d.exitFullscreen || d.webkitExitFullscreen;
    if (!f || !(d.fullscreenElement || d.webkitFullscreenElement)) return;
    try { var r = f.call(d); if (r && typeof r.catch === 'function') r.catch(function () { /* nada */ }); } catch (e) { /* nada */ }
  }
  // saiu da tela cheia do navegador (voltar do Android, Esc no computador): sai da nossa também
  function aoMudarTelaCheiaReal() {
    if (document.fullscreenElement || document.webkitFullscreenElement) { foco.real = true; return; }
    if (foco.real) { foco.real = false; if (foco.ligado) definirFoco(false); }
  }
  function orientacao() {
    try { var o = window.screen && window.screen.orientation; if (o && typeof o.type === 'string') return o.type.indexOf('landscape') === 0 ? 'deitado' : 'em-pe'; } catch (e) { /* segue */ }
    if (typeof window.orientation === 'number') return Math.abs(window.orientation) === 90 ? 'deitado' : 'em-pe';
    return null;
  }
  // o giro do aparelho (não o formato da janela: o teclado aberto deixa a janela "deitada" sem ninguém girar nada)
  function aoGirar() {
    clearTimeout(foco.giro);
    foco.giro = setTimeout(function () {                      // espera a página tomar o tamanho novo
      var o = orientacao();
      if (!o || o === foco.orientacao) return;
      foco.orientacao = o;
      if (!pronto || !dedo()) return;
      if (o === 'deitado') { if (!foco.ligado && baixa() && !dialogoAberto()) definirFoco(true, true); }
      else if (foco.ligado && foco.auto) definirFoco(false);
    }, 250);
  }
  function ligarTelaCheia() {
    ligar('btn-tela-cheia', 'click', function () {
      if (foco.ligado) { definirFoco(false); return; }
      definirFoco(true);
      pedirTelaCheiaReal();
    });
    ligar('btn-foco-sair', 'click', function () { definirFoco(false); });
    document.addEventListener('fullscreenchange', aoMudarTelaCheiaReal);
    document.addEventListener('webkitfullscreenchange', aoMudarTelaCheiaReal);
    foco.orientacao = orientacao();
    var o = null;
    try { o = window.screen && window.screen.orientation; } catch (e) { o = null; }
    if (o && typeof o.addEventListener === 'function') o.addEventListener('change', aoGirar);
    else window.addEventListener('orientationchange', aoGirar);
  }

  /* ---------------------------------------------------------------- folhas */

  function margemAtual() {
    if (foco.ligado) return { topo: 14, dir: 14, base: 14, esq: 14 };
    var m = { topo: 72, dir: 14, base: 14, esq: 14 };
    var el = folha ? $('folha-' + folha) : null, dica = $('dica');
    if (telaLarga() && (folha || !baixa())) m.dir = larguraDoPainel() + 30;   // com painel lateral o lugar dele é fixo: a planta nunca pula (celular deitado: só com a folha aberta)
    else if (el && !el.hidden && (folha === 'comodo' || folha === 'parede')) m.base = Math.round(Math.min(el.offsetHeight || 0, (palco ? palco.clientHeight : 600) * 0.62)) + 12;
    if (telaLarga() && baixa() && !folha) {
      // celular deitado sem folha aberta: os botões de andar e a dica ficam à esquerda; a planta usa a altura toda ao lado deles
      var z = palco && palco.querySelector('.andar-barra .zoom'), pr = palco ? palco.getBoundingClientRect() : null;
      if (z && pr && z.offsetWidth) { m.topo = 14; m.esq = Math.max(m.esq, Math.round(z.getBoundingClientRect().right - pr.left) + 16); }
      if (dica && !dica.hidden) m.esq = Math.max(m.esq, (dica.offsetWidth || 300) + 24);
    } else if (dica && !dica.hidden && m.base === 14) m.base = (dica.offsetHeight || 60) + 24;
    return m;
  }
  // Reserva espaço para o que flutua por cima da planta (extra do desenho: vista.margem; se não existir, não faz nada).
  // Com o mouse em tela estreita espera o tempo de um duplo clique, para a planta não andar entre um clique e outro.
  function ajustarMargem(ja) {
    if (!vista || typeof vista.margem !== 'function') return;
    clearTimeout(margemTimer);
    if (arraste) return;                                     // nada se mexe debaixo do dedo durante um arraste
    if (!ja && dedoNaPlanta.tipo === 'mouse' && !telaLarga() && Date.now() - dedoNaPlanta.soltou < 450) { margemTimer = setTimeout(function () { ajustarMargem(true); }, 460); return; }
    var m = margemAtual(), c = JSON.stringify(m);
    if (c === ultimaMargem) return;
    ultimaMargem = c;
    v('margem', m);
    focarSelecao();
  }
  // Com a folha de um cômodo aberta, a planta chega perto dele: assim as medidas de todas as paredes aparecem.
  // Com o mouse espera o tempo de um duplo clique: se a planta andasse logo depois do 1º clique, o 2º cairia em outro
  // cômodo e abririam as observações dele.
  function focarSelecao(ja) {
    clearTimeout(focoTimer);
    if (arraste || foco.ligado || !sel || folha !== 'comodo' || modo === 'paredes') return;
    if (ja !== true && dedoNaPlanta.tipo === 'mouse' && Date.now() - dedoNaPlanta.soltou < 450) { focoTimer = setTimeout(function () { focarSelecao(true); }, 460); return; }
    v('focar', sel.regiaoId);
  }

  function abrirFolha(nome) {
    var mudou = folha !== nome;
    folha = nome;
    FOLHAS.forEach(function (n) {
      var el = $('folha-' + n);
      if (n !== nome) { el.hidden = true; el.classList.remove('folha--expandida'); }
    });
    var alvo = $('folha-' + nome);
    alvo.hidden = false;
    app.dataset.folha = nome;
    if (nome === 'comodo') renderComodo();
    else if (nome === 'parede') renderParede();
    else if (nome === 'obs') renderObs();
    else if (nome === 'lista') renderLista();
    if (mudou && folha === nome) { var corpo = alvo.querySelector('.folha-corpo'); if (corpo) corpo.scrollTop = 0; }
    marcar($('btn-observacoes'), folha === 'lista', 'aria-pressed');
    ajustarMargem();
    focarSelecao();
  }

  function fecharFolha() {
    if (!folha) return;
    FOLHAS.forEach(function (n) { var el = $('folha-' + n); el.hidden = true; el.classList.remove('folha--expandida'); });
    folha = null; edicao = null; apagando = null;
    delete app.dataset.folha;
    marcar($('btn-observacoes'), false, 'aria-pressed');
    ajustarMargem();
    v('desfocar');
  }

  function fecharPeloUsuario() {
    var era = folha;
    fecharFolha();
    if (era && era !== 'lista') selecionar(null);
  }

  // No celular a folha pode ser puxada pelo cabeçalho: para baixo fecha, para cima abre inteira.
  function ligarPuxar(sec) {
    var cab = sec.querySelector('.folha-cab'), ini = null;
    if (!cab) return;
    cab.addEventListener('pointerdown', function (ev) {
      if (telaLarga() || (ev.target.closest && ev.target.closest('button'))) return;
      ini = { y: ev.clientY, id: ev.pointerId, dy: 0 };
      try { cab.setPointerCapture(ev.pointerId); } catch (e) { /* sem captura: segue */ }
    });
    cab.addEventListener('pointermove', function (ev) {
      if (!ini || ev.pointerId !== ini.id) return;
      ini.dy = ev.clientY - ini.y;
      if (Math.abs(ini.dy) > 6) { sec.classList.add('arrastando'); sec.style.transform = 'translateY(' + Math.max(ini.dy, -18) + 'px)'; }
    });
    function soltar(ev) {
      if (!ini || (ev && ev.pointerId !== ini.id)) return;
      var dy = ini.dy; ini = null;
      sec.classList.remove('arrastando'); sec.style.transform = '';
      if (ev && ev.type === 'pointercancel') return;
      var alta = sec.classList.contains('folha--alta'), expandida = sec.classList.contains('folha--expandida');
      if (dy > 30 && expandida) sec.classList.remove('folha--expandida');
      else if (dy > 70) fecharPeloUsuario();
      else if (dy < -30 && !alta) sec.classList.add('folha--expandida');
    }
    cab.addEventListener('pointerup', soltar);
    cab.addEventListener('pointercancel', soltar);
  }

  /* ----- cômodo ----- */

  function renderComodo() {
    var reg = sel && regiaoDe(sel.regiaoId);
    if (!reg) { fecharFolha(); return; }
    var a = andarAtual();
    $('comodo-andar').textContent = (a && a.nome) || '';
    $('comodo-nome').textContent = nomeBonito(reg.nome);
    $('comodo-obs-texto').textContent = 'Observações (' + M.obsContar(estado, andarId, reg.id) + ')';
    var ul = $('comodo-lados'), nomes = nomesDosLados(reg);
    ul.textContent = '';
    M.lados(reg).forEach(function (l) {
      var info = infoMedida(andarId, reg, l);
      var b = cria('button', { type: 'button', id: 'lado-' + l.i, classe: 'lado' + (info.conf ? ' lado--ok' : '') + (sel.i === l.i ? ' ativa' : ''), dados: { i: l.i } });
      b.appendChild(mini(reg, l.i, 40));
      var linhas = [nomes[l.i], cria('span', { classe: 'lado-sub' + (info.alerta ? ' lado-sub--alerta' : ''), texto: info.sub })];
      var livre = infoLivre(andarId, reg, l);
      if (livre) linhas.push(livreEl(livre, 'lado-livre'));
      if (info.nota) linhas.push(cria('span', { classe: 'lado-nota', texto: info.nota }));
      b.appendChild(cria('span', { classe: 'lado-nome' }, linhas));
      var val = cria('span', { classe: 'lado-valor' }, [valorEl(info.texto)]);
      if (info.conf) val.appendChild(icone(I_CERTO, 'selo-ok'));
      b.appendChild(val);
      b.appendChild(icone(I_SETA));
      b.setAttribute('aria-label', nomes[l.i] + ': ' + info.texto + ', ' + info.sub + (livre ? '. ' + livre.texto : '') + (info.nota ? '. Anotação: ' + info.nota : '') + '. Anotar medida.');
      ul.appendChild(cria('li', null, [b]));
    });
  }

  /* ----- paredes ----- */

  function erroParede(texto) {
    var el = $('parede-erro');
    if (!el) return;
    el.hidden = !texto;
    el.textContent = texto || '';
  }

  function linhaVizinho(nome, valor, era) {
    return cria('li', null, [cria('span', { texto: nome }), cria('span', { classe: 'viz-valor' }, [valorEl(valor), cria('span', { classe: 'era', texto: era })])]);
  }
  function mostrarVizinhos(est) {
    var ul = $('parede-vizinhos');
    ul.textContent = '';
    if (!refParede || !sel) return;
    var a = M.andar(est, andarId), reg = a && M.regiao(a, sel.regiaoId);
    if (!reg) return;
    var nomes = nomesDosLados(reg);
    M.lados(reg).forEach(function (l) {
      var antes = refParede.comps[l.i];
      if (typeof antes !== 'number' || Math.abs(l.comp - antes) < 0.005) return;
      ul.appendChild(linhaVizinho(nomes[l.i], fmt(l.comp), 'era ' + fmt(antes)));
    });
    var ar = M.area(reg);
    if (Math.abs(ar - refParede.area) >= 0.05) ul.appendChild(linhaVizinho('Área', fmtArea(ar), 'era ' + fmtArea(refParede.area)));
  }

  function renderParede() {
    var reg = sel && regiaoDe(sel.regiaoId), l = (reg && sel.i != null) ? ladoDe(reg, sel.i) : null;
    var nomes = reg ? nomesDosLados(reg) : [];
    $('parede-vazio').hidden = !!reg;
    $('parede-escolha').hidden = !(reg && !l);
    $('parede-inclinada').hidden = !(l && !l.eixo);
    $('parede-controles').hidden = !(l && l.eixo);
    $('parede-comodo').textContent = reg ? nomeBonito(reg.nome) : 'Paredes';
    $('parede-titulo').textContent = l ? nomes[l.i] : (reg ? 'Escolha a parede' : 'Mover parede');
    porValor($('parede-comp'), l ? fmt(l.comp) : '');
    if (reg && !l) {
      var cx = $('parede-lados');
      cx.textContent = '';
      M.lados(reg).forEach(function (x) {
        var b = cria('button', { type: 'button', id: 'parede-lado-' + x.i, classe: 'ficha', dados: { i: x.i } });
        b.appendChild(mini(reg, x.i, 36));
        b.appendChild(cria('span', null, [nomes[x.i], cria('span', { classe: 'ficha-valor' }, [valorEl(fmt(x.comp))])]));
        cx.appendChild(b);
      });
    }
    if (l && l.eixo) {
      if (!refParede || refParede.andarId !== andarId || refParede.regiaoId !== reg.id || refParede.i !== l.i) {
        refParede = { andarId: andarId, regiaoId: reg.id, i: l.i, comps: M.lados(reg).map(function (x) { return x.comp; }), area: M.area(reg) };
        // cômodo dentro de outro (lavabo): com a planta toda acompanhando o corte atravessaria a casa inteira
        ajusteParede.agora = reg.interno ? 'so-parede' : ajusteParede.modo;
      }
      if (!arraste) mostrarVizinhos(estado);
      $('parede-modo-empurrar').checked = ajusteParede.agora !== 'so-parede';
      $('parede-modo-so-parede').checked = ajusteParede.agora === 'so-parede';
      $('parede-ambos').checked = !!ajusteParede.ambos;
      Array.prototype.forEach.call(document.querySelectorAll('#folha-parede .passo'), function (b) { b.disabled = !podeEscrever; });
    }
    if (folha === 'parede') ajustarMargem();
  }

  function opcoesParede() { return { modo: ajusteParede.agora, ambos: !!ajusteParede.ambos }; }

  // 'a1:quarto2:1' -> "Quarto 2, parede de cima (3,46 m)"
  function nomeDaMedida(ch) {
    var p = String(ch).split(':');
    if (p.length < 3) return String(ch);
    var i = Number(p[p.length - 1]), aId = p[0], rId = p.slice(1, -1).join(':');
    var a = M.andar(estado, aId), reg = a && M.regiao(a, rId);
    if (!reg) return String(ch);
    var m = (estado.medidas || {})[ch], lado = nomesDosLados(reg)[i] || 'lado';
    return nomeBonito(reg.nome) + ', ' + lado.toLowerCase() + ((m && typeof m.valor === 'number') ? ' (' + fmt(m.valor).replace(/ /g, '\u00a0') + ')' : '') + ((aId !== andarId && a.nome) ? ', no ' + a.nome : '');
  }
  function listaDeMedidas(chaves) {
    var nomes = chaves.slice(0, 3).map(nomeDaMedida), resto = chaves.length - nomes.length;
    return nomes.join('; ') + (resto > 0 ? '; e mais ' + resto : '');
  }
  function avisarDesconfirmadas(r) {
    var chaves = (r && Array.isArray(r.desconfirmadas)) ? r.desconfirmadas : [];
    if (!chaves.length) return false;
    aviso(chaves.length === 1 ? 'Confira de novo esta medida, que mudou com o ajuste: ' + listaDeMedidas(chaves) + '.'
      : 'Confira de novo estas medidas, que mudaram com o ajuste: ' + listaDeMedidas(chaves) + '.', 'info', 9000);
    return true;
  }

  function passoParede(delta) {
    if (!sel || sel.i == null) return;
    var id = sel.regiaoId, i = sel.i;
    erroParede(null);
    var r = aplicar(function (c) { return M.moverParede(c, andarId, id, i, delta, opcoesParede()); });
    if (!r || r.ok === false) { erroParede(textoMotivo(r)); return; }
    avisarDesconfirmadas(r);
  }

  function cancelarArraste() {
    if (!arraste) return;
    if (arraste.quadro) cancelAnimationFrame(arraste.quadro);
    arraste = null;
    v('previa', null);
  }

  function previaDoArraste() {
    if (!arraste) return;
    arraste.quadro = 0;
    var copia = M.clonar(estado), r;
    try { r = M.moverParede(copia, andarId, arraste.regiaoId, arraste.i, arraste.delta, opcoesParede()); } catch (e) { relatar(e); r = { ok: false, motivo: 'falha' }; }
    if (r && r.ok === false) { erroParede(textoMotivo(r)); return; }      // a prévia fica no último ponto que cabia
    erroParede(null);
    v('previa', M.andar(copia, andarId));
    if (folha === 'parede') {
      mostrarVizinhos(copia);
      var reg = M.regiao(M.andar(copia, andarId), arraste.regiaoId), l = ladoDe(reg, arraste.i);
      if (l) porValor($('parede-comp'), fmt(l.comp));
    }
  }

  function aoArrastar(ev) {
    eventoDaPlanta();
    if (!pronto || !ev || ev.regiaoId == null || typeof ev.i !== 'number') return;
    var delta = (typeof ev.delta === 'number' && isFinite(ev.delta)) ? ev.delta : (arraste ? arraste.delta : 0);
    if (!sel || sel.regiaoId !== ev.regiaoId || sel.i !== ev.i) { sel = { regiaoId: ev.regiaoId, i: ev.i }; refParede = null; }
    if (!ev.fim) {
      if (!podeEscrever) return;
      if (!arraste) {
        arraste = { regiaoId: ev.regiaoId, i: ev.i, delta: delta, quadro: 0 };
        if (folha === 'parede') renderParede();              // se a folha estiver fechada, só abre quando o dedo soltar
      }
      arraste.delta = delta;
      if (!arraste.quadro) arraste.quadro = requestAnimationFrame(previaDoArraste);
      return;
    }
    cancelarArraste();
    var id = ev.regiaoId, i = ev.i, r = null;
    if (Math.abs(delta) >= 0.005) {
      r = aplicar(function (c) { return M.moverParede(c, andarId, id, i, delta, opcoesParede()); });
      if (!r || r.ok === false) { redesenhar(); }
    }
    if (modo === 'paredes' && folha !== 'parede') abrirFolha('parede'); else if (folha === 'parede') { renderParede(); ajustarMargem(); }
    if (r && r.ok === false) erroParede(textoMotivo(r)); else if (r) { erroParede(null); avisarDesconfirmadas(r); }
  }

  /* ----- observações de um espaço ----- */

  function abrirObs(aId, regiaoId, focar) {
    if (!pronto || !regiaoDe(regiaoId, aId)) return;
    if (aId !== andarId) trocarAndar(aId);
    selecionar(regiaoId, null);
    obsAlvo = { andarId: aId, regiaoId: regiaoId };
    edicao = null; apagando = null;
    var campo = $('obs-nova-texto');
    campo.value = rascunhos[chaveObs(aId, regiaoId)] || '';
    abrirFolha('obs');
    if (focar && podeEscrever && !dedo() && !M.obsContar(estado, aId, regiaoId)) { try { campo.focus({ preventScroll: true }); } catch (e) { /* nada */ } }
  }

  function guardarRascunho() {
    if (!obsAlvo) return;
    var k = chaveObs(obsAlvo.andarId, obsAlvo.regiaoId), t = $('obs-nova-texto').value;
    if (t) rascunhos[k] = t; else delete rascunhos[k];
    gravarJSON(CHAVE_RASC, rascunhos);
    $('btn-obs-adicionar').disabled = !podeEscrever || !t.trim();
  }

  function notaEl(item) {
    var n = item.nota, id = String(n.id), base = 'nota-' + idSeguro(id);
    var li = cria('li', { id: base, classe: 'nota', dados: { nota: id } });
    var data = fmtData(n.criada) || 'sem data';
    if (n.editada) data += ' · editada';
    li.appendChild(cria('p', { classe: 'nota-data', texto: data }));
    if (edicao && edicao.notaId === id) {
      li.dataset.editando = '1';
      var campo = cria('textarea', { id: base + '-texto', classe: 'campo-texto nota-campo', rows: '3', maxlength: '4000', 'aria-label': 'Texto da observação' });
      campo.value = edicao.texto;
      li.appendChild(campo);
      li.appendChild(cria('div', { classe: 'nota-acoes' }, [
        cria('button', { type: 'button', id: base + '-salvar', classe: 'btn-mini btn-mini--cheio nota-salvar', texto: 'Salvar' }),
        cria('button', { type: 'button', id: base + '-cancelar', classe: 'btn-mini nota-cancelar', texto: 'Cancelar' })
      ]));
      return li;
    }
    li.appendChild(cria('p', { classe: 'nota-texto', texto: String(n.texto == null ? '' : n.texto) }));
    if (!podeEscrever) return li;
    if (apagando === id) {
      li.appendChild(cria('div', { classe: 'nota-acoes', role: 'alert' }, [
        cria('p', { texto: 'Apagar esta observação?' }),
        cria('button', { type: 'button', id: base + '-confirmar', classe: 'btn-mini btn-mini--perigo nota-confirmar', texto: 'Apagar' }),
        cria('button', { type: 'button', id: base + '-manter', classe: 'btn-mini nota-manter', texto: 'Manter' })
      ]));
    } else {
      li.appendChild(cria('div', { classe: 'nota-acoes' }, [
        cria('button', { type: 'button', id: base + '-editar', classe: 'btn-mini nota-editar' }, [icone(I_LAPIS), 'Editar']),
        cria('button', { type: 'button', id: base + '-apagar', classe: 'btn-mini nota-apagar' }, [icone(I_LIXO), 'Apagar'])
      ]));
    }
    return li;
  }

  function renderObs() {
    var reg = obsAlvo && regiaoDe(obsAlvo.regiaoId, obsAlvo.andarId);
    if (!reg) { fecharFolha(); return; }
    var a = M.andar(estado, obsAlvo.andarId);
    $('obs-andar').textContent = 'Observações · ' + ((a && a.nome) || '');
    $('obs-titulo').textContent = nomeBonito(reg.nome);
    var itens = M.obsListar(estado, obsAlvo.andarId, obsAlvo.regiaoId), ul = $('obs-lista'), campoNovo = $('obs-nova-texto');
    $('obs-vazio').hidden = itens.length > 0;
    campoNovo.readOnly = !podeEscrever;
    $('btn-obs-adicionar').disabled = !podeEscrever || !campoNovo.value.trim();
    if (edicao && !itens.some(function (x) { return String(x.nota.id) === edicao.notaId; })) {
      // a nota em edição sumiu (apagada em outro aparelho): o texto não se perde, vai para o campo de nova observação
      if (edicao.texto && edicao.texto.trim() && !campoNovo.value.trim()) { campoNovo.value = edicao.texto; guardarRascunho(); }
      edicao = null;
    }
    if (apagando && !itens.some(function (x) { return String(x.nota.id) === apagando; })) apagando = null;
    // a nota em edição mantém o mesmo elemento (e o cursor) quando a lista é refeita
    var mantida = null;
    if (edicao) {
      Array.prototype.forEach.call(ul.children, function (li) { if (li.dataset.nota === edicao.notaId && li.dataset.editando) mantida = li; });
    }
    var novos = itens.map(function (item) { return (mantida && String(item.nota.id) === edicao.notaId) ? mantida : notaEl(item); });
    Array.prototype.slice.call(ul.children).forEach(function (li) { if (novos.indexOf(li) < 0) ul.removeChild(li); });
    novos.forEach(function (li, k) { if (ul.children[k] !== li) ul.insertBefore(li, ul.children[k] || null); });
  }

  function destacarNota(id) {
    var li = $('nota-' + idSeguro(id));
    if (!li) return;
    try { li.scrollIntoView({ block: 'nearest' }); } catch (e) { /* nada */ }
    li.classList.add('destaque');
    setTimeout(function () { li.classList.remove('destaque'); }, 1600);
  }

  function adicionarObs() {
    if (!obsAlvo) return;
    var campo = $('obs-nova-texto'), texto = campo.value.trim(), alvo = obsAlvo;
    if (!texto) return;
    var r = aplicar(function (c) { return M.obsAdicionar(c, alvo.andarId, alvo.regiaoId, texto); }, { historico: false });
    if (!r || r.ok === false) { if (!r || r.motivo !== 'somente-leitura') aviso('Não foi possível guardar a observação.', 'erro'); return; }
    campo.value = '';
    guardarRascunho();
    renderObs();
    if (r.id != null) destacarNota(r.id);
    else { var primeira = $('obs-lista').firstElementChild; if (primeira) destacarNota(primeira.dataset.nota); }
  }

  function aoClicarNota(ev) {
    var b = ev.target.closest ? ev.target.closest('button') : null, li = b && b.closest('.nota');
    if (!b || !li || !obsAlvo) return;
    var id = li.dataset.nota, alvo = obsAlvo, r;
    if (b.classList.contains('nota-editar')) {
      var item = M.obsListar(estado, alvo.andarId, alvo.regiaoId).filter(function (x) { return String(x.nota.id) === id; })[0];
      if (!item) return;
      edicao = { notaId: id, texto: String(item.nota.texto || '') }; apagando = null;
      renderObs();
      var campo = $('nota-' + idSeguro(id) + '-texto');
      if (campo) { try { campo.focus(); campo.setSelectionRange(campo.value.length, campo.value.length); } catch (e) { /* nada */ } }
    } else if (b.classList.contains('nota-cancelar')) {
      edicao = null; renderObs();
    } else if (b.classList.contains('nota-salvar')) {
      var texto = (edicao && edicao.notaId === id ? edicao.texto : '').trim();
      if (!texto) { aviso('A observação ficou vazia. Para tirar, use Apagar.', 'erro', 5000); return; }
      r = aplicar(function (c) { return M.obsEditar(c, alvo.andarId, alvo.regiaoId, id, texto); }, { historico: false });
      if (!r || r.ok === false) { if (!r || r.motivo !== 'somente-leitura') aviso('Não foi possível salvar a observação.', 'erro'); return; }
      edicao = null; renderObs();
      destacarNota(id);
    } else if (b.classList.contains('nota-apagar')) {
      apagando = id; edicao = null; renderObs();
      var conf = $('nota-' + idSeguro(id) + '-manter'); if (conf) { try { conf.focus(); } catch (e) { /* nada */ } }
    } else if (b.classList.contains('nota-manter')) {
      apagando = null; renderObs();
    } else if (b.classList.contains('nota-confirmar')) {
      r = aplicar(function (c) { return M.obsRemover(c, alvo.andarId, alvo.regiaoId, id); }, { historico: false });
      apagando = null;
      if (!r || r.ok === false) { renderObs(); if (!r || r.motivo !== 'somente-leitura') aviso('Não foi possível apagar a observação.', 'erro'); return; }
      renderObs();
    }
  }

  /* ----- lista de todas as observações ----- */

  function renderLista() {
    var todas = M.obsListar(estado), cx = $('lista-obs');
    $('lista-vazia').hidden = todas.length > 0;
    if (!dedo()) $('lista-vazia').textContent = 'Nenhuma observação ainda. Dê dois cliques num cômodo da planta para escrever a primeira.';
    cx.textContent = '';
    var andares = (estado.andares || []).map(function (a) { return a.id; });
    todas.forEach(function (x) { if (andares.indexOf(x.andarId) < 0) andares.push(x.andarId); });
    andares.forEach(function (aId) {
      var doAndar = todas.filter(function (x) { return x.andarId === aId; });
      if (!doAndar.length) return;
      var a = M.andar(estado, aId);
      var sec = cria('section', { classe: 'lista-andar', dados: { andar: aId } }, [cria('h3', { texto: (a && a.nome) || aId })]);
      var ordem = [];
      doAndar.forEach(function (x) { if (ordem.indexOf(x.regiaoId) < 0) ordem.push(x.regiaoId); });
      ordem.forEach(function (rId) {
        var doComodo = doAndar.filter(function (x) { return x.regiaoId === rId; });
        var existe = !!regiaoDe(rId, aId);
        var grupo = cria('div', { classe: 'lista-comodo', dados: { regiao: rId } });
        grupo.appendChild(cria('h4', null, [nomeBonito(doComodo[0].nomeRegiao || rId), cria('span', { classe: 'num', texto: String(doComodo.length) })]));
        var ul = cria('ul');
        doComodo.forEach(function (x) {
          var b = cria('button', { type: 'button', id: 'lista-nota-' + idSeguro(x.nota.id), classe: 'lista-item', dados: { andar: aId, regiao: rId, nota: String(x.nota.id) } });
          b.appendChild(cria('span', null, [
            cria('span', { classe: 'nota-data', texto: fmtData(x.nota.criada) || 'sem data' }),
            cria('span', { classe: 'nota-texto', texto: String(x.nota.texto == null ? '' : x.nota.texto) })
          ]));
          b.appendChild(icone(I_SETA));
          if (!existe) b.disabled = true;
          ul.appendChild(cria('li', null, [b]));
        });
        grupo.appendChild(ul);
        sec.appendChild(grupo);
      });
      cx.appendChild(sec);
    });
  }

  // Se o cômodo estiver fora da área visível da planta, leva a vista até ele (extra do desenho: vista.centrar/paraTela).
  function mostrarNaPlanta(regiaoId) {
    var reg = regiaoDe(regiaoId);
    if (!reg || !vista || typeof vista.centrar !== 'function' || typeof vista.paraTela !== 'function') return;
    try {
      var c = M.centro(reg), t = vista.paraTela(c[0], c[1]), r = palco.getBoundingClientRect();
      var direita = r.right - (telaLarga() ? larguraDoPainel() + 30 : 0);
      if (t && (t.x < r.left + 40 || t.x > direita - 40 || t.y < r.top + 80 || t.y > r.bottom - 40)) vista.centrar(c[0], c[1]);
    } catch (e) { relatar(e); }
  }

  function aoClicarLista(ev) {
    var b = ev.target.closest ? ev.target.closest('.lista-item') : null;
    if (!b) return;
    var nota = b.dataset.nota;
    abrirObs(b.dataset.andar, b.dataset.regiao, false);
    destacarNota(nota);
    mostrarNaPlanta(b.dataset.regiao);
  }

  /* ---------------------------------------------------------------- diálogo de medida */

  function erroMedida(texto) {
    var el = $('medida-erro');
    el.hidden = !texto;
    el.textContent = texto || '';
  }

  function infoDaMedida() {
    if (!medida) return;
    var reg = regiaoDe(medida.regiaoId, medida.andarId), l = ladoDe(reg, medida.i);
    if (!l) { fecharMedida(); aviso('Essa parede mudou em outro aparelho. Escolha de novo.', 'erro'); return; }
    var info = infoMedida(medida.andarId, reg, l), t;
    if (info.conf) t = 'Medida confirmada: ' + fmt(info.valor) + (Math.abs(info.valor - l.comp) > 0.005 ? ' · no desenho: ' + fmt(l.comp) : '');
    else if (info.desatualizada) t = 'No desenho agora: ≈ ' + fmt(l.comp) + '. Você tinha medido ' + fmt(info.anotada) + ', mas um ajuste depois mudou este lado.';
    else t = 'No desenho agora: ≈ ' + fmt(l.comp) + ' (estimada)';
    $('medida-atual').textContent = t;
    var livre = infoLivre(medida.andarId, reg, l), elLivre = $('medida-livre');
    if (elLivre) { elLivre.textContent = ''; elLivre.hidden = !livre; if (livre) elLivre.appendChild(livreEl(livre, 'medida-livre-texto')); }
    mini(reg, l.i, 48, $('medida-mini'));
    leituraDaMedida();
  }

  // Número sem unidade até 20: pode ser metros ("3,4") ou centímetros ("15" numa parede de 15 cm). Vale o que ficar
  // mais perto do comprimento que o desenho tem; com unidade escrita ("15 cm", "0,15 m") vale o que está escrito.
  function lerMedida(bruto, comp) {
    var val = M.ler(bruto);
    if (val == null) return null;
    var t = String(bruto).trim().toLowerCase().replace(/^[≈~]\s*/, '');
    if (/^(\d+(?:[.,]\d+)?|[.,]\d+)$/.test(t) && comp > 0) {
      var n = parseFloat(t.replace(',', '.')), cm = n / 100;
      if (n > 0 && n <= 20 && cm >= 0.01 && Math.abs(Math.log(cm / comp)) < Math.abs(Math.log(n / comp))) val = Math.round(cm * 1000) / 1000;
    }
    return val;
  }

  function leituraDaMedida() {
    if (!medida) return;
    var reg = regiaoDe(medida.regiaoId, medida.andarId), l = ladoDe(reg, medida.i), bruto = $('medida-valor').value, t;
    if (!l) return;
    var val = lerMedida(bruto, l.comp);
    if (!bruto.trim()) t = l.comp < 1 ? 'Pode digitar em centímetros (15) ou em metros (0,15).' : 'Em metros. Pode digitar 3,42 ou 342 (centímetros).';
    else if (val == null) t = 'Digite só o número, como 3,42 ou 342.';
    else if (!(l.eixo && $('medida-ajustar').checked)) t = 'Fica anotado ' + fmt(val) + '. O desenho não muda.';
    else {
      var d = val - l.comp;
      t = 'O desenho vai ficar com ' + fmt(val);
      if (Math.abs(d) < 0.005) t += ' · igual ao de agora';
      else t += ' · ' + fmtDif(d) + (d > 0 ? ' a mais' : ' a menos') + ' que agora';
    }
    $('medida-leitura').textContent = t;
  }

  function ajudaDoModo() {
    var so = $('medida-modo-so-parede').checked;
    $('medida-modo-ajuda').textContent = so ? 'Só esta parede anda: o espaço vizinho ganha ou perde esse pedaço.' : 'Os outros cômodos mantêm o tamanho e se deslocam junto.';
  }

  function abrirMedida(regiaoId, i) {
    if (!pronto) return;
    var reg = regiaoDe(regiaoId), l = ladoDe(reg, i);
    if (!l) return;
    cancelarArraste();
    medida = { andarId: andarId, regiaoId: regiaoId, i: i, avisado: null, oferta: null };
    var info = infoMedida(andarId, reg, l), campo = $('medida-valor'), dlg = $('dialogo-medida');
    $('medida-comodo').textContent = nomeBonito(reg.nome);
    $('medida-titulo').textContent = nomesDosLados(reg)[i];
    campo.value = fmt(info.conf ? info.valor : (info.desatualizada ? info.anotada : l.comp)).replace(/\s*m$/, '');
    erroMedida(null);
    var soEla = !!reg.interno || l.comp < 0.6;                // cômodo dentro de outro, ou parede pequena (dente, coluna): só a parede anda
    $('medida-modo-empurrar').checked = !soEla; $('medida-modo-so-parede').checked = soEla;
    $('btn-medida-coluna').hidden = !l.eixo || !podeEscrever;
    ofertaDaMedida(null);
    $('medida-ponta-auto').checked = true; $('medida-ponta-a').checked = false; $('medida-ponta-b').checked = false;
    $('medida-ambos').checked = true;
    $('medida-inclinado').hidden = true;                       // toda medida é anotação; o desenho só muda se a pessoa pedir
    $('medida-nota').value = info.nota || '';
    $('medida-ajustar').checked = false;
    $('medida-ajustar-linha').hidden = !l.eixo || !podeEscrever;
    $('medida-opcoes').hidden = true;
    $('btn-medida-apagar').hidden = info.anotada == null || !podeEscrever;
    if (l.eixo) {
      var k = l.eixo === 'x' ? 0 : 1, aMenor = l.a[k] <= l.b[k];
      var menor = l.eixo === 'x' ? '← Esquerda' : '↓ Baixo', maior = l.eixo === 'x' ? 'Direita →' : '↑ Cima';
      $('medida-ponta-a-texto').textContent = aMenor ? menor : maior;
      $('medida-ponta-b-texto').textContent = aMenor ? maior : menor;
      var primeiro = l.eixo === 'x' ? (aMenor ? 'a' : 'b') : (aMenor ? 'b' : 'a');      // esquerda antes da direita; cima antes de baixo
      $('medida-ponta-a').parentNode.style.order = primeiro === 'a' ? '1' : '2';
      $('medida-ponta-b').parentNode.style.order = primeiro === 'b' ? '1' : '2';
      var auto = null;
      if (typeof M.pontaAuto === 'function') { try { auto = M.pontaAuto(estado, andarId, regiaoId, i); } catch (e) { auto = null; } }
      var para = auto ? $('medida-ponta-' + auto + '-texto').textContent.replace(/[←→↑↓]/g, '').trim().toLowerCase() : '';
      $('medida-ponta-ajuda').textContent = 'Automático: cresce para ' + (para ? (l.eixo === 'x' ? 'a ' + para : para) + ', o lado mais longe da entrada.' : 'o lado mais longe da entrada.');
    }
    ajudaDoModo();
    $('btn-medida-salvar').disabled = !podeEscrever;
    infoDaMedida();
    try { if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); } } catch (e) { dlg.setAttribute('open', ''); }
    try { campo.focus({ preventScroll: true }); campo.select(); } catch (e) { /* nada */ }
  }

  function fecharMedida() {
    var dlg = $('dialogo-medida');
    medida = null;
    if (!dlg || !dlg.open) return;
    try { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); } catch (e) { dlg.removeAttribute('open'); }
  }

  function opcoesDaMedida() {
    return {
      modo: $('medida-modo-so-parede').checked ? 'so-parede' : 'empurrar',
      ponta: $('medida-ponta-a').checked ? 'a' : ($('medida-ponta-b').checked ? 'b' : 'auto'),
      ambos: $('medida-ambos').checked
    };
  }

  // Mostra (ou esconde) a oferta de trocar o jeito de ajustar; enquanto ela aparece, os botões normais somem.
  function ofertaDaMedida(oferta) {
    if (medida) medida.oferta = oferta || null;
    $('medida-oferta').hidden = !oferta;
    $('medida-acoes').hidden = !!oferta;
    if (!oferta) return;
    $('medida-oferta-texto').textContent = (oferta.perdidas.length === 1
      ? 'Desse jeito, uma medida que você confirmou deixa de bater: ' : 'Desse jeito, medidas que você confirmou deixam de bater: ') +
      listaDeMedidas(oferta.perdidas) + '. Dá para evitar.';
    $('btn-medida-trocar').textContent = oferta.rotulo;
    try { $('btn-medida-trocar').focus({ preventScroll: true }); } catch (e) { /* nada */ }
  }

  // O jeito escolhido desmente medida confirmada e existe outro que não desmente nenhuma? (extra do modelo: alternativas)
  function procurarOferta(ctx, l, val, op) {
    if (typeof M.alternativas !== 'function') return null;
    var sim, alts, copia = M.clonar(estado);
    try { sim = M.esticar(copia, ctx.andarId, ctx.regiaoId, ctx.i, val, op); } catch (e) { return null; }
    if (!sim || sim.ok === false) return null;                           // a recusa aparece no caminho normal
    var perdidas = Array.isArray(sim.desconfirmadas) ? sim.desconfirmadas : [];
    if (!perdidas.length) return null;
    try { alts = M.alternativas(estado, ctx.andarId, ctx.regiaoId, ctx.i, val) || []; } catch (e) { relatar(e); return null; }
    var melhor = alts.filter(function (a) { return a && a.ok && a.n === 0; })[0];
    if (!melhor) return null;
    var ponta = op.ponta !== 'auto' ? op.ponta : (sim.ponta || (typeof M.pontaAuto === 'function' ? M.pontaAuto(estado, ctx.andarId, ctx.regiaoId, ctx.i) : null));
    var partes = [];
    if (melhor.modo !== op.modo) partes.push(melhor.modo === 'so-parede' ? 'ajustar só esta parede' : 'deixar a planta toda acompanhar');
    if (ponta && melhor.ponta !== ponta) {
      var k = l.eixo === 'x' ? 0 : 1, p = melhor.ponta === 'a' ? l.a : l.b, o = melhor.ponta === 'a' ? l.b : l.a, maior = p[k] >= o[k];
      partes.push('crescer para ' + (l.eixo === 'x' ? (maior ? 'a direita' : 'a esquerda') : (maior ? 'cima' : 'baixo')));
    }
    if (!!melhor.ambos !== !!op.ambos) partes.push(melhor.ambos ? 'aplicar nos dois andares' : 'mexer só neste andar');
    var rotulo = partes.length ? partes.join(' e ') : 'ajustar de outro jeito';
    return { perdidas: perdidas, op: { modo: melhor.modo, ponta: melhor.ponta, ambos: !!melhor.ambos }, rotulo: rotulo.charAt(0).toUpperCase() + rotulo.slice(1) };
  }

  // forcar: undefined = caminho normal (pode parar numa oferta); { op } = aplicar exatamente esse jeito
  function salvarMedida(forcar) {
    var ctx = medida;
    if (!ctx) return;
    var reg = regiaoDe(ctx.regiaoId, ctx.andarId), l = ladoDe(reg, ctx.i), bruto = $('medida-valor').value;
    if (!l) { fecharMedida(); return; }
    if (!podeEscrever) { erroMedida(TXT_LEITURA); return; }
    var val = lerMedida(bruto, l.comp);
    if (val == null) { erroMedida('Não entendi esse número. Digite algo como 3,42 (metros) ou 342 (centímetros).'); return; }
    if (val > 60) { erroMedida('Essa medida parece grande demais para uma parede (' + fmt(val) + '). Confira o número.'); return; }
    var nota = $('medida-nota').value, ajustar = !!l.eixo && $('medida-ajustar').checked;
    var razao = val / Math.max(l.comp, 0.01);
    if (ajustar && !forcar && (razao < 0.4 || razao > 2.5) && ctx.avisado !== bruto) {
      ctx.avisado = bruto;
      erroMedida('Isso muda bastante: de ' + fmt(l.comp) + ' para ' + fmt(val) + '. Se é isso mesmo, toque de novo em "Salvar medida".');
      return;
    }
    var chave = M.chave(ctx.andarId, ctx.regiaoId, ctx.i), r;
    if (!ajustar) {                                            // o normal: a medida da pessoa fica anotada e o desenho não muda
      r = aplicar(function (c) { M.definirMedida(c, chave, { valor: val, confirmada: true, so: true, nota: nota }); return { ok: true }; });
    } else {
      var op = (forcar && forcar.op) || opcoesDaMedida();
      if (!forcar) {
        var oferta = procurarOferta(ctx, l, val, op);
        if (oferta) { erroMedida(null); ofertaDaMedida(oferta); return; }
      }
      r = aplicar(function (c) {
        var x = M.esticar(c, ctx.andarId, ctx.regiaoId, ctx.i, val, op);
        if (x && x.ok !== false) { var m = (c.medidas || {})[chave]; M.definirMedida(c, chave, { valor: (m && m.confirmada) ? m.valor : val, confirmada: true, nota: nota }); }
        return x;
      });
    }
    if (!r || r.ok === false) { ofertaDaMedida(null); erroMedida(textoMotivo(r)); return; }
    fecharMedida();
    if (!ajustar) { aviso('Medida anotada: ' + fmt(val) + '. O desenho não mudou.', 'info', 2400); return; }
    if (!avisarDesconfirmadas(r)) aviso('Medida salva e desenho ajustado: ' + fmt(val), 'info', 2400);
  }

  /* ---------------------------------------------------------------- coluna (pilar que sai de uma parede) */

  function abrirDialogo(dlg) { try { if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); } } catch (e) { dlg.setAttribute('open', ''); } }
  function fecharDialogo(dlg) { if (!dlg || !dlg.open) return; try { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); } catch (e) { dlg.removeAttribute('open'); } }
  function dialogoAberto() { return ['dialogo-medida', 'dialogo-coluna', 'dialogo-reiniciar'].some(function (id) { var d = $(id); return !!(d && d.open); }); }

  function erroColuna(texto) { var el = $('coluna-erro'); el.hidden = !texto; el.textContent = texto || ''; }
  function opcoesDaColuna() {
    return { larg: $('coluna-larg').value, prof: $('coluna-prof').value, dist: $('coluna-dist').value, de: $('coluna-de-b').checked ? 'b' : 'a' };
  }
  // Mostra no desenho pequeno como o cômodo fica com a coluna (sem mexer na planta) e diz o tamanho lido.
  function previaDaColuna() {
    if (!coluna) return;
    var reg = regiaoDe(coluna.regiaoId, coluna.andarId), l = ladoDe(reg, coluna.i), svg = $('coluna-previa'), t = $('coluna-leitura');
    if (!l) { fecharColuna(); return; }
    var op = opcoesDaColuna(), r = null, copia;
    if (!op.larg.trim() || !op.prof.trim()) { mini(reg, coluna.i, 120, svg); t.textContent = 'Em centímetros. Exemplo: largura 30, saliência 20.'; return; }
    try { copia = M.clonar(estado); r = M.inserirColuna(copia, coluna.andarId, coluna.regiaoId, coluna.i, op); } catch (e) { r = null; }
    if (!r || r.ok === false) { mini(reg, coluna.i, 120, svg); t.textContent = textoMotivo(r); return; }
    var reg2 = M.regiao(M.andar(copia, coluna.andarId), coluna.regiaoId), face = M.lados(reg2)[r.face];
    var prof = face && face.comp > 0 ? (M.area(reg) - M.area(reg2)) / face.comp : 0;
    mini(reg2, r.face, 120, svg);
    t.textContent = 'Vai ficar uma coluna de ' + fmt(face.comp) + ' de largura, saindo ' + fmt(prof) + ' da parede.';
  }
  function abrirColuna(regiaoId, i) {
    if (!pronto) return;
    var reg = regiaoDe(regiaoId), l = ladoDe(reg, i);
    if (!l || !l.eixo) return;
    if (!podeEscrever) { aviso(TXT_LEITURA, 'erro'); return; }
    cancelarArraste();
    fecharMedida();
    coluna = { andarId: andarId, regiaoId: regiaoId, i: i };
    $('coluna-comodo').textContent = nomeBonito(reg.nome);
    $('coluna-parede').textContent = nomesDosLados(reg)[i] + ' · ' + fmt(l.comp);
    $('coluna-larg').value = ''; $('coluna-prof').value = ''; $('coluna-dist').value = '0';
    var k = l.eixo === 'x' ? 0 : 1, aMenor = l.a[k] <= l.b[k];
    var menor = l.eixo === 'x' ? 'Canto da esquerda' : 'Canto de baixo', maior = l.eixo === 'x' ? 'Canto da direita' : 'Canto de cima';
    $('coluna-de-a-texto').textContent = aMenor ? menor : maior;
    $('coluna-de-b-texto').textContent = aMenor ? maior : menor;
    var primeiro = l.eixo === 'x' ? (aMenor ? 'a' : 'b') : (aMenor ? 'b' : 'a');        // esquerda antes da direita; cima antes de baixo
    $('coluna-de-a').parentNode.style.order = primeiro === 'a' ? '1' : '2';
    $('coluna-de-b').parentNode.style.order = primeiro === 'b' ? '1' : '2';
    $('coluna-de-' + primeiro).checked = true; $('coluna-de-' + (primeiro === 'a' ? 'b' : 'a')).checked = false;
    erroColuna(null);
    previaDaColuna();
    abrirDialogo($('dialogo-coluna'));
    try { $('coluna-larg').focus({ preventScroll: true }); } catch (e) { /* nada */ }
  }
  function fecharColuna() { coluna = null; fecharDialogo($('dialogo-coluna')); }
  function salvarColuna() {
    var ctx = coluna;
    if (!ctx) return;
    if (!podeEscrever) { erroColuna(TXT_LEITURA); return; }
    var op = opcoesDaColuna();
    var r = aplicar(function (c) { return M.inserirColuna(c, ctx.andarId, ctx.regiaoId, ctx.i, op); });
    if (!r || r.ok === false) { erroColuna(textoMotivo(r)); $('coluna-leitura').textContent = ''; return; }
    fecharColuna();
    selecionar(ctx.regiaoId, typeof r.face === 'number' ? r.face : null);
    atualizarTela();
    aviso('Coluna criada. Toque nas medidas dela para ajustar. Se não era isso, use Desfazer.', 'info', 4500);
  }

  /* ---------------------------------------------------------------- reiniciar (voltar à planta original) */

  function abrirReiniciar() {
    if (!pronto) return;
    if (!podeEscrever) { aviso(TXT_LEITURA, 'erro'); return; }
    cancelarArraste();
    abrirDialogo($('dialogo-reiniciar'));
  }
  function reiniciarPlanta() {
    fecharDialogo($('dialogo-reiniciar'));
    var antes = assinatura(estado);
    var r = aplicar(function (c) { return M.reiniciar(c, BASE); });             // medidas anotadas e observações ficam
    if (!r || r.ok === false) { aviso(textoMotivo(r), 'erro'); return; }
    if (assinatura(estado) === antes) { aviso('A planta já está no desenho original.', 'info', 3200); return; }
    selecionar(null);
    if (folha === 'comodo' || folha === 'parede') { if (modo === 'paredes') renderParede(); else fecharFolha(); }
    v('desfocar'); v('enquadrar');
    atualizarTela();
    aviso('Planta de volta ao desenho original. Suas medidas e observações continuam.' + (r.perdidas ? ' Só saíram ' + r.perdidas + ' de cômodo que tinha coluna.' : '') + ' Para voltar atrás, use Desfazer.', 'info', 7000);
  }

  /* ---------------------------------------------------------------- mudança vinda de outro aparelho */

  function aoMudarRemoto(d) {
    if (!pronto || !d || (d.parte !== 'geometria' && d.parte !== 'anotacoes')) return;
    var partes;
    try { partes = M.serializar(estado); } catch (e) { relatar(e); return; }
    partes[d.parte] = d.objeto || null;
    var novo;
    try { novo = M.restaurar(BASE, partes.geometria, partes.anotacoes); } catch (e) { relatar(e); return; }
    cancelarArraste();
    estado = novo;
    hist = new M.Historico(60);            // o que veio de fora não entra no desfazer daqui
    if (!M.andar(estado, andarId)) andarId = estado.andares[0].id;
    refParede = null;
    validarSelecao();
    redesenhar();
    mudouPara3d();
    atualizarTela();                        // refaz listas; campos em uso (nova observação, edição, medida) não são tocados
    if (d.motivo === 'somente-leitura') return;
    aviso(d.motivo === 'outra-aba' ? 'Atualizado com o que foi feito em outra aba.' : 'Atualizado com as mudanças feitas em outro aparelho.', 'info', 3200);
  }

  /* ---------------------------------------------------------------- ligações */

  // Depois de um toque com o dedo, o navegador ainda manda um "click" para o que estiver sob o dedo naquele
  // instante (ou para o botão mais perto). Se o toque na planta acabou de abrir uma folha ou o diálogo, esse click
  // cairia num botão de lá. Regra: click de ponteiro cujo aperto começou na planta nunca vale fora da planta.
  function ligarGuardaDeToque() {
    var planta = $('planta');
    function dentro(el) { return !!(el && el.closest && el.closest('#planta')); }
    window.addEventListener('pointerdown', function (ev) {
      dedoNaPlanta.naPlanta = dentro(ev.target);
      if (dedoNaPlanta.naPlanta) { dedoNaPlanta.tipo = ev.pointerType || 'mouse'; dedoNaPlanta.desceu = Date.now(); }
    }, true);
    function soltou(ev) { dedoNaPlanta.tipo = ev.pointerType || dedoNaPlanta.tipo; dedoNaPlanta.soltou = Date.now(); }
    planta.addEventListener('pointerup', soltou, true);
    planta.addEventListener('pointercancel', soltou, true);
    window.addEventListener('click', function (ev) {
      if (!dedoNaPlanta.naPlanta || !(ev.detail > 0) || dentro(ev.target)) return;      // detail 0 = teclado ou código
      ev.preventDefault(); ev.stopPropagation();
    }, true);
  }
  function eventoDaPlanta() { dedoNaPlanta.evento = Date.now(); }

  function ligarVista() {
    ligarGuardaDeToque();
    vista.on('toque', function (ev) {
      eventoDaPlanta();
      if (!pronto || arraste) return;
      var id = ev ? ev.regiaoId : null, i = (ev && typeof ev.i === 'number') ? ev.i : null;
      if (id == null || !regiaoDe(id)) {
        selecionar(null);
        if (modo === 'paredes') { if (folha === 'parede') renderParede(); }
        else fecharFolha();
        return;
      }
      selecionar(id, i);
      abrirFolha(modo === 'paredes' ? 'parede' : 'comodo');
      if (folha === 'comodo' && i != null) { var linha = $('lado-' + i); if (linha) { try { linha.scrollIntoView({ block: 'nearest' }); } catch (e) { /* nada */ } } }
    });
    vista.on('segurar', function (ev) {
      eventoDaPlanta();
      if (!pronto || !ev || ev.regiaoId == null) return;
      cancelarArraste();
      abrirObs(andarId, ev.regiaoId, true);
    });
    vista.on('medida', function (ev) {
      eventoDaPlanta();
      if (!pronto || !ev || ev.regiaoId == null || typeof ev.i !== 'number') return;
      selecionar(ev.regiaoId, ev.i);
      if (folha === 'comodo') renderComodo();
      abrirMedida(ev.regiaoId, ev.i);
    });
    vista.on('arrastar', aoArrastar);
  }

  function ligar(id, evento, fn) { var e = $(id); if (e) e.addEventListener(evento, fn); }

  function ligarControles() {
    ligar('aba-croqui', 'click', function () { if (entrada.ativa) { fimDaEntrada(); ficarNoCroqui(); } irPara('croqui'); });
    ligar('aba-3d', 'click', function () { if (entrada.ativa) fimDaEntrada(); irPara('3d'); });
    ligar('abas-andar', 'click', function (ev) { var b = ev.target.closest ? ev.target.closest('[data-andar]') : null; if (b) trocarAndar(b.dataset.andar); });
    ['ver', 'medidas', 'paredes'].forEach(function (m) { ligar('modo-' + m, 'click', function () { definirModo(m); }); });
    ligar('btn-desfazer', 'click', function () { trocarHistorico(-1, 'Desfeito.'); });
    ligar('btn-refazer', 'click', function () { trocarHistorico(1, 'Refeito.'); });
    ligar('btn-observacoes', 'click', function () { if (!pronto) return; if (folha === 'lista') fecharFolha(); else abrirFolha('lista'); });
    ligar('btn-enquadrar', 'click', function () { v('enquadrar'); });
    ligar('btn-reiniciar', 'click', abrirReiniciar);
    ligar('form-reiniciar', 'submit', function (ev) { ev.preventDefault(); reiniciarPlanta(); });
    ligar('btn-reiniciar-nao', 'click', function () { fecharDialogo($('dialogo-reiniciar')); });
    ligar('btn-reiniciar-fechar', 'click', function () { fecharDialogo($('dialogo-reiniciar')); });
    ligar('dialogo-reiniciar', 'click', function (ev) { if (ev.target === $('dialogo-reiniciar')) fecharDialogo($('dialogo-reiniciar')); });
    // coluna
    ligar('btn-medida-coluna', 'click', function () { var m = medida; if (m) abrirColuna(m.regiaoId, m.i); });
    ligar('btn-parede-coluna', 'click', function () { if (sel && sel.i != null) abrirColuna(sel.regiaoId, sel.i); });
    ligar('form-coluna', 'submit', function (ev) { ev.preventDefault(); salvarColuna(); });
    ligar('form-coluna', 'input', function () { erroColuna(null); previaDaColuna(); });
    ligar('form-coluna', 'change', function () { erroColuna(null); previaDaColuna(); });
    ligar('btn-coluna-cancelar', 'click', fecharColuna);
    ligar('btn-coluna-fechar', 'click', fecharColuna);
    ligar('dialogo-coluna', 'close', function () { coluna = null; });
    ligar('dialogo-coluna', 'cancel', function () { coluna = null; });
    ligar('dialogo-coluna', 'click', function (ev) { if (ev.target === $('dialogo-coluna')) fecharColuna(); });
    if (typeof vista.zoom === 'function') {
      ligar('btn-zoom-mais', 'click', function () { v('zoom', 1.3); });
      ligar('btn-zoom-menos', 'click', function () { v('zoom', 1 / 1.3); });
    } else { $('btn-zoom-mais').hidden = true; $('btn-zoom-menos').hidden = true; }
    ligar('btn-aviso-fechar', 'click', fecharAviso);
    ligar('btn-dica-fechar', 'click', fecharDica);

    // cômodo
    ligar('btn-comodo-fechar', 'click', fecharPeloUsuario);
    ligar('btn-comodo-obs', 'click', function () { if (sel) abrirObs(andarId, sel.regiaoId, true); });
    ligar('comodo-lados', 'click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.lado') : null;
      if (!b || !sel) return;
      var i = Number(b.dataset.i);
      selecionar(sel.regiaoId, i);
      renderComodo();
      abrirMedida(sel.regiaoId, i);
    });

    // paredes
    ligar('btn-parede-fechar', 'click', fecharPeloUsuario);
    Array.prototype.forEach.call(document.querySelectorAll('#folha-parede .passo'), function (b) {
      b.addEventListener('click', function () { passoParede(Number(b.dataset.delta)); });
    });
    ligar('parede-lados', 'click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.ficha') : null;
      if (!b || !sel) return;
      selecionar(sel.regiaoId, Number(b.dataset.i));
      renderParede();
    });
    ligar('btn-parede-trocar', 'click', function () { if (sel) { selecionar(sel.regiaoId, null); renderParede(); } });
    ligar('btn-parede-anotar', 'click', function () { if (sel && sel.i != null) abrirMedida(sel.regiaoId, sel.i); });
    ligar('parede-modo', 'change', function () {
      ajusteParede.agora = $('parede-modo-so-parede').checked ? 'so-parede' : 'empurrar';
      var reg = sel && regiaoDe(sel.regiaoId);
      if (!reg || !reg.interno) ajusteParede.modo = ajusteParede.agora;      // a escolha feita num cômodo interno não vira o padrão dos outros
      erroParede(null);
    });
    ligar('parede-ambos', 'change', function () { ajusteParede.ambos = $('parede-ambos').checked; });

    // observações
    ligar('btn-obs-fechar', 'click', fecharPeloUsuario);
    ligar('obs-nova-texto', 'input', guardarRascunho);
    ligar('btn-obs-adicionar', 'click', adicionarObs);
    ligar('obs-nova-texto', 'keydown', function (ev) { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); adicionarObs(); } });
    ligar('obs-lista', 'click', aoClicarNota);
    ligar('obs-lista', 'input', function (ev) { if (edicao && ev.target && ev.target.classList && ev.target.classList.contains('nota-campo')) edicao.texto = ev.target.value; });
    ligar('btn-obs-comodo', 'click', function () {
      if (!obsAlvo) return;
      selecionar(obsAlvo.regiaoId, null);
      if (modo === 'paredes') definirModo('ver');
      abrirFolha('comodo');
    });
    ligar('btn-lista-fechar', 'click', fecharPeloUsuario);
    ligar('lista-obs', 'click', aoClicarLista);

    // medida
    ligar('form-medida', 'submit', function (ev) { ev.preventDefault(); if (medida && medida.oferta) return; salvarMedida(); });
    ligar('btn-medida-trocar', 'click', function () { if (medida && medida.oferta) salvarMedida({ op: medida.oferta.op }); });
    ligar('btn-medida-manter', 'click', function () { if (medida && medida.oferta) salvarMedida({ op: opcoesDaMedida() }); });
    ligar('btn-medida-cancelar', 'click', fecharMedida);
    ligar('btn-medida-fechar', 'click', fecharMedida);
    ligar('medida-valor', 'input', function () { erroMedida(null); ofertaDaMedida(null); if (medida) medida.avisado = null; leituraDaMedida(); });
    ligar('medida-ajustar', 'change', function () { $('medida-opcoes').hidden = !$('medida-ajustar').checked; erroMedida(null); ofertaDaMedida(null); if (medida) medida.avisado = null; leituraDaMedida(); });
    ligar('btn-medida-apagar', 'click', function () {
      var ctx = medida; if (!ctx) return;
      var ch = M.chave(ctx.andarId, ctx.regiaoId, ctx.i);
      var r = aplicar(function (c) { M.definirMedida(c, ch, null); return { ok: true }; });
      if (!r || r.ok === false) { erroMedida(textoMotivo(r)); return; }
      fecharMedida();
      aviso('Medida apagada. Volta a aparecer a estimada do desenho.', 'info', 2800);
    });
    ligar('medida-modo', 'change', ajudaDoModo);
    ligar('medida-opcoes', 'change', function () { ofertaDaMedida(null); });
    ligar('dialogo-medida', 'close', function () { medida = null; });
    ligar('dialogo-medida', 'cancel', function () { medida = null; });
    ligar('dialogo-medida', 'click', function (ev) { if (ev.target === $('dialogo-medida')) fecharMedida(); });

    FOLHAS.forEach(function (n) { ligarPuxar($('folha-' + n)); });

    document.addEventListener('keydown', function (ev) {
      if (!ev.defaultPrevented && ev.key === 'Escape' && foco.ligado && !dialogoAberto()) { definirFoco(false); return; }
      if (ev.defaultPrevented || abaPrincipal !== 'croqui') return;
      var alvo = ev.target, escrevendo = alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.isContentEditable);
      if (ev.key === 'Escape') {
        if (dialogoAberto()) return;
        if (edicao || apagando) { edicao = null; apagando = null; if (folha === 'obs') renderObs(); return; }
        if (folha) fecharPeloUsuario();
        return;
      }
      if (escrevendo || dialogoAberto()) return;
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && (ev.key === 'z' || ev.key === 'Z')) { ev.preventDefault(); if (ev.shiftKey) trocarHistorico(1, 'Refeito.'); else trocarHistorico(-1, 'Desfeito.'); }
      else if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && (ev.key === 'y' || ev.key === 'Y')) { ev.preventDefault(); trocarHistorico(1, 'Refeito.'); }
    });

    var reajuste = 0;
    window.addEventListener('resize', function () { clearTimeout(reajuste); reajuste = setTimeout(ajustarMargem, 120); });
    if (window.visualViewport) {
      var vv = window.visualViewport, medir = function () { try { document.documentElement.style.setProperty('--pl-altura-visivel', Math.round(vv.height) + 'px'); } catch (e) { /* nada */ } };
      vv.addEventListener('resize', medir); medir();
    }
  }

  /* ---------------------------------------------------------------- partida */

  function falhaFatal() {
    if (app) app.classList.remove('carregando');
    var f = $('falha'); if (f) f.hidden = false;
    var t = $('estado-texto'); if (t) t.textContent = 'Não abriu';
    var e = $('estado-salvamento'); if (e) e.dataset.estado = 'erro';
  }

  function abrir(r) {
    try { estado = M.restaurar(BASE, (r && r.geometria) || null, (r && r.anotacoes) || null); }
    catch (e) { relatar(e); estado = M.novoEstado(BASE); }
    if (!M.andar(estado, andarId)) andarId = estado.andares[0].id;
    hist = new M.Historico(60);
    if (r && r.onde) situacao.onde = r.onde;
    if (situacao.estado === 'abrindo') situacao.estado = 'salvo';
    pronto = true;
    app.classList.remove('carregando');
    redesenhar();
    v('enquadrar');
    marcarAndar();
    var no3d = abaInicial() === '3d';
    entrada.recepcao = no3d;               // entrando pelo 3D, a explicação do croqui espera a primeira ida a ele
    dicaMedidas = no3d || !prefs.dica;     // primeira visita: quem explica é a dica grande; nas outras, um aviso curto
    definirModo('medidas');
    if (r && r.podeEscrever === false) virarLeitura();
    renderEstado();
    atualizarTela();
    if (r && r.estourou) {
      aviso('Não consegui abrir o que estava salvo. ' + ((r.geometria || r.anotacoes) ? 'Esta é a última versão guardada neste aparelho.' : 'Esta é a planta original.') + ' Se a conexão voltar, a tela se atualiza sozinha.', 'erro', 12000);
    }
    if (no3d && !(r && r.estourou)) entrar();
    else {                                 // com o aviso de falha na tela, fica na planta (trocar de aba apagaria o aviso)
      if (no3d) { entrada.recepcao = false; marcarAbas('croqui'); }
      if (!prefs.dica) mostrarDica();
    }
  }

  function iniciar() {
    app = $('app'); palco = $('palco');
    M = P.modelo; A = P.arm; BASE = P.BASE;
    if (!app || !M || !A || !BASE || !P.desenho || typeof P.desenho.criar !== 'function') { falhaFatal(); return; }
    var guardadas = lerJSON(CHAVE_PREFS, null);
    if (guardadas && typeof guardadas === 'object') { prefs.dica = !!guardadas.dica; prefs.andar = typeof guardadas.andar === 'string' ? guardadas.andar : null; }
    var rasc = lerJSON(CHAVE_RASC, null);
    if (rasc && typeof rasc === 'object' && !Array.isArray(rasc)) rascunhos = rasc;
    try {
      estado = M.novoEstado(BASE);
      hist = new M.Historico(60);
      andarId = (prefs.andar && M.andar(estado, prefs.andar)) ? prefs.andar : estado.andares[0].id;
      vista = P.desenho.criar($('planta'), { T: typeof BASE.T === 'number' ? BASE.T : 0.15, margem: margemAtual() });
      ligarVista();
      v('definir', estado, andarId);
      v('modo', 'ver');
      ultimaMargem = '';
      ajustarMargem();
      v('enquadrar');
      prepararAndares();
      ligarControles();
      ligarTelaCheia();
      textosDeToque();
      if (abaInicial() === '3d') marcarAbas('3d');   // a aba já nasce marcada; o passeio abre em entrar()
    } catch (e) { relatar(e); falhaFatal(); return; }
    renderEstado();
    atualizarBarra();
    A.aoEstado(function (e, det) {
      var antes = situacao.estado + '|' + situacao.motivo;
      situacao.estado = e;
      if (det) { if (det.onde) situacao.onde = det.onde; situacao.motivo = det.motivo || null; }
      if (det && det.podeEscrever === false && podeEscrever && pronto) virarLeitura();
      renderEstado();
      if (antes !== situacao.estado + '|' + situacao.motivo) explicarEstado();
    });
    A.aoMudar(aoMudarRemoto);
    var p;
    try { p = A.iniciar(); } catch (e) { relatar(e); p = null; }
    Promise.resolve(p).then(abrir, function (e) { relatar(e); abrir(null); });
  }

  // Este script fica no fim do corpo, depois de todo o #app: dá para começar já, sem esperar os scripts
  // que vêm depois (three.js e o passeio 3D), para o croqui abrir leve.
  if ($('app') && $('dialogo-medida')) iniciar();
  else document.addEventListener('DOMContentLoaded', iniciar);

  // Para testes e para o agente que lê a página: só leitura.
  P.app = {
    estado: function () { return estado; },
    telaCheia: function (ligar) { if (ligar !== undefined && app) definirFoco(!!ligar); return foco.ligado; },
    situacao: function () { return { pronto: pronto, andarId: andarId, modo: modo, folha: folha, aba: abaPrincipal, entrando: entrada.ativa, telaCheia: foco.ligado, telaCheiaAuto: foco.auto, podeEscrever: podeEscrever, salvamento: situacao.estado, onde: situacao.onde, selecionado: sel ? { regiaoId: sel.regiaoId, i: sel.i } : null }; },
    vista: function () { return vista; }
  };
})(window.Planta);
