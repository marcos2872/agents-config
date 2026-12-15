import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Config de modelo por agent: `{ "models": { "worker": "provider/modelo" } }`. */
export interface SubagentsConfigFile {
  models: Record<string, string>;
  [key: string]: unknown;
}

export interface ReadConfigResult {
  config: SubagentsConfigFile;
  error?: string;
}

export type AgentModelSource = "param" | "local" | "global" | "frontmatter" | "none";

export interface ResolvedAgentModel {
  model?: string;
  source: AgentModelSource;
}

export function globalConfigPath(agentDir: string): string {
  return join(agentDir, "subagents.json");
}

export function localConfigPath(cwd: string): string {
  return join(cwd, ".pi", "subagents.json");
}

/**
 * Arquivo faltando ou JSON inválido nunca quebra o spawn: vira `models: {}` e
 * o erro sobe em `error` para a UI avisar.
 */
export function readConfig(path: string): ReadConfigResult {
  if (!existsSync(path)) return { config: { models: {} } };

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return { config: { models: {} }, error: `JSON inválido em ${path}` };
  }

  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { config: { models: {} }, error: `Config inválida em ${path}: esperado um objeto` };
  }

  const record = raw as Record<string, unknown>;
  const rawModels = record.models;
  if (rawModels === undefined) return { config: { ...record, models: {} } };

  if (rawModels === null || typeof rawModels !== "object" || Array.isArray(rawModels)) {
    return {
      config: { ...record, models: {} },
      error: `Config inválida em ${path}: "models" deve ser um objeto`,
    };
  }

  const models: Record<string, string> = {};
  for (const [agent, value] of Object.entries(rawModels as Record<string, unknown>)) {
    if (typeof value !== "string" || value.trim() === "") {
      return {
        config: { ...record, models: {} },
        error: `Config inválida em ${path}: modelo de "${agent}" deve ser string não vazia`,
      };
    }
    models[agent] = value;
  }

  return { config: { ...record, models } };
}

export function writeConfig(path: string, config: SubagentsConfigFile): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n", "utf8");
}

export function setAgentModel(
  config: SubagentsConfigFile,
  agent: string,
  model: string,
): SubagentsConfigFile {
  return { ...config, models: { ...config.models, [agent]: model } };
}

export function clearAgentModel(config: SubagentsConfigFile, agent: string): SubagentsConfigFile {
  const models = { ...config.models };
  delete models[agent];
  return { ...config, models };
}

export function resolveAgentModel(input: {
  paramsModel?: string;
  agent?: string;
  frontmatterModel?: string;
  local: SubagentsConfigFile;
  global: SubagentsConfigFile;
}): ResolvedAgentModel {
  if (input.paramsModel) return { model: input.paramsModel, source: "param" };

  const agent = input.agent;
  if (agent) {
    const local = input.local.models[agent];
    if (local) return { model: local, source: "local" };
    const global = input.global.models[agent];
    if (global) return { model: global, source: "global" };
  }

  if (input.frontmatterModel) return { model: input.frontmatterModel, source: "frontmatter" };
  return { source: "none" };
}

/** Filtro do picker: substring case-insensitive, sem duplicatas, ordem preservada. */
export function filterModels(models: string[], query: string): string[] {
  const needle = query.trim().toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const model of models) {
    if (seen.has(model)) continue;
    if (needle && !model.toLowerCase().includes(needle)) continue;
    seen.add(model);
    out.push(model);
  }
  return out;
}
