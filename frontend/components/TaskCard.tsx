"use client";

import { useState } from "react";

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

// Cor por prioridade: mais quente, mais urgente. Fundo da paleta leva
// texto tinta, e o rotulo vai escrito sempre (cor nunca anda sozinha).
const ESTILO_PRIORIDADE: Record<Prioridade, string> = {
  alta: "bg-prioridade-alta text-tinta",
  media: "bg-prioridade-media text-tinta",
  baixa: "bg-prioridade-baixa text-tinta",
};

interface TaskCardProps {
  task: Task;
  /** Quantas tasks carregadas esta aqui esta travando. */
  travando: number;
  /** Notas abertas ligadas a esta task. */
  notas: Nota[];
  onAtualizada: (task: Task) => void;
  onApagada: (taskId: number) => void;
}

/** Card do board: exibe a task e executa as acoes sobre ela. */
export function TaskCard({
  task,
  travando,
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
      className={`rounded border bg-superficie p-3 ${bloqueada ? "border-pedra-forte" : "border-linha"}`}
    >
      {editando ? (
        <TaskCardEdicao
          task={task}
          salvando={ocupado}
          onSalvar={salvarEdicao}
          onCancelar={() => setEditando(false)}
        />
      ) : (
        <>
          <h3 className="text-sm font-medium text-tinta">
            <span className="mr-1 text-tinta-suave">#{task.id}</span>
            {task.titulo}
          </h3>

          {task.descricao && (
            <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs text-tinta-suave">
              {task.descricao}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {bloqueada && (
              <span className="rounded bg-pedra px-2 py-0.5 font-medium text-tinta">
                Bloqueada
              </span>
            )}
            {task.concluida_sem_evidencia && (
              // Ambar, nao vermelho: concluir sem prova e o que o humano
              // PODE fazer. A marca informa quem le depois, nao acusa quem
              // fechou.
              <span
                className="rounded bg-aviso px-2 py-0.5 font-medium text-tinta"
                title="Nenhum criterio foi ligado a uma evidencia"
              >
                sem evidencia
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
            <span
              className={`rounded px-2 py-0.5 font-medium ${ESTILO_PRIORIDADE[task.prioridade]}`}
            >
              {task.prioridade}
            </span>
            <span className="rounded bg-superficie-2 px-2 py-0.5 text-tinta">
              {task.estimativa}
            </span>
            <span className="rounded bg-superficie-2 px-2 py-0.5 text-tinta">
              {task.bloco}
            </span>
            {task.responsavel && (
              <span className="rounded bg-superficie-2 px-2 py-0.5 text-tinta">
                {task.responsavel}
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
                      className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] leading-none ${
                        cumprido
                          ? "border-sucesso bg-sucesso text-tinta-inversa"
                          : "border-linha-campo"
                      }`}
                    >
                      {cumprido ? "✓" : ""}
                    </span>
                    <span
                      className={cumprido ? "text-tinta-suave line-through" : ""}
                      title={
                        cumprido
                          ? `verificado pela evidencia #${criterio.evidencia_id}`
                          : "sem evidencia"
                      }
                    >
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
