/**
 * Conquista desde a ultima visita (docs/visual.md, Etapa 4).
 *
 * "Visto" e o que esta tela ja mostrou, por projeto e por marco: o
 * `concluida_em` mais recente e os ids que ja apareciam como conquistados.
 * Fica no navegador ate existir a tabela `visto` da V3 (Fase 7): e por
 * pessoa e por aparelho, nao estado do time.
 *
 * Os dois juntos, porque nenhum basta sozinho:
 * - so a data perde a task concluida sem prova que ganha a prova depois (a
 *   data nao muda) e a task antiga que entra no marco;
 * - so os ids perdem a task reaberta e concluida de novo enquanto ninguem
 *   olhava (o id ja estava la).
 *
 * A primeira visita so marca a base: tudo o que ja estava conquistado conta
 * como visto, e nada acende. Sem isso, abrir o war room pela primeira vez
 * acenderia a campanha inteira.
 */
import { projetoLembrado } from "@/lib/projeto";
import type { Campanha, TaskDaCampanha } from "@/types/campanha";

const PREFIXO = "falange_campanha_visto";

export interface Visto {
  /** `concluida_em` mais recente ja mostrado; null se nada estava concluido. */
  ate: string | null;
  /** Tasks que ja apareciam como conquistadas. */
  conquistadas: number[];
}

/** Projeto e marco. Sem projeto lembrado, a tela esta no padrao do backend. */
export function chaveVisita(marcoId: number | null): string {
  return `${PREFIXO}:${projetoLembrado() ?? "_padrao"}:${marcoId ?? "todos"}`;
}

function instante(iso: string): number | null {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * O visto guardado, ou null se nunca veio. Guardado ilegivel (editado a mao,
 * formato antigo) tambem vira null: e primeira visita, so base -- tratar
 * como "visto em 1970" acenderia tudo.
 */
export function lerVisto(chave: string): Visto | null {
  let bruto: string | null;
  try {
    bruto = window.localStorage.getItem(chave);
  } catch {
    return null;
  }
  if (bruto === null) return null;
  try {
    const v: unknown = JSON.parse(bruto);
    if (typeof v !== "object" || v === null) return null;
    const { ate, conquistadas } = v as Record<string, unknown>;
    const ateOk = ate === null || (typeof ate === "string" && instante(ate) !== null);
    const idsOk = Array.isArray(conquistadas) && conquistadas.every((n) => Number.isInteger(n));
    return ateOk && idsOk ? { ate: ate as string | null, conquistadas: conquistadas as number[] } : null;
  } catch {
    return null;
  }
}

export function guardarVisto(chave: string, visto: Visto): void {
  try {
    window.localStorage.setItem(chave, JSON.stringify(visto));
  } catch {
    // Sem onde guardar: quem chama guarda tambem em memoria, e a aba segue
    // sem repetir aviso. A proxima visita vira base. Nao quebra.
  }
}

export interface Comparacao {
  /** Conquistadas desde o visto, da mais antiga para a mais nova. */
  novas: TaskDaCampanha[];
  /** O que guardar como visto depois de mostrar esta leitura. */
  visto: Visto;
}

/**
 * O que acendeu desde `visto`. Puro: quem le e grava e quem chama.
 *
 * So `conquistado` acende. `sem_prova` nao e conquista plena: nao ganha
 * aviso nem animacao, e acende quando a prova chegar.
 */
export function comparar(campanha: Campanha, visto: Visto | null): Comparacao {
  let ate = visto?.ate ?? null;
  for (const t of campanha.tasks) {
    if (t.concluida_em === null) continue;
    const quando = instante(t.concluida_em);
    if (quando !== null && (ate === null || quando > instante(ate)!)) ate = t.concluida_em;
  }
  const conquistadas = campanha.tasks.filter((t) => t.estado === "conquistado");
  const proximo: Visto = { ate, conquistadas: conquistadas.map((t) => t.id) };
  if (visto === null) return { novas: [], visto: proximo };

  const vistas = new Set(visto.conquistadas);
  const desde = visto.ate === null ? null : instante(visto.ate);
  const quando = (t: TaskDaCampanha) => (t.concluida_em === null ? 0 : (instante(t.concluida_em) ?? 0));
  const novas = conquistadas
    .filter((t) => !vistas.has(t.id) || (desde !== null && quando(t) > desde))
    .sort((a, b) => quando(a) - quando(b));
  return { novas, visto: proximo };
}
