---
description: "Gera ou atualiza o AGENTS.md do projeto a partir do estado real do repositório"
---

Analise este repositório (comandos de instalação/build/teste/lint, arquitetura, convenções) e crie ou atualize `AGENTS.md` na raiz com as seções Comandos / Arquitetura / Convenções / Memória do projeto.

Não invente: confirme cada comando em `package.json`, `Makefile`, CI ou equivalente. Máximo de ~500 linhas. Responda em português brasileiro.

A seção "Memória do projeto" deve conter exatamente esta regra:

```markdown
## Memória do projeto

- Memória da sessão via observational-memory (extensão do pacote, `/om`): o que importa para retomar está em `.memory/<sessionId>/` (`INDEX.md`, `<tópico>.md`, `JOURNEY.md`); consulte antes de responder sobre histórico/decisões.
- O gate nasce ligado; `/om off` desliga só aquela sessão. `/om:status` mostra pool, custo e último erro.
- `.memory/` é runtime: mantenha no `.gitignore` do projeto.
```

Se o `AGENTS.md` já existir sem essa seção, apenas acrescente a seção.
