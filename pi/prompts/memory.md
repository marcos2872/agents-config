---
description: "Mostra o que o ai-memory guardou do projeto (MCP ai-memory)"
---

Mostre o que o ai-memory guardou para este projeto, usando as tools do MCP:

1. `memory_briefing` — resumo do estado atual do projeto (o mesmo que o agente recebe ao começar).
2. `memory_recent` — o que foi capturado nas últimas sessões.
3. Se o usuário pedir um tema específico, `memory_query` com a pergunta; abra as páginas com `memory_read_page`.

Regras:
- Não invente: se o MCP não estiver disponível (`ai-memory` fora do ar), diga isso e sugira rodar `./sync.sh`.
- Memória é por projeto e por servidor: para conversa desta sessão, use o próprio histórico do Pi (`$AGENT_DIR/sessions/`).
