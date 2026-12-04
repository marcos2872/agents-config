---
name: git-commit-push
description: "Sincroniza a branch local com o remoto (fetch/pull, com tratamento de rebase e divergência), analisa mudanças staged/unstaged do Git, gera um resumo e uma descrição no padrão Conventional Commits, executa o commit, faz push para o repositório remoto e, opcionalmente, cria um Pull Request no GitHub. Use quando: puxar ou sincronizar com o remoto, atualizar a branch antes do trabalho, rebasear sobre a branch base, resolver uma branch divergente, commitar código, gerar mensagens de commit, fazer push para o Git, criar mensagens conventional commit a partir de diffs, salvar alterações, preparar um commit Git com resumo e corpo, abrir um pull request, criar um PR após o push."
argument-hint: "Opcionalmente especifique: 'pull'/'sync' para apenas atualizar a partir do remoto, '--rebase' ou '--merge' para forçar a estratégia de integração, substituição do tipo de commit (feat, fix, refactor…), substituição de escopo (pedido, api, requisitos…), branch de destino, ou '--pr' para também criar um Pull Request"
---

# Sincronizar, commitar, empurrar e abrir PR

Inferir o modo pelo pedido: "pull"/"sync"/"rebase onto dev" → só a Etapa 0; "commit"/"push"/"salvar" → 1–8, e 9 se ele pediu push; "abrir PR"/`--pr` → 1–11.

Perguntas e confirmações: use a tool `ask_user_question` quando ela estiver no tool list; fora dele, pergunte no chat.

## Conventional Commits (o formato usado aqui)

```
<type>(<scope>): <summary>
                                        ← linha em branco
<body>
                                        ← linha em branco
<footer>
```

Tipos: `feat` `fix` `refactor` `docs` `style` `test` `chore` `ci` `perf` `build` `revert`.
Se o projeto tiver `commitlint.config.*`, siga-o também — e confira se o hook roda de fato (`git config core.hooksPath`); config que só vale num subprojeto não protege commit na raiz.

**Resumo.** Português, presente, o comportamento **depois** do commit; minúscula depois dos dois-pontos; sem ponto final; ≤ 100 caracteres.

- ✅ `fix(api): pedido com id inválido responde 422, e não 500`
- ✅ `fix(pedido): duplicar o pedido copia só os itens ativos`
- ❌ `fix(api): corrige erro no pedido`

**Escopo.** Nesta ordem:

1. domínio de negócio — reutilize um nome do histórico:
   `git log --format=%s | grep -oE '^[a-z]+\([^)]*\)' | sort | uniq -c | sort -rn | head -40`
2. serviço/área como o `AGENTS.md` nomeia (`api`, `functions`, `infra`, `skills`, `ci`, `database`); docs → pasta (`requisitos`, `adrs`, `diagramas`);
3. 3+ domínios não relacionados → **omita** o escopo: `fix: pendências vistas nos guias`.

**Corpo.** Opcional; explique o que estava errado ou faltando e por que a mudança está certa — o diff mostra o como. Várias mudanças independentes viram lista com `-`, itens terminando em `;` e o último em `.`; linhas de ~100–120 colunas. Migração: cite o arquivo e o efeito no schema; se o `AGENTS.md` diz que o banco é recriado de seeds, diga se os seeds mudaram em vez de falar de rollback.

**Rodapé.** `BREAKING CHANGE: <descrição>` (marque o resumo com `!` também) para API pública/schema/DTO que quebra compatibilidade; `Refs: #<issue>` para issue ou work item.

## Etapa 0 — sincronizar

Rodar no modo sync, quando a branch está atrás, ou quando o push foi rejeitado (non-fast-forward).

```bash
git fetch --prune origin
git branch --show-current
git rev-parse --abbrev-ref --symbolic-full-name @{u} 2>/dev/null
git rev-list --left-right --count @{u}...HEAD          # "<behind>  <ahead>"
git status --short --branch
git status --short
```

