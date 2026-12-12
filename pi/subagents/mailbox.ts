/**
 * Inbox do subagent — carregado no processo filho via `-e`.
 *
 * Sem painel de terminal não há onde digitar, então o `subagent_message` do
 * processo pai grava um JSON em `PI_SUBAGENT_INBOX` e este arquivo entrega a
 * mensagem com `pi.sendUserMessage`, que o Pi trata como se o usuário tivesse
 * digitado (steer durante o turno, fila quando ocioso).
 *
 * Sem tool registrada de propósito: o sandbox do filho (`--tools`) não muda.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { mkdirSync, readFileSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

export default function (pi: ExtensionAPI) {
  const dir = process.env.PI_SUBAGENT_INBOX;
  if (!dir) return;

  mkdirSync(dir, { recursive: true });
  const entregues = new Set<string>();
  let emAndamento = false;

  const timer = setInterval(async () => {
    if (emAndamento) return;
    emAndamento = true;
    let arquivos: string[];
    try {
      arquivos = readdirSync(dir).filter((nome) => nome.endsWith(".json")).sort();
    } catch {
      emAndamento = false;
      return;
    }

    for (const nome of arquivos) {
      if (entregues.has(nome)) continue;
      const caminho = join(dir, nome);
      let text: string | undefined;
      try {
        text = (JSON.parse(readFileSync(caminho, "utf8")) as { text?: string }).text?.trim();
      } catch {
        continue; // arquivo parcial: tenta no próximo ciclo
      }
      if (!text) {
        entregues.add(nome);
        unlinkSync(caminho);
        continue;
      }
      // Com o turno em andamento o Pi exige o modo de entrega; ocioso, recusa o
      // modo. Tenta steer e cai para a chamada simples; só apaga ao entregar.
      try {
        await pi.sendUserMessage(text, { deliverAs: "steer" });
      } catch {
        try {
          await pi.sendUserMessage(text);
        } catch {
          continue;
        }
      }
      entregues.add(nome);
      unlinkSync(caminho);
    }
    emAndamento = false;
  }, 1000);

  pi.on("session_shutdown", () => {
    clearInterval(timer);
  });
}
