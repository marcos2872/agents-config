---
description: "Mostra a memória da sessão (observational-memory, <projeto>/.memory/) e o estado do gate"
---

Mostre o que o observational-memory guardou para este projeto/sessão:

1. `bash: ls .memory/*/ 2>/dev/null` — lista as sessões com memória durável (o diretório é por sessão).
2. Para a sessão mais recente: leia `INDEX.md` (mapa dos tópicos), depois os `<tópico>.md` que importarem. Leia `JOURNEY.md` para a história do trabalho até aqui.
3. Se o usuário pedir um tema específico, use `grep` dentro de `.memory/` — os arquivos são markdown, não há busca semântica.
4. Estado do gate e custo da sessão: `/om:status`.

Regras:
- Não edite `.memory/` à mão sem o usuário pedir: o consolidador reescreve esses arquivos.
- Se `.memory/` não existir, a sessão ainda não acumulou observações (o observer só dispara depois de alguns milhares de tokens de histórico) — diga isso em vez de inventar.
- Memória é por sessão: para histórico de outra sessão, veja os outros diretórios em `.memory/` ou o arquivo de sessão em `$AGENT_DIR/sessions/`.
