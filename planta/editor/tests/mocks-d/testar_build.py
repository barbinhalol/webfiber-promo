#!/usr/bin/env python3
"""Testes do build.py com páginas de mentira (agente D).   Uso: python3 tests/mocks-d/testar_build.py
Cria as imitações em tests/mocks-d/tmp-build/ (apagada no fim), roda o build.py de verdade e confere a saída."""
import os
import re
import shutil
import subprocess
import sys
import json

AQUI = os.path.dirname(os.path.abspath(__file__))
EDITOR = os.path.dirname(os.path.dirname(AQUI))
BUILD = os.path.join(EDITOR, 'build.py')
TMP = os.path.join(AQUI, 'tmp-build')
CDN = '<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js"></script>'
FONTE = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap'

INDEX = '''<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="claude:viewport-fit-sides" content="cover">
<title>Planta do apartamento</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="%(fonte)s" rel="stylesheet">
<link rel="stylesheet" href="style.css">
</head>
<body>
<div id="app">
  <header id="barra-topo"><h1>Planta do apartamento</h1></header>
  <!-- comentário com uma tag que NÃO pode ser lida: <script src="js/fantasma.js"></script> -->
  <main><svg id="planta"></svg></main>
  <textarea id="obs-texto">  texto com   espaços  


e linhas em branco</textarea>
</div>
<script src="js/dados.js"></script>
<script src="js/modelo.js"></script>
<script src="js/desenho.js"></script>
<script src="js/armazenamento.js"></script>
<script src="js/app.js"></script>
%(cdn)s
<script src="js/tresd.js"></script>
</body>
</html>
''' % {'fonte': FONTE, 'cdn': CDN}

CSS = '''/* tema */
:root { --pl-fundo: #fbfaf7; }
html, body { height: 100%; margin: 0; }
body { background: rgb(1, 2, 3); font-family: "Inter", sans-serif; }
#app > main::after { content: "</ nao fecha nada"; }
'''

def js(nome, extra=''):
    return ('window.Planta = window.Planta || {};\n(window.__ordem = window.__ordem || []).push("%s");\n%s' % (nome, extra))

APP_EXTRA = '''// strings que parecem tags mas estão dentro do script
var modelo = "<html><head></head><body><!doctype html></body></html>";
var fecha = "<\\/script>";
var crase = `linha com espaços no fim   


três linhas em branco acima`;
window.__extra = { n: modelo.length, fecha: fecha, crase: crase };
'''

ARQS = {
    'index.html': INDEX, 'style.css': CSS,
    'js/dados.js': js('dados'), 'js/modelo.js': js('modelo'), 'js/desenho.js': js('desenho'),
    'js/armazenamento.js': js('armazenamento'), 'js/app.js': js('app', APP_EXTRA),
    'js/tresd.js': js('tresd', 'if (!window.THREE) throw new Error("THREE não carregou antes do tresd.js");\n'),
}

falhas = []
feitos = 0


def confere(cond, texto):
    global feitos
    feitos += 1
    if not cond:
        falhas.append(texto)
        print('  FALHOU  ' + texto)
    else:
        print('  ok      ' + texto)


def monta(nome, mudancas=None, apagar=(), args=()):
    pasta = os.path.join(TMP, nome)
    shutil.rmtree(pasta, ignore_errors=True)
    arqs = dict(ARQS)
    arqs.update(mudancas or {})
    for rel, texto in arqs.items():
        if rel in apagar:
            continue
        cam = os.path.join(pasta, rel)
        os.makedirs(os.path.dirname(cam), exist_ok=True)
        modo = 'wb' if isinstance(texto, bytes) else 'w'
        with open(cam, modo, **({} if modo == 'wb' else {'encoding': 'utf-8', 'newline': ''})) as f:
            f.write(texto)
    r = subprocess.run([sys.executable, BUILD, '--raiz', pasta] + list(args), capture_output=True, text=True)
    saida = os.path.join(pasta, 'planta-editor.html')
    texto = open(saida, encoding='utf-8').read() if os.path.exists(saida) else None
    return r, texto, pasta


def tags_fora_de_script(html):
    limpo = re.sub(r'<script\b[^>]*>.*?</script>', '', html, flags=re.S | re.I)
    limpo = re.sub(r'<style\b[^>]*>.*?</style>', '', limpo, flags=re.S | re.I)
    limpo = re.sub(r'<!--.*?-->', '', limpo, flags=re.S)
    limpo = re.sub(r'<textarea\b[^>]*>.*?</textarea>', '', limpo, flags=re.S | re.I)
    return limpo


print('1. página normal (5 scripts + three da CDN + tresd.js)')
r, out, pasta = monta('normal', args=['--previa', os.path.join(TMP, 'normal-previa.html')])
confere(r.returncode == 0 and out is not None, 'monta sem erro (código 0)')
esperado = ('<title>Planta do apartamento</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n'
            '<link rel="stylesheet" href="%s">\n<style>\n' % FONTE.replace('&', '&amp;'))
