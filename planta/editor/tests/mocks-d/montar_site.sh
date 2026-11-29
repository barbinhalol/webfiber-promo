#!/usr/bin/env bash
# Monta tests/mocks-d/site/: cópia dos arquivos DE VERDADE do editor + as imitações de tests/mocks-d/imitacoes/ para o que
# ainda não existir (js/app.js do agente C, js/tresd.js do agente E). Serve para testar o e2e antes de o app ficar pronto:
#     bash tests/mocks-d/montar_site.sh && node tests/e2e.js --pagina /tests/mocks-d/site/index.html
# Use FORCAR="app tresd" para trocar pelas imitações mesmo que os de verdade existam.
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EDITOR="$(cd "$AQUI/../.." && pwd)"
SITE="$AQUI/site"
rm -rf "$SITE"; mkdir -p "$SITE/js"
cp "$EDITOR/index.html" "$EDITOR/style.css" "$SITE/"
for f in dados modelo desenho armazenamento app tresd; do
  if [ -f "$EDITOR/js/$f.js" ] && [[ " ${FORCAR:-} " != *" $f "* ]]; then cp "$EDITOR/js/$f.js" "$SITE/js/$f.js"; echo "  de verdade: js/$f.js"
  elif [ -f "$AQUI/imitacoes/$f.js" ]; then cp "$AQUI/imitacoes/$f.js" "$SITE/js/$f.js"; echo "  IMITAÇÃO:   js/$f.js"
  else echo "  FALTA:      js/$f.js"; fi
done
