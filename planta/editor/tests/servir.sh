#!/usr/bin/env bash
# Sobe o servidor de teste na pasta do editor:  bash tests/servir.sh   ->  http://127.0.0.1:8765/index.html
# (o mesmo que `python3 -m http.server 8765`). Outra porta: PORTA=9000 bash tests/servir.sh
# Só atende a esta máquina (127.0.0.1): a planta é de uma casa real.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
PORTA="${PORTA:-8765}"
echo "Editor da planta em http://127.0.0.1:${PORTA}/index.html  (Ctrl+C para parar)" >&2
exec python3 -m http.server "${PORTA}" --bind 127.0.0.1
