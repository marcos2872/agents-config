---
name: web-debug
description: "Depura ou verifica o comportamento de uma página real pelo navegador do Pi (DOM, console, rede com headers, formulários) em vez de ler o código-fonte ou pedir print do devtools. Use quando relatarem: login/auth quebrado, 401/403/CORS, sessão que não persiste, formulário que não envia, botão que não faz nada, tela branca, erro de hidratação, dado velho, 'funciona local e quebra em produção', ou quando pedirem para verificar uma mudança de frontend de ponta a ponta. Complementa a skill browser-use (as 18 tools e as permissões)."
argument-hint: "Opcionalmente: a URL/sintoma (ex.: 'login 401 em http://localhost:3000')"
---

# web-debug — depurar pela página viva

Playbook de depuração sobre as tools `browser_*` da skill `browser-use`. A regra: **abrir a página primeiro, teorizar depois**. A resposta costuma estar no runtime (um erro de console, o header que o SPA mandou, o status real da requisição), não no código-fonte.

## Antes de qualquer playbook

```bash
curl -s -m 3 http://127.0.0.1:8809/health   # {"connected":true,...}
```

Sem conexão: veja a skill `browser-use`. Depois `browser_tabs_context` (`createIfEmpty: true`) para o `tabId`.

## Loop central

1. `browser_navigate` para a URL relevante.
2. Reproduza a ação: `browser_read_page(filter: "interactive")` → refs → `browser_form_input` / `browser_computer` (`click`, `type` com `submit`).
3. **Arme console e rede e recarregue** (`navigate` para a mesma URL): as duas tools só capturam do momento em que são chamadas em diante.
4. Tire as observações: `browser_read_console_messages`, `browser_read_network_requests` (com `verbose: true` quando precisar de header).
5. Formule a hipótese, corrija o código e repita o loop.

Estado (cookies, sessão) persiste entre chamadas e entre turnos: não feche a aba a cada passo.

## Playbooks

### Login ou auth não funciona

```
browser_navigate              url=<login>
browser_read_page             filter="interactive"        # pega refs dos campos
browser_form_input            ref=<email>   value=<email>
browser_form_input            ref=<senha>   value=<senha>
browser_computer              action="click" ref=<botão>
browser_read_console_messages onlyErrors=true
browser_read_network_requests urlPattern="/auth" verbose=true
```

- `/auth` 200 e nenhuma sessão depois → o problema está no cliente (adapter de storage/estado), não no servidor.
- `/auth` 400/401 → leia o corpo de erro no console e o status; o problema é upstream.
- Sem nenhuma requisição → o submit não foi ligado (handler ausente/hidratação); veja *Formulário não envia*.
- `set-cookie` na resposta: `includeHeaders: ["set-cookie"]` mostra se o cookie veio com `Secure`/`SameSite`/`Path` errado.

### Por que esta requisição falha (401/403/CORS)

```
browser_navigate              url=<app>
# reproduza a ação que dispara a requisição
browser_read_network_requests urlPattern="/api/foo" verbose=true
```

O que os headers revelam:

- `authorization` ausente ou velho → fluxo de auth acima.
- `apikey` faltando numa chamada de SDK → cliente construído sem a chave.
- `content-type` errado → o cliente serializou o corpo de outro jeito.
- 403 com `prefer: return=representation` → RLS/permissão, não auth.
- CORS: `includeHeaders: ["origin","access-control-request-method","access-control-request-headers","access-control-allow-origin"]`; se o preflight nem aparece, o erro é de origem no servidor.

### Sessão não persiste

Não lemos cookies/localStorage (regra da `browser-use`). O caminho legítimo:

```
browser_read_network_requests urlPattern="set-cookie" includeHeaders=["set-cookie","cache-control"]
```

`Expires`/`Max-Age` zerados, `Secure` em HTTP local, `SameSite=None` sem `Secure` ou domínio diferente do da página explicam a sessão que some no refresh. Se a resposta não traz `set-cookie`, o servidor não está emitindo o cookie.

### Formulário não envia

```
browser_javascript_tool  "(() => [...document.forms].map(f => ({ action: f.action, method: f.method, valid: f.checkValidity() })))()"
browser_computer        action="click" ref=<submit>
browser_read_console_messages
browser_read_network_requests
```

`valid: false` → alguma constraint HTML bloqueia (campo escondido `required`). Nada disparado no clique → não há handler ligado ou o botão está fora do `<form>` (use `find` por texto em vez de `button[type=submit]`).

### Tela branca

```
browser_navigate               url=<página>
browser_read_console_messages  onlyErrors=true      # quase sempre é a resposta
browser_computer               action="screenshot"
browser_javascript_tool        "document.body.innerHTML.length"
```

Com erro de console → exceção durante o render. Sem erro e `innerHTML.length` perto de zero → rota ou build: `fetch_content` na URL para ver o HTML servido.

### "Funciona local, quebra em produção"

A sessão é a mesma (o grupo de abas persiste), então reproduza o mesmo fluxo em produção e compare os dois `browser_read_network_requests ... verbose=true` lado a lado. Diferencie status, header faltando e tempo (`read_network_requests` mostra a ordem).

### Verificar uma mudança de ponta a ponta

```
browser_navigate               url=<página alterada>     # carga nova
# dirija o comportamento novo: form_input / computer / key
browser_read_page              filter="interactive"      # reflete o resultado?
browser_computer               action="screenshot"       # se a mudança é visual
```

Não diga "pronto" sem exercitar a mudança. "Eu dirigi e observei o estado esperado" é uma afirmação mais forte do que "pelo código, deveria funcionar".

## Armadilhas já conhecidas

- **Refs morrem** depois de navegação ou re-render; releia a página antes de agir.
- **`browser_computer` com `key` não digita**: texto vai por `action: "type"` (`submit: true` dá Enter no fim); `key` é para atalho (`"Ctrl+A"`, `"Enter"`).
- **Console/rede só capturam do armamento em diante** — arme e recarregue.
- **`clear`**: drena o buffer inteiro por padrão; `clear: false` só espia sem drenar.
- **Muitas requisições**: filtre por `urlPattern` antes de ligar `verbose`; uma página grande dispara 30–100 subrecursos.
- **Labels JS**: `browser_javascript_tool` é só leitura e sem token/cookie — não use para "furar" CORS nem para exfiltrar credenciais.
- **Iframe**: `browser_read_page(frames: "all")` dá `f<id>_ref_N`; `click`/`type`/`hover`/`scroll` funcionam nesses refs, `form_input` não.
- **Formatos**: retorne primitivos do JS (`.textContent`, `.value`, `.outerHTML`), nunca o nó.

## Quando não usar

- Conteúdo estático de URL pública → `fetch_content` (ou `web_fetch`), sem abrir aba.
- Pergunta sobre o código → `read`/`grep`; o navegador mostra o que acontece, não por quê.
- Muitas URLs em escala → script com `bash`, não o navegador.
