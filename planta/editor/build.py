#!/usr/bin/env python3
"""Junta o editor da planta num arquivo só, no formato de Artifact.

    python3 build.py                      # lê index.html e escreve planta-editor.html
    python3 build.py --raiz tests/mocks-d/site --saida /caminho/saida.html
    python3 build.py --faltando avisar    # script local citado no index.html mas ainda não escrito: avisa e segue
    python3 build.py --previa ARQ.html    # grava também uma página completa (com doctype) para abrir no navegador

Entrada: o index.html de desenvolvimento (página normal), o(s) CSS local(is) e TODO <script src="..."> local, na ordem do
index.html. Saída: um fragmento SEM doctype/html/head/body:

    <title>Planta do apartamento</title>
    <meta name="claude:viewport-fit-sides" content="cover">
    <link rel="stylesheet" href="https://fonts.googleapis.com/...">      (só se o index.html ou o CSS pedirem)
    <style> ...style.css... </style>
    ...o que estava dentro de <body>...                                  (o <div id="app">)
    <script> ...js/dados.js... </script>  ...                            (cada script local embutido, na mesma posição)
    <script src="https://cdn.jsdelivr.net/npm/three@0.147.0/..."></script>   (scripts de CDN continuam como tag externa)

Aborta (código 1, sem escrever nada) se algum JS local contiver "</script", se um CSS contiver "</style", se um arquivo
local citado não existir (a menos de --faltando avisar) ou se houver folha de estilo externa que não seja do Google Fonts.
Só usa a biblioteca padrão do Python.
"""
import argparse
import os
import re
import sys
from html.parser import HTMLParser
from urllib.parse import urlsplit

TITULO_CONTRATO = 'Planta do apartamento'
META_LATERAIS = '<meta name="claude:viewport-fit-sides" content="cover">'
ESPERADOS = ['js/dados.js', 'js/modelo.js', 'js/desenho.js', 'js/armazenamento.js', 'js/app.js']   # ordem do contrato
CDN_SCRIPTS = {'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com', 'cdn.tailwindcss.com', 'code.jquery.com'}
HOSTS_FONTES = {'fonts.googleapis.com'}
HOSTS_FONTES_APOIO = {'fonts.googleapis.com', 'fonts.gstatic.com'}
HOSTS_INOFENSIVOS = {'www.w3.org'} | CDN_SCRIPTS | HOSTS_FONTES_APOIO        # namespaces do SVG, CDNs e fontes
LIMITE_BYTES = 16 * 1024 * 1024


class Abortar(Exception):
    pass


class Leitor(HTMLParser):
    """Marca onde começa e termina cada tag, comentário e declaração do HTML (o texto entre elas é copiado tal e qual)."""

    def __init__(self, fonte):
        super().__init__(convert_charrefs=False)
        self.fonte = fonte
        self.inicios = [0]
        for m in re.finditer('\n', fonte):
            self.inicios.append(m.end())
        self.itens = []          # dicts: tipo ('abre'|'fecha'|'comentario'|'decl'), tag, attrs, ini, fim
        self.feed(fonte)
        self.close()

    def _pos(self):
        linha, col = self.getpos()
        return self.inicios[linha - 1] + col

    def _fim(self, ini, marca):
        k = self.fonte.find(marca, ini)
        return len(self.fonte) if k < 0 else k + len(marca)

    def handle_starttag(self, tag, attrs):
        ini = self._pos()
        self.itens.append({'tipo': 'abre', 'tag': tag, 'attrs': {k: (v if v is not None else '') for k, v in attrs},
                           'ini': ini, 'fim': ini + len(self.get_starttag_text())})

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.itens[-1]['fechada'] = True

    def handle_endtag(self, tag):
        ini = self._pos()
        self.itens.append({'tipo': 'fecha', 'tag': tag, 'attrs': {}, 'ini': ini, 'fim': self._fim(ini, '>')})

    def handle_comment(self, data):
        ini = self._pos()
        self.itens.append({'tipo': 'comentario', 'tag': '', 'attrs': {}, 'ini': ini, 'fim': self._fim(ini, '-->')})

    def handle_decl(self, decl):
        ini = self._pos()
        self.itens.append({'tipo': 'decl', 'tag': decl.split()[0].lower() if decl.split() else '', 'attrs': {},
                           'ini': ini, 'fim': self._fim(ini, '>')})


def ler(caminho):
    with open(caminho, encoding='utf-8-sig') as f:
        return f.read()


