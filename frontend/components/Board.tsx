"use client";

import { useEffect, useRef, useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { ErroDeCarga } from "@/components/Estados";
import { Vazio } from "@/components/ui/Vazio";
import { useSessao } from "@/components/SessaoProvider";
import { esconderPassos, PrimeirosPassos, passosEscondidos } from "@/components/PrimeirosPassos";
import { TaskCard } from "@/components/TaskCard";
import { Botao } from "@/components/ui/Botao";
import { listarTasks, mensagemDoErro } from "@/lib/api";
import { type FiltrosTask, type Nota, STATUS, type Status, type Task } from "@/types/task";

const ROTULO_COLUNA: Record<Status, string> = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  concluida: "Concluida",
};

/**
 * Coluna vazia diz o que vai nela e por onde se chega la -- hoje, pelo painel
 * de detalhe da task. Quem nao escreve (leitor) ve so o que falta: apontar um
 * caminho que ele nao tem nao ajuda.
 */
export function vazio(status: Status, comFiltro: boolean, cria: boolean, move: boolean): string {
  if (comFiltro) return "Nenhuma task com esses filtros. Limpe os filtros para ver a coluna inteira.";
  if (status === "aberta") {
    return cria
      ? "Fila vazia: aqui ficam as tasks esperando para comecar. Crie a proxima em Nova task."
      : "Fila vazia: nada esperando para comecar.";
  }
  if (status === "em_andamento") {
    return move
      ? "Nada em andamento: aqui fica o que alguem comecou. Abra uma task aberta e mude o status para Em andamento."
      : "Nada em andamento: ninguem comecou uma task ainda.";
  }
  return move
    ? "Nada concluido ainda. Para concluir, abra a task e mude o status: concluir pede prova em cada criterio."
    : "Nada concluido ainda.";
}

/** "Atualizado agora" ate um minuto; depois "ha N min". */
export function textoAtualizado(em: number, agora: number): string {
  const minutos = Math.floor((agora - em) / 60_000);
  return minutos < 1 ? "Atualizado agora" : `Atualizado ha ${minutos} min`;
}

/** Tres cartoes cinza no lugar dos de verdade, enquanto a busca nao volta. */
function Esqueleto() {
  return (
    <div aria-hidden="true" className="space-y-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded border border-linha bg-superficie p-3 motion-safe:animate-pulse">
          <div className="h-3 w-3/4 rounded bg-linha" />
          <div className="mt-2 h-2 w-full rounded bg-superficie-2" />
          <div className="mt-1 h-2 w-2/3 rounded bg-superficie-2" />
          <div className="mt-3 flex gap-1.5">
            <div className="h-4 w-10 rounded bg-linha" />
            <div className="h-4 w-14 rounded bg-linha" />
          </div>
        </div>
      ))}
    </div>
  );
}

// O resultado guarda a chave dos filtros que o produziu. "Carregando" e
// derivado disso, em vez de um setState sincrono no efeito (que a regra
// react-hooks/set-state-in-effect proibe). Como o polling nao muda a chave,
// ele atualiza a lista sem piscar.
type Resultado =
  | { chave: string; tipo: "ok"; tasks: Task[] }
  | { chave: string; tipo: "erro"; mensagem: string };

interface BoardProps {
  filtros: FiltrosTask;
  /** Muda para forcar nova busca (task criada, botao recarregar, polling). */
  versao: number;
  onRecarregar: () => void;
  /** A task aberta no painel de detalhe, para o card dela se marcar. */
  aberta: number | null;
}

/**
 * Board de 3 colunas por status. So mostra: as acoes sobre uma task moram no
 * painel de detalhe, que pede a busca de novo quando mexe em algo.
 */
