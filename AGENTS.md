# AGENTS.md

## Escopo do repo

- Este checkout é o **pacote Pi** das minhas skills, prompts e extensões: `package.json` na raiz declara o manifesto `pi` e o conteúdo fica em `pi/`. Não há CI, build nem lint na raiz.
- O repo é instalado com `pi install` e **carregado no lugar** — não há cópia para o agent dir. Editar uma skill e rodar `/reload` já vale; o `sync.sh` existe para primeira instalação e para as dependências npm do `web_fetch`, não para cada mudança.
- `.pi/` é config local do projeto (ignorada pelo Git): artefatos gerados em runtime ficam lá, nunca versionados.

## Estrutura

| Caminho | O que é |
|---|---|
| `package.json` | Manifesto `pi`: `extensions` → `./pi/extensions/{ask-user-question,guard,quota,browser-relay,web-fetch}.ts` e `./pi/subagents/index.ts`, `skills` → `./pi/skills`, `prompts` → `./pi/prompts`; `dependencies` só para o `web_fetch` (o pacote é local, quem instala é o `npm install` do sync) |
| `pi/skills/<nome>/SKILL.md` | Skill: frontmatter `name` + `description` (até 1024 caracteres) e recursos auxiliares no próprio diretório |
| `pi/prompts/*.md` | Prompt template: frontmatter `description` e `argument-hint` opcional; nome do arquivo = comando; corpo usa `$1`, `$@`, `${@:-default}` |
| `pi/extensions/ask-user-question.ts` | Port de `amosblomqvist/pi-config` (MIT): tool `ask_user_question`, **uma** pergunta por chamada, com opções (single/multi-select, descrição por opção) e `Other` digitável |
| `pi/extensions/guard.ts` | Aplica as regras de `pi/lib/guard-rules.ts` em `bash`/`powershell` e `read`/`write`/`edit`; `/guard` (ou `on`/`off`) desliga tudo na sessão e acende um selo vermelho no rodapé |
| `pi/extensions/web-fetch.ts` | Port do `pi-config` (MIT): tool `web_fetch` — URL → markdown legível (Readability + Turndown), PDF por `unpdf` e fallback no Jina Reader para página que só existe com JS. Depende de `node_modules` na raiz |
| `pi/subagents/` | Port do `pi-interactive-subagents` (MIT): tools `subagent`, `subagent_message`, `subagents_list` e `ask_question`. `surface.ts` troca o tmux por processo `pi --print`, `mailbox.ts` entrega as mensagens via `pi.sendUserMessage` |
| `pi/agents/*.md` | Agents embutidos do subagents (`scout`, `worker`), descobertos pela pasta do pacote; `.pi/agents/` do projeto e `$AGENT_DIR/agents/` têm precedência |
| `pi/extensions/quota.ts` | `/cota` (e `/cota fechar`) + rodapé com as cotas do GitHub Copilot e do OpenCode Go; lê `auth.json` (só leitura), consulta os endpoints de uso a cada 10 min e redesenha o rodapé e o painel aberto |
| `pi/extensions/browser-relay.ts` | Relay + as 18 tools `browser_*` para o Pi (porta 8809; token em `$XDG_RUNTIME_DIR/pi-browser/relay.json`, capturas em `~/.cache/pi-browser/capturas`) |
| `browser/` | Extensão Chrome MV3 **browser-use** sem UI (ícone π, grupo de abas `pi`), build próprio (Vite) e `dist/` ignorado; o content script desenha a presença do agente (anel cônico girando + pílula com a ação e o botão Parar + mouse virtual) e o background esconde tudo antes de `screenshot`/`zoom` |
| `pi/lib/guard-rules.ts` | Regras puras (sem API do Pi), testadas por `pi/lib/guard-rules.test.ts` |
| `pi/lib/quota.ts` | Parsers e formatação das cotas, testados por `pi/lib/quota.test.ts` |
| `pi/extensions/prompt-snippets.ts` + `pi/extensions/snippets/` | Port do `pi-config` (MIT): `/snippets` ou `alt+s` abre o menu; os snippets marcados são prependados/anexados à mensagem e resetam depois do envio |
| `pi/observational-memory/` | Port do `pi-observational-memory` do amosblomqvist (MIT): memória por sessão em `<projeto>/.memory/<sessionId>/`, com gate `/om` **ligado por padrão** neste fork |
| `sync.sh` | Instalação: pacote + npm do repo + ponytail + pi-web-access + context7 |