confere(out.startswith(esperado), 'começa por <title>, <meta claude:viewport-fit-sides>, <link> do Google Fonts e <style>')
fora = tags_fora_de_script(out)
confere(not re.search(r'<!doctype|</?(html|head|body)\b', fora, re.I), 'sem doctype/html/head/body fora dos scripts')
confere(out.count('claude:viewport-fit-sides') == 1 and 'charset' not in fora and 'name="viewport"' not in fora, 'um só meta claude:, sem charset nem viewport')
confere('preconnect' not in out and 'href="style.css"' not in out, 'sem preconnect e sem <link> para o style.css')
confere(CSS.strip('\n') in out, 'style.css embutido byte a byte')
for rel, texto in ARQS.items():
    if rel.startswith('js/'):
        confere(('/* ===== %s ===== */\n%s\n</script>' % (rel, texto.rstrip('\n'))) in out, '%s embutido byte a byte' % rel)
pos = [out.index('/* ===== js/%s.js ===== */' % n) for n in ('dados', 'modelo', 'desenho', 'armazenamento', 'app')]
pos += [out.index(CDN), out.index('/* ===== js/tresd.js ===== */')]
confere(pos == sorted(pos), 'ordem: dados, modelo, desenho, armazenamento, app, three (CDN), tresd')
confere(out.count(CDN) == 1 and not re.search(r'<script[^>]+src=(?!["\']?https://)', re.sub(r'<!--.*?-->', '', out, flags=re.S)), 'tag da CDN preservada; nenhum <script src> local')
confere('<script src="js/fantasma.js"></script> -->' in out and 'fantasma' not in r.stderr, 'tag dentro de comentário HTML não é processada')
confere('<textarea id="obs-texto">  texto com   espaços  \n\n\ne linhas em branco</textarea>' in out, 'corpo copiado sem mexer nos espaços')
confere(out.index('<div id="app">') > out.index('</style>') and out.index('<div id="app">') < pos[0], 'corpo depois do <style> e antes dos scripts')
confere(r.stderr.strip() == '', 'sem avisos: ' + repr(r.stderr.strip()[:200]))
p = subprocess.run(['node', os.path.join(AQUI, 'rodar_previa.js'), os.path.join(TMP, 'normal-previa.html')], capture_output=True, text=True)
try:
    info = json.loads(p.stdout.strip().splitlines()[-1])
except Exception:
    info = {'erros': ['não rodou: ' + p.stdout + p.stderr]}
confere(info.get('ordem') == ['dados', 'modelo', 'desenho', 'armazenamento', 'app', 'three', 'tresd'], 'no navegador os scripts rodam nessa ordem: %s' % info.get('ordem'))
confere(info.get('erros') == [] and info.get('app') is True and info.get('titulo') == 'Planta do apartamento', 'no navegador: sem erros, #app presente, título certo %s' % info.get('erros'))
confere(info.get('corFundo') == 'rgb(1, 2, 3)' and info.get('modo') == 'CSS1Compat', 'no navegador: CSS aplicado; a prévia abre em modo padrão')
ex = info.get('extra') or {}
confere(ex.get('fecha') == '</script>' and ex.get('crase') == 'linha com espaços no fim   \n\n\ntrês linhas em branco acima', 'strings do JS chegam intactas (inclusive "<\\/script>" e espaços)')

print('2. JS com </script')
r, out, _ = monta('fecha-script', {'js/desenho.js': js('desenho', 'var x = 1;\nvar t = "<div></script>";\n')})
confere(r.returncode == 1 and out is None, 'aborta com código 1 e não escreve a saída')
confere('js/desenho.js' in r.stderr and '</script' in r.stderr and 'linha 4' in r.stderr, 'a mensagem diz o arquivo e a linha: ' + r.stderr.strip()[:110])
r, out, _ = monta('fecha-script-maiusculas', {'js/tresd.js': js('tresd', '// </SCRIPT >\n')})
confere(r.returncode == 1 and out is None, 'também com </SCRIPT em maiúsculas e dentro de comentário')

print('3. arquivo citado que ainda não existe')
r, out, _ = monta('faltando', apagar=('js/tresd.js',))
confere(r.returncode == 1 and out is None and 'js/tresd.js' in r.stderr, 'padrão: aborta dizendo qual arquivo falta')
r, out, _ = monta('faltando-avisar', apagar=('js/tresd.js',), args=['--faltando', 'avisar'])
confere(r.returncode == 0 and out is not None and 'js/tresd.js' in r.stderr, '--faltando avisar: monta e avisa')
confere(out is not None and '/* ===== js/app.js ===== */' in out and '/* ===== js/tresd.js ===== */' not in out and CDN in out, '   os outros scripts entram, o que falta não')
r, out, _ = monta('faltando-contrato', {'index.html': INDEX.replace('<script src="js/modelo.js"></script>\n', '')})
confere(r.returncode == 0 and 'js/modelo.js' in r.stderr, 'script do contrato fora do index.html: monta, mas avisa')

