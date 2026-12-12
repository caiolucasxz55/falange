"use client";

import { useEffect, useMemo, useState } from "react";

import { useAtualizacao } from "@/components/Atualizacao";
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
import { Carregando, ErroDeCarga, Vazio } from "@/components/Estados";
import { listarMarcos, mensagemDoErro, verCampanha } from "@/lib/api";
import type { Campanha } from "@/types/campanha";
import type { Marco } from "@/types/task";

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
  const [selecionada, setSelecionada] = useState<number | null>(null);
  // Escolheu pelo teclado: o resumo pode rolar a tela ate ele. Pelo mouse
  // nao, senao no celular cada clique arrasta para baixo do mapa.
  const [peloTeclado, setPeloTeclado] = useState(false);
  const chave = String(marcoId);

  // A lista de marcos acompanha o polling: marco criado ou fechado em
  // outra aba aparece no seletor sem recarregar a pagina.
  useEffect(() => {
    let ativo = true;
    listarMarcos(false)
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
      .then((dados) => ativo && setResultado({ chave, dados, erro: null }))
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

  return (
    <div data-modo="war-room" className="rounded-lg border border-linha bg-fundo p-4 text-tinta sm:p-6">
      <PadroesHex />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-mono text-lg font-semibold tracking-widest text-tinta uppercase">War room</h2>
          <p className="mt-0.5 text-xs text-tinta-suave">
            O territorio e o trabalho do time. Quem conquista e o time: aqui nao ha placar por pessoa.
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs text-tinta-suave">
          Campanha
          <select
            value={marcoId ?? ""}
            onChange={(e) => {
              setMarcoId(e.target.value === "" ? null : Number(e.target.value));
              setSelecionada(null);
            }}
            className="rounded border border-linha-campo bg-superficie px-2 py-1 text-xs text-tinta"
          >
            {/* A lista nativa nao herda o fundo: sem isto, texto claro no branco. */}
            <option value="" className="bg-superficie text-tinta">
              projeto inteiro
            </option>
            {marcos.map((m) => (
              <option key={m.id} value={m.id} className="bg-superficie text-tinta">
                {m.nome}
              </option>
            ))}
          </select>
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
                      {r.tasks} {r.tasks === 1 ? "task" : "tasks"} - {r.pct_conquistado}%
                    </span>
                  </div>
                  {r.hexagonos.length === 0 ? (
                    <Vazio className="mt-3">Nenhuma task nesta regiao.</Vazio>
                  ) : (
                    <div className="mt-3 flex justify-center">
                      <MapaRegiao
                        regiao={r}
                        tasks={tasks}
                        selecionada={selecionada}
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
                onFechar={() => {
                  // O foco volta ao hexagono que abriu o resumo.
                  document.querySelector<SVGGElement>(`[data-hex-task="${taskSelecionada.id}"]`)?.focus();
                  setSelecionada(null);
                }}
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