export function Board({ filtros, versao, onRecarregar, aberta }: BoardProps) {
  const { pode } = useSessao();
  const { notasAbertas, falhaNotas } = useAtualizacao();
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // Ultima leitura que deu certo, por filtro: o polling que falha nao zera o
  // "ha N min", e a leitura de um filtro nao fala pela de outro.
  const [ultimaLeitura, setUltimaLeitura] = useState<{ chave: string; em: number } | null>(null);
  const chave = JSON.stringify(filtros);

  useEffect(() => {
    let ativo = true; // descarta resposta de uma busca ja substituida
    listarTasks(filtros)
      .then((tasks) => {
        if (!ativo) return;
        setResultado({ chave, tipo: "ok", tasks });
        setUltimaLeitura({ chave, em: Date.now() });
      })
      .catch((erro: unknown) => {
        if (ativo) setResultado({ chave, tipo: "erro", mensagem: mensagemDoErro(erro) });
      });
    return () => {
      ativo = false;
    };
  }, [chave, filtros, versao]);

  const carregando = resultado === null || resultado.chave !== chave;

  // O relogio do indicador: "ha N min" anda sozinho, mesmo sem busca nova
  // (aba que perdeu a rede segue dizendo ha quanto tempo foi a ultima).
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Chegou por /#task-N (o war room manda para ca): o navegador rolaria
  // sozinho, mas o card so existe depois da busca. Uma vez por chegada.
  const rolouAte = useRef<string | null>(null);
  useEffect(() => {
    if (resultado?.tipo !== "ok") return;
    const alvo = window.location.hash;
    if (!/^#task-\d+$/.test(alvo) || rolouAte.current === alvo) return;
    // Tentou na chegada: achando ou nao, nao tenta de novo. Senao o card
    // escondido por filtro faria a tela pular quando reaparecesse.
    rolouAte.current = alvo;
    const card = document.getElementById(alvo.slice(1));
    if (!card) return;
    card.scrollIntoView({ block: "center" });
    card.focus({ preventScroll: true });
  }, [resultado]);
  // Mesma regra do listarTasks: valor so de espacos nao vira filtro.
  const comFiltro = Object.values(filtros).some((v) => typeof v === "string" && v.trim() !== "");
  const cria = pode("criar_task");
  const move = pode("mudar_status_task");

  // Limpa o erro antes de buscar de novo: o esqueleto aparece e a pessoa ve
  // que o clique fez algo, mesmo que a busca falhe outra vez.
  function tentarDeNovo() {
    setResultado(null);
    onRecarregar();
  }
  const tasks = resultado?.tipo === "ok" ? resultado.tasks : [];
  // Sem filtro e sem task nenhuma: o projeto esta vazio, nao a busca.
  const projetoVazio = !carregando && resultado?.tipo === "ok" && tasks.length === 0 && !comFiltro;
  const [escondidos, setEscondidos] = useState(passosEscondidos);

  // Notas abertas por task, para o card mostrar o que esta pendente nela.
  // A lista vem do provider (a mesma do contador do cabecalho), buscada a
  // cada `versao` como as tasks.
  const notasPorTask = new Map<number, Nota[]>();
  for (const nota of notasAbertas ?? []) {
    if (nota.task_id !== null) {
      notasPorTask.set(nota.task_id, [...(notasPorTask.get(nota.task_id) ?? []), nota]);
    }
  }

  // O status de cada uma, para o card dizer qual dependencia ainda trava.
  const statusDe = new Map<number, Task["status"]>();
  for (const task of tasks) statusDe.set(task.id, task.status);

  // Quantas tasks cada uma esta travando DE FATO: o `esperando` do backend,
  // que olha o projeto inteiro. Contar aqui so veria o que foi carregado, e
  // o filtro de bloco ou responsavel esconderia (ou faria contar) dependente.
  const travando = new Map<number, number>();
  for (const task of tasks) {
    if (task.esperando.length > 0) travando.set(task.id, task.esperando.length);
  }

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        {/* Alvo do foco quando o painel fecha e o card da task nao esta na tela. */}
        <h2 id="titulo-tasks" tabIndex={-1} className="text-lg font-semibold text-tinta outline-none">
          Tasks
          {/* O espaco antes do numero e texto: margem nao chega ao leitor de tela. */}
          {resultado?.tipo === "ok" && !carregando && (
            <>
              {" "}
              <span className="ml-1 text-sm font-normal text-tinta-suave">({resultado.tasks.length})</span>
            </>
          )}
        </h2>
        <div className="flex items-center gap-3">
          {/* So sobre o filtro que esta na tela: trocando de filtro, a leitura
              anterior nao fala pela nova. Depois de uma falha, segue dizendo
              de quando e a ultima que deu certo. */}
          {ultimaLeitura !== null && ultimaLeitura.chave === chave && !carregando && (
            <span className="text-sm text-tinta-suave" title="A lista atualiza sozinha a cada 15s enquanto a aba estiver visivel.">
              {textoAtualizado(ultimaLeitura.em, Math.max(agora, ultimaLeitura.em))}
            </span>
          )}
          <Botao onClick={onRecarregar}>Recarregar</Botao>
        </div>
      </div>

      {resultado?.tipo === "erro" && !carregando && (
        <ErroDeCarga
          className="mb-3"
          mensagem={`Nao foi possivel carregar as tasks: ${resultado.mensagem}`}
          onTentar={tentarDeNovo}
        />
      )}
      {falhaNotas && (
        <ErroDeCarga
          className="mb-3"
          mensagem="Nao foi possivel carregar as notas abertas: os cards estao sem o contador de notas."
          onTentar={onRecarregar}
        />
      )}

      {projetoVazio && !escondidos ? (
        // Projeto sem task nenhuma: tres colunas vazias nao dizem por onde
        // comecar. Os primeiros passos dizem, e escondidos voltam em /ajuda.
        <PrimeirosPassos
          versao={versao}
          onEsconder={() => {
            esconderPassos(true);
            setEscondidos(true);
          }}
        />
      ) : (
        <>
        {/* No celular as colunas ficam lado a lado e rolam na horizontal: uma
            embaixo da outra, a coluna Concluida ficava a metros de rolagem. */}
        <div
          aria-busy={carregando}
          // Largura minima por coluna: com o painel de detalhe aberto ao lado, o
          // board encolhe e rola dentro dele, sem card espremido nem coberto.
          className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-[repeat(3,minmax(13rem,1fr))] md:px-0"
        >
          {STATUS.map((status) => {
            // O backend ja devolve por prioridade; filtrar preserva a ordem.
            const daColuna = tasks.filter((t) => t.status === status);
            return (
              <div
                key={status}
                className="w-[18rem] shrink-0 snap-start rounded-xl bg-superficie-2 p-2 md:w-auto"
              >
                <h3 className="mb-2 px-1 text-base font-semibold text-tinta">
                  {ROTULO_COLUNA[status]}
                  {/* Contagem so com dado: no erro, "(0)" diria "vazio". */}
                  {!carregando && resultado?.tipo === "ok" && (
                    <>
                      {" "}
                      <span className="text-tinta-suave">({daColuna.length})</span>
                    </>
                  )}
                </h3>
                <div className="space-y-2">
                  {daColuna.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      travando={travando.get(task.id) ?? 0}
                      statusDe={statusDe}
                      notas={notasPorTask.get(task.id) ?? []}
                      aberta={task.id === aberta}
                    />
                  ))}
                  {carregando && daColuna.length === 0 && <Esqueleto />}
                  {!carregando && daColuna.length === 0 && resultado?.tipo === "ok" && (
                    <Vazio className="px-1 py-4 text-center">
                      {vazio(status, comFiltro, cria, move)}
                    </Vazio>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        </>
      )}
    </section>
  );
}
