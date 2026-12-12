import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { bloqueioDeCaminho, bloqueioDeComando } from "../lib/guard-rules.ts"

const FERRAMENTAS_DE_SHELL = new Set(["bash", "powershell"])
const FERRAMENTAS_DE_ARQUIVO = new Set(["read", "write", "edit"])
/** Chave do rodapé com o espaço na frente: o Pi ordena os status por chave. */
const STATUS_KEY = " guard"

/**
 * Aplica as regras de `lib/guard-rules.ts`; roda em toda chamada de ferramenta.
 * `/guard` desliga tudo nesta sessão (sem piso) e acende um selo vermelho no rodapé;
 * o estado não sobrevive a `/reload` nem a um `--guard-disabled` novo.
 */
export default function (pi: ExtensionAPI) {
  pi.registerFlag("guard-disabled", {
    description: "Começa a sessão com o guard desligado (nenhum bloqueio).",
    type: "boolean",
    default: false,
  })

  let desligado = false

  const pintar = (ctx: ExtensionContext) => {
    if (!desligado) {
      ctx.ui.setStatus(STATUS_KEY, undefined)
      return
    }
    const { theme } = ctx.ui
    ctx.ui.setStatus(STATUS_KEY, theme.bg("toolErrorBg", theme.bold(theme.fg("error", " ⚠ GUARD OFF "))))
  }

  pi.on("session_start", (event, ctx) => {
    if (event.reason === "startup" && pi.getFlag("--guard-disabled") === true) desligado = true
    pintar(ctx)
  })

  pi.registerCommand("guard", {
    description: "Liga/desliga o guard nesta sessão (sem argumento alterna; on|off fixa).",
    handler: async (args, ctx) => {
      const pedido = args.trim().toLowerCase()
      const proximo = pedido === "on" ? false : pedido === "off" ? true : !desligado
      if (proximo === desligado) {
        ctx.ui.notify(`guard já está ${desligado ? "desligado" : "ligado"}.`, "info")
        return
      }
      desligado = proximo
      pintar(ctx)
      ctx.ui.notify(
        desligado
          ? "guard DESLIGADO nesta sessão: sudo, rm -rf /, .env e .ssh deixam de ser bloqueados. Rode /guard para religar."
          : "guard religado.",
        desligado ? "warning" : "info",
      )
    },
  })

  pi.on("tool_call", (event) => {
    if (desligado) return undefined

    const entrada = event.input as Record<string, unknown>

    if (FERRAMENTAS_DE_SHELL.has(event.toolName) && typeof entrada.command === "string") {
      return bloqueioDeComando(entrada.command)
    }

    if (FERRAMENTAS_DE_ARQUIVO.has(event.toolName) && typeof entrada.path === "string") {
      return bloqueioDeCaminho(entrada.path)
    }

    return undefined
  })
}
