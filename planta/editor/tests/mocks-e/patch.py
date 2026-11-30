# ferramenta de remendo: python3 patch.py arquivo  (lê pares "<<<<\nvelho\n====\nnovo\n>>>>" da entrada padrão)
import sys, re
p = sys.argv[1]; s = open(p, encoding='utf-8').read(); t = sys.stdin.read()
blocos = re.findall(r'<<<<\n(.*?)\n====\n(.*?)\n>>>>', t, re.S)
assert blocos, "nenhum bloco"
assert all(n.strip("\n") != "" or True for v, n in blocos)
for velho, novo in blocos:
    if velho not in s: sys.exit('NAO ACHEI em %s: %s' % (p, velho[:100]))
    s = s.replace(velho, novo, 1)
open(p, 'w', encoding='utf-8').write(s); print(p, len(blocos), 'remendos')
