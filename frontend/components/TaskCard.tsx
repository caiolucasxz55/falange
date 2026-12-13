"use client";

import { useState } from "react";

import { Alerta, Cadeado, Check } from "@/components/icones";
import { useSessao } from "@/components/SessaoProvider";
import { TaskCardEdicao } from "@/components/TaskCardEdicao";
import {
  adicionarDependencia,
  apagarTask,
  editarTask,
  mensagemDoErro,
  mudarStatus,
  removerDependencia,
} from "@/lib/api";
import {
  diasDesde,
  type EdicaoTask,
  type Nota,
  type Prioridade,
  STATUS,
  type Status,
  type Task,
} from "@/types/task";

const ROTULO_STATUS: Record<Status, string> = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  concluida: "Concluida",
};

// Cor por prioridade: mais quente, mais urgente. Vai na barra lateral do
// card e no rotulo ao lado do titulo: a cor nunca anda sem a palavra.
// Um mapa so para a barra e o rotulo: nao podem divergir de cor. O
// `text-tinta` vai junto do fundo para o checar-cores medir o par.
const ESTILO_PRIORIDADE: Record<Prioridade, string> = {
  alta: "bg-prioridade-alta text-tinta",
  media: "bg-prioridade-media text-tinta",
  baixa: "bg-prioridade-baixa text-tinta",
};

const ids = (lista: number[]) => lista.map((outra) => `#${outra}`).join(", ");

/**
 * "travada por #x". So se afirma o que se sabe: a dependencia carregada e
 * aberta trava com certeza. A que esta fora da lista (filtro) nao tem status
 * aqui; mas se nenhuma carregada trava e o backend diz `bloqueada`, alguma
 * de fora trava -- e se for uma so, e ela.
 */
function textoTravada(travadaPor: number[], fora: number[]): string {
  if (travadaPor.length > 0) {
    const talvez = fora.length > 0 ? `, e talvez ${ids(fora)} (fora da lista)` : "";
    return `travada por ${ids(travadaPor)}${talvez}`;
  }
  if (fora.length === 1) return `travada por ${ids(fora)} (fora da lista)`;
  if (fora.length > 1) return `travada por uma destas, fora da lista: ${ids(fora)}`;
  return "travada"; // lista desatualizada: o proximo polling acerta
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
  onAtualizada: (task: Task) => void;
  onApagada: (taskId: number) => void;
}

