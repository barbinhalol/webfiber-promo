/* IMITAÇÃO do js/app.js (agente D), só para testar o tests/e2e.js enquanto o app de verdade (agente C) não existe.
   Usa o index.html, o style.css, o modelo, o desenho e o armazenamento DE VERDADE; faz o mínimo que o e2e exercita. */
window.Planta = window.Planta || {};
(function () {
  'use strict';
  var M = Planta.modelo, $ = function (id) { return document.getElementById(id); };
  var estado, vista, andarId = 'a1', modo = 'ver', hist = M.Historico(60), sel = null, obsDe = null, med = null, arrasto = null, aba3d = false;
  function ver(el, sim) { el.hidden = !sim; }
  function nomeAndar() { return M.andar(estado, andarId).nome; }
  function reg(id) { return M.regiao(M.andar(estado, andarId), id); }
  function gravar() { var s = M.serializar(estado); Planta.arm.salvar('geometria', s.geometria); Planta.arm.salvar('anotacoes', s.anotacoes); }
  function pintar() {
    vista.definir(estado, andarId);
    $('btn-desfazer').disabled = !hist.podeDesfazer(); $('btn-refazer').disabled = !hist.podeRefazer();
    var n = M.obsListar(estado).length; $('obs-total').textContent = n; ver($('obs-total'), n > 0);
    if (aba3d && Planta.tresd) { Planta.tresd.atualizar(estado); }
  }
  function mudar(fn) {                       // aplica uma mudança de geometria com histórico
    var antes = M.clonar(estado), r = fn();
    if (r && r.ok === false) { return r; }
    hist.guardar(antes); gravar(); pintar();
    return r || { ok: true };
  }
  function fecharFolhas() { ['folha-comodo', 'folha-obs', 'folha-lista'].forEach(function (f) { ver($(f), false); }); }

  /* ---------- folha do cômodo ---------- */
  function abrirComodo(id) {
    var r = reg(id); if (!r) { return; }
    fecharFolhas(); vista.selecionar(id);
    $('comodo-andar').textContent = nomeAndar(); $('comodo-nome').textContent = r.nome;
    $('comodo-area').textContent = M.formatarArea ? M.formatarArea(M.area(r)) : (M.area(r).toFixed(1).replace('.', ',') + ' m²');
    $('comodo-obs-texto').textContent = 'Observações (' + M.obsContar(estado, andarId, id) + ')';
    var ul = $('comodo-lados'); ul.textContent = '';
    M.lados(r).forEach(function (L) {
      var li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.textContent = 'Lado ' + (L.i + 1) + ': ' + M.formatar(L.comp);
      b.addEventListener('click', function () { abrirMedida(id, L.i); });
      li.appendChild(b); ul.appendChild(li);
    });
    obsDe = id; ver($('folha-comodo'), true);
  }
  /* ---------- observações ---------- */
  function listarObs() {
    var ul = $('obs-lista'), notas = M.obsListar(estado, andarId, obsDe); ul.textContent = '';
    notas.forEach(function (o) { var li = document.createElement('li'); li.textContent = o.nota.texto; ul.appendChild(li); });
    ver($('obs-vazio'), !notas.length);
  }
  function abrirObs(id) {
    var r = reg(id); if (!r) { return; }
    fecharFolhas(); obsDe = id; vista.selecionar(id);
    $('obs-andar').textContent = 'Observações · ' + nomeAndar(); $('obs-titulo').textContent = r.nome;
    $('obs-nova-texto').value = ''; $('btn-obs-adicionar').disabled = true;
    listarObs(); ver($('folha-obs'), true);
  }
  /* ---------- medida ---------- */
  function abrirMedida(id, i) {
    var r = reg(id), L = M.lados(r)[i]; med = { id: id, i: i };
    $('medida-comodo').textContent = r.nome; $('medida-titulo').textContent = 'Lado ' + (i + 1);
    $('medida-atual').textContent = 'Estimado: ' + M.formatar(L.comp); $('medida-valor').value = '';
    ver($('medida-erro'), false); ver($('medida-inclinado'), !L.eixo);
    $('medida-modo-empurrar').checked = true; $('medida-ambos').checked = true;
    $('dialogo-medida').showModal();
  }
  function salvarMedida(ev) {
    ev.preventDefault();
    var v = M.ler($('medida-valor').value), err = $('medida-erro');
    if (v === null) { err.textContent = 'Digite a medida, por exemplo 3,42.'; ver(err, true); return; }
    var modoM = $('medida-modo-so-parede').checked ? 'so-parede' : 'empurrar';
    var r = mudar(function () { return M.esticar(estado, andarId, med.id, med.i, v, { modo: modoM, ponta: 'auto', ambos: $('medida-ambos').checked }); });
    if (r.ok === false) { err.textContent = (M.motivoTexto ? M.motivoTexto(r.motivo) : r.motivo) || 'Não deu para aplicar.'; ver(err, true); return; }
    $('dialogo-medida').close();
  }
  /* ---------- paredes ---------- */
  function escolherLado(id, i) {
    var r = reg(id), L = M.lados(r)[i]; sel = { id: id, i: i };
    vista.selecionarLado(id, i);
    $('parede-comodo').textContent = r.nome; $('parede-comp').textContent = M.formatar(L.comp);
    ver($('parede-vazio'), false); ver($('parede-erro'), false);
    ver($('parede-inclinada'), !L.eixo); ver($('parede-controles'), !!L.eixo);
  }
  function moverSel(delta) {
    if (!sel) { return; }
    var modoP = $('parede-modo-so-parede').checked ? 'so-parede' : 'empurrar', err = $('parede-erro');
    var r = mudar(function () { return M.moverParede(estado, andarId, sel.id, sel.i, delta, { modo: modoP, ambos: $('parede-ambos').checked }); });
    if (r.ok === false) { err.textContent = (M.motivoTexto ? M.motivoTexto(r.motivo) : r.motivo) || 'Não deu.'; ver(err, true); return; }
    ver(err, false); escolherLado(sel.id, sel.i);
  }
  function trocarModo(m) {
    modo = m; $('app').setAttribute('data-modo', m); fecharFolhas(); sel = null;
    ['ver', 'medidas', 'paredes'].forEach(function (x) { $('modo-' + x).classList.toggle('ativa', x === m); $('modo-' + x).setAttribute('aria-pressed', String(x === m)); });
    vista.modo(m); vista.selecionar(null); vista.selecionarLado(null);
    ver($('folha-parede'), m === 'paredes');
    if (m === 'paredes') { ver($('parede-vazio'), true); ver($('parede-controles'), false); ver($('parede-inclinada'), false); }
  }
  function trocarAndar(id) {
    andarId = id; fecharFolhas(); sel = null;
    ['a1', 'a2'].forEach(function (x) { $('aba-' + x).classList.toggle('ativa', x === id); $('aba-' + x).setAttribute('aria-selected', String(x === id)); });
    vista.selecionar(null); vista.selecionarLado(null); pintar(); vista.enquadrar();
    if (modo === 'paredes') { trocarModo('paredes'); }
  }
  function trocarAba(tresD) {
    aba3d = tresD;
    ver($('painel-croqui'), !tresD); ver($('vista3d'), tresD);
    $('aba-croqui').classList.toggle('ativa', !tresD); $('aba-3d').classList.toggle('ativa', tresD);
    if (!Planta.tresd) { if (tresD) { $('vista3d').textContent = 'O Croqui 3D não carregou.'; } return; }
    if (!trocarAba.ouvindo) { trocarAba.ouvindo = true; Planta.tresd.aoEvento(function (e) { $('vista3d').setAttribute('data-3d', e.tipo); }); }   // tresd.js carrega DEPOIS do app.js
    if (tresD) { Planta.tresd.abrir($('vista3d'), estado, { andarId: andarId }); } else { Planta.tresd.fechar(); }
  }

  Planta.arm.iniciar().then(function (r) {
    estado = M.restaurar(Planta.BASE, r.geometria, r.anotacoes);
    vista = Planta.desenho.criar($('planta'), { T: Planta.BASE.T });
    vista.definir(estado, andarId); vista.modo('ver'); vista.enquadrar();
    $('app').classList.remove('carregando'); ver($('carregando'), false);
    $('estado-texto').textContent = 'Salvo só neste aparelho';
    var viuDica = false; try { viuDica = !!localStorage.getItem('planta-imitacao-dica'); } catch (e) { /* sem storage */ }
    ver($('dica'), !viuDica);
    $('btn-dica-fechar').addEventListener('click', function () { ver($('dica'), false); try { localStorage.setItem('planta-imitacao-dica', '1'); } catch (e) { /* ok */ } });
    pintar();

    vista.on('toque', function (e) {
      if (modo === 'paredes') { if (e.regiaoId && e.i !== null && e.i !== undefined) { escolherLado(e.regiaoId, e.i); } return; }
      if (e.regiaoId) { abrirComodo(e.regiaoId); } else { fecharFolhas(); vista.selecionar(null); }
    });
    vista.on('segurar', function (e) { if (e.regiaoId) { abrirObs(e.regiaoId); } });
    vista.on('medida', function (e) { abrirMedida(e.regiaoId, e.i); });
    vista.on('arrastar', function (e) {
      if (!arrasto) { arrasto = { antes: M.clonar(estado) }; }
      var prov = M.clonar(arrasto.antes), modoP = $('parede-modo-so-parede').checked ? 'so-parede' : 'empurrar';
      var r = e.delta ? M.moverParede(prov, andarId, e.regiaoId, e.i, e.delta, { modo: modoP, ambos: $('parede-ambos').checked }) : { ok: true };
      if (!e.fim) { vista.previa(r.ok === false ? null : M.andar(prov, andarId)); return; }
      vista.previa(null);
      var antes = arrasto.antes; arrasto = null;
      if (r.ok === false || !e.delta) { pintar(); return; }
      estado = prov; hist.guardar(antes); gravar(); pintar(); escolherLado(e.regiaoId, e.i);
    });

    $('aba-a1').addEventListener('click', function () { trocarAndar('a1'); });
    $('aba-a2').addEventListener('click', function () { trocarAndar('a2'); });
    ['ver', 'medidas', 'paredes'].forEach(function (m) { $('modo-' + m).addEventListener('click', function () { trocarModo(m); }); });
    $('btn-zoom-mais').addEventListener('click', function () { vista.zoom(1.3); });
    $('btn-zoom-menos').addEventListener('click', function () { vista.zoom(1 / 1.3); });
    $('btn-enquadrar').addEventListener('click', function () { vista.enquadrar(); });
    $('btn-desfazer').addEventListener('click', function () { var e = hist.desfazer(estado); if (e) { estado = e; gravar(); pintar(); if (sel) { escolherLado(sel.id, sel.i); } } });
    $('btn-refazer').addEventListener('click', function () { var e = hist.refazer(estado); if (e) { estado = e; gravar(); pintar(); if (sel) { escolherLado(sel.id, sel.i); } } });
    $('btn-comodo-fechar').addEventListener('click', function () { ver($('folha-comodo'), false); vista.selecionar(null); });
    $('btn-comodo-obs').addEventListener('click', function () { abrirObs(obsDe); });
    $('btn-obs-fechar').addEventListener('click', function () { ver($('folha-obs'), false); vista.selecionar(null); });
    $('btn-obs-comodo').addEventListener('click', function () { abrirComodo(obsDe); });
    $('obs-nova-texto').addEventListener('input', function () { $('btn-obs-adicionar').disabled = !this.value.trim(); });
    $('btn-obs-adicionar').addEventListener('click', function () {
      var t = $('obs-nova-texto').value.trim(); if (!t) { return; }
      M.obsAdicionar(estado, andarId, obsDe, t); $('obs-nova-texto').value = ''; this.disabled = true; gravar(); pintar(); listarObs();
    });
    $('btn-observacoes').addEventListener('click', function () {
      fecharFolhas();
      var caixa = $('lista-obs'), todas = M.obsListar(estado); caixa.textContent = '';
      todas.forEach(function (o) { var p = document.createElement('p'); p.textContent = o.nomeRegiao + ' — ' + o.nota.texto; caixa.appendChild(p); });
      ver($('lista-vazia'), !todas.length); ver($('folha-lista'), true);
    });
    $('btn-lista-fechar').addEventListener('click', function () { ver($('folha-lista'), false); });
    $('btn-parede-fechar').addEventListener('click', function () { trocarModo('ver'); });
    ['menos5', 'menos1', 'mais1', 'mais5'].forEach(function (b) { $('btn-parede-' + b).addEventListener('click', function () { moverSel(+this.getAttribute('data-delta')); }); });
    $('form-medida').addEventListener('submit', salvarMedida);
    $('btn-medida-cancelar').addEventListener('click', function () { $('dialogo-medida').close(); });
    $('btn-medida-fechar').addEventListener('click', function () { $('dialogo-medida').close(); });
    $('aba-3d').addEventListener('click', function () { trocarAba(true); });
    $('aba-croqui').addEventListener('click', function () { trocarAba(false); });
  });
})();
