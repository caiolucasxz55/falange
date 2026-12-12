"use client";

import { useEffect, useState } from "react";

import { TaskCard } from "@/components/TaskCard";
import { listarNotas, listarTasks, mensagemDoErro } from "@/lib/api";
import { type FiltrosTask, type Nota, STATUS, type Status, type Task } from "@/types/task";

const ROTULO_COLUNA: Record<Status, string> = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  concluida: "Concluida",
};

const INTERVALO_POLLING = 15_000;

// O resultado guarda a chave dos filtros que o produziu. "Carregando" e
// derivado disso, em vez de um setState sincrono no efeito (que a regra
// react-hooks/set-state-in-effect proibe). Como o polling nao muda a chave,
// ele atualiza a lista sem piscar.
type Resultado =
  | { chave: string; tipo: "ok"; tasks: Task[]; notas: Nota[] }
  | { chave: string; tipo: "erro"; mensagem: string };

interface BoardProps {
  filtros: FiltrosTask;
  /** Muda para forcar nova busca (task criada, botao recarregar, polling). */
  versao: number;
  onRecarregar: () => void;
}

/** Board de 3 colunas por status. Busca no backend e executa as acoes. */
export function Board({ filtros, versao, onRecarregar }: BoardProps) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const chave = JSON.stringify(filtros);

  useEffect(() => {
    let ativo = true; // descarta resposta de uma busca ja substituida
    // As notas abertas alimentam o contador no card da task.
    Promise.all([listarTasks(filtros), listarNotas(false)])
      .then(([tasks, notas]) => {
        if (ativo) setResultado({ chave, tipo: "ok", tasks, notas });
      })
      .catch((erro: unknown) => {
        if (ativo) setResultado({ chave, tipo: "erro", mensagem: mensagemDoErro(erro) });
      });
    return () => {
      ativo = false;
    };
  }, [chave, filtros, versao]);

  useEffect(() => {
    const id = setInterval(() => {
      // Aba escondida nao gasta requisicao.
      if (document.visibilityState === "visible") onRecarregar();
    }, INTERVALO_POLLING);
    return () => clearInterval(id);
  }, [onRecarregar]);

  const carregando = resultado === null || resultado.chave !== chave;
  const tasks = resultado?.tipo === "ok" ? resultado.tasks : [];

  // Notas abertas por task, para o card mostrar o que esta pendente nela.
  const notasPorTask = new Map<number, Nota[]>();
  for (const nota of resultado?.tipo === "ok" ? resultado.notas : []) {
    if (nota.task_id !== null) {
      notasPorTask.set(nota.task_id, [...(notasPorTask.get(nota.task_id) ?? []), nota]);
    }
  }

  // Quantas tasks cada uma esta travando. Vem do backend, que conta sobre o
  // grafo do projeto inteiro: contar aqui so veria o que foi carregado, e o
  // filtro de bloco ou responsavel esconderia dependentes.
  const travando = new Map<number, number>();
  for (const task of tasks) {
    if (task.travando.length > 0) travando.set(task.id, task.travando.length);
  }

  function substituir(atualizada: Task) {
    setResultado((atual) =>
      atual?.tipo === "ok"
        ? {
            ...atual,
            tasks: atual.tasks.map((t) => (t.id === atualizada.id ? atualizada : t)),
          }
        : atual,
    );
  }

  function remover(taskId: number) {
    setResultado((atual) =>
      atual?.tipo === "ok"
        ? { ...atual, tasks: atual.tasks.filter((t) => t.id !== taskId) }
        : atual,
    );
  }

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-tinta">
          Tasks
          {resultado?.tipo === "ok" && (
            <span className="ml-2 text-sm font-normal text-tinta-suave">
              ({resultado.tasks.length})
            </span>
          )}
        </h2>
        <button
          type="button"
          onClick={onRecarregar}
          className="rounded border border-linha bg-superficie px-3 py-1 text-sm text-tinta hover:bg-superficie-2"
        >
          Recarregar
        </button>
      </div>

      {resultado?.tipo === "erro" && (
        <p className="mb-3 rounded border border-perigo-linha bg-perigo-fundo p-3 text-sm text-perigo">
          Nao foi possivel carregar as tasks: {resultado.mensagem}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {STATUS.map((status) => {
          // O backend ja devolve por prioridade; filtrar preserva a ordem.
          const daColuna = tasks.filter((t) => t.status === status);
          return (
            <div key={status} className="rounded bg-superficie-2 p-2">
              <h3 className="mb-2 px-1 text-sm font-medium text-tinta">
                {ROTULO_COLUNA[status]}
                <span className="ml-1 text-tinta-suave">({daColuna.length})</span>
              </h3>
              <div className="space-y-2">
                {daColuna.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    travando={travando.get(task.id) ?? 0}
                    notas={notasPorTask.get(task.id) ?? []}
                    onAtualizada={substituir}
                    onApagada={remover}
                  />
                ))}
                {daColuna.length === 0 && (
                  <p className="px-1 py-4 text-center text-xs text-tinta-suave">
                    {carregando ? "Carregando..." : "Nenhuma task"}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
