"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { ErroDeCarga } from "@/components/Estados";
import { Check } from "@/components/icones";
import { AvisoMarcos, marcoDoSelect, OpcoesMarco, useMarcos } from "@/components/SeletorMarco";
import { useSessao } from "@/components/SessaoProvider";
import { hrefDaTask } from "@/components/TaskCard";
import { TaskCardEdicao } from "@/components/TaskCardEdicao";
import { Abas } from "@/components/ui/Abas";
import { Botao } from "@/components/ui/Botao";
import { BotaoIcone } from "@/components/ui/BotaoIcone";
import { Entrada, Escolha } from "@/components/ui/Campo";
import { Dialogo } from "@/components/ui/Dialogo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Menu } from "@/components/ui/Menu";
import { Segmentado } from "@/components/ui/Segmentado";
import { Vazio } from "@/components/ui/Vazio";
import { DicaTermo } from "@/components/DicaTermo";
import {
  adicionarDependencia,
  ApiError,
  apagarTask,
  editarTask,
  listarEvidencias,
  listarTasks,
  mensagemDoErro,
  mudarStatus,
  removerDependencia,
  verCalibracao,
  verTask,
} from "@/lib/api";
import {
  BLOCOS,
  type Calibracao,
  diasDesde,
  type EdicaoTask,
  ESTIMATIVAS,
  type Estimativa,
  type Evidencia,
  isBloco,
  isEstimativa,
  isPrioridade,
  PRIORIDADES,
  STATUS,
  type Status,
  type Task,
} from "@/types/task";

const ROTULO_STATUS: Record<Status, string> = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  concluida: "Concluida",
};

