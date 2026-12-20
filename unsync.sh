#!/usr/bin/env bash
# unsync.sh — desfaz o que o sync.sh instalou neste agent dir e na máquina.
#
# Uso:
#   ./unsync.sh                    # agent dir: ${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}
#   ./unsync.sh /caminho/do/agente # agent dir customizado (--agent-dir)
#
# Reverte, em ordem: pacote local (`pi remove`), dependências npm do repo
# (`node_modules`), ponytail, pi-web-access, MCP context7 e o ai-memory
# (extensão do Pi, skills, serviço systemd e binário). Os dados do ai-memory em
# ~/.local/share/ai-memory são preservados: apague à mão se quiser zerar.
#
# Idempotente: rodar de novo sem nada instalado não quebra.
# Não há como desfazer a remoção do @juicesharp/rpiv-ask-user-question (o sync
# apagou o pacote de terceiro que registrava um tool duplicado).
set -euo pipefail

if [ "$(id -u)" -eq 0 ]; then
  echo "erro: rode ./unsync.sh como seu usuário, sem sudo." >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENT_DIR="${1:-${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}}"

if ! command -v pi >/dev/null 2>&1; then
  echo "erro: comando 'pi' não encontrado no PATH" >&2
  exit 1
fi

pi_cmd=(pi --agent-dir "$AGENT_DIR")

remove_pkg() {
  if "${pi_cmd[@]}" list 2>/dev/null | grep -qF -- "$1"; then
    echo "→ removendo $1"
    "${pi_cmd[@]}" remove "$1"
  fi
}

# ─── Pacote, ponytail e MCP ──────────────────────────────────────────────────
remove_pkg "$ROOT"

# Dependências do web_fetch instaladas pelo sync no repo.
if [ -d "$ROOT/node_modules" ]; then
  echo "→ web-fetch: removendo node_modules do repo"
  rm -rf "$ROOT/node_modules"
fi

remove_pkg "npm:@dietrichgebert/ponytail"
remove_pkg "npm:pi-web-access"

if "${pi_cmd[@]}" mcp list 2>/dev/null | grep -q '^context7:'; then
  echo "→ mcp: removendo context7"
  "${pi_cmd[@]}" mcp remove context7 >/dev/null
fi

# ─── ai-memory ───────────────────────────────────────────────────────────────
AI_MEMORY_BIN="$HOME/.local/bin/ai-memory"
if [ -x "$AI_MEMORY_BIN" ]; then
  echo "→ ai-memory: removendo extensão do Pi, skills e serviço (dados preservados)"
  PI_CODING_AGENT_DIR="$AGENT_DIR" "$AI_MEMORY_BIN" uninstall --apply --yes
fi
rm -f "$AI_MEMORY_BIN"
rm -rf "$HOME/.local/lib/ai-memory"

echo
echo "Unsync concluído:"
echo "  pacote:    $ROOT"
echo "  agent dir: $AGENT_DIR"
echo "  dados do ai-memory preservados em $HOME/.local/share/ai-memory"
echo
echo "Abra o Pi (ou rode /reload numa sessão aberta) para recarregar sem o pacote."