**Pare e relate** quando: não há upstream (ofereça `git push -u origin <branch>`); HEAD desanexado (sugira `git checkout -b <nome>`); já existe rebase/merge em andamento (`.git/rebase-merge`, `.git/rebase-apply` ou `MERGE_HEAD`) — não inicie outra operação nem commite.

| Behind / ahead | O que fazer |
|---|---|
| 0 / 0 | já atualizada: relate e siga (no modo sync, pare) |
| 0 / N | nada a puxar: aponte os N commits não enviados |
| N / 0 | `git pull --ff-only` |
| N / M, commits locais nunca publicados (`git branch -r --contains <sha>` vazio) | `git pull --rebase` |
| N / M, commits já publicados ou branch compartilhada | `git pull --no-rebase` |

Divergente: escolha a estratégia e **diga qual**.

Working tree sujo: **pergunte** — commitar antes, `--autostash`, stash manual (`git stash push -u -m "pre-pull <data>"`) ou abortar. Depois de stash, `git stash list` (sem a entrada) e `git status --short` (mudanças de volta); `pop` com conflito mantém o stash — avise.

Rebasear sobre a base: `git fetch origin dev && git rebase origin/dev`. Upstream sumiu no prune: relate e sugira rebase sobre a base ou excluir a branch local.

**Conflitos: nunca resolva sozinho.** Liste (`git diff --name-only --diff-filter=U`) e ofereça: resolver + `git add <arquivos>` + `git rebase --continue`; `git rebase --skip` (destrutivo, confirme); `git rebase --abort` (sempre seguro). Em rebase, `--ours`/`--theirs` estão **invertidos** — diga isso ao sugerir. Merge: resolver + `git add` + `git commit` (ou `git merge --abort`). Saída de emergência: `git reflog` mostra o HEAD anterior (`reset --hard`, só com confirmação).

**Relate:** branch, remoto, estratégia, commits recebidos (`<a..b>`), arquivos/±linhas e o estado da working tree. Nada mudou → diga `Already up to date` e cite as branches que o `--prune` revelou.

## Etapa 1 — avaliar

`git status`, `git branch --show-current`, `git log --oneline -5`.
Pare quando: working tree limpo ("Nada para commitar"); conflitos de merge (liste os arquivos); HEAD desanexado.

## Etapa 2 — staging

- "commit tudo" → `git add -A`; já há staged e nada mais mudou → prossiga;
- há unstaged/untracked → **pergunte**: tudo, arquivos específicos, ou só o que já está staged.

Confirme com `git diff --cached --name-only`.

## Etapa 3 — diff

`git diff --cached --stat` e `git diff --cached`. Passando de ~500 linhas, analise por arquivo (`git diff --cached -- <arquivo>`), lógica de negócio antes de gerados e config. De cada arquivo: **o que** mudou, **por que** e a qual domínio pertence.

## Etapa 4 — tipo e escopo

Primeira heurística que bater: `revert` (pedido/nome da branch) → `feat` (arquivos novos com lógica, endpoints, componentes, migrações) → `fix` (defeito, null, erro) → `refactor` → `test` (só `*Test`, `*.test.*`, `*.spec.*`) → `docs` → `ci` (workflows, Dockerfile) → `build` (gradle, package.json, tsconfig) → `style` → `perf` → `chore`.
Escopo pela regra acima; tipo ou escopo ditos pelo usuário vencem.

## Etapa 5 — dividir?

Mudanças não relacionadas: proponha commits separados (resumo + arquivos de cada) e pergunte se divide ou junta.

## Etapa 6 — mensagem

Monte resumo, corpo e rodapé. Diff vazio após o staging → avise e pare. Binário grande: mencione no corpo (ele não aparece no diff).

## Etapa 7 — confirmar

Mostre a mensagem completa, os arquivos staged, a branch e a ação (commit; commit+push). **Aguarde a confirmação explícita**; se pedirem ajuste, mostre de novo.

