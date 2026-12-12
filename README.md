# agents-config

Skills, prompts, extensões e agents que uso no [Pi](https://pi.dev), empacotados como um pacote Pi (`pi/`) e instalados por um sync. O pacote é **carregado no lugar**: o Pi lê direto deste checkout, sem cópia para o agent dir.

## Instalação / sync

```bash
git clone https://github.com/marcos2872/agents-config.git
cd agents-config
./sync.sh
```

O `sync.sh` faz, tudo idempotente:

1. `pi install <este repo>` — declara o pacote no `settings.json`.
2. `npm install --omit=dev` no repo **quando falta `node_modules`** — são as dependências do `web_fetch` (readability, linkedom, turndown, unpdf). Pacote local não tem dependências instaladas pelo Pi.
3. `pi install npm:@dietrichgebert/ponytail` — regra de código, revisão e auditoria.
4. `pi install npm:pi-web-access` — `web_search`, `fetch_content` e `source_check`.
5. `pi mcp add context7` — documentação de bibliotecas e frameworks.
6. Remove o que sobrou de instalações antigas: o pacote `@juicesharp/rpiv-ask-user-question` (a tool `ask_user_question` agora é nossa) e a extensão gerada `extensions/ai-memory-pi.ts` (a memória agora é o observational-memory).

Como o pacote é carregado no lugar, depois de um `git pull` basta **`/reload`** numa sessão aberta. Rode o sync de novo só quando o script ou o `package.json` mudarem.

Agent dir customizado:

```bash
./sync.sh /caminho/do/agente
```

> Se você mover ou apagar o checkout, o Pi fica com uma entrada `packages` inválida: o sync avisa e mostra o `pi remove` para limpar.

## Visão geral

| Tipo | O que tem |
|---|---|
| Extensões | `ask-user-question`, `guard`, `quota`, `browser-relay`, `web-fetch`, `prompt-snippets`, subagents (`subagent*`), observational-memory |
| Skills | `browser-use`, `web-debug`, `planning`, `youtube-transcript` |
| Prompts | `/init`, `/memory` (os `/ponytail*` vêm do pacote do ponytail) |
| Agents | `scout`, `worker` (embutidos do subagents) |
| Fora do Pi | `browser/` — extensão Chrome MV3 **browser-use** que o relay controla |

---

# Extensões

Cada uma é um arquivo (ou pasta) em `pi/extensions/` carregado pelo `package.json`. Abaixo: o que é, o que faz, como usar e o que ela desenha na UI do Pi.

## `ask-user-question.ts` — a tool `ask_user_question`

**O que é:** port de `amosblomqvist/pi-config` (MIT). Dá ao modelo uma forma de **parar e perguntar** em vez de adivinhar.

**O que faz:** registra a tool `ask_user_question`, que aceita:

- `question` (obrigatório) — **uma** pergunta por chamada;
- `details` — contexto extra mostrado embaixo da pergunta;
- `options[]` — `label`, `value` opcional e `description` opcional; sem opções a resposta é texto livre;
- `multiSelect: true` — permite marcar várias.

**Como usar:** você não chama nada — o modelo decide perguntar quando o pedido está ambíguo ou uma escolha muda o resultado. O que você faz é responder.

**UI do Pi:**

- **Single-select:** popup com borda, a pergunta no topo em destaque, cada opção numerada (`1. Rode os testes`), a descrição em cinza embaixo, e um item **Other** no fim para digitar uma resposta própria. Rodapé com `↑↓ navega • Enter escolhe • Esc cancela`.
- **Multi-select:** itens com `[ ]`/`[x]`, **Submit** no fim mostrando quantos foram marcados (`✓ Submit (2 selected)`), aviso amarelo enquanto nada estiver marcado. Teclas: `Space` marca, `Enter` edita/confirma, `Esc` cancela.
- **Texto livre:** usa o editor do Pi com a pergunta de título; `Enter envia • Esc volta`.
- **Depois:** o resultado aparece como um cartão com `✓` por resposta (ou `Cancelled` em amarelo). Num único diálogo por vez: há um lock global (`globalThis.__piSharedUiLock`) que serializa com qualquer outro popup do Pi.
- **Sem UI** (execução não interativa) a tool devolve `unavailable` em vez de abrir diálogo.

## `guard.ts` — bloqueio de comandos perigosos

**O que é:** a extensão que aplica as regras puras de `pi/lib/guard-rules.ts` (testadas em `pi/lib/guard-rules.test.ts` e `guard-toggle.test.ts`).

**O que faz:** intercepta **toda** chamada de ferramenta e recusa antes de rodar:

| Ferramenta | Bloqueia |
|---|---|
| `bash` / `powershell` | `sudo`; `rm -rf /` (e `--no-preserve-root`); `git push -f/--force`; `git reset --hard`, `git clean -f`, `git reflog expire`, `git gc --prune`; `curl`/`wget` \| `sh`; `dd of=/dev/…`; `mkfs*`, `wipefs`, `parted`, `fdisk`, `gdisk`, `sgdisk`, `cryptsetup`; `find -delete`; `shutdown`/`reboot`/`halt`/`poweroff` (inclusive `systemctl reboot`) |
| `read` / `write` / `edit` | caminhos com credenciais: `.env*` (menos `.env.example`, `.sample`, `.template`, `.dist`) e `.ssh` |

**Como usar:**

- `/guard` alterna; `/guard on` e `/guard off` fixam.
- `pi --guard-disabled` começa a sessão desligada.
- Desligado, **não há piso**: nada é bloqueado (decisão sua, o selo avisa).

**UI do Pi:** com o guard desligado aparece um selo vermelho no rodapé: `⚠ GUARD OFF`. Ele apaga ao religar. Os bloqueios aparecem como erro da tool, com o motivo em português (ex.: "`sudo` é bloqueado pelo guard. Use o helper privilegiado do projeto.").

## `quota.ts` — cotas do Copilot e do OpenCode Go

**O que é:** leitor das suas cotas. Só faz `GET` nos endpoints de uso e lê o `auth.json` do agent dir (sem escrever nada). Nada da cota entra no contexto do modelo.

**O que faz:** a cada 10 minutos consulta `copilot_internal/user` (GitHub Copilot) e `zen/go/v1/usage` (OpenCode Go) e redesenha o rodapé e o painel aberto. Falha não apaga o último valor bom: vira aviso.

**Como usar:** `/cota` abre o painel; `/cota go` (ou `copilot`) filtra; `/cota fechar` fecha.

**UI do Pi:**

- **Rodapé (chave `cota`):** linha compacta. Ex.: `Copilot 75%` (quando o provedor marca uma janela de destaque) ou `Go 5h:0% 7d:21% mês:64%`. Janelas ilimitadas (Chat/Conclusões) não aparecem.
- **Painel (widget `cota`):** uma linha por provedor com o nome do plano, cada janela com percentual, `usado/total` quando existe e o tempo até renovar. Ex.: `OpenCode Go: 5h 12% (3/25) renova em 4h12m · 7d 21% renova em 2d3h · mês 64% renova em 12d`.

## `browser-relay.ts` — as 18 tools `browser_*`

**O que é:** o lado Pi do navegador. Sobe um relay HTTP local na porta **8809** (token em `$XDG_RUNTIME_DIR/pi-browser/relay.json`) e conversa por WebSocket com a extensão Chrome em `browser/`.

**O que faz:** expõe `browser_tabs_context`, `browser_tabs_create`, `browser_tabs_attach`, `browser_tabs_close_tab`, `browser_navigate`, `browser_read_page`, `browser_find`, `browser_get_page_text`, `browser_form_input`, `browser_computer`, `browser_javascript_tool`, `browser_read_console_messages`, `browser_read_network_requests`, `browser_resize_window`, `browser_update_plan`, `browser_upload_image`, `browser_gif_creator` e `browser_batch`. Detalhes de cada uma na skill **browser-use**.

**Como usar:** peça em linguagem natural ("abre o site X e confere o login"). O agente abre a aba no grupo da sessão e opera. Checagem rápida de saúde:

```bash
curl -s -m 3 http://127.0.0.1:8809/health   # {"connected":true,"version":...}
```

**UI do Pi:** pedidos de permissão aparecem **no chat** e podem ser negados (a tool devolve `denied`). Pedem aprovação: domínio novo, screenshot, zoom, JavaScript na página, upload, GIF e anexar aba do usuário. Aprovar um plano (`browser_update_plan`) libera os domínios listados pelo resto da sessão. O que acontece **na página** (anel girando, pílula com a ação + botão Parar, mouse virtual) é desenhado pela extensão do Chrome, não pelo Pi.

## `web-fetch.ts` — a tool `web_fetch`

**O que é:** port de `pi-config` (MIT). URL → markdown legível.

**O que faz:** baixa a página, extrai o artigo com Readability, converte para markdown com Turndown, lê PDF com `unpdf` e, quando a página só existe com JavaScript (ou o conteúdo sai curto), cai no Jina Reader. Tem uma segunda passada para páginas Next.js (RSC). Limites: 5 MB de resposta (20 MB em PDF), 100 páginas de PDF, 30 s de timeout.

**Como usar:** "lê essa URL e me diz…", ou o agente chama direto quando precisa do conteúdo de uma página. Convive com o `fetch_content` do `pi-web-access` (a suíte completa: busca, PDF, GitHub, vídeo); `web_fetch` é o caminho direto, sem chave.

**UI do Pi:** chamada mostra `fetch <url>`; resultado mostra o título e o tamanho em caracteres (`Título (12.345 chars)`); expandido, um preview do markdown.

## `prompt-snippets.ts` — regras prontas na mensagem

**O que é:** port de `pi-config` (MIT). Um jeito de ligar/desligar instruções curtas (**snippets**) que entram na sua mensagem — uma vez só.

**O que faz:** lê `pi/extensions/snippets/*.md` (frontmatter `name`, `description`, `placement: prepend|append`, `order`). Ao enviar, os snippets ativos são colados **antes** ou **depois** do que você digitou, na ordem de `order`. Depois do envio, tudo desliga.

Snippets incluídos (em pt-BR):

| Snippet | Quando usar |
|---|---|
| Início de sessão | Se oriente no projeto e reporte antes de trabalhar |
| Faça perguntas | Pergunte até haver entendimento comum; não aja antes |
| Verifique, não suponha | Confirme fatos em vez de chutar; pergunte o que não der para verificar |
| Delegue a exploração | Subagents exploram o código; você lê só o crítico |
| Modo orquestrador | Sessão só de orquestração: trabalho mecânico vai para subagents |
| Diagnostique, não conserte | Só investiga e propõe correção, sem editar |

**Como usar:** `alt+s` ou `/snippets` abre o menu. Adicionar novos é criar um `.md` na pasta `pi/extensions/snippets/` (recarrega ao abrir o menu).

**UI do Pi:**

- **Menu:** lista com borda e rolagem; `Space` liga/desliga, `Tab` mostra o preview, `Enter` aplica e fecha, `Esc` cancela.
- **Widget acima do editor:** enquanto houver algo ligado, aparecem duas linhas — `↑ prepend: …` (em verde-azulado) e `↓ append: …` (em amarelo) — com os nomes dos snippets ativos. Some no envio.

## `pi/subagents/` — `subagent`, `subagent_message`, `subagents_list`, `ask_question`

**O que é:** port do `pi-interactive-subagents` do amosblomqvist (MIT), com a camada de painéis trocada. O original abre um painel do tmux e digita nele; o Ghostty não tem API de controle, então aqui cada subagent é um **processo `pi --print` em background**.

**O que faz:**

- `subagent({ agent, task, name?, model?, cwd? })` — dispara um agent em background e **retorna na hora**. Ao terminar, o resultado chega como mensagem steer que acorda o turno.
- `subagent_message({ name, message })` — fala com um subagent: se está rodando, a mensagem vai para um inbox (`$TMPDIR/pi-subagents-inbox/<surface>/`) e o `mailbox.ts` do filho entrega com `pi.sendUserMessage`; se já terminou, a sessão é retomada com a mensagem como nova tarefa (mesmo sandbox).
- `subagents_list` — lista os agents disponíveis.
- `ask_question` — só dentro de um subagent: pergunta ao orquestrador e fica esperando a resposta.
- `/subagent <agent> <task>` — dispara sem passar pelo modelo.

**Agents embutidos** (`pi/agents/`): `scout` (leitura: `read`, `grep`, `find`, `ls`) e `worker` (`read`, `write`, `edit`, `bash`, `web_fetch`, e pode despachar `scout`). Ambos em `opencode-go/deepseek-v4.1-flash`, com `auto-exit`. Para customizar: `.pi/agents/<nome>.md` no projeto ou `$AGENT_DIR/agents/<nome>.md`; essas pastas têm precedência sobre os embutidos.

O sandbox do filho é **default-deny**: sobe com `--no-extensions`, só as extensões que sustentam as tools da lista (`guard`, `mailbox`, `subagent-done`, `web-fetch`), e o modelo/identidade/cwd ficam num snapshot `.loadout.json` ao lado da sessão — retomar nunca escala permissão.

**Como usar:** peça "manda um scout mapear X" ou "deixa o worker implementar Y enquanto a gente continua". Não precisa checar status: o resultado chega sozinho.

**UI do Pi:**

- **Widget acima do editor** (`Subagents — N running`), uma linha por subagent: `⏱ 02:31  scout (scout)` à esquerda e o estado à direita (`starting`, `active · bash 7m`, `waiting 2m`, `stalled`). Some quando não há ninguém rodando.
- **Ao terminar**, a mensagem de conclusão entra no chat como steer (expande com `Ctrl+O`).
- **Dentro de uma sessão filha:** `Ctrl+Alt+O` recolhe/expande o widget de tools.
- Sem tmux, sem janela: nada aparece fora do Pi.

## `pi/observational-memory/` — memória por sessão

**O que é:** port do `pi-observational-memory` do amosblomqvist (MIT). Memória **por sessão**, em `.memory/<sessionId>/` dentro do projeto, feita por subprocessos.

**O que faz:** três estágios.

1. **Observers:** a cada ~10k tokens de histórico novo, um subprocesso `pi` resume aquele trecho em observações atômicas (`{timestamp, content}`) e as grava no ledger da sessão (branch-local, então `/tree` não corrompe a memória).
2. **Compactação:** quando o contexto passa do limite (padrão deste fork: **900k tokens**, checado no fim de cada turno), o bloco de compactação é montado de forma determinística com as observações + mapa de memória + `JOURNEY.md` — sem chamar modelo. Os `tailTokens` (60k) viram o histórico cru literal que fica no início da sessão compactada.
3. **Consolidador:** quando o pool passa do alvo, um subprocesso dobra as observações mais antigas em arquivos `<tópico>.md` + `JOURNEY.md`; o `INDEX.md` é regerado a partir do front-matter.

**Como usar:** não precisa fazer nada — **o gate nasce ligado** (o upstream nasce desligado; este fork muda o padrão). Desligar/ligar:

| Comando | Efeito |
|---|---|
| `/om` | alterna |
| `/om on` / `/om off` | fixa na sessão (o estado fica no ledger e sobrevive a resume) |
| `/om:status` | painel: observers em voo, observações ativas, próximo observer, pool, consolidador, tópicos, journey, contexto, custo, último erro + timeline |
| `/om:compact` | força compactação agora |
| `/om:consolidate` | força consolidação agora |

Configuração em `settings.json` na chave `observational-memory` (modelos, `chunkTokens`, `compactAtContextTokens`, `passive`, `debugLog`…). Padrões deste fork: observer `opencode-go/hy4-flash:high`, consolidador `opencode-go/deepseek-v4.1-flash:medium`.

**UI do Pi:**

- **Rodapé (chave `om`):** três medidores `O`, `C`, `X` + custo. `O` = progresso do próximo observer, `C` = pool de consolidação, `X` = contexto usado. Cada um é uma barra `▕████░░░░▏` que fica em cor de alerta quando passa do limite. No fim, `$0.000` = custo acumulado da sessão (inclui observadores/consolidador).
- **Widget `om-workers`:** enquanto há trabalho em voo, aparece uma linha com um spinner por worker (`◐ [observer]   ✓ [consolidator] +12`).
- **Toasts:** início/fim/falha de compactação e consolidação, em português.

---

# Skills

Skills são instruções carregadas sob demanda (o modelo lê o `SKILL.md` quando a tarefa casa). Todas seguem a regra de nunca gravar na própria pasta: dado do projeto vai para `<projeto>/.agents/<skill>/`.

## `browser-use`

**O que é / faz:** o manual das 18 tools `browser_*` — tabela de cada tool, parâmetros, permissões, smoke test, e as regras de ouro (pegar `tabId` primeiro, refs morrem depois de navegação, `browser_batch` só para ações independentes).

**Quando o agente usa:** "navegue no site", "teste essa página", "tire um print", "veja o console/rede dessa aba", "validar a própria extensão".

## `web-debug`

**O que é / faz:** playbooks de depuração de frontend pela página viva, usando as tools do `browser-use`: login/auth quebrado, 401/403/CORS (via headers de rede), sessão que não persiste, formulário que não envia, tela branca, "funciona local e quebra em produção", e verificar uma mudança de ponta a ponta.

**Quando o agente usa:** quando o sintoma é comportamental (algo que você vê no navegador). Mantém o veto de ler cookies/localStorage/tokens: o diagnóstico passa por console, DOM e **headers** (`verbose: true` mostra `authorization`, `apikey`, `content-type`, `set-cookie`…).

## `planning`

**O que é / faz:** o fluxo de planejamento antes de mudanças multi-arquivo: entender o contexto, fazer perguntas (uma por chamada da `ask_user_question`, com opções e `Other`), escrever o plano numerado (objetivo, pressupostos, passos, arquivos, validação, riscos, fora de escopo) e só editar depois de uma aprovação explícita.

**Quando o agente usa:** feature nova, refatoração, migração, decisão de arquitetura, ou pedido ambíguo onde a abordagem muda o resultado. Correção pontual não carrega a skill.

## `youtube-transcript`

**O que é / faz:** baixa título e transcrição de um vídeo do YouTube via `yt-dlp` e devolve `{title, transcript}` em JSON. Prefere legenda manual `pt`/`en`, depois qualquer manual, depois automática.

**Quando o agente usa:** quando você manda um link do YouTube e quer o conteúdo falado (resumo, citação, busca dentro do vídeo). Pré-requisito: `yt-dlp` no PATH (o script avisa se faltar).

---

# Prompts

| Comando | O que faz |
|---|---|
| `/init` | Gera/atualiza o `AGENTS.md` do projeto (inclui a seção de memória com `.memory/`) |
| `/memory` | Mostra o que o observational-memory guardou: lista `.memory/`, lê `INDEX.md`, tópicos e `JOURNEY.md` |

---

# O navegador: `browser/` + `browser-relay`

## O que é

Duas peças que trabalham juntas:

- **`browser/`** — uma extensão **Chrome MV3** própria (sem UI, ícone π, grupo de abas `pi · <sessão>`), construída com Vite; o Chrome carrega `browser/dist/`.
- **`pi/extensions/browser-relay.ts`** — o relay no Pi (porta 8809) que fala com ela e expõe as 18 tools `browser_*`.

## Para que serve

Para o agente usar **o seu navegador de verdade** em vez de adivinhar: ler a página como ela está, clicar, preencher, olhar console e rede, tirar print, gravar um GIF do fluxo, rodar JS controlado. É a base da skill `web-debug` (depurar login, CORS, sessão) e serve para validar mudanças de frontend, capturar telas para documentação e automatizar fluxos.

Diferença para o `web_fetch`/`fetch_content`: estes baixam o HTML; o navegador executa a página com sua sessão. Precisa de JavaScript, login ou devtools? Navegador.

## Como usar

1. **Uma vez:** `cd browser && npm install && npm run build`, depois `chrome://extensions` → modo desenvolvedor → "Carregar sem compactação" → seleciona `browser/dist`. O Pi precisa estar aberto (ou `/reload`) para o relay subir.
2. **Conferir:** `curl -s http://127.0.0.1:8809/health` → `{"connected":true,...}`. `connected:false` = extensão recarregada/fechada, reabra em `chrome://extensions`.
3. **Pedir:** "abre o painel e confere se o login funciona", "tira um print dessa tela", "o que aparece no console?".
4. **Permissões:** domínio novo, screenshot, zoom, JS, upload, GIF e anexar aba pedem aprovação no chat. Para vários domínios, o agente apresenta um plano (`browser_update_plan`) e, aprovado, eles ficam liberados na sessão.
5. **Depois de mexer em `browser/`:** `npm run build` + recarregar a extensão. Depois de mexer no relay: `/reload`.

## O que aparece na página

Quando o agente age numa aba, a extensão desenha o que ele está fazendo:

- **Anel cônico azul girando** na borda da aba + brilho interno pulsando — "o agente está nesta aba".
- **Pílula na base** com a ação em português ("Lendo a página", "Abrindo example.com", "Clicando na página") e um botão **Parar** que aborta a ação em curso. Some ~4 s depois do fim.
- **Mouse virtual** com onda de clique em `click`/`hover`/`type`; some em 3 s.
- Antes de `screenshot`/`zoom` tudo é escondido — o print sai limpo. Em páginas não injetáveis (`chrome://`, PDF), o overlay não aparece, mas a ação vale.

## Limites conhecidos

- Só as abas do **grupo da sessão**; abas de fora exigem `browser_tabs_attach` (pede permissão e a aba sai do grupo atual do usuário).
- Um cliente de debug por aba: com o DevTools aberto, o attach falha.
- Rede guarda método/status/headers (com `verbose`) — **não** guarda corpo de requisição.
- Cookies/localStorage/tokens não são lidos por política da skill.

---

# Notas

- **Skills fora do repo:** as pessoais (`msbos`, `noctalia-plugin`, `er-diagram-generator`…) ficam em `~/.agents/skills` e o Pi carrega sozinho.
- **Memória:** só observational-memory, por sessão, em `<projeto>/.memory/` (ignorado no Git). Não há memória entre projetos nem handoff — o ai-memory foi removido.
- **Segurança:** `guard` + as permissões do navegador não são sandbox. Isolamento de verdade é container ou usuário separado.
- **Validação do repo:**

  ```bash
  bash -n sync.sh && git diff --check
  python3 -m json.tool package.json >/dev/null
  node --test pi/lib/guard-rules.test.ts pi/lib/guard-toggle.test.ts pi/lib/quota.test.ts
  (cd browser && npm run typecheck && npm run build)
  ```

- **Licenças:** os ports (`ask-user-question`, `web-fetch`, `prompt-snippets`, `subagents`, `observational-memory`) vêm de projetos MIT — os avisos estão no topo de cada arquivo/pasta e em `pi/subagents/LICENSE`.