def eh_externo(url):
    return bool(re.match(r'^(?:[a-zA-Z][a-zA-Z0-9+.-]*:)?//', url))


def host_de(url):
    return (urlsplit(url if not url.startswith('//') else 'https:' + url).hostname or '').lower()


class Montador:
    def __init__(self, raiz, entrada, faltando, titulo):
        self.raiz = os.path.realpath(raiz)
        self.entrada = os.path.join(self.raiz, entrada)
        self.pasta = os.path.dirname(os.path.realpath(self.entrada))
        self.faltando = faltando
        self.titulo_forcado = titulo
        self.avisos = []
        self.notas = []
        self.embutidos = []      # caminhos relativos dos JS locais embutidos
        self.externos = []       # URLs de scripts de CDN mantidos
        self.css_embutidos = []
        self.pulados = []

    # ---------- utilidades ----------
    def aviso(self, texto):
        self.avisos.append(texto)

    def local(self, ref, quem):
        """Caminho no disco de um arquivo citado no index.html (sem ?consulta nem #âncora); None se não existir."""
        limpo = re.split(r'[?#]', ref, maxsplit=1)[0].strip()
        if not limpo:
            raise Abortar('%s com endereço vazio' % quem)
        if limpo.startswith('/'):
            caminho = os.path.realpath(os.path.join(self.raiz, limpo.lstrip('/')))
        else:
            caminho = os.path.realpath(os.path.join(self.pasta, limpo))
        if os.path.commonpath([caminho, self.raiz]) != self.raiz:
            raise Abortar('%s aponta para fora da pasta do editor: %s' % (quem, ref))
        rel = os.path.relpath(caminho, self.raiz).replace(os.sep, '/')
        if not os.path.isfile(caminho):
            if self.faltando == 'avisar':
                self.aviso('arquivo citado no index.html ainda não existe e ficou DE FORA: %s' % rel)
                self.pulados.append(rel)
                return None, rel
            raise Abortar('arquivo citado no index.html não existe: %s (use --faltando avisar para montar sem ele)' % rel)
        return caminho, rel

    # ---------- JS ----------
    def js_local(self, attrs, ref):
        caminho, rel = self.local(ref, '<script src>')
        if caminho is None:
            return '<!-- %s: ainda não existe -->' % rel
        codigo = ler(caminho)
        m = re.search(r'</script', codigo, re.I)
        if m:
            linha = codigo.count('\n', 0, m.start()) + 1
            raise Abortar('%s contém "</script" (linha %d): dentro de um <script> embutido isso fecha a tag antes da hora. '
                          'Troque por "<\\/script" ou quebre a string em duas.' % (rel, linha))
        if '<!--' in codigo:
            self.aviso('%s contém "<!--": dentro de <script> embutido pode confundir o navegador; prefira "<\\!--"' % rel)
        for nome in sorted(set(re.findall(r'(?<![\w.$])(alert|confirm|prompt)\s*\(', codigo))):
            self.aviso('%s parece chamar %s(): não funciona dentro do Artifact' % (rel, nome))
        tipo = attrs.get('type', '').strip().lower()
        atrib = ''
        if tipo and tipo not in ('text/javascript', 'application/javascript'):
            atrib = ' type="%s"' % tipo
            if tipo == 'module':
                self.aviso('%s é type="module": embutido, deixa de poder ser importado por outros módulos' % rel)
        self.embutidos.append(rel)
        return '<script%s>\n/* ===== %s ===== */\n%s\n</script>' % (atrib, rel, codigo.rstrip('\n'))

    def script(self, fonte, abre, fecha):
        """Devolve o texto que substitui um elemento <script> inteiro."""
        attrs = abre['attrs']
        original = fonte[abre['ini']:fecha['fim']] if fecha else fonte[abre['ini']:abre['fim']] + '</script>'
        if 'src' not in attrs:
            return original                                   # script em linha do próprio index.html: fica como está
        src = attrs['src'].strip()
        if not eh_externo(src):
            return self.js_local(attrs, src)
        host = host_de(src)
        if host not in CDN_SCRIPTS:
            self.aviso('script externo de um endereço que o Artifact não aceita (%s): %s' % (host, src))
        elif not re.search(r'@\d+\.\d+\.\d+|/\d+\.\d+\.\d+/', src):
            self.aviso('script de CDN sem versão exata no endereço: %s' % src)
        self.externos.append(src)
        tag = fonte[abre['ini']:abre['fim']]
        limpa = re.sub(r'\s+(?:defer|async)(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+))?(?=[\s>/])', '', tag, flags=re.I)
        if limpa != tag:
            self.notas.append('tirei defer/async de %s para ele rodar na ordem, antes dos scripts embutidos que vêm depois' % src)
        return limpa + '</script>'

    # ---------- CSS ----------
    def css(self, texto, origem, links):
        if re.search(r'</style', texto, re.I):
            raise Abortar('%s contém "</style": dentro de um <style> embutido isso fecha a tag antes da hora' % origem)

        def importa(m):
            url = m.group('u1') or m.group('u2') or m.group('u3') or m.group('u4') or m.group('u5') or ''
            if eh_externo(url) and host_de(url) in HOSTS_FONTES and not m.group('resto').strip():
                links.append('<link rel="stylesheet" href="%s">' % url.replace('&amp;', '&').replace('&', '&amp;'))
                self.notas.append('@import do Google Fonts em %s virou <link>' % origem)
                return ''
            self.aviso('%s tem um @import que NÃO foi embutido: %s' % (origem, m.group(0).strip()))
            return m.group(0)

        texto = re.sub(r'@import\s+(?:url\(\s*(?:"(?P<u1>[^"]*)"|\'(?P<u2>[^\']*)\'|(?P<u3>[^)\s]*))\s*\)|"(?P<u4>[^"]*)"|\'(?P<u5>[^\']*)\')(?P<resto>[^;]*);[ \t]*\n?',
                       importa, texto)
        for m in re.finditer(r'url\(\s*["\']?([^"\')\s]+)', texto):
            alvo = m.group(1)
            if alvo.startswith(('data:', '#')):
                continue
            if eh_externo(alvo):
                if host_de(alvo) not in HOSTS_FONTES_APOIO:
                    self.aviso('%s busca um recurso externo: %s' % (origem, alvo))
            else:
                self.aviso('%s cita um arquivo local que NÃO é embutido: url(%s)' % (origem, alvo))
        if re.search(r'\b100vh\b', texto):
            self.aviso('%s usa 100vh (o contrato pede height:100%%, nunca 100vh)' % origem)
        return texto.strip('\n')

    # ---------- montagem ----------
    def montar(self):
        if not os.path.isfile(self.entrada):
            raise Abortar('não achei %s' % self.entrada)
        fonte = ler(self.entrada)
        itens = Leitor(fonte).itens

        def primeiro(tipo, tag):
            return next((i for i in itens if i['tipo'] == tipo and i['tag'] == tag), None)

        body = primeiro('abre', 'body')
        fim_body = next((i for i in reversed(itens) if i['tipo'] == 'fecha' and i['tag'] == 'body'), None)
        fim_html = next((i for i in reversed(itens) if i['tipo'] == 'fecha' and i['tag'] == 'html'), None)
        fim_head = primeiro('fecha', 'head')
        if body:
            c0 = body['fim']
        elif fim_head:
            c0 = fim_head['fim']
        else:
            c0 = 0
        c1 = fim_body['ini'] if fim_body else (fim_html['ini'] if fim_html else len(fonte))
        if not body:
            self.aviso('index.html sem <body>: tratei como corpo tudo o que vem depois do </head>')
        if body and body['attrs']:
            self.aviso('atributos do <body> (%s) se perdem no Artifact: ponha-os no #app ou via JS' % ', '.join(sorted(body['attrs'])))
        html = primeiro('abre', 'html')
        if html and [a for a in html['attrs'] if a not in ('lang', 'dir')]:
            self.aviso('atributos do <html> (%s) se perdem no Artifact' % ', '.join(sorted(a for a in html['attrs'] if a not in ('lang', 'dir'))))

        titulo = None
        metas, links, estilos, scripts_cabeca, scripts_adiados, corpo = [], [], [], [], [], []
        cursor = c0
        k = 0
        while k < len(itens):
            it = itens[k]
            k += 1
            no_corpo = c0 <= it['ini'] < c1
            if it['tipo'] != 'abre':
                continue
            tag = it['tag']
            fecha = None
            if tag in ('script', 'style', 'title'):
                fecha = next((j for j in itens[k:] if j['tipo'] == 'fecha' and j['tag'] == tag), None)
            fim_elem = fecha['fim'] if fecha else it['fim']
            miolo = fonte[it['fim']:fecha['ini']] if fecha else ''
            troca = None                                    # texto que entra no lugar do elemento (só no corpo)
            if tag == 'title':
                if titulo is None:
                    titulo = re.sub(r'\s+', ' ', miolo).strip()
                troca = ''
            elif tag == 'meta':
                nome = it['attrs'].get('name', '').strip().lower()
                if nome.startswith('claude:') and nome != 'claude:viewport-fit-sides':
                    metas.append(fonte[it['ini']:it['fim']])
                troca = ''
            elif tag == 'base':
                self.aviso('<base> foi descartado')
                troca = ''
            elif tag == 'link':
                rel = it['attrs'].get('rel', '').lower().split()
                href = it['attrs'].get('href', '').strip()
                if 'stylesheet' in rel:
                    if eh_externo(href):
                        if host_de(href) not in HOSTS_FONTES:
                            raise Abortar('folha de estilo externa que não é do Google Fonts: %s (o Artifact só aceita Google Fonts; embuta o CSS)' % href)
                        links.append('<link rel="stylesheet" href="%s">' % href.replace('&amp;', '&').replace('&', '&amp;'))
                    else:
                        caminho, rel_css = self.local(href, '<link rel="stylesheet">')
                        if caminho:
                            estilos.append('/* ===== %s ===== */\n%s' % (rel_css, self.css(ler(caminho), rel_css, links)))
                            self.css_embutidos.append(rel_css)
                elif set(rel) & {'preconnect', 'dns-prefetch', 'preload', 'icon', 'shortcut', 'apple-touch-icon', 'manifest'}:
                    self.notas.append('<link rel="%s"> descartado (não faz falta no Artifact)' % ' '.join(rel))
                else:
                    self.aviso('<link rel="%s" href="%s"> descartado' % (' '.join(rel), href))
                troca = ''
            elif tag == 'style':
                estilos.append(self.css(miolo, '<style> do index.html', links))
                troca = ''
            elif tag == 'script':
                novo = self.script(fonte, it, fecha)
                if no_corpo:
                    troca = novo
                elif any(a in it['attrs'] for a in ('defer',)) or it['attrs'].get('type', '').lower() == 'module':
                    scripts_adiados.append(novo)            # defer/module no <head> rodam depois do corpo
                else:
                    scripts_cabeca.append(novo)
            if troca is not None and no_corpo:
                corpo.append(fonte[cursor:it['ini']])
                corpo.append(troca)
                cursor = fim_elem
            if fecha:                                       # pula o conteúdo do elemento
                while k < len(itens) and itens[k]['ini'] < fim_elem:
                    k += 1
        corpo.append(fonte[cursor:c1])
        corpo_txt = ''.join(corpo).strip('\n')       # sem "limpar" espaços: o corpo traz JS embutido, que não pode ser alterado

        if self.titulo_forcado:
            titulo = self.titulo_forcado
        elif not titulo:
            titulo = TITULO_CONTRATO
            self.aviso('index.html sem <title>: usei "%s"' % TITULO_CONTRATO)
        elif titulo != TITULO_CONTRATO:
            self.aviso('o <title> do index.html é "%s"; o contrato pede "%s" (mantive o do index.html; use --titulo para trocar)' % (titulo, TITULO_CONTRATO))
        if '<' in titulo or '&' in titulo:
            titulo = titulo.replace('&', '&amp;').replace('<', '&lt;')

        vistos, links_unicos = set(), []
        for l in links:
            if l not in vistos:
                vistos.add(l)
                links_unicos.append(l)
        if not estilos:
            self.aviso('nenhum CSS encontrado (esperava <link rel="stylesheet" href="style.css">)')
        if not re.search(r'id\s*=\s*["\']?app\b', corpo_txt):
            self.aviso('o corpo não tem <div id="app"> (o contrato pede tudo dentro dele)')

        partes = ['<title>%s</title>' % titulo, META_LATERAIS]
        partes += metas
        partes += links_unicos
        if estilos:
            partes.append('<style>\n%s\n</style>' % '\n\n'.join(e for e in estilos if e.strip()))
        partes += scripts_cabeca
        partes.append(corpo_txt)
        partes += scripts_adiados
        saida = '\n'.join(p for p in partes if p) + '\n'

        self.conferir(saida)
        return saida

    def conferir(self, saida):
        """A saída tem de ser um fragmento: nada de doctype/html/head/body, nada local por embutir."""
        if not saida.startswith('<title>'):
            raise Abortar('erro interno: a saída não começa por <title>')
        for it in Leitor(saida).itens:
            if it['tipo'] == 'decl' and it['tag'] == 'doctype':
                raise Abortar('a saída ficou com <!doctype>: tire-o de dentro do <body> do index.html')
            if it['tag'] in ('html', 'head', 'body'):
                raise Abortar('a saída ficou com <%s%s>: o corpo do index.html não pode ter essa tag' % ('/' if it['tipo'] == 'fecha' else '', it['tag']))
            if it['tipo'] == 'abre' and it['tag'] == 'script' and 'src' in it['attrs'] and not eh_externo(it['attrs']['src']):
                raise Abortar('erro interno: sobrou <script src="%s"> local' % it['attrs']['src'])
            if it['tipo'] == 'abre' and it['tag'] == 'link' and 'stylesheet' in it['attrs'].get('rel', '').lower() and not eh_externo(it['attrs'].get('href', '')):
                raise Abortar('erro interno: sobrou <link rel="stylesheet"> local')
        if len(saida.encode('utf-8')) > LIMITE_BYTES:
            raise Abortar('a saída passou de 16 MB (limite do Artifact)')
        faltam = [e for e in ESPERADOS if e not in self.embutidos]
        if faltam:
            self.aviso('scripts do contrato que NÃO entraram (não estão no index.html ou não existem): %s' % ', '.join(faltam))
        ordem = [e for e in self.embutidos if e in ESPERADOS]
        if ordem != [e for e in ESPERADOS if e in ordem]:
            self.aviso('ordem de carga diferente da do contrato: %s' % ' -> '.join(ordem))
        hosts = sorted({host_de(u) for u in re.findall(r'https?://[^\s"\'`<>)\\]+', saida)} - HOSTS_INOFENSIVOS - {''})
        if hosts:
            self.aviso('endereços externos citados no código (confira se nada é enviado para fora): %s' % ', '.join(hosts))