const dias = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dia${n === 1 ? "" : "s"}`;

/**
 * "M - 1,5 a 4 dias (neste projeto: 2 dias, n=6)". A faixa e o que a classe
 * promete; o parentese e o que ela valeu aqui, do bloco quando o bloco tem
 * amostra, senao do projeto. Sem amostra, diz que nao ha -- nao inventa.
 */
export function textoEstimativa(estimativa: Estimativa, bloco: string, calibracao: Calibracao | null): string {
  const classe = calibracao?.por_estimativa[estimativa];
  if (!classe) return estimativa;
  const { minimo_dias: min, maximo_dias: max } = classe.faixa;
  const faixa =
    min === null && max !== null ? `ate ${dias(max)}` : max === null && min !== null ? `mais de ${dias(min)}` : min !== null && max !== null ? `${min.toLocaleString("pt-BR")} a ${dias(max)}` : "";
  const minima = calibracao?.amostra_minima ?? 5;
  const doBloco = calibracao?.por_bloco[bloco]?.[estimativa];
  const amostra = doBloco && doBloco.n >= minima && doBloco.mediana_dias !== null ? { ...doBloco, onde: `em ${bloco}` } : classe.n >= minima && classe.mediana_dias !== null ? { ...classe, onde: "neste projeto" } : null;
  const pratica = amostra ? `${amostra.onde}: ${dias(amostra.mediana_dias as number)}, n=${amostra.n}` : "sem amostra neste projeto ainda";
  return `${estimativa}${faixa ? ` - ${faixa}` : ""} (${pratica})`;
}

/** "#3, #5 e #9" */
function lista(itens: ReactNode[]): ReactNode {
  return itens.map((item, i) => (
    <span key={i}>
      {i > 0 && (i === itens.length - 1 ? " e " : ", ")}
      {item}
    </span>
  ));
}

type Dados =
  | { tipo: "carregando" }
  | {
      tipo: "ok";
      task: Task;
      evidencias: Evidencia[];
      todas: Map<number, Task>;
      calibracao: Calibracao | null;
      /** A ultima atualizacao em segundo plano falhou: o que se ve e a leitura anterior. */
      atrasado: boolean;
    }
  | { tipo: "sumiu" }
  | { tipo: "erro"; mensagem: string };

interface PainelTaskProps {
  taskId: number;
  onFechar: () => void;
}

/**
 * O detalhe de uma task, a direita do board: tudo o que o card tinha de
 * acao mora aqui. Do xl para cima e uma coluna que empurra o board; abaixo,
 * cobre a tela (no celular, inteira).
 *
 * Busca a task por id, e nao na lista do board: o link copiado abre mesmo
 * que um filtro esconda o card. Acompanha o polling (`versao`) e, depois de
 * cada acao, pede ao board para buscar de novo.
 */
export function PainelTask({ taskId, onFechar }: PainelTaskProps) {
  const { versao, recarregar } = useAtualizacao();
  const [dados, setDados] = useState<Dados>({ tipo: "carregando" });
  const [tentativa, setTentativa] = useState(0);
  const idTitulo = useId();
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let vivo = true;
    Promise.all([
      verTask(taskId),
      listarEvidencias(taskId),
      // So da nome e status as dependencias: sem ela o painel segue, com os numeros.
      listarTasks().catch(() => [] as Task[]),
      verCalibracao().catch(() => null),
    ])
      .then(([task, evidencias, todas, calibracao]) => {
        if (vivo) {
          setDados({ tipo: "ok", task, evidencias, todas: new Map(todas.map((t) => [t.id, t])), calibracao, atrasado: false });
        }
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        if (e instanceof ApiError && e.status === 404) {
          setDados({ tipo: "sumiu" });
          return;
        }
        // Ja havia uma leitura: um polling que falha nao derruba o painel
        // (nem a edicao em curso nele); so avisa que o que se ve e anterior.
        setDados((atual) => (atual.tipo === "ok" ? { ...atual, atrasado: true } : { tipo: "erro", mensagem: mensagemDoErro(e) }));
      });
    return () => {
      vivo = false;
    };
  }, [taskId, versao, tentativa]);

  // Abriu (ou trocou de task): o foco vai ao titulo, para o leitor de tela
  // anunciar o que abriu e o Tab seguir dali.
  const focou = useRef<number | null>(null);
  useEffect(() => {
    if (dados.tipo === "carregando" || focou.current === taskId) return;
    focou.current = taskId;
    titulo.current?.focus({ preventScroll: true });
  }, [dados.tipo, taskId]);

  return (
    <aside
      aria-labelledby={idTitulo}
      className="fixed inset-0 z-30 overflow-y-auto overscroll-contain bg-superficie sm:left-auto sm:w-[440px] sm:border-l sm:border-linha sm:shadow-lg xl:sticky xl:inset-auto xl:top-4 xl:z-auto xl:max-h-[calc(100dvh-2rem)] xl:shrink-0 xl:rounded-xl xl:border xl:shadow-sm"
    >
      <div className="flex flex-col gap-4 p-5">
        {dados.tipo === "ok" ? (
          <Corpo dados={dados} idTitulo={idTitulo} titulo={titulo} onFechar={onFechar} onMudou={recarregar} />
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <h2 ref={titulo} id={idTitulo} tabIndex={-1} className="text-xl font-semibold text-tinta outline-none">
                Task #{taskId}
              </h2>
              <BotaoIcone rotulo="Fechar detalhe" onClick={onFechar}>
                <span aria-hidden className="text-lg leading-none">
                  &times;
                </span>
              </BotaoIcone>
            </div>
            {dados.tipo === "carregando" && <p className="text-sm text-tinta-suave">Carregando a task...</p>}
            {dados.tipo === "sumiu" && (
              <Vazio>A task #{taskId} nao existe neste projeto. Ela pode ter sido apagada, ou o link e de outro projeto.</Vazio>
            )}
            {dados.tipo === "erro" && (
              <ErroDeCarga mensagem={`Nao foi possivel abrir a task: ${dados.mensagem}`} onTentar={() => setTentativa((n) => n + 1)} />
            )}
          </>
        )}
      </div>
    </aside>
  );
}

interface CorpoProps {
  dados: Extract<Dados, { tipo: "ok" }>;
  idTitulo: string;
  titulo: React.RefObject<HTMLHeadingElement | null>;
  onFechar: () => void;
  onMudou: () => void;
}

function Corpo({ dados, idTitulo, titulo, onFechar, onMudou }: CorpoProps) {
  const { pode, eu } = useSessao();
  const { notasAbertas } = useAtualizacao();
  // A resposta da ultima acao vale so ate chegar a proxima leitura: ela
  // fica presa a leitura sobre a qual foi feita (comparar `atualizada_em`
  // nao serve, porque prova e dependencia nova nao mexem nele).
  const [local, setLocal] = useState<{ base: Task; nova: Task } | null>(null);
  const task = local && local.base === dados.task ? local.nova : dados.task;
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [apagando, setApagando] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);

  // Esconder nao e autorizar: a API recusa de todo jeito. Isto so evita
  // oferecer controle que ja se sabe que vai dar 403.
  const podeStatus = pode("mudar_status_task");
  const podeEditar = pode("editar_task");
  const podePriorizar = pode("definir_prioridade");
  const podeBloqueio = pode("marcar_bloqueio");
  const podeAtribuir = pode("atribuir_responsavel");
  const podeApagar =
    pode("apagar_task") || (pode("apagar_task_propria") && task.autor_id !== null && task.autor_id === eu?.usuario?.id);

  async function executar(acao: () => Promise<Task | null>) {
    setOcupado(true);
    setErro(null);
    try {
      const nova = await acao();
      if (nova) setLocal({ base: dados.task, nova });
      onMudou();
      return true;
    } catch (e: unknown) {
      setErro(mensagemDoErro(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const salvar = (campos: EdicaoTask) => executar(() => editarTask(task.id, campos));

  const itensMenu = [
    ...(podeEditar ? [{ rotulo: "Editar tudo", onEscolher: () => setEditando(true) }] : []),
    ...(podeApagar ? [{ rotulo: "Apagar task", perigo: true, onEscolher: () => setApagando(true) }] : []),
  ];

  const notas = (notasAbertas ?? []).filter((n) => n.task_id === task.id);
  const total = task.criterios.length;
  const provados = task.criterios.filter((c) => c.evidencia_id !== null).length;
  const provaDe = new Map(dados.evidencias.map((e) => [e.id, e]));

  return (
    <>
      {dados.atrasado && (
        <p role="status" className="rounded-lg bg-aviso-fundo px-3 py-2 text-sm text-tinta">
          Nao deu para atualizar agora: o painel mostra a ultima leitura. Tenta de novo sozinho.
        </p>
      )}
      <div className="flex items-center gap-2">
        <span className="text-sm text-tinta-suave">#{task.id}</span>
        <Etiqueta tom={task.prioridade}>
          <span className="sr-only">prioridade </span>
          {task.prioridade}
        </Etiqueta>
        <span className="ml-auto" />
        {itensMenu.length > 0 && (
          <Menu rotulo={`Mais acoes da task #${task.id}`} itens={itensMenu} alinharDireita refBotao={menu} />
        )}
        <BotaoIcone rotulo="Fechar detalhe" onClick={onFechar}>
          <span aria-hidden className="text-lg leading-none">
            &times;
          </span>
        </BotaoIcone>
      </div>

      <h2 ref={titulo} id={idTitulo} tabIndex={-1} className="text-xl font-semibold text-tinta outline-none">
        {task.titulo}
      </h2>

      {editando ? (
        <TaskCardEdicao
          task={task}
          salvando={ocupado}
          onSalvar={async (campos) => {
            if (await salvar(campos)) setEditando(false);
          }}
          onCancelar={() => setEditando(false)}
        />
      ) : (
        <>
          {podeStatus ? (
            <Segmentado
              rotulo="Status"
              opcoes={STATUS.map((s) => ({ valor: s, rotulo: ROTULO_STATUS[s] }))}
              valor={task.status}
              desabilitado={ocupado}
              // Seta nao grava: em andamento trava os criterios, e concluida
              // sem prova marca a task. So Enter, Espaco ou clique escolhem.
              manual
              onMudar={(s) => void executar(() => mudarStatus(task.id, s))}
            />
          ) : (
            <p className="text-sm text-tinta-suave">
              Status: <span className="font-medium text-tinta">{ROTULO_STATUS[task.status]}</span>
            </p>
          )}

          {(task.concluida_sem_evidencia || task.criterios_alterados_apos_inicio.length > 0) && (
            <div className="flex flex-col gap-1.5">
              {task.concluida_sem_evidencia && (
                <p className="rounded-lg bg-aviso-fundo px-3 py-2 text-sm text-tinta">
                  Concluida sem evidencia: algum criterio ficou sem prova (ou a task nao tem criterio).
                </p>
              )}
              {task.criterios_alterados_apos_inicio.length > 0 && (
                <div className="rounded-lg bg-aviso-fundo px-3 py-2 text-sm text-tinta">
                  <p className="font-medium">Criterio alterado depois do inicio</p>
                  <ul className="mt-1 list-disc pl-5">
                    {task.criterios_alterados_apos_inicio.map((a, i) => (
                      <li key={i}>
                        {a.acao}: {a.antes ?? "-"} &rarr; {a.depois ?? "-"}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <dl className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 text-sm">
            <CampoNoLugar rotulo="Responsavel" texto={task.responsavel ?? "ninguem"} podeEditar={podeEditar} ocupado={ocupado}>
              {(fechar) => (
                <FormCampo
                  rotulo="Responsavel"
                  inicial={task.responsavel ?? ""}
                  ocupado={ocupado}
                  // Mesmo limite do formulario completo: o backend recusa o resto.
                  ajuda={podeAtribuir ? undefined : "Seu papel atribui a si mesmo ou deixa sem responsavel."}
                  onCancelar={fechar}
                  onSalvar={async (v) => (await salvar({ responsavel: v.trim() })) && fechar()}
                  controle={(valor, mudar) => (
                    <Entrada
                      autoFocus
                      maxLength={80}
                      value={valor}
                      onChange={(e) => mudar(e.target.value)}
                      placeholder="vazio tira o responsavel"
                      aria-label="Responsavel"
                      className="min-w-0 flex-1"
                    />
                  )}
                />
              )}
            </CampoNoLugar>
            <CampoNoLugar
              rotulo="Prioridade"
              texto={task.prioridade}
              podeEditar={podeEditar && podePriorizar}
              motivo={podeEditar && !podePriorizar ? "mudar a prioridade e de admin ou lead" : undefined}
              ocupado={ocupado}
            >
              {(fechar) => (
                <FormCampo
                  rotulo="Prioridade"
                  inicial={task.prioridade}
                  ocupado={ocupado}
                  onCancelar={fechar}
                  onSalvar={async (v) => isPrioridade(v) && (await salvar({ prioridade: v })) && fechar()}
                  controle={(valor, mudar) => (
                    <Escolha autoFocus value={valor} onChange={(e) => mudar(e.target.value)} aria-label="Prioridade" className="min-w-0 flex-1">
                      {PRIORIDADES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </Escolha>
                  )}
                />
              )}
            </CampoNoLugar>
            <CampoNoLugar
              rotulo="Estimativa"
              texto={textoEstimativa(task.estimativa, task.bloco, dados.calibracao)}
              podeEditar={podeEditar}
              ocupado={ocupado}
            >
              {(fechar) => (
                <FormCampo
                  rotulo="Estimativa"
                  inicial={task.estimativa}
                  ocupado={ocupado}
                  onCancelar={fechar}
                  onSalvar={async (v) => isEstimativa(v) && (await salvar({ estimativa: v })) && fechar()}
                  controle={(valor, mudar) => (
                    <Escolha autoFocus value={valor} onChange={(e) => mudar(e.target.value)} aria-label="Estimativa" className="min-w-0 flex-1">
                      {ESTIMATIVAS.map((est) => (
                        <option key={est} value={est}>
                          {textoEstimativa(est, task.bloco, dados.calibracao)}
                        </option>
                      ))}
                    </Escolha>
                  )}
                />
              )}
            </CampoNoLugar>
            <CampoNoLugar rotulo="Bloco" texto={task.bloco} podeEditar={podeEditar} ocupado={ocupado}>
              {(fechar) => (
                <FormCampo
                  rotulo="Bloco"
                  inicial={task.bloco}
                  ocupado={ocupado}
                  onCancelar={fechar}
                  onSalvar={async (v) => isBloco(v) && (await salvar({ bloco: v })) && fechar()}
                  controle={(valor, mudar) => (
                    <Escolha autoFocus value={valor} onChange={(e) => mudar(e.target.value)} aria-label="Bloco" className="min-w-0 flex-1">
                      {BLOCOS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </Escolha>
                  )}
                />
              )}
            </CampoNoLugar>
            <CampoMarco task={task} podeEditar={podeEditar} ocupado={ocupado} salvar={salvar} />
            <dt className="text-tinta-suave">Criada</dt>
            <dd className="text-tinta">ha {diasDesde(task.criada_em)}d</dd>
          </dl>

          <section aria-label="Descricao">
            {task.descricao ? (
              <p className="text-base whitespace-pre-line text-tinta">{task.descricao}</p>
            ) : (
              <p className="text-sm text-tinta-suave">Sem descricao.</p>
            )}
          </section>

          <section aria-labelledby={`${idTitulo}-criterios`}>
            <div className="flex flex-wrap items-center gap-1.5">
              {/* O ? fica ao lado do titulo, fora dele: dentro, o botao entraria no nome da secao. */}
              <h3 id={`${idTitulo}-criterios`} className="text-sm font-semibold text-tinta">
                Criterios de aceite
                {total > 0 && <span className="font-normal text-tinta-suave"> ({provados}/{total} com prova)</span>}
              </h3>
              <DicaTermo termo="criterio" />
            </div>
            {total === 0 ? (
              <p className="mt-1 text-sm text-tinta-suave">Sem criterio de aceite: concluir nao tem o que provar.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {task.criterios.map((criterio) => {
                  const prova = criterio.evidencia_id !== null ? provaDe.get(criterio.evidencia_id) : undefined;
                  const cumprido = criterio.evidencia_id !== null;
                  return (
                    <li key={criterio.id} className="flex items-start gap-2">
                      {/* Quadradinho, nao caixa de marcar: quem marca e a prova, no backend. */}
                      <span
                        aria-hidden
                        className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${
                          cumprido ? "border-sucesso bg-sucesso text-tinta-inversa" : "border-linha-campo"
                        }`}
                      >
                        {cumprido && <Check tamanho={10} strokeWidth={3} />}
                      </span>
                      <div className="min-w-0 text-sm">
                        <p className="text-tinta">
                          <span className="sr-only">{cumprido ? "provado: " : "sem prova: "}</span>
                          {criterio.texto}
                        </p>
                        <p className="mt-0.5 text-tinta-suave">
                          {prova ? (
                            <>
                              Prova: {prova.tipo}
                              {prova.referencia && <code className="ml-1 font-mono">{prova.referencia}</code>}
                              {prova.resumo && <span className="line-clamp-2"> {prova.resumo}</span>}
                            </>
                          ) : cumprido ? (
                            `Prova #${criterio.evidencia_id}`
                          ) : (
                            "sem prova ainda"
                          )}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <Dependencias task={task} todas={dados.todas} podeBloqueio={podeBloqueio} ocupado={ocupado} executar={executar} />

          <Abas
            rotulo="Notas e provas"
            abas={[
              {
                id: "notas",
                rotulo: `Notas (${notas.length})`,
                conteudo:
                  notas.length === 0 ? (
                    <Vazio>Nenhuma nota aberta nesta task. Notas novas nascem em Notas, no topo.</Vazio>
                  ) : (
                    <ul className="space-y-2">
                      {notas.map((nota) => (
                        <li key={nota.id} className="rounded-lg bg-superficie-2 p-2 text-sm text-tinta">
                          {nota.texto}
                          {nota.autor && <span className="text-tinta-suave"> - {nota.autor}</span>}
                        </li>
                      ))}
                    </ul>
                  ),
              },
              {
                id: "provas",
                rotulo: `Provas (${dados.evidencias.length})`,
                conteudo: (
                  <>
                    <div className="mb-2 flex items-center gap-1.5 text-sm text-tinta-suave">
                      O que conta como prova <DicaTermo termo="evidencia" />
                    </div>
                    {dados.evidencias.length === 0 ? (
                      <Vazio>Nenhuma prova registrada. A prova vem do commit que cita #{task.id}, pelo MCP.</Vazio>
                    ) : (
                      <ul className="space-y-2">
                        {dados.evidencias.map((ev) => (
                          <li key={ev.id} className="rounded-lg bg-superficie-2 p-2 text-sm text-tinta">
                            <span className="font-medium">{ev.tipo}</span>
                            {ev.referencia && <code className="ml-1 font-mono">{ev.referencia}</code>}
                            {ev.resumo && <p className="mt-0.5 text-tinta-suave">{ev.resumo}</p>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ),
              },
            ]}
          />
        </>
      )}

      {erro && (
        <p role="alert" className="rounded-lg border border-perigo-linha bg-perigo-fundo p-2 text-sm text-perigo">
          {erro}
        </p>
      )}

      <Dialogo
        aberto={apagando}
        titulo={`Apagar a task #${task.id}?`}
        efeito={`A task #${task.id} some do board e das dependencias. Nao da para desfazer.`}
        rotuloConfirmar="Apagar task"
        perigo
        ocupado={ocupado}
        origem={menu}
        onCancelar={() => setApagando(false)}
        onConfirmar={async () => {
          const apagou = await executar(async () => {
            await apagarTask(task.id);
            return null;
          });
          if (apagou) {
            setApagando(false);
            onFechar();
          }
        }}
      />
    </>
  );
}

interface CampoNoLugarProps {
  rotulo: string;
  texto: string;
  podeEditar: boolean;
  /** Por que nao da para editar, quando o papel nao deixa. */
  motivo?: string;
  ocupado: boolean;
  children: (fechar: () => void) => ReactNode;
}

/**
 * Um campo da task que se edita no lugar: o valor e um botao discreto, e
 * clicar nele troca pelo controle. Sem permissao, e so texto.
 */
function CampoNoLugar({ rotulo, texto, podeEditar, motivo, ocupado, children }: CampoNoLugarProps) {
  const [editando, setEditando] = useState(false);
  const idBotao = useId();
  const fechar = () => {
    setEditando(false);
    // O foco volta ao valor: o Tab segue de onde a pessoa estava.
    window.setTimeout(() => document.getElementById(idBotao)?.focus(), 0);
  };

  return (
    <>
      <dt className="text-tinta-suave">{rotulo}</dt>
      <dd className="min-w-0 text-tinta">
        {editando ? (
          children(fechar)
        ) : podeEditar ? (
          <Botao
            id={idBotao}
            variante="fantasma"
            tamanho="sm"
            disabled={ocupado}
            onClick={() => setEditando(true)}
            className="-ml-3 max-w-full justify-start text-left font-normal text-tinta"
          >
            <span className="min-w-0">{texto}</span>
            <span className="sr-only">, editar {rotulo.toLowerCase()}</span>
          </Botao>
        ) : (
          <span title={motivo}>{texto}</span>
        )}
      </dd>
    </>
  );
}

interface FormCampoProps {
  rotulo: string;
  inicial: string;
  ocupado: boolean;
  /** Uma linha abaixo do controle (o limite do papel, por exemplo). */
  ajuda?: string;
  onSalvar: (valor: string) => unknown;
  onCancelar: () => void;
  controle: (valor: string, mudar: (v: string) => void) => ReactNode;
}

/**
 * O controle de um campo, com Salvar e Cancelar. Salva so no Salvar (ou
 * Enter): mudar o seletor com as setas nao grava, porque cada gravacao vira
 * uma correcao humana no aprendizado. Esc cancela.
 */
function FormCampo({ rotulo, inicial, ocupado, ajuda, onSalvar, onCancelar, controle }: FormCampoProps) {
  const [valor, setValor] = useState(inicial);

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (valor === inicial) onCancelar();
    else onSalvar(valor);
  }

  function tecla(e: KeyboardEvent) {
    if (e.key !== "Escape") return;
    // O Esc e daqui: o painel nao fecha junto.
    e.preventDefault();
    onCancelar();
  }

  return (
    <form onSubmit={enviar} onKeyDown={tecla} aria-label={`Editar ${rotulo.toLowerCase()}`} className="flex flex-wrap items-center gap-1.5 py-1">
      {controle(valor, setValor)}
      <Botao type="submit" variante="primario" tamanho="sm" carregando={ocupado}>
        Salvar
      </Botao>
      <Botao variante="fantasma" tamanho="sm" onClick={onCancelar} disabled={ocupado}>
        Cancelar
      </Botao>
      {ajuda && <p className="w-full text-sm text-tinta-suave">{ajuda}</p>}
    </form>
  );
}

function CampoMarco({
  task,
  podeEditar,
  ocupado,
  salvar,
}: {
  task: Task;
  podeEditar: boolean;
  ocupado: boolean;
  salvar: (campos: EdicaoTask) => Promise<boolean>;
}) {
  const marcos = useMarcos();
  const nome = task.marco_id === null ? "sem marco" : (marcos.marcos?.find((m) => m.id === task.marco_id)?.nome ?? `marco #${task.marco_id}`);
  return (
    <CampoNoLugar rotulo="Marco" texto={nome} podeEditar={podeEditar} ocupado={ocupado}>
      {(fechar) => (
        <>
          <FormCampo
            rotulo="Marco"
            inicial={task.marco_id === null ? "" : String(task.marco_id)}
            ocupado={ocupado}
            onCancelar={fechar}
            onSalvar={async (v) => (await salvar({ marco_id: marcoDoSelect(v) })) && fechar()}
            controle={(valor, mudar) => (
              <Escolha autoFocus value={valor} onChange={(e) => mudar(e.target.value)} aria-label="Marco" className="min-w-0 flex-1">
                <OpcoesMarco marcos={marcos.marcos} valor={task.marco_id} />
              </Escolha>
            )}
          />
          <AvisoMarcos falhou={marcos.falhou} marcos={marcos.marcos} />
        </>
      )}
    </CampoNoLugar>
  );
}

function LinkTask({ id, todas }: { id: number; todas: Map<number, Task> }) {
  const outra = todas.get(id);
  return (
    <Link href={hrefDaTask(id)} scroll={false} className="font-medium text-tinta underline decoration-linha-campo underline-offset-2 hover:decoration-tinta">
      #{id}
      {outra && <span className="sr-only"> {outra.titulo}</span>}
      {outra?.status === "concluida" && <span className="font-normal text-tinta-suave"> (concluida)</span>}
    </Link>
  );
}

function Dependencias({
  task,
  todas,
  podeBloqueio,
  ocupado,
  executar,
}: {
  task: Task;
  todas: Map<number, Task>;
  podeBloqueio: boolean;
  ocupado: boolean;
  executar: (acao: () => Promise<Task | null>) => Promise<boolean>;
}) {
  const [adicionando, setAdicionando] = useState(false);
  const [alvo, setAlvo] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  async function adicionar(e: FormEvent) {
    e.preventDefault();
    const id = Number(alvo.replace(/^#/, ""));
    if (!Number.isInteger(id) || id <= 0) {
      setAviso("informe o numero de uma task, ex.: 7");
      return;
    }
    setAviso(null);
    if (await executar(() => adicionarDependencia(task.id, id))) {
      setAdicionando(false);
      setAlvo("");
    }
  }

  const nada = task.depende_de.length === 0 && task.esperando.length === 0;

  return (
    <section aria-label="Dependencias" className="text-sm text-tinta">
      <h3 className="text-sm font-semibold text-tinta">Dependencias</h3>
      {nada && <p className="mt-1 text-tinta-suave">Nao depende de nenhuma task, e nenhuma espera por esta.</p>}
      {task.esperando.length > 0 && (
        <p className="mt-1">
          Destrava {lista(task.esperando.map((id) => <LinkTask key={id} id={id} todas={todas} />))}.
        </p>
      )}
      {task.depende_de.length > 0 && (
        <div className="mt-1">
          <p>Depende de {lista(task.depende_de.map((id) => <LinkTask key={id} id={id} todas={todas} />))}.</p>
          {podeBloqueio && (
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {task.depende_de.map((id) => (
                <li key={id}>
                  <Botao tamanho="sm" variante="secundario" disabled={ocupado} onClick={() => void executar(() => removerDependencia(task.id, id))}>
                    Soltar de #{id}
                  </Botao>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {podeBloqueio &&
        (adicionando ? (
          <form onSubmit={adicionar} className="mt-2 flex flex-wrap items-center gap-1.5">
            <Entrada
              autoFocus
              inputMode="numeric"
              placeholder="esperar por #"
              value={alvo}
              onChange={(e) => setAlvo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setAdicionando(false);
                }
              }}
              aria-label={`Numero da task de que a #${task.id} passa a depender`}
              className="w-36"
            />
            <Botao type="submit" tamanho="sm" variante="primario" carregando={ocupado}>
              Adicionar dependencia
            </Botao>
            <Botao tamanho="sm" variante="fantasma" onClick={() => setAdicionando(false)}>
              Cancelar
            </Botao>
            {aviso && <p className="w-full text-sm text-perigo">{aviso}</p>}
          </form>
        ) : (
          <Botao tamanho="sm" variante="fantasma" className="mt-1 -ml-3" onClick={() => setAdicionando(true)}>
            + Depende de...
          </Botao>
        ))}
    </section>
  );
}
