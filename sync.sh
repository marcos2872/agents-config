#!/usr/bin/env bash
# sync.sh — instala este repo como pacote do Pi e garante as dependências globais.
#
# Uso:
#   ./sync.sh                    # agent dir: ${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}
#   ./sync.sh /caminho/do/agente # agent dir customizado (--agent-dir)
#
# O pacote é carregado no lugar, sem cópia: o Pi passa a ler `pi/skills/`,
# `pi/prompts/` e `pi/extensions/` direto deste checkout. Depois de um
# `git pull`, basta `/reload` numa sessão aberta (ou abrir o Pi de novo);
# rode o sync de novo só quando este script ou o `package.json` mudarem.
#
# O script é idempotente: `pi install` repete sem duplicar e `pi mcp add`
# substitui a entrada do context7.
#
# Não rode com sudo: tudo é do usuário (node_modules do repo, settings do Pi).
set -euo pipefail

if [ "$(id -u)" -eq 0 ]; then
  echo "erro: rode ./sync.sh como seu usuário, sem sudo." >&2
  echo "      O script chama sudo apenas para corrigir ~/.config/systemd." >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENT_DIR="${1:-${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}}"

if [ ! -f "$ROOT/package.json" ] || [ ! -d "$ROOT/pi/skills" ]; then
  echo "erro: pacote incompleto em $ROOT (falta package.json ou pi/skills)" >&2
  exit 1
fi

if ! command -v pi >/dev/null 2>&1; then
  echo "erro: comando 'pi' não encontrado no PATH" >&2
  exit 1
fi

pi_cmd=(pi --agent-dir "$AGENT_DIR")

# ─── Pacote, ponytail e MCP ──────────────────────────────────────────────────
echo "→ pacote: instalando $ROOT"
"${pi_cmd[@]}" install "$ROOT"

# O pacote é local: o Pi não instala suas dependências, e o `web_fetch` precisa
# de readability/linkedom/turndown/unpdf. Só instala se faltar (idempotente).
if [ ! -d "$ROOT/node_modules" ] && command -v npm >/dev/null 2>&1; then
  echo "→ web-fetch: instalando dependências do repo (npm install)"
  (cd "$ROOT" && npm install --omit=dev --no-audit --no-fund)
fi

echo "→ ponytail: garantindo @dietrichgebert/ponytail"
"${pi_cmd[@]}" install npm:@dietrichgebert/ponytail

echo "→ web: garantindo pi-web-access (padrão sem chaves: busca keyless na Exa)"
"${pi_cmd[@]}" install npm:pi-web-access

# A tool ask_user_question agora vem do nosso pacote; o pacote de terceiro
# registraria o mesmo nome (e traria o diálogo com abas). Sai do settings.
if "${pi_cmd[@]}" list 2>/dev/null | grep -q 'rpiv-ask-user-question'; then
  echo "→ question: removendo @juicesharp/rpiv-ask-user-question (tool agora é nossa)"
  "${pi_cmd[@]}" remove npm:@juicesharp/rpiv-ask-user-question
fi

# Pacote local que sumiu (repo movido/apagado) deixa o settings.json apontando
# para um caminho inválido; só avisamos, a remoção é decisão do usuário.
while IFS= read -r declarado; do
  [ -e "$declarado" ] || echo "aviso: pacote declarado não existe mais: $declarado (remova com: pi remove $declarado)" >&2
done < <("${pi_cmd[@]}" list 2>/dev/null | sed -n 's/^    \(\/.*\)$/\1/p')

echo "→ mcp: garantindo context7"
"${pi_cmd[@]}" mcp add context7 --url https://mcp.context7.com/mcp >/dev/null


# O ai-memory saiu do setup (memória agora é o observational-memory, dentro do pacote).
# Se a extensão gerada ainda estiver no agent dir, ela seria carregada e falharia sem o
# serviço; apagar aqui mantém o sync idempotente.
if [ -f "$AGENT_DIR/extensions/ai-memory-pi.ts" ]; then
  echo "→ ai-memory: removendo a extensão gerada (memória agora é o observational-memory)"
  rm -f "$AGENT_DIR/extensions/ai-memory-pi.ts"
fi

echo
echo "Sync concluído:"
echo "  pacote:    $ROOT"
echo "  agent dir: $AGENT_DIR"
echo
echo "Abra o Pi (ou rode /reload numa sessão aberta) para carregar skills, prompts e a extensão guard."
