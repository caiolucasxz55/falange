"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
import { chaveVisita, comparar, guardarVisto, lerVisto, type Visto } from "@/components/campanha/conquista";
import { COR_REGIAO, NOME_REGIAO } from "@/components/campanha/estilos";
import { MapaRegiao, PadroesHex } from "@/components/campanha/Hexagonos";
import {
  BarrasRegiao,
  FrentesParadas,
  Legenda,
  PrevisaoDoMarco,
  QueMaisTravam,
  ResumoTask,
} from "@/components/campanha/Painel";
import { Carregando, ErroDeCarga } from "@/components/Estados";
import { Vazio } from "@/components/ui/Vazio";
import { Botao } from "@/components/ui/Botao";
import { Escolha } from "@/components/ui/Campo";
import { listarMarcos, mensagemDoErro, verCampanha } from "@/lib/api";
import type { Campanha, TaskDaCampanha } from "@/types/campanha";
import type { Marco } from "@/types/task";
import { DicaTermo } from "@/components/DicaTermo";

/**
 * A ultima leitura de uma campanha (`chave` = o marco). `erro` com `dados`
 * e o polling que falhou depois de uma leitura boa: o mapa fica, com aviso.
 */
interface Resultado {
  chave: string;
  dados: Campanha | null;
  erro: string | null;
}

/**
 * O que acendeu nesta campanha (`chave`) desde a ultima visita. `acesas` e
 * so a ultima leva (task -> ordem); `avisos` (ids) acumula ate o dev
 * dispensar ou trocar de campanha.
 */
interface Conquista {
  chave: string;
  acesas: Map<number, number>;
  avisos: number[];
}

/**
 * O war room: a campanha do time como mapa (docs/visual.md, Etapa 4).
 *
 * `data-modo="war-room"` vale so aqui dentro: os tokens recalculam para o
 * escuro e o resto da tela (cabecalho, gavetas) segue no claro, onde os
 * pares dele foram medidos. O checar-cores mede os pares deste diretorio no
 * modo war room.
 */