- **Skills nunca gravam na própria pasta.** Elas são globais e compartilhadas entre projetos: dados do projeto vão para `<projeto>/.agents/<skill>/` e o que se baixa uma vez por máquina vai para `~/.cache/skill-kit`.
- As skills pessoais (`msbos`, `noctalia-plugin`, `er-diagram-generator`, …) ficam em `~/.agents/skills` (ou em `pi/skills` quando são deste pacote); o Pi as descobre sozinho.
- Skills atuais: `browser-use`, `web-debug`, `planning`, `youtube-transcript`.
- As skills são escritas para o Pi: usam as ferramentas `read`, `bash`, `edit` e `write`, e caminhos do agent dir usam `${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}`. A tool `ask_user_question` vem da nossa extensão `pi/extensions/ask-user-question.ts` e pede **uma** pergunta por chamada (várias perguntas = várias chamadas); a skill que pergunta (`planning`) prefere a tool e cai para o chat quando ela não estiver no tool list.

### Saíram no cutover para o Pi

`opencode/agents/msbos-chat.md`, `opencode/cli.json`, `opencode/opencode.json`, `opencode/plugins/go-usage/`, o plugin `ai-memory-opencode2.ts` versionado e o Browser Relay do OpenCode. O `msbos-chat` era um perfil do OpenCode (o Pi não tem perfis de agente primário): o ritual vive na skill `msbos` e os freios na extensão `guard`. A versão do Pi do browser vive aqui mesmo: o plugin `pi/extensions/browser-relay.ts` e a extensão própria em `browser/` (sem UI, porta 8809, independente do OpenCode).

## Instalação e runtime

- `./sync.sh [agent-dir]` faz: `pi install <repo>`, `npm install --omit=dev` no repo quando falta `node_modules` (dependências do `web_fetch`), `pi install npm:@dietrichgebert/ponytail`, `pi install npm:pi-web-access`, `pi mcp add context7`. Tudo é idempotente.
- Agent dir padrão: `${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}`. O pacote fica declarado em `packages` com caminho **relativo ao agent dir**; se o repo for movido, o sync avisa e basta rodá-lo de novo.
- **observational-memory:** vendorizado em `pi/observational-memory/` (port do repo do amosblomqvist, MIT). Gate `/om` (`on`/`off`/`status`, `/om:compact`, `/om:consolidate`) **ligado por padrão** — o upstream nasce desligado, aqui `readGateFromLedger` devolve `true` quando não há entrada no ledger. Observador e consolidador rodam como subprocessos `pi`; os modelos padrão são `opencode-go/hy4-flash:high` (observer) e `opencode-go/deepseek-v4.1-flash:medium` (consolidator), sobrescrevíveis em `settings.json` na chave `observational-memory`. Os system prompts seguem em inglês para o diff contra o upstream, mas os dois levam uma linha mandando escrever as observações e os arquivos de `.memory/` em pt-BR; descrições de comando, toasts e o painel do `/om:status` estão traduzidos. Memória durável fica em `<projeto>/.memory/<sessionId>/` (fora do Git) e **não** é wiki entre projetos: handoffs e páginas duráveis do ai-memory não existem mais.
- **ai-memory: removido do setup.** O sync não instala mais binário/serviço e apaga a extensão gerada `$AGENT_DIR/extensions/ai-memory-pi.ts` se ela existir. Nesta máquina também saíram a unit do systemd e as skills `ai-memory-*` de `~/.agents/skills`; o binário (`~/.local/bin/ai-memory`, 64M) e os dados (`~/.local/share/ai-memory`, 75M) continuam no disco — apague-os à mão se não quiser voltar.
- **ponytail:** `@dietrichgebert/ponytail` instalado como pacote do Pi; injeta a regra em todo turno (nível `full`), as skills `ponytail*` e os comandos `/ponytail*`. Nada disso é copiado para `pi/skills/`. Nível: `/ponytail lite|full|ultra|off`.
- **question:** vem do nosso pacote (`pi/extensions/ask-user-question.ts`, port do `pi-config` do amosblomqvist, MIT). Uma pergunta por chamada, resposta livre quando não há opções, opções com descrição, `Other` digitável e um lock global (`globalThis.__piSharedUiLock`) que serializa com qualquer outro popup. Sem UI (execução não interativa) a tool devolve `unavailable` em vez de abrir diálogo. O pacote de terceiro `@juicesharp/rpiv-ask-user-question` (4 perguntas/abas, `collapseKey`) **saiu**: o sync o remove do settings se ainda estiver declarado, e a config em `~/.config/rpiv-ask-user-question/` fica órfã (pode apagar).
- **guard:** bloqueia `sudo`, `rm -rf /`, `git push -f/--force`, `curl|sh`/`wget|sh`, `dd of=/dev/…`, `mkfs*`/`wipefs`/`parted`/`fdisk`/`gdisk`/`cryptsetup`, `git reset --hard`/`clean -f`/`reflog expire`/`gc --prune`, `find -delete`, `shutdown`/`reboot`/`halt`/`poweroff` (inclusive via `systemctl`), `.env*` (menos os de modelo: `.env.example`, `.env.sample`, `.env.template`, `.env.dist`) e `.ssh`. Bloqueia sem perguntar; não é sandbox — a proteção real é rodar o Pi com usuário ou container restrito. Os subagents carregam o guard explicitamente, porque o sandbox deles usa `--no-extensions`.
- **web-fetch:** `web_fetch` (nosso, port do `pi-config`) convive com `fetch_content` do `pi-web-access`; o primeiro é um fetch direto (Readability/Turndown/unpdf/Jina) e o segundo é a suíte completa. Depende de `node_modules` na raiz do repo: o pacote é local, então o Pi não instala nada — o sync roda `npm install --omit=dev` quando falta.
- **subagents:** port do `pi-interactive-subagents` vendorizado em `pi/subagents/`. Sem tmux nem painel: cada subagent é um processo `pi --print` em background, o widget do rodapé mostra o status e o resultado volta como steer. `subagent_message` grava num inbox (`$TMPDIR/pi-subagents-inbox/<surface>`) que o `mailbox.ts` do filho entrega com `pi.sendUserMessage`. `ask_question` (filho → pai) continua por arquivo. Agents embutidos em `pi/agents/`: `scout` (só leitura) e `worker` (`read/write/edit/bash` + `web_fetch`, pode despachar `scout`). Não há `researcher` porque o sandbox do filho não concede as tools de busca do `pi-web-access`.
- **web:** `pi-web-access` (terceiro, MIT) instalado como pacote do Pi; dá ao Pi `web_search`, `fetch_content` e `source_check` (busca, leitura de página/PDF, GitHub clonado de verdade e vídeo do YouTube). Roda o bundle de `dist/`, que não é minificado. Sem `web-search.json` ele usa a busca keyless do MCP público da Exa — a query sai para a Exa; provedores pagos só existem se você cadastrar chave. Sem rede no carregamento, sem telemetria; o cookie do navegador (Gemini Web) exige `allowBrowserCookies` explícito e o curador escuta só em 127.0.0.1 com token. Usa `gh`, `curl`, `yt-dlp`/`ffmpeg` só quando a feature correspondente é chamada.
- **cota:** a extensão lê as credenciais do `auth.json` do agent dir (`github-copilot.refresh` e `opencode-go.key`) e só faz `GET`; os endpoints (`copilot_internal/user` e `zen/go/v1/usage`) não são públicos, então falha vira aviso e o último valor bom fica no rodapé. Nada da cota entra no contexto do modelo.
- **MCP:** só `context7` no `mcp.json`.
- Não há instruções globais versionadas: o `AGENTS.md` de cada projeto é a fonte. O `AGENTS.md` desta raiz vale só para este repo.

