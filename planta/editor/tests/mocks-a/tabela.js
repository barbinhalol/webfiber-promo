/* Conferência (agente A): para cada lado reto dos dados reais, o que muda numa operação.
   Uso: node tests/mocks-a/tabela.js so-parede   (moverParede +5 cm, só esta parede)
        node tests/mocks-a/tabela.js empurrar    (esticar +10 cm, a planta toda acompanha) */
const fs=require('fs'),vm=require('vm');
const dir=require('path').resolve(__dirname,'..','..');
const M=require(dir+'/js/modelo.js');
const cx={console}; cx.window=cx; vm.createContext(cx); vm.runInContext(fs.readFileSync(dir+'/js/dados.js','utf8'),cx);
const REAL=JSON.parse(JSON.stringify(cx.Planta.BASE));
const e0=M.novoEstado(REAL); const J=JSON.stringify;
function mudou(e){ const out=[]; e.andares.forEach((a,ai)=>{ M.regioes(a).forEach(r=>{ const r0=M.regiao(e0.andares[ai],r.id); const L0=M.lados(r0), L1=M.lados(r); const ds=L1.map((l,i)=>Math.round((l.comp-L0[i].comp)*1000)/1000); if (J(r.pts)!==J(r0.pts)) out.push(r.id+(ds.some(d=>d)?'['+ds.map((d,i)=>d?i+':'+(d>0?'+':'')+d:'').filter(Boolean).join(' ')+']':'(só anda)')); });
  for (const g of ['aberturas','moveis','escadas']) a[g].forEach((it,k)=>{ if (J(it)!==J(e0.andares[ai][g][k])) out.push(it.id); }); }); return out.join(', '); }
const modo=process.argv[2]||'so-parede';
for (const a of e0.andares) for (const reg of M.regioes(a)) for (const l of M.lados(reg)) { if(!l.eixo) continue;
  const e=M.clonar(e0); const r= modo==='so-parede' ? M.moverParede(e,a.id,reg.id,l.i,0.05,{modo:'so-parede'}) : M.esticar(e,a.id,reg.id,l.i,l.comp+0.1,{});
  console.log((a.id+':'+reg.id+':'+l.i).padEnd(22), (l.eixo==='x'?'y='+l.fixo:'x='+l.fixo).padEnd(9), r.ok? mudou(e) : 'RECUSA '+r.motivo+'/'+r.detalhe);
}
