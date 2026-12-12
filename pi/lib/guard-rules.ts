/**
 * Regras do `guard`: bloqueia as ações que o perfil antigo do OpenCode negava.
 *
 * São regras puras (sem API do Pi) para poderem ser testadas com `node --test`.
 * Elas rodam em todo `bash`/`powershell` e em `read`/`write`/`edit`; não são uma
 * sandbox — a proteção real é rodar o Pi com um usuário ou container restrito.
 */

export type Blocked = { block: true; reason: string }

const SEPARADORES = /\n|[;&|()]/
const PREFIXOS = new Set(["env", "command", "nohup", "time", "exec"])

/** Divide o comando em segmentos independentes (`a && b | c`) e remove prefixos comuns. */
function palavras(segmento: string): string[] {
  const lista = segmento.trim().split(/\s+/).filter(Boolean)
  while (lista.length > 0) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(lista[0])) {
      lista.shift()
      continue
    }
    if (PREFIXOS.has(lista[0])) {
      lista.shift()
      continue
    }
    break
  }
  return lista
}

function segmentos(comando: string): string[][] {
  return comando.split(SEPARADORES).map(palavras).filter((p) => p.length > 0)
}

function bandeiras(args: string[]): string {
  return args.filter((arg) => arg.startsWith("-")).join("")
}

function alvos(args: string[]): string[] {
  return args.filter((arg) => !arg.startsWith("-"))
}

function ehPushForcado(args: string[]): boolean {
  const forcado = args.some((arg) => arg === "--force" || /^-[A-Za-z]*f/.test(arg))
  return forcado
}

/** Ferramentas que apagam ou reescrevem disco/rede sem volta. */
const FERRAMENTAS_DE_DISCO = new Set(["wipefs", "parted", "fdisk", "gdisk", "sgdisk", "cryptsetup"])
const FERRAMENTAS_DE_ENERGIA = new Set(["shutdown", "reboot", "halt", "poweroff"])

// `curl ... | sh` roda código remoto sem passar por arquivo; um `|` quebra os
// segmentos, então a ligação entre os dois só existe no comando inteiro.
const PIPE_PARA_SHELL = /\b(?:curl|wget)\b[^|]*\|\s*(?:sudo\s+)?(?:ba|da|k|z)?sh\b/

function ehGitDestrutivo(args: string[]): string | undefined {
  const [sub, ...resto] = args.slice(1)
  const flags = bandeiras(resto)

  if (sub === "reset" && resto.includes("--hard")) {
    return "`git reset --hard` descarta alterações não commitadas e é bloqueado pelo guard."
  }
  if (sub === "clean" && flags.includes("f")) {
    return "`git clean -f` apaga arquivos não versionados e é bloqueado pelo guard."
  }
  if (sub === "reflog" && resto.includes("expire")) {
    return "`git reflog expire` apaga o histórico de recuperação e é bloqueado pelo guard."
  }
  if (sub === "gc" && resto.some((arg) => arg.startsWith("--prune"))) {
    return "`git gc --prune` apaga objetos inalcançáveis e é bloqueado pelo guard."
  }
  return undefined
}

export function bloqueioDeComando(comando: string): Blocked | undefined {
  if (PIPE_PARA_SHELL.test(comando)) {
    return { block: true, reason: "Baixar e pipar para o shell (`curl|sh`) é bloqueado pelo guard: baixe, leia e rode." }
  }

  for (const args of segmentos(comando)) {
    if (args[0] === "sudo") {
      return { block: true, reason: "`sudo` é bloqueado pelo guard. Use o helper privilegiado do projeto." }
    }

    if (args[0] === "rm") {
      const flags = bandeiras(args)
      const recursivo = flags.includes("r") || flags.includes("R")
      const forcado = flags.includes("f")
      const semPreservar = args.includes("--no-preserve-root")
      const raiz = alvos(args).some((alvo) => alvo === "/" || alvo === "/*")
      if (semPreservar || (recursivo && forcado && raiz)) {
        return { block: true, reason: "Apagar a raiz do sistema é bloqueado pelo guard." }
      }
    }

    if (args[0] === "git" && args[1] === "push" && ehPushForcado(args.slice(2))) {
      return {
        block: true,
        reason: "`git push` forçado é bloqueado pelo guard. Se precisar, faça manualmente fora do agente.",
      }
    }

    if (args[0] === "git") {
      const motivo = ehGitDestrutivo(args)
      if (motivo) return { block: true, reason: motivo }
    }

    if (args[0].startsWith("mkfs") || FERRAMENTAS_DE_DISCO.has(args[0])) {
      return { block: true, reason: `\`${args[0]}\` mexe em disco e é bloqueado pelo guard.` }
    }

    if (args[0] === "dd" && args.some((arg) => arg.startsWith("of=/dev/"))) {
      return { block: true, reason: "`dd of=/dev/...` escreve direto no dispositivo e é bloqueado pelo guard." }
    }

    if (args[0] === "find" && args.includes("-delete")) {
      return { block: true, reason: "`find -delete` apaga em massa e é bloqueado pelo guard." }
    }

    if (FERRAMENTAS_DE_ENERGIA.has(args[0])) {
      return { block: true, reason: `\`${args[0]}\` desliga a máquina e é bloqueado pelo guard.` }
    }

    if (args[0] === "systemctl" && FERRAMENTAS_DE_ENERGIA.has(args[1])) {
      return { block: true, reason: `\`systemctl ${args[1]}\` desliga a máquina e é bloqueado pelo guard.` }
    }
  }
  return undefined
}

export function bloqueioDeCaminho(caminho: string): Blocked | undefined {
  const normalizado = caminho.replace(/\\/g, "/")
  const nome = normalizado.split("/").filter(Boolean).pop() ?? ""
  // Arquivos de modelo só documentam as chaves, não guardam valores.
  const modeloDeEnv = /\.env\.(example|sample|template|dist)$/.test(nome)
  const segredoDeEnv = (nome === ".env" || nome.startsWith(".env.")) && !modeloDeEnv
  const chaveSsh = /(^|\/)\.ssh(\/|$)/.test(normalizado)
  if (segredoDeEnv || chaveSsh) {
    return { block: true, reason: `\`${caminho}\` guarda credenciais e é bloqueado pelo guard.` }
  }
  return undefined
}
