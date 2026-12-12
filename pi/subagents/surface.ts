/**
 * Camada de "surface" do subagent — backend de processo, sem multiplexador.
 *
 * O original (amosblomqvist/pi-interactive-subagents, MIT) abre um painel do
 * tmux, digita o comando nele e lê a tela. O Ghostty não expõe API de controle
 * (nada de `kitty @`, sem socket, `+action` só lista keybind), então aqui cada
 * subagent é um processo `pi --print` em background:
 *
 *  - `createSurface` só reserva um identificador;
 *  - `sendCommand`/`sendLongCommand` dão spawn no comando e guardam a saída;
 *  - `pollForExit` olha o sidecar `.exit`, o arquivo sentinela e a saída;
 *  - `sendMessage` não digita: grava num inbox que o `mailbox.ts` do filho
 *    entrega via `pi.sendUserMessage`;
 *  - `readScreen` devolve o fim da saída capturada.
 *
 * Tudo o que o index.ts faz com o subagent passa por aqui.
 */
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// ── Disponibilidade ──

export function isMuxAvailable(): boolean {
  try {
    execFileSync("sh", ["-c", "command -v pi"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function muxSetupHint(): string {
  return "Subagents precisam do binário `pi` no PATH (não há multiplexador envolvido).";
}

// ── Shell helpers ──

export function shellEscape(s: string): string {
  return "'" + s.replace(/'/g, "'\\''") + "'";
}

// ── Estado por surface ──

interface SurfaceState {
  child?: ChildProcess;
  output: string[];
  exitCode?: number | null;
}

const surfaces = new Map<string, SurfaceState>();
const MAX_OUTPUT_LINHAS = 400;

function estado(surface: string): SurfaceState {
  let atual = surfaces.get(surface);
  if (!atual) {
    atual = { output: [] };
    surfaces.set(surface, atual);
  }
  return atual;
}

function guardarSaida(surface: string, chunk: string): void {
  const linhas = chunk.split(/\r?\n/).filter((linha) => linha.trim() !== "");
  const atual = estado(surface);
  atual.output.push(...linhas);
  if (atual.output.length > MAX_OUTPUT_LINHAS) {
    atual.output.splice(0, atual.output.length - MAX_OUTPUT_LINHAS);
  }
}

/** Diretório de entrada do subagent (o filho lê daqui pelo `mailbox.ts`). */
export function inboxDir(surface: string): string {
  return join(tmpdir(), "pi-subagents-inbox", surface.replace(/[^A-Za-z0-9._-]/g, "_"));
}

// ── Primitivas ──

/**
 * Reserva um surface para um subagent. Nome do processo filho é só rótulo:
 * o spawn de verdade acontece no `sendLongCommand`/`sendCommand`.
 */
export function createSurface(name: string): string {
  const limpo = (name || "subagent").replace(/[^A-Za-z0-9._-]/g, "_");
  const surface = `proc-${limpo}-${Math.random().toString(16).slice(2, 8)}`;
  estado(surface);
  return surface;
}

/** Mantido por compatibilidade: sem painéis, criar um surface é a própria criação. */
export function createSurfaceSplit(name: string, _direction: "left" | "right" | "up" | "down", _from?: string): string {
  return createSurface(name);
}

/** Roda o comando num `bash` e guarda a saída; é o único ponto que dá spawn. */
export function sendCommand(surface: string, command: string): void {
  const atual = estado(surface);
  if (atual.child) {
    throw new Error(`Surface ${surface} já está rodando um processo.`);
  }

  const child = spawn("bash", ["-lc", command], {
    stdio: ["ignore", "pipe", "pipe"],
    env: process.env,
  });
  atual.child = child;
  atual.exitCode = undefined;

  child.stdout?.on("data", (data: Buffer) => guardarSaida(surface, data.toString("utf8")));
  child.stderr?.on("data", (data: Buffer) => guardarSaida(surface, data.toString("utf8")));
  child.on("exit", (code) => {
    atual.exitCode = code;
  });
  child.on("error", (error: Error) => {
    guardarSaida(surface, `erro ao iniciar o subagent: ${error.message}`);
    atual.exitCode = 1;
  });
}

/**
 * Escreve o comando num script e roda o script — mesma estratégia do original,
 * que evitava quebra de linha do terminal. O caminho do script fica nos
 * artefatos da sessão para depuração.
 */
export function sendLongCommand(
  surface: string,
  command: string,
  options?: { scriptPath?: string; scriptPreamble?: string },
): string {
  const scriptPath =
    options?.scriptPath ??
    join(tmpdir(), "pi-subagent-scripts", `cmd-${Date.now()}-${Math.random().toString(16).slice(2, 8)}.sh`);
  mkdirSync(dirname(scriptPath), { recursive: true });

  const scriptParts = ["#!/bin/bash"];
  if (options?.scriptPreamble) {
    scriptParts.push(options.scriptPreamble.trimEnd());
  }
  scriptParts.push(command);

  writeFileSync(scriptPath, scriptParts.join("\n") + "\n", { mode: 0o755 });
  sendCommand(surface, `bash ${shellEscape(scriptPath)}`);
  return scriptPath;
}

/** Entrega uma mensagem ao subagent pelo inbox (o filho entrega no turno seguinte). */
export function sendMessage(surface: string, text: string): void {
  const dir = inboxDir(surface);
  mkdirSync(dir, { recursive: true });
  const nome = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}.json`;
  writeFileSync(join(dir, nome), JSON.stringify({ text }), "utf8");
}

/** Últimas linhas da saída capturada (o antigo "ler a tela"). */
export function readScreen(surface: string, lines = 50): string {
  const atual = surfaces.get(surface);
  if (!atual) return "";
  return atual.output.slice(-Math.max(1, lines)).join("\n") + "\n";
}

export async function readScreenAsync(surface: string, lines = 50): Promise<string> {
  return readScreen(surface, lines);
}

/** Encerra o processo do subagent, se ainda estiver vivo. */
export function closeSurface(surface: string): void {
  const atual = surfaces.get(surface);
  if (!atual) return;
  if (atual.child && atual.exitCode === undefined) {
    atual.child.kill("SIGTERM");
    setTimeout(() => {
      if (atual.exitCode === undefined) atual.child?.kill("SIGKILL");
    }, 3000);
  }
  surfaces.delete(surface);
  rmSync(inboxDir(surface), { recursive: true, force: true });
}

// ── Espera pelo fim ──

export interface PollResult {
  reason: "done" | "sentinel" | "error";
  exitCode: number;
  errorMessage?: string;
}

/**
 * Lê o sidecar `.exit` (caminho de erro do subagent-done.ts). Conclusão limpa
 * não escreve sidecar: ela aparece no echo `__SUBAGENT_DONE_n__` da saída.
 */
function interpretExitSidecar(data: any): PollResult {
  if (data?.type === "error") {
    const errorMessage =
      typeof data.errorMessage === "string" && data.errorMessage.trim() !== ""
        ? data.errorMessage
        : "O subagent saiu com stopReason=error (sem errorMessage no sidecar).";
    return { reason: "error", exitCode: 1, errorMessage };
  }
  return { reason: "done", exitCode: 0 };
}

export const __pollForExitTest__ = { interpretExitSidecar };

function lerSidecar(sessionFile?: string): PollResult | undefined {
  if (!sessionFile) return undefined;
  const exitFile = `${sessionFile}.exit`;
  if (!existsSync(exitFile)) return undefined;
  try {
    const data = JSON.parse(readFileSync(exitFile, "utf-8"));
    rmSync(exitFile, { force: true });
    return interpretExitSidecar(data);
  } catch {
    return undefined;
  }
}

export async function pollForExit(
  surface: string,
  signal: AbortSignal,
  options: {
    interval: number;
    sessionFile?: string;
    sentinelFile?: string;
    onTick?: (elapsed: number) => void;
  },
): Promise<PollResult> {
  const start = Date.now();

  for (;;) {
    if (signal.aborted) {
      throw new Error("Abortado enquanto esperava o subagent terminar");
    }

    const sidecar = lerSidecar(options.sessionFile);
    if (sidecar) return sidecar;

    if (options.sentinelFile && existsSync(options.sentinelFile)) {
      return { reason: "sentinel", exitCode: 0 };
    }

    const atual = surfaces.get(surface);
    const sentinela = readScreen(surface, MAX_OUTPUT_LINHAS).match(/__SUBAGENT_DONE_(\d+)__/);
    if (sentinela) {
      return { reason: "sentinel", exitCode: parseInt(sentinela[1], 10) };
    }
    if (atual && atual.exitCode !== undefined) {
      // Saiu sem echo (kill, crash): o código de saída é a única informação.
      return { reason: atual.exitCode === 0 ? "done" : "error", exitCode: atual.exitCode ?? 1 };
    }

    options.onTick?.(Math.floor((Date.now() - start) / 1000));

    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) return reject(new Error("Abortado"));
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      }, options.interval);
      function onAbort() {
        clearTimeout(timer);
        reject(new Error("Abortado"));
      }
      signal.addEventListener("abort", onAbort, { once: true });
    });
  }
}