/** Card do board: exibe a task e executa as acoes sobre ela. */
export function TaskCard({
  task,
  travando,
  statusDe,
  notas,
  onAtualizada,
  onApagada,
}: TaskCardProps) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);

  // Esconder nao e autorizar: a API recusa de todo jeito. Isto so evita
  // oferecer botao que ja se sabe que vai dar 403.
  const { pode, eu } = useSessao();
  const podeStatus = pode("mudar_status_task");
  const podeEditar = pode("editar_task");
  const podeBloqueio = pode("marcar_bloqueio");
  // Quem apaga so o proprio precisa ser o autor da task.
  const podeApagar =
    pode("apagar_task") ||
    (pode("apagar_task_propria") &&
      task.autor_id !== null &&
      task.autor_id === eu?.usuario?.id);
  const [bloqueando, setBloqueando] = useState(false);
  const [idBloqueadora, setIdBloqueadora] = useState("");
  const [verNotas, setVerNotas] = useState(false);

  const bloqueada = task.bloqueada;
  const posicao = STATUS.indexOf(task.status);

  // Quem trava: dependencia carregada e ainda nao concluida. A que esta fora
  // da lista (filtro de bloco ou responsavel) pode travar ou nao -- o
  // `bloqueada` do backend sabe, o board nao. Ela aparece como "talvez",
  // nunca como certeza.
  const travadaPor = task.depende_de.filter((outra) => {
    const status = statusDe.get(outra);
    return status !== undefined && status !== "concluida";
  });
  const foraDaLista = task.depende_de.filter((outra) => !statusDe.has(outra));

  const provados = task.criterios.filter((c) => c.evidencia_id !== null).length;
  const provada = task.criterios.length > 0 && provados === task.criterios.length;

  /** Roda uma acao da API mantendo o erro dentro deste card. */
  async function executar(acao: () => Promise<void>) {
    setOcupado(true);
    setErro(null);
    try {
      await acao();
    } catch (e: unknown) {
      setErro(mensagemDoErro(e));
    } finally {
      setOcupado(false);
    }
  }

  const moverPara = (destino: Status) =>
    executar(async () => onAtualizada(await mudarStatus(task.id, destino)));

  const salvarEdicao = (campos: EdicaoTask) =>
    executar(async () => {
      onAtualizada(await editarTask(task.id, campos));
      setEditando(false);
    });

  const aplicarBloqueio = () =>
    executar(async () => {
      const alvo = Number(idBloqueadora);
      if (!Number.isInteger(alvo) || alvo <= 0) {
        setErro("informe o numero de uma task, ex.: 7");
        return;
      }
      onAtualizada(await adicionarDependencia(task.id, alvo));
      setBloqueando(false);
      setIdBloqueadora("");
    });

  // Uma por vez: com N:N, "desbloquear" sem dizer qual seria ambiguo.
  const soltarDe = (outra: number) =>
    executar(async () =>
      onAtualizada(await removerDependencia(task.id, outra)),
    );

  const apagar = () =>
    executar(async () => {
      await apagarTask(task.id);
      onApagada(task.id);
    });

  const botao =
    "rounded border border-linha bg-superficie px-2 py-0.5 text-xs text-tinta hover:bg-superficie-2 disabled:opacity-50";

  return (
    <article
      // Alvo do link "ver o card no board" do war room (/#task-N).
      id={`task-${task.id}`}
      tabIndex={-1}
      className={`relative scroll-mt-4 overflow-hidden rounded border bg-superficie py-3 pr-3 pl-4 ${bloqueada ? "border-pedra-forte" : "border-linha"}`}
    >
      {/* Barra da prioridade: decorativa, o rotulo escrito vai no titulo. */}
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 w-1.5 ${ESTILO_PRIORIDADE[task.prioridade]}`}
      />
      {editando ? (
        <TaskCardEdicao
          task={task}
          salvando={ocupado}
          onSalvar={salvarEdicao}
          onCancelar={() => setEditando(false)}
        />
      ) : (
        <>
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-medium text-tinta">
              <span className="mr-1 text-tinta-suave">#{task.id}</span>
              {task.titulo}
            </h3>
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-medium ${ESTILO_PRIORIDADE[task.prioridade]}`}
            >
              <span className="sr-only">prioridade </span>
              {task.prioridade}
            </span>
          </div>

          {bloqueada && (
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded bg-pedra pedra-listrada px-2 py-1 text-xs font-medium text-tinta">
              <Cadeado tamanho={14} className="shrink-0" />
              <span>{textoTravada(travadaPor, foraDaLista)}</span>
            </p>
          )}

          {task.descricao && (
            <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs text-tinta-suave">
              {task.descricao}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {provada && (
              // Selo: todo criterio tem prova ligada. E o unico lugar frio
              // do card, de proposito (docs/visual.md: sucesso so aparece
              // quando algo deu certo).
              <span
                className="flex items-center gap-1 rounded bg-sucesso px-2 py-0.5 font-medium text-tinta-inversa"
                title="Todo criterio tem evidencia ligada"
              >
                <Check tamanho={12} />
                provada
              </span>
            )}
            {task.concluida_sem_evidencia && (
              // Ambar, nao vermelho: concluir sem prova e o que o humano
              // PODE fazer. A marca informa quem le depois, nao acusa quem
              // fechou.
              <span
                className="flex items-center gap-1 rounded bg-aviso px-2 py-0.5 font-medium text-tinta"
                title="Concluida com criterio sem evidencia ligada (ou sem criterio)"
              >
                <Alerta tamanho={12} />
                concluida sem evidencia
              </span>
            )}
            {task.criterios_alterados_apos_inicio.length > 0 && (
              // Mesma cor do "sem evidencia": mudar o combinado com a task
              // andando e permitido ao humano, e a marca so conta que houve.
              <span
                className="rounded bg-aviso px-2 py-0.5 font-medium text-tinta"
                title={task.criterios_alterados_apos_inicio
                  .map(
                    (a) =>
                      `${a.acao}: ${a.antes ?? "-"} -> ${a.depois ?? "-"}`,
                  )
                  .join("\n")}
              >
                criterio alterado depois do inicio
              </span>
            )}
            <span className="rounded bg-superficie-2 px-2 py-0.5 text-tinta">
              {task.bloco}
            </span>
            <span className="rounded bg-superficie-2 px-2 py-0.5 text-tinta">
              <span className="sr-only">estimativa </span>
              {task.estimativa}
            </span>
            {task.responsavel && (
              <span className="rounded bg-superficie-2 px-2 py-0.5 text-tinta">
                <span className="sr-only">responsavel </span>
                {task.responsavel}
              </span>
            )}
            {task.criterios.length > 0 && (
              <span
                className="rounded bg-superficie-2 px-2 py-0.5 text-tinta"
                title="criterios com evidencia ligada"
              >
                <span className="text-tinta-suave">criterios </span>
                {provados}/{task.criterios.length}
              </span>
            )}
            {travando > 0 && (
              <span className="rounded bg-aviso px-2 py-0.5 text-tinta">
                travando {travando}
              </span>
            )}
            {notas.length > 0 && (
              <button
                type="button"
                onClick={() => setVerNotas((v) => !v)}
                className="rounded bg-linha px-2 py-0.5 text-tinta hover:bg-superficie-2"
              >
                {notas.length} nota{notas.length > 1 ? "s" : ""}
              </button>
            )}
            <span className="text-tinta-suave">ha {diasDesde(task.criada_em)}d</span>
          </div>

          {task.criterios.length > 0 && (
            <ul className="mt-2 space-y-1">
              {task.criterios.map((criterio) => {
                // A prova e o que conta. `cumprido_em` diz QUANDO, e some
                // junto com a evidencia -- mas se um dia divergirem, quem
                // manda e ter prova.
                const cumprido = criterio.evidencia_id !== null;
                return (
                  <li
                    key={criterio.id}
                    className="flex items-start gap-1.5 text-xs text-tinta-suave"
                  >
                    {/*
                      Quadradinho, nao <input type="checkbox">: nao e campo.
                      Quem marca criterio e a evidencia, no backend -- um
                      checkbox convidaria a clicar e nada aconteceria. A borda
                      e linha-campo: vazio, o contorno e o que diz "sem prova".
                    */}
                    <span
                      aria-hidden
                      className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                        cumprido
                          ? "border-sucesso bg-sucesso text-tinta-inversa"
                          : "border-linha-campo"
                      }`}
                    >
                      {cumprido && <Check tamanho={10} strokeWidth={3} />}
                    </span>
                    {/*
                      Sem riscar: riscado le como "cancelado" e tira contraste
                      justo do que foi provado. Quem diz "cumprido" e o check.
                    */}
                    <span
                      title={
                        cumprido
                          ? `verificado pela evidencia #${criterio.evidencia_id}`
                          : "sem evidencia"
                      }
                    >
                      <span className="sr-only">{cumprido ? "provado: " : "sem prova: "}</span>
                      {criterio.texto}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {task.depende_de.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-tinta-suave">depende de</span>
              {task.depende_de.map((outra) => (
                <span
                  key={outra}
                  className="flex items-center gap-1 rounded bg-superficie-2 px-2 py-0.5 text-tinta"
                >
                  #{outra}
                  {podeBloqueio && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => soltarDe(outra)}
                      className="text-tinta-suave hover:text-perigo disabled:opacity-50"
                      aria-label={`Soltar #${task.id} de #${outra}`}
                      title="soltar"
                    >
                      &times;
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}

          {verNotas && notas.length > 0 && (
            <ul className="mt-2 space-y-1 rounded bg-superficie-2 p-2">
              {notas.map((nota) => (
                <li key={nota.id} className="text-xs text-tinta">
                  {nota.texto}
                  {nota.autor && <span className="text-tinta-suave"> - {nota.autor}</span>}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-linha pt-2">
            {podeStatus && posicao > 0 && (
              <button
                type="button"
                className={botao}
                disabled={ocupado}
                onClick={() => moverPara(STATUS[posicao - 1])}
              >
                &larr; {ROTULO_STATUS[STATUS[posicao - 1]]}
              </button>
            )}
            {podeStatus && posicao < STATUS.length - 1 && (
              <button
                type="button"
                className={botao}
                disabled={ocupado}
                onClick={() => moverPara(STATUS[posicao + 1])}
              >
                {ROTULO_STATUS[STATUS[posicao + 1]]} &rarr;
              </button>
            )}
            {podeEditar && (
              <button
                type="button"
                className={botao}
                disabled={ocupado}
                onClick={() => setEditando(true)}
              >
                Editar
              </button>
            )}
            {podeBloqueio && (
              <button
                type="button"
                className={botao}
                disabled={ocupado}
                onClick={() => setBloqueando((v) => !v)}
              >
                Depende de...
              </button>
            )}
            {podeApagar && (
              <button
                type="button"
                className={botao}
                disabled={ocupado}
                onClick={() => setConfirmandoExclusao(true)}
              >
                Apagar
              </button>
            )}
          </div>

          {bloqueando && (
            <div className="mt-2 flex items-center gap-2">
              <input
                inputMode="numeric"
                placeholder="esperar por #"
                value={idBloqueadora}
                onChange={(e) => setIdBloqueadora(e.target.value)}
                className="w-32 rounded border border-linha-campo px-2 py-1 text-xs"
                aria-label="Id da task de quem esta depende"
              />
              <button
                type="button"
                className={botao}
                disabled={ocupado}
                onClick={aplicarBloqueio}
              >
                Confirmar
              </button>
            </div>
          )}

          {confirmandoExclusao && (
            <div className="mt-2 flex items-center gap-2 rounded bg-perigo-fundo p-2 text-xs text-perigo">
              <span>Apagar #{task.id}?</span>
              <button
                type="button"
                className="rounded bg-perigo px-2 py-0.5 font-medium text-tinta-inversa hover:bg-perigo/90 disabled:opacity-50"
                disabled={ocupado}
                onClick={apagar}
              >
                {ocupado ? "Apagando..." : "Sim, apagar"}
              </button>
              <button
                type="button"
                className={botao}
                disabled={ocupado}
                onClick={() => setConfirmandoExclusao(false)}
              >
                Cancelar
              </button>
            </div>
          )}
        </>
      )}

      {erro && (
        <p className="mt-2 rounded border border-perigo-linha bg-perigo-fundo p-2 text-xs text-perigo">
          {erro}
        </p>
      )}
    </article>
  );
}
