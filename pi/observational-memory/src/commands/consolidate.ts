import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { foldLedger, poolTokens, selectPromotionOverflow, type Entry } from "../ledger/index.js";
import type { Runtime } from "../runtime.js";
import { evaluateConsolidatorTrigger } from "../hooks/consolidator-trigger.js";

/**
 * Force a consolidation now, ignoring the pool threshold. Promotes the oldest observations
 * above `poolTargetTokens`; no-op when there is nothing above target or one is already running.
 */
export function registerConsolidateCommand(pi: ExtensionAPI, runtime: Runtime): void {
	pi.registerCommand("om:consolidate", {
		description: "Força uma consolidação do observational-memory agora (ignora o limite do pool)",
		handler: async (_args: string, ctx: any) => {
			if (!runtime.enabled) {
				if (ctx.hasUI) ctx.ui.notify("om está desligado (use /om on para ligar)", "info");
				return;
			}
			if (runtime.consolidatorInFlight) {
				if (ctx.hasUI) ctx.ui.notify("om: já existe uma consolidação em andamento", "warning");
				return;
			}
			runtime.ensureConfig(ctx.cwd);
			const branch = ctx.sessionManager.getBranch() as Entry[];
			const active = foldLedger(branch).activeObservations;
			const { promote } = selectPromotionOverflow(active, runtime.config.poolTargetTokens);
			if (promote.length === 0) {
				if (ctx.hasUI) {
					ctx.ui.notify(
						`om: nada para consolidar (pool ${poolTokens(active).toLocaleString()} tok <= alvo ${runtime.config.poolTargetTokens.toLocaleString()} tok)`,
						"info",
					);
				}
				return;
			}
			// Temporarily lower the threshold to 0 for this evaluation so the trigger fires
			// regardless of the configured pool threshold.
			const saved = runtime.config.consolidateAtPoolTokens;
			runtime.config.consolidateAtPoolTokens = 0;
			try {
				evaluateConsolidatorTrigger(pi, runtime, ctx);
			} finally {
				runtime.config.consolidateAtPoolTokens = saved;
			}
		},
	});
}
