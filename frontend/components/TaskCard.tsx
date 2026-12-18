"use client";

import Link from "next/link";

import { Alerta, Cadeado, Check } from "@/components/icones";
import { Avatar } from "@/components/ui/Avatar";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { type Nota, type Prioridade, type Status, type Task } from "@/types/task";

// Cor por prioridade: mais quente, mais urgente. Vai na barra lateral do
// card e no ponto ao lado do rotulo: a cor nunca anda sem a palavra.
const BARRA_PRIORIDADE: Record<Prioridade, string> = {
  alta: "bg-prioridade-alta",
  media: "bg-prioridade-media",
  baixa: "bg-prioridade-baixa",
};

const ids = (lista: number[]) => lista.map((outra) => `#${outra}`).join(", ");

/**
 * "Depende de #x". So se afirma o que se sabe: a dependencia carregada e
 * aberta trava com certeza. A que esta fora da lista (filtro) nao tem status
 * aqui; mas se nenhuma carregada trava e o backend diz `bloqueada`, alguma
 * de fora trava -- e se for uma so, e ela.
 */
export function textoTravada(travadaPor: number[], fora: number[]): string {
  if (travadaPor.length > 0) {
    const talvez = fora.length > 0 ? `, e talvez ${ids(fora)} (fora da lista)` : "";
    return `Depende de ${ids(travadaPor)}${talvez}`;
  }
  if (fora.length === 1) return `Depende de ${ids(fora)} (fora da lista)`;
  if (fora.length > 1) return `Depende de uma destas, fora da lista: ${ids(fora)}`;
  return "Travada"; // lista desatualizada: o proximo polling acerta
}

/** O endereco do board com esta task aberta no painel de detalhe. */
export function hrefDaTask(taskId: number): string {
  return `/?task=${taskId}`;
}

interface TaskCardProps {
  task: Task;
  /** Quantas tasks ainda esperam por esta (no projeto inteiro, nao so no carregado). */
  travando: number;
  /**
   * Status das tasks carregadas no board, para dizer QUAL dependencia ainda
   * trava esta. Dependencia fora da lista (filtro) nao tem status aqui.
   */
  statusDe: ReadonlyMap<number, Status>;
  /** Notas abertas ligadas a esta task. */
  notas: Nota[];
  /** Esta task esta aberta no painel de detalhe. */
  aberta: boolean;
}

/**
 * Card do board: o essencial para decidir, e nenhum botao. O card inteiro
 * e um link para a task aberta no painel de detalhe (a URL guarda qual), e
 * as acoes moram la. Enter e clique abrem, como em qualquer link; abrir em
 * outra aba tambem funciona.
 */
export function TaskCard({ task, travando, statusDe, notas, aberta }: TaskCardProps) {
  const bloqueada = task.bloqueada;

  // Quem trava: dependencia carregada e ainda nao concluida. A que esta fora
  // da lista (filtro de bloco ou responsavel) pode travar ou nao -- o
  // `bloqueada` do backend sabe, o board nao. Ela aparece como "talvez",
  // nunca como certeza.
  const travadaPor = task.depende_de.filter((outra) => {
    const status = statusDe.get(outra);
    return status !== undefined && status !== "concluida";
  });
  const foraDaLista = task.depende_de.filter((outra) => !statusDe.has(outra));

  const total = task.criterios.length;
  const provados = task.criterios.filter((c) => c.evidencia_id !== null).length;
  const provada = total > 0 && provados === total;

  const idTitulo = `task-${task.id}-titulo`;
  const idMeta = `task-${task.id}-meta`;

  return (
    <Link
      // Alvo do link "ver o card no board" do war room (/#task-N).
      id={`task-${task.id}`}
      href={hrefDaTask(task.id)}
      scroll={false}
      aria-labelledby={idTitulo}
      aria-describedby={idMeta}
      aria-current={aberta ? "true" : undefined}
      className={`relative block scroll-mt-4 overflow-hidden rounded-[10px] border bg-superficie py-3 pr-3.5 pl-4 shadow-sm hover:border-linha-campo ${
        aberta ? "border-marca-forte ring-1 ring-marca-forte" : bloqueada ? "border-pedra-forte" : "border-linha"
      }`}
    >
      {/* Barra da prioridade: decorativa, o rotulo escrito vai nos metadados. */}
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${BARRA_PRIORIDADE[task.prioridade]}`} />

      <h3 id={idTitulo} className="text-base font-medium text-tinta">
        {/* Espaco de verdade, e nao margem: o leitor de tela le "#2Fixture" colado. */}
        <span className="text-tinta-suave">#{task.id}</span>{" "}
        {task.titulo}
      </h3>

      {bloqueada && (
        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded bg-pedra pedra-listrada px-2 py-1 text-xs font-medium text-tinta">
          <Cadeado tamanho={14} className="shrink-0" />
          <span>{textoTravada(travadaPor, foraDaLista)}</span>
        </p>
      )}

      {total > 0 && (
        // A barra e o desenho; o "2/3 criterios" dos metadados e o que se le.
        <div aria-hidden className="mt-2.5 h-1 overflow-hidden rounded-full bg-linha">
          <div className="h-full rounded-full bg-sucesso" style={{ width: `${(provados / total) * 100}%` }} />
        </div>
      )}

      <p id={idMeta} className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-tinta-suave">
        <span className="inline-flex items-center gap-1">
          <span aria-hidden className={`size-2 rounded-full ${BARRA_PRIORIDADE[task.prioridade]}`} />
          <span className="sr-only">prioridade </span>
          {task.prioridade}
        </span>
        <span>
          <span className="sr-only">estimativa </span>
          {task.estimativa}
        </span>
        {provada ? (
          // Selo: todo criterio tem prova ligada. E o unico lugar frio do
          // card, de proposito (docs/visual.md).
          <Etiqueta tom="sucesso" title="Todo criterio tem evidencia ligada">
            <Check tamanho={12} />
            Com prova
          </Etiqueta>
        ) : (
          total > 0 && (
            <span>
              {provados}/{total} criterios
            </span>
          )
        )}
        {task.concluida_sem_evidencia && (
          // O CLAUDE.md pede que apareca no card: concluir sem prova e o que
          // o humano PODE fazer, e a marca informa quem le depois.
          <Etiqueta tom="aviso" title="Concluida com criterio sem evidencia ligada (ou sem criterio)">
            <Alerta tamanho={12} />
            sem evidencia
          </Etiqueta>
        )}
        {task.criterios_alterados_apos_inicio.length > 0 && (
          // Como o "sem evidencia": mudar o combinado com a task andando e
          // permitido ao humano, e o board inteiro precisa ver que houve.
          <Etiqueta
            tom="aviso"
            title={task.criterios_alterados_apos_inicio.map((a) => `${a.acao}: ${a.antes ?? "-"} -> ${a.depois ?? "-"}`).join("\n")}
          >
            criterio alterado
          </Etiqueta>
        )}
        {travando > 0 && <span>trava {travando}</span>}
        {notas.length > 0 && (
          <span>
            {notas.length} nota{notas.length > 1 ? "s" : ""}
          </span>
        )}
        {task.responsavel && (
          <span className="ml-auto">
            <Avatar nome={task.responsavel} className="size-6" />
          </span>
        )}
      </p>
    </Link>
  );
}