## Etapa 8 — commit

```bash
cat <<'COMMITMSG' > /tmp/commit-msg.txt
<type>(<scope>): <summary>

<body>

<footer>
COMMITMSG
git commit -F /tmp/commit-msg.txt        # amend pedido: --amend -F
rm -f /tmp/commit-msg.txt && git log --oneline -1
```

## Etapa 9 — push

Só empurre se ele pediu ("pode subir", "faz o push") ou passou push=true; senão pare após o commit e diga que está pronto para envio.

```bash
git rev-parse --abbrev-ref --symbolic-full-name @{u} 2>/dev/null   # sem saída → git push -u origin <branch>
git push
git log --oneline origin/<branch>..<branch>                        # deve ficar vazio
```

Non-fast-forward → volte à Etapa 0 com `--rebase` (commit local recém-criado) e tente de novo; conflito, resolva antes. `--force-with-lease` só a pedido explícito; `--force` nunca.

## Etapa 10 — Pull Request

Pergunte se quer PR (branch de feature/fix, push feito) quando não veio `--pr`.

1. `gh auth status` — sem login, instrua `gh auth login --web` e pare. Branch atual ≠ base.
2. Base: a estratégia do `AGENTS.md`/`.github/workflows/`; sem ela, `dev` ou `gh repo view --json defaultBranchRef`.
3. `gh pr list --head <branch> --base <base> --state open --json number,title,url` — já existe: mostre a URL e pergunte se atualiza; não duplique.
4. Título = resumo do commit. Corpo:

```markdown
## Descrição
<corpo do commit expandido: o que mudou e por quê>

## Mudanças
- <principais mudanças, por serviço quando houver mais de um>

## Tipo de mudança
- [x] <o tipo do commit: feat / fix / refactor / docs / test / chore·build·ci / perf>

## Serviços afetados
- [x] <serviços do projeto tocados, como o AGENTS.md os lista>

## Testes
- [x] <unitários incluídos/atualizados · conferido local · contrato preservado>

## Relacionados
- Refs: #<issue>
```

5. Mostre título, base←head, labels e rascunho; **aguarde a confirmação**.
6. `gh pr create --base <base> --head <branch> --title "<título>" --body-file /tmp/pr-body.md [--draft] [--reviewer u1,u2] [--label ...]`
   Labels por tipo — `feat`→enhancement, `fix`→bug, `docs`→documentation, `perf`→performance, `ci`/`build`→ci/cd — só as que existem (`gh label list --json name`); ausente, pule em silêncio.
7. `gh pr view --json number,title,url,state` e informe o número e a URL.

## Etapa 11 — relatório

```
✅ <Commit feito · push enviado · PR criado>

  Commit:   a1b2c3d feat(pedido): duplicar o pedido copia os itens
  Branch:   feat/duplicar-pedido → origin/feat/duplicar-pedido · 4 arquivos, +187/−12
  PR:       #247 — https://github.com/<org>/<repo>/pull/247   (base dev)
```

Sem push: diga que está pronto e qual comando enviar.

## Nunca

- commitar segredo, chave ou senha — em `.env*`, só os de modelo (`.env.example`, `.env.sample`, `.env.template`, `.env.dist`) e o `.env.production` que o projeto versiona sem credencial; segredo no staged → avise e recuse até removerem ou irem para o `.gitignore`;
- `git pull` puro numa branch divergente, nem pull com working tree sujo sem perguntar;
- rebasear ou `--amend` em commit já publicado sem avisar e esperar confirmação;
- resolver conflito, `reset --hard`, `--skip` ou `--ours`/`--theirs` sozinho;
- force-push sem autorização explícita;
- criar PR sem confirmação ou PR duplicado;
- decidir ahead/behind sem rodar `git fetch` antes;
- push sem verificar que o commit existe, nem PR sem verificar que o push passou.