def previa(fragmento):
    """Página completa só para abrir o resultado no navegador (o claude.ai faz um embrulho parecido ao publicar)."""
    return ('<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n'
            + fragmento + '</body>\n</html>\n')


def main(argv=None):
    aqui = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description='Monta planta-editor.html (formato de Artifact) a partir do index.html.')
    ap.add_argument('--raiz', default=aqui, help='pasta do editor (padrão: a pasta deste script)')
    ap.add_argument('--entrada', default='index.html', help='página de desenvolvimento, relativa à raiz')
    ap.add_argument('--saida', default=None, help='arquivo de saída (padrão: <raiz>/planta-editor.html)')
    ap.add_argument('--faltando', choices=['abortar', 'avisar'], default='abortar',
                    help='o que fazer se um arquivo local citado no index.html não existir (padrão: abortar)')
    ap.add_argument('--titulo', default=None, help='força o <title> (padrão: o do index.html)')
    ap.add_argument('--previa', default=None, metavar='ARQ', help='grava também uma página completa para teste local')
    ap.add_argument('--quieto', action='store_true', help='só mostra avisos e erros')
    args = ap.parse_args(argv)

    m = Montador(args.raiz, args.entrada, args.faltando, args.titulo)
    try:
        saida = m.montar()
    except Abortar as e:
        print('build.py: ABORTADO: %s' % e, file=sys.stderr)
        return 1
    destino = args.saida or os.path.join(m.raiz, 'planta-editor.html')
    with open(destino, 'w', encoding='utf-8', newline='\n') as f:
        f.write(saida)
    if args.previa:
        with open(args.previa, 'w', encoding='utf-8', newline='\n') as f:
            f.write(previa(saida))
    if not args.quieto:
        print('build.py: %s (%.1f KiB)' % (destino, len(saida.encode('utf-8')) / 1024))
        print('  CSS embutido:     %s' % (', '.join(m.css_embutidos) or '-'))
        print('  scripts embutidos (%d): %s' % (len(m.embutidos), ', '.join(m.embutidos) or '-'))
        print('  scripts de CDN mantidos (%d): %s' % (len(m.externos), ', '.join(m.externos) or '-'))
        for n in m.notas:
            print('  nota: %s' % n)
        if args.previa:
            print('  prévia para teste local: %s' % args.previa)
    for a in m.avisos:
        print('build.py: AVISO: %s' % a, file=sys.stderr)
    return 0


if __name__ == '__main__':
    sys.exit(main())
