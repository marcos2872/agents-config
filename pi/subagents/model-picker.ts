import { Key, matchesKey, truncateToWidth } from "@earendil-works/pi-tui";
import { filterModels } from "./config.ts";

const MAX_VISIBLE = 12;

interface PickerCtx {
  ui: {
    custom<T>(
      factory: (tui: any, theme: any, kb: any, done: (result: T) => void) => any,
    ): Promise<T>;
  };
}

/** Lista filtrável de modelos (`provider/id`); Esc devolve `undefined`. */
export async function pickModel(
  ctx: PickerCtx,
  models: string[],
  title = "Modelo do subagente",
): Promise<string | undefined> {
  if (models.length === 0) return undefined;

  const lock = (globalThis as any).__piSharedUiLock as
    | { withLock<T>(fn: () => T | Promise<T>): Promise<T> }
    | undefined;

  const run = () =>
    ctx.ui.custom<string | undefined>((tui, theme, _kb, done) => {
      let query = "";
      let index = 0;
      let cachedLines: string[] | undefined;
      let cachedWidth = -1;

      function refresh() {
        cachedLines = undefined;
        tui.requestRender();
      }

      function handleInput(data: string) {
        if (matchesKey(data, Key.escape)) {
          done(undefined);
          return;
        }
        const list = filterModels(models, query);
        if (matchesKey(data, Key.up)) {
          index = Math.max(0, index - 1);
          refresh();
          return;
        }
        if (matchesKey(data, Key.down)) {
          index = Math.min(Math.max(0, list.length - 1), index + 1);
          refresh();
          return;
        }
        if (matchesKey(data, Key.enter)) {
          const chosen = list[index];
          if (chosen) done(chosen);
          return;
        }
        if (matchesKey(data, Key.backspace)) {
          if (query) {
            query = query.slice(0, -1);
            index = 0;
            refresh();
          }
          return;
        }
        const printable = data.replace(/[^\x20-\x7e]/g, "");
        if (printable) {
          query += printable;
          index = 0;
          refresh();
        }
      }

      function render(width: number): string[] {
        // Cache por largura: o terminal pode redesenhar com outra largura sem invalidar.
        if (cachedLines && cachedWidth === width) return cachedLines;

        const list = filterModels(models, query);
        if (index >= list.length) index = Math.max(0, list.length - 1);

        const lines: string[] = [];
        const add = (text: string) => lines.push(truncateToWidth(text, width));

        add(theme.fg("accent", "─".repeat(width)));
        add(theme.fg("text", ` ${title}`));
        add(theme.fg("muted", ` Filtro: ${query || "(digite para filtrar)"}`));
        lines.push("");

        if (list.length === 0) {
          add(theme.fg("dim", " Nenhum modelo encontrado"));
        } else {
          const start = Math.max(
            0,
            Math.min(index - Math.floor(MAX_VISIBLE / 2), list.length - MAX_VISIBLE),
          );
          const end = Math.min(list.length, start + MAX_VISIBLE);
          for (let i = start; i < end; i++) {
            const selected = i === index;
            const prefix = selected ? theme.fg("accent", "> ") : "  ";
            add(`${prefix}${selected ? theme.fg("accent", list[i]) : theme.fg("text", list[i])}`);
          }
          if (list.length > MAX_VISIBLE) {
            add(theme.fg("dim", ` ${index + 1}/${list.length}`));
          }
        }

        lines.push("");
        add(theme.fg("dim", " ↑↓ navega • digite filtra • Enter escolhe • Esc cancela"));
        add(theme.fg("accent", "─".repeat(width)));

        cachedLines = lines;
        cachedWidth = width;
        return lines;
      }

      return {
        render,
        invalidate: () => {
          cachedLines = undefined;
        },
        handleInput,
      };
    });

  return lock ? lock.withLock(run) : run();
}
