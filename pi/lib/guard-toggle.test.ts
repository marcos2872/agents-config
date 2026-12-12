import assert from "node:assert/strict"
import { test } from "node:test"
import extensaoGuard from "../extensions/guard.ts"

/** Monta um `pi` falso e devolve os handlers registrados. */
function montar(flags: Record<string, unknown> = {}) {
  const handlers: Record<string, Function> = {}
  const comandos: Record<string, Function> = {}
  const falso = {
    registerFlag: () => {},
    getFlag: (nome: string) => flags[nome],
    on: (evento: string, handler: Function) => {
      handlers[evento] = handler
    },
    registerCommand: (nome: string, def: { handler: Function }) => {
      comandos[nome] = def.handler
    },
  }
  extensaoGuard(falso as never)
  return { handlers, comandos }
}

function contexto() {
  const status: Record<string, string | undefined> = {}
  const avisos: string[] = []
  return {
    status,
    avisos,
    ctx: {
      ui: {
        theme: {
          fg: (_c: string, s: string) => s,
          bg: (_c: string, s: string) => s,
          bold: (s: string) => s,
        },
        setStatus: (chave: string, valor: string | undefined) => {
          status[chave] = valor
        },
        notify: (mensagem: string) => {
          avisos.push(mensagem)
        },
      },
    },
  }
}

const chamadaSudo = { toolName: "bash", input: { command: "sudo dnf install htop" } }

test("guard bloqueia por padrão e desliga com /guard off", async () => {
  const { handlers, comandos } = montar()
  const { ctx, status, avisos } = contexto()

  assert.ok(handlers.tool_call(chamadaSudo))

  await comandos.guard("off", ctx)
  assert.equal(handlers.tool_call(chamadaSudo), undefined)
  assert.ok(status[" guard"], "selo do rodapé aceso")
  assert.match(avisos.at(-1)!, /DESLIGADO/)

  await comandos.guard("", ctx) // sem argumento alterna
  assert.ok(handlers.tool_call(chamadaSudo))
  assert.equal(status[" guard"], undefined)
})

test("--guard-disabled começa desligado; /guard on fixa ligado", async () => {
  const { handlers, comandos } = montar({ "--guard-disabled": true })
  const { ctx } = contexto()
  handlers.session_start({ reason: "startup" }, ctx)
  assert.equal(handlers.tool_call(chamadaSudo), undefined)

  await comandos.guard("on", ctx)
  assert.ok(handlers.tool_call(chamadaSudo))
})
