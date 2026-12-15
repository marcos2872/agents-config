---
description: "Gera ou atualiza o AGENTS.md do projeto a partir do estado real do repositório"
---

Analise este repositório (comandos de instalação/build/teste/lint, arquitetura, convenções) e crie ou atualize `AGENTS.md` na raiz com as seções Comandos / Arquitetura / Convenções / Memória do projeto.

Não invente: confirme cada comando em `package.json`, `Makefile`, CI ou equivalente. Máximo de ~500 linhas. Responda em português brasileiro.

A seção "Memória do projeto" deve conter exatamente esta regra:

```markdown
## Memória do projeto

- Memória de longo prazo via ai-memory (MCP): use `memory_briefing` no começo do trabalho e `memory_query` para procurar decisões, arquitetura e tentativas que falharam antes de reexplorar o código.
- O serviço roda na sessão do usuário e é reiniciado pelo `./sync.sh`; nada de memória fica no repositório.
```

Se o `AGENTS.md` já existir sem essa seção, apenas acrescente a seção.
