import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Runtime } from "../runtime.js";

export function registerCompactCommand(pi: ExtensionAPI, runtime: Runtime): void {
	pi.registerCommand("om:compact", {
		description: "Força uma compactação do observational-memory agora (ignora o limite)",
		handler: async (_args: string, ctx: any) => {
			if (!runtime.enabled) {
				if (ctx.hasUI) ctx.ui.notify("om está desligado (use /om on para ligar)", "info");
				return;
			}
			if (runtime.compactInFlight) {
				if (ctx.hasUI) ctx.ui.notify("om: já existe uma compactação em andamento", "warning");
				return;
			}
			runtime.compactInFlight = true;
			// The before-compact hook waits for in-flight observers before folding (design R5),
			// so we trigger compaction straight away here too.
			if (ctx.hasUI) ctx.ui.notify("om: compactando (esperando os observers em voo)…", "info");
			ctx.compact({
				onComplete: () => {
					runtime.compactInFlight = false;
					if (ctx.hasUI) ctx.ui.notify("om: compactação concluída", "info");
				},
				onError: (error: { message: string }) => {
					runtime.compactInFlight = false;
					if (error.message === "Compaction cancelled") return;
					if (ctx.hasUI) ctx.ui.notify(`om: ${error.message}`, "error");
				},
			});
		},
	});
}