export function WarRoom() {
  const { versao, recarregar } = useAtualizacao();
  const [marcos, setMarcos] = useState<Marco[]>([]);
  const [marcoId, setMarcoId] = useState<number | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [conquista, setConquista] = useState<Conquista | null>(null);
  // O ultimo visto desta aba, por campanha. Vem antes do localStorage: se
  // ele nao grava (cota cheia), a aba nao reanuncia a mesma conquista a
  // cada polling.
  const vistoDaAba = useRef(new Map<string, Visto>());
  const [selecionada, setSelecionada] = useState<number | null>(null);
  // Escolheu pelo teclado: o resumo pode rolar a tela ate ele. Pelo mouse
  // nao, senao no celular cada clique arrasta para baixo do mapa.
  const [peloTeclado, setPeloTeclado] = useState(false);
  const chave = String(marcoId);
  // Abertos primeiro; fechados no fim, marcados.
  const opcoesMarco = [...marcos.filter((m) => m.fechado_em === null), ...marcos.filter((m) => m.fechado_em !== null)];
  // O escolhido sempre tem opcao: sem ela, o select mostraria "projeto
  // inteiro" com o mapa ainda sendo o do marco (apagado em outra aba, ou
  // lista que ainda nao chegou).
  const semOpcao = marcoId !== null && !marcos.some((m) => m.id === marcoId);

  // A lista de marcos acompanha o polling: marco criado ou fechado em
  // outra aba aparece no seletor sem recarregar a pagina. Fechados tambem:
  // a campanha de uma entrega encerrada e a que mostra o veredito
  // "concluido", e fechar o marco na outra aba nao pode tirar o seletor
  // do lugar.
  useEffect(() => {
    let ativo = true;
    listarMarcos(true)
      .then((lista) => ativo && setMarcos(lista))
      .catch(() => {}); // sem lista nova, fica a que ja estava
    return () => {
      ativo = false;
    };
  }, [versao]);

  // Busca de novo a cada `versao` (polling de 15s do provider, pausado com
  // a aba oculta) e quando o marco muda.
  useEffect(() => {
    let ativo = true;
    verCampanha(marcoId)
      .then((dados) => {
        if (!ativo) return;
        // Compara com o visto e ja grava: a leitura que chega e a que a tela
        // mostra, entao voltar depois sem conquista nova nao acende nada.
        const onde = chaveVisita(marcoId);
        const { novas, visto } = comparar(dados, vistoDaAba.current.get(onde) ?? lerVisto(onde));
        vistoDaAba.current.set(onde, visto);
        guardarVisto(onde, visto);
        setResultado({ chave, dados, erro: null });
        if (novas.length > 0) {
          setConquista((antes) => {
            const avisos = antes?.chave === chave ? antes.avisos : [];
            return {
              chave,
              acesas: new Map(novas.map((t, i) => [t.id, i])),
              avisos: [...avisos, ...novas.map((t) => t.id).filter((id) => !avisos.includes(id))],
            };
          });
        }
      })
      .catch((e: unknown) => {
        if (!ativo) return;
        const erro = mensagemDoErro(e);
        // Falha no polling nao apaga o mapa que ja estava na tela.
        setResultado((atual) =>
          atual?.chave === chave && atual.dados ? { ...atual, erro } : { chave, dados: null, erro },
        );
      });
    return () => {
      ativo = false;
    };
  }, [chave, marcoId, versao]);

  // Leitura de outro marco nao vale: trocar o seletor mostra "Carregando"
  // ate chegar a do marco novo, e nao os numeros do anterior com o nome novo.
  const atual = resultado?.chave === chave ? resultado : null;
  const campanha = atual?.dados ?? null;
  const tasks = useMemo(() => new Map((campanha?.tasks ?? []).map((t) => [t.id, t])), [campanha]);
  const taskSelecionada = selecionada === null ? null : (tasks.get(selecionada) ?? null);

  // Esc fecha o resumo aberto, como fecha gaveta e paleta. So quando nenhum
  // dialogo esta por cima: ali o Esc e dele.
  const idAberta = taskSelecionada?.id ?? null;
  useEffect(() => {
    if (idAberta === null) return;
    const id = idAberta;
    function tecla(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]") !== null) return;
      fecharResumo(id);
    }
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [idAberta]);
  const conquistaAtual = conquista?.chave === chave ? conquista : null;
  // O aviso le a task de agora: reaberta depois de acender sai da lista, e
  // titulo editado aparece editado.
  const avisos = (conquistaAtual?.avisos ?? [])
    .map((id) => tasks.get(id))
    .filter((t): t is TaskDaCampanha => t !== undefined && t.estado === "conquistado");

  function fecharResumo(id: number) {
    // O foco volta ao hexagono que abriu o resumo.
    document.querySelector<SVGGElement>(`[data-hex-task="${id}"]`)?.focus();
    setSelecionada(null);
  }

  return (
    <div data-modo="war-room" className="rounded-lg border border-linha bg-fundo p-4 text-tinta sm:p-6">
      <PadroesHex />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            {/* O ? fica ao lado do titulo, fora dele: dentro, o botao entraria no nome da secao. */}
            <h2 className="font-mono text-lg font-semibold tracking-widest text-tinta uppercase">War room</h2>
            <DicaTermo termo="warRoom" />
          </div>
          <p className="mt-0.5 text-sm text-tinta-suave">
            O territorio e o trabalho do time. Quem conquista e o time: aqui nao ha placar por pessoa.
          </p>
        </div>
        {/* min-w-0: no celular o nome de um marco longo nao estica a pagina. */}
        <label className="flex w-full min-w-0 items-center gap-2 text-sm text-tinta-suave sm:w-auto">
          Campanha
          <Escolha
            className="min-w-0 flex-1 sm:flex-none"
            value={marcoId ?? ""}
            onChange={(e) => {
              setMarcoId(e.target.value === "" ? null : Number(e.target.value));
              setSelecionada(null);
              // Voltar a esta campanha depois nao reacende o que ja acendeu.
              setConquista(null);
            }}
          >
            {/* A lista nativa nao herda o fundo: sem isto, texto claro no branco. */}
            <option value="" className="bg-superficie text-tinta">
              projeto inteiro
            </option>
            {semOpcao && (
              <option value={marcoId} className="bg-superficie text-tinta">
                marco #{marcoId}
              </option>
            )}
            {opcoesMarco.map((m) => (
              <option key={m.id} value={m.id} className="bg-superficie text-tinta">
                {m.nome}
                {m.fechado_em !== null ? " (fechado)" : ""}
              </option>
            ))}
          </Escolha>
        </label>
      </div>

      {atual === null && <Carregando className="mt-4" />}
      {atual?.erro && (
        <ErroDeCarga
          className="mt-4"
          mensagem={
            campanha
              ? `Nao foi possivel atualizar a campanha (${atual.erro}); o mapa e o da ultima leitura.`
              : `Nao foi possivel carregar a campanha: ${atual.erro}`
          }
          onTentar={() => {
            if (!campanha) setResultado(null);
            recarregar();
          }}
        />
      )}

      {/* Regiao viva sempre na pagina: o leitor de tela so anuncia o que muda
          dentro de uma que ja existia. */}
      <div role="status" aria-live="polite">
        {avisos.length > 0 && (
          <div className="mt-4 rounded border border-linha bg-fundo p-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-mono text-sm font-semibold tracking-widest text-tinta uppercase">
                Desde a ultima visita
              </h3>
              <Botao variante="fantasma" tamanho="sm" onClick={() => setConquista(null)}>
                Dispensar
              </Botao>
            </div>
            <ul className="mt-2 space-y-1">
              {avisos.map((t) => (
                <li key={t.id} className={`border-l-4 pl-2 text-sm text-tinta ${COR_REGIAO[t.bloco].borda}`}>
                  <span className="font-mono font-semibold">{NOME_REGIAO[t.bloco].toUpperCase()}</span>: setor
                  conquistado - #{t.id} {t.titulo}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {campanha && (
        <div className="mt-4 grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="min-w-0">
            <p className="text-sm text-tinta">
              {campanha.total.total === 0 ? (
                "Esta campanha ainda nao tem task: nao ha territorio para conquistar."
              ) : (
                <>
                  <span className="font-mono text-2xl font-semibold">{campanha.total.pct_conquistado}%</span>{" "}
                  <span className="text-tinta-suave">
                    conquistado
                    {campanha.total.pct_sem_prova > 0 && `, mais ${campanha.total.pct_sem_prova}% sem prova`}
                  </span>
                </>
              )}
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {campanha.regioes.map((r) => (
                <section
                  key={r.bloco}
                  aria-labelledby={`regiao-${r.bloco}`}
                  className="min-w-0 rounded border border-linha p-3"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3
                      id={`regiao-${r.bloco}`}
                      className={`font-mono text-sm font-semibold tracking-widest uppercase ${COR_REGIAO[r.bloco].nome}`}
                    >
                      {NOME_REGIAO[r.bloco]}
                    </h3>
                    <span className="text-xs text-tinta-suave">
                      {r.total === 0
                        ? "sem task"
                        : `${r.tasks} ${r.tasks === 1 ? "task" : "tasks"} - ${r.pct_conquistado}%`}
                    </span>
                  </div>
                  {r.total > 0 && r.contagem.conquistado === r.total && (
                    <p
                      className={`mt-2 rounded px-2 py-1 text-center font-mono text-xs font-semibold tracking-widest uppercase ${COR_REGIAO[r.bloco].faixa}`}
                    >
                      Regiao conquistada
                    </p>
                  )}
                  {r.hexagonos.length === 0 ? (
                    <Vazio className="mt-3">Nenhuma task nesta regiao.</Vazio>
                  ) : (
                    <div className="mt-3 flex justify-center">
                      <MapaRegiao
                        regiao={r}
                        tasks={tasks}
                        selecionada={selecionada}
                        acesas={conquistaAtual?.acesas}
                        onSelecionar={(id, teclado) => {
                          setPeloTeclado(teclado);
                          // De novo na mesma: desmarca (o hexagono e um botao de alternar).
                          setSelecionada((atual) => (atual === id ? null : id));
                        }}
                      />
                    </div>
                  )}
                </section>
              ))}
            </div>
          </div>

          <aside className="space-y-5">
            {taskSelecionada && (
              <ResumoTask
                task={taskSelecionada}
                rolar={peloTeclado}
                onFechar={() => fecharResumo(taskSelecionada.id)}
              />
            )}
            <Legenda />
            <BarrasRegiao campanha={campanha} />
            <PrevisaoDoMarco campanha={campanha} />
            <FrentesParadas campanha={campanha} />
            <QueMaisTravam campanha={campanha} />
          </aside>
        </div>
      )}
    </div>
  );
}