## Convenções

- Conteúdo e comentários em português brasileiro; identificadores de código podem ficar em inglês.
- Testes seguem a regra do ponytail: lógica com branch, loop, parser, dinheiro ou segurança deixa um teste pequeno; validação em fronteira de confiança, tratamento de erro, segurança e acessibilidade nunca são cortados.
- Commits seguem Conventional Commits, mensagem em português; `git-commit-push` foi removida — commit, push e PR são feitos direto, com confirmação no chat.
- Revisão de diff/PR e auditoria do repo: `/ponytail-review` e `/ponytail-audit`. Planejamento multi-etapa: skill `planning`.
- Antes de declarar uma tarefa concluída, mostre a evidência da validação (comando e resultado).

## Memória do projeto

- Memória de longo prazo via **observational-memory** (dentro do pacote): observadores resumem o histórico, o ledger guarda as observações por sessão e o consolidador promove as antigas para `<projeto>/.memory/<sessionId>/` (`INDEX.md`, `<tópico>.md`, `JOURNEY.md`).
- O gate nasce **ligado**; `/om off` desliga só aquela sessão e o estado fica no ledger. `/om:status` mostra o que está em voo, o custo da sessão e o tamanho do pool.
- Não há mais memória entre projetos, handoff nem MCP de memória: para buscar histórico de outra sessão, leia `<projeto>/.memory/<sessionId>/` ou o arquivo de sessão em `$AGENT_DIR/sessions/`.

## Validação

```bash
bash -n sync.sh && git diff --check
python3 -m json.tool package.json >/dev/null
node --test pi/lib/guard-rules.test.ts pi/lib/guard-toggle.test.ts pi/lib/quota.test.ts
python3 -m py_compile pi/skills/youtube-transcript/fetch_transcript.py
cd browser && npm run typecheck && npm run build   # extensão browser-use
```

- Extensões novas: carregue um agent dir de teste (`pi --agent-dir /tmp/pi-test install .`) e peça a lista de tools; sem erro de carregamento, `ask_user_question`, `web_fetch`, `subagent`, `subagents_list` e `subagent_message` aparecem.

- Frontmatter: toda `pi/skills/*/SKILL.md` precisa de `name` e `description`; todo `pi/prompts/*.md` precisa de `description` e não pode ter campos de outro runtime (`agent`, `model`, `subagent`).
- Instalação de teste, sem tocar no agent dir real:

```bash
pi --agent-dir /tmp/pi-test install . && pi --agent-dir /tmp/pi-test list
```