print('4. CSS')
r, out, _ = monta('css-externo', {'index.html': INDEX.replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">\n<link rel="stylesheet" href="https://exemplo.com/tema.css">')})
confere(r.returncode == 1 and out is None and 'exemplo.com' in r.stderr, 'folha de estilo externa que não é do Google Fonts: aborta')
r, out, _ = monta('css-import', {'index.html': INDEX.replace('<link href="%s" rel="stylesheet">\n' % FONTE, ''),
                                 'style.css': "@import url('%s');\n" % FONTE + CSS})
confere(r.returncode == 0 and out.startswith(esperado) and '@import' not in out, '@import do Google Fonts no CSS vira <link> no lugar certo')
r, out, _ = monta('css-fecha-style', {'style.css': CSS + 'a::before { content: "</style>"; }\n'})
confere(r.returncode == 1 and out is None and '</style' in r.stderr, 'CSS com </style: aborta')
r, out, _ = monta('css-100vh', {'style.css': CSS + '#app { height: 100vh; background: url(img/fundo.png); }\n'})
confere(r.returncode == 0 and '100vh' in r.stderr and 'img/fundo.png' in r.stderr, '100vh e url() local: monta, mas avisa')

print('5. index.html fora do padrão')
torto = ('﻿<!doctype html>\n<HTML data-theme="dark"><HEAD><TITLE>Outro   nome</TITLE>\n'
         '<script>window.__ordem = ["cabeca"];</script>\n<script defer src="js/dados.js?v=3"></script>\n'
         '<STYLE>#app { color: red }</STYLE></HEAD>\n<BODY class="escuro">\n<DIV ID=app></DIV>\n'
         "<SCRIPT SRC='js/modelo.js#x'></SCRIPT>\n<script>window.__ordem.push('emlinha');</script>\n"
         '<script async src="https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js" crossorigin></script>\n'
         '<script src="./js/tresd.js"></script>\n</BODY></HTML>\n')
r, out, pasta = monta('torto', {'index.html': torto}, args=['--previa', os.path.join(TMP, 'torto-previa.html')])
confere(r.returncode == 0 and out is not None, 'monta (BOM, maiúsculas, aspas simples, ?v=3, #x, ./)')
confere(out.startswith('<title>Outro nome</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n<style>\n#app { color: red }\n</style>\n<script>window.__ordem = ["cabeca"];</script>\n'),
        'título do index.html, <style> em linha e script do <head> (sem defer) antes do corpo')
confere(all(t in r.stderr for t in ('Outro nome', 'class', 'data-theme', 'js/desenho.js')), 'avisa: título diferente, atributos de <body>/<html> perdidos, scripts do contrato de fora')
confere(out.rstrip().endswith('/* ===== js/dados.js ===== */\n' + ARQS['js/dados.js'].rstrip('\n') + '\n</script>'), 'script com defer no <head> vai para o fim')
confere('<script src="https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js" crossorigin></script>' in out and 'async' not in tags_fora_de_script(out).replace('async src', 'X') and ' async' not in out.split('three.min.js')[0][-80:],
        'async tirado da tag da CDN (para manter a ordem)')
p = subprocess.run(['node', os.path.join(AQUI, 'rodar_previa.js'), os.path.join(TMP, 'torto-previa.html')], capture_output=True, text=True)
try:
    info = json.loads(p.stdout.strip().splitlines()[-1])
except Exception:
    info = {'erros': ['não rodou: ' + p.stdout + p.stderr]}
confere(info.get('ordem') == ['cabeca', 'modelo', 'emlinha', 'three', 'tresd', 'dados'] and info.get('erros') == [], 'no navegador roda na ordem esperada: %s %s' % (info.get('ordem'), info.get('erros')))
r, out, _ = monta('sem-titulo', {'index.html': INDEX.replace('<title>Planta do apartamento</title>\n', '')})
confere(r.returncode == 0 and out.startswith('<title>Planta do apartamento</title>\n') and 'sem <title>' in r.stderr, 'sem <title>: usa o do contrato e avisa')
r, out, _ = monta('fuga', {'index.html': INDEX.replace('js/app.js', '../../../../build.py')})
confere(r.returncode == 1 and out is None and 'fora da pasta' in r.stderr, 'caminho que sai da pasta do editor: aborta')
r, out, _ = monta('alert', {'js/app.js': js('app', 'function f() { if (confirm("apagar?")) alert("ok"); obj.prompt("x"); }\n')})
confere(r.returncode == 0 and 'confirm()' in r.stderr and 'alert()' in r.stderr and 'prompt()' not in r.stderr, 'alert/confirm: monta, mas avisa (obj.prompt não conta)')
r, out, _ = monta('rede', {'js/app.js': js('app', 'fetch("https://api.exemplo.org/planta", { method: "POST" });\nvar ns = "http://www.w3.org/2000/svg";\n')})
confere(r.returncode == 0 and 'api.exemplo.org' in r.stderr and 'w3.org' not in r.stderr, 'endereço externo no código: avisa (o namespace do SVG não conta)')

shutil.rmtree(TMP, ignore_errors=True)
print('\n%d conferências, %d falhas' % (feitos, len(falhas)))
sys.exit(1 if falhas else 0)
