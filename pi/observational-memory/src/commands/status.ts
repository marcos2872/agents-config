import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { foldLedger, poolTokens, rawTokensSinceObservationCoverage, sumSessionCost, type Entry } from "../ledger/index.js";
import { listTopics, readJourney } from "../memory/paths.js";
import { estimateStringTokens } from "../tokens.js";
import type { Runtime } from "../runtime.js";
import { renderTimeline } from "../ui/timeline.js";

export function registerStatusCommand(pi: ExtensionAPI, runtime: Runtime): void {
	pi.registerCommand("om:status", {
		description: "Mostra o estado do observational-memory (workers, buffer, clocks)",
		handler: async (_args: string, ctx: any) => {
			if (!ctx.hasUI) return;
			if (!runtime.enabled) {
				ctx.ui.notify("om está desligado (use /om on para ligar)", "info");
				return;
			}
			runtime.ensureConfig(ctx.cwd);
			const branch = ctx.sessionManager.getBranch() as Entry[];
			const folded = foldLedger(branch);
			const sinceObservation = rawTokensSinceObservationCoverage(branch);
			const contextTokens = ctx.getContextUsage?.()?.tokens ?? null;
			const pool = poolTokens(folded.activeObservations);
			const topicCount = listTopics(runtime.memoryRoot).length;
			const journey = readJourney(runtime.memoryRoot);
			const { costUsd, runs } = sumSessionCost(ctx.sessionManager.getEntries() as Entry[]);

			const lines = [
				`om status`,
				`  observers em voo: ${runtime.observersInFlight.size} / ${runtime.config.observerConcurrency}`,
				`  observações ativas: ${folded.activeObservations.length}`,
				`  próximo observer: ${sinceObservation.toLocaleString()} / ${runtime.config.chunkTokens.toLocaleString()} tok`,
				`  pool: ${pool.toLocaleString()} tok (alvo ${runtime.config.poolTargetTokens.toLocaleString()}, consolida em ${runtime.config.consolidateAtPoolTokens.toLocaleString()})`,
				`  consolidador: ${runtime.consolidatorInFlight ? "rodando" : "ocioso"}`,
				`  última espera de compactação: ${runtime.lastCompactionObserverWait ?? "n/a"}`,
				`  arquivos de tópico: ${topicCount}`,
				`  journey: ${journey ? `~${estimateStringTokens(journey).toLocaleString()} / ${runtime.config.journeyTargetTokens.toLocaleString()} tok` : "ainda não existe"}`,
				`  contexto: ${contextTokens != null ? contextTokens.toLocaleString() : "?"} / ${runtime.config.compactAtContextTokens.toLocaleString()} tok`,
				`  custo da sessão: $${costUsd.toFixed(4)} (${runs} execuç${runs === 1 ? "ão" : "ões"})`,
				runtime.lastWorkerError ? `  último erro: ${runtime.lastWorkerError}` : `  último erro: nenhum`,
				"",
				renderTimeline(branch, runtime.config),
			];
			ctx.ui.notify(lines.join("\n"), "info");
		},
	});
}
