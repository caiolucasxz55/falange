"use client";

import { useEffect, useState } from "react";

import { useSessao } from "@/components/SessaoProvider";
import {
  apagarMarco,
  criarMarco,
  fecharMarco,
  listarMarcos,
  mensagemDoErro,
} from "@/lib/api";
import type { Marco } from "@/types/task";
import { Carregando, ErroDeCarga, Vazio } from "@/components/Estados";

/** "02/11/26" a partir de "2026-11-02", sem passar por fuso.
 *
 * `new Date("2026-11-02")` e lido como UTC e volta dia 1 a oeste de
 * Greenwich. A data aqui e rotulo de calendario, nao instante.
 */
function dataCurta(iso: string | null): string {
  if (!iso) return "sem prazo";
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano.slice(2)}`;
}

/**
 * Marcos: criar, fechar e apagar a entrega com data.
 *
 * Esta tela existe porque a API a PROMETE. A IA leva 403 ao tentar criar
 * um marco, com a mensagem "peca ao dev para fazer isso na tela" -- e por
 * um tempo nao havia tela nenhuma, entao a unica forma de criar marco era
 * `curl`. Mensagem de erro que aponta para o que nao existe e pior que
 * erro sem explicacao: ela manda a pessoa procurar.
 *
 * A previsao de prazo NAO mora aqui: ela esta no painel Evolucao, junto do
 * throughput, porque "a entrega vai dar" e "o time esta andando" sao a
 * mesma pergunta vista de dois lados. Aqui e so a gestao.
 */
export function PainelMarcos() {
  const { pode } = useSessao();
  const podeGerir = pode("gerir_marcos");

  const [marcos, setMarcos] = useState<Marco[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  const [nome, setNome] = useState("");
  const [data, setData] = useState("");
  const [confirmando, setConfirmando] = useState<number | null>(null);

  useEffect(() => {
    let ativo = true;
    listarMarcos(true)
      .then((lista) => {
        if (ativo) {
          setMarcos(lista);
          setErroCarga(null);
        }
      })
      .catch((e: unknown) => ativo && setErroCarga(mensagemDoErro(e)));
    return () => {
      ativo = false;
    };
  }, [versao]);

  function executar(acao: () => Promise<unknown>) {
    setOcupado(true);
    setErro(null);
    acao()
      .then(() => setVersao((v) => v + 1))
      .catch((e: unknown) => setErro(mensagemDoErro(e)))
      .finally(() => setOcupado(false));
  }

  function criar() {
    executar(async () => {
      await criarMarco({
        nome: nome.trim(),
        // Vazio vira null: marco sem prazo e um caso legitimo, e a
        // previsao devolve `sem_data` em vez de fingir um veredito.
        data_alvo: data.trim() === "" ? null : data,
      });
      setNome("");
      setData("");
    });
  }

  const campo =
    "rounded border border-linha-campo px-2 py-1 text-xs text-tinta placeholder:text-tinta-fraca";
  const botao =
    "rounded border border-linha bg-superficie px-2 py-0.5 text-xs text-tinta hover:bg-superficie-2 disabled:opacity-50";

  return (
    <section className="mt-4 rounded border border-linha bg-superficie p-4">
      <h2 className="text-lg font-semibold text-tinta">Marcos</h2>
      <p className="mt-1 text-xs text-tinta-suave">
        A entrega com data. Da dado real a &quot;pre-requisito de uma entrega
        proxima&quot; na regra de prioridade: task de marco que vence em ate 7
        dias sobe no ranking. A previsao de prazo aparece em Evolucao.
      </p>

      {!podeGerir && (
        <p className="mt-2 text-xs text-tinta-suave">
          Criar e fechar marco e de admin ou lead. Voce ve a lista.
        </p>
      )}

      {podeGerir && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Entrega de novembro"
            aria-label="Nome do marco"
            className={`${campo} w-48`}
          />
          <input
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            aria-label="Data alvo"
            className={campo}
          />
          <button
            type="button"
            disabled={ocupado || nome.trim().length < 2}
            onClick={criar}
            className="rounded bg-marca px-3 py-1 text-xs font-medium text-tinta hover:bg-marca-hover disabled:opacity-50"
          >
            Criar marco
          </button>
          <span className="text-xs text-tinta-suave">data e opcional</span>
        </div>
      )}

      {erro && (
        <p className="mt-2 rounded border border-perigo-linha bg-perigo-fundo p-2 text-xs text-perigo">
          {erro}
        </p>
      )}
      {marcos === null && !erroCarga && <Carregando />}

      {erroCarga && (
        <ErroDeCarga
          mensagem={`Nao foi possivel carregar: ${erroCarga}`}
          onTentar={() => {
            setErroCarga(null);
            setVersao((v) => v + 1);
          }}
        />
      )}

      {marcos?.length === 0 && (
        <Vazio className="mt-3">
          {podeGerir
            ? "Nenhum marco ainda. Crie um acima, com data, para a previsao de prazo aparecer em Evolucao."
            : "Nenhum marco ainda. Admin ou lead cria marcos; a previsao de prazo aparece em Evolucao."}
        </Vazio>
      )}

      {marcos && marcos.length > 0 && (
        <ul className="mt-3 space-y-2">
          {marcos.map((marco) => {
            const fechado = marco.fechado_em !== null;
            return (
              <li key={marco.id} className="rounded border border-linha p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-medium ${fechado ? "text-tinta-suave line-through" : "text-tinta"}`}
                  >
                    {marco.nome}
                  </span>
                  <span className="rounded bg-superficie-2 px-2 py-0.5 text-xs text-tinta-suave">
                    {dataCurta(marco.data_alvo)}
                  </span>
                  {fechado && (
                    <span className="rounded bg-superficie-2 px-2 py-0.5 text-xs text-tinta-suave">
                      fechado
                    </span>
                  )}
                  {podeGerir && (
                    <>
                      <button
                        type="button"
                        className={`${botao} ml-auto`}
                        disabled={ocupado}
                        onClick={() =>
                          executar(() => fecharMarco(marco.id, !fechado))
                        }
                      >
                        {fechado ? "Reabrir" : "Fechar"}
                      </button>
                      <button
                        type="button"
                        className={botao}
                        disabled={ocupado}
                        onClick={() => setConfirmando(marco.id)}
                      >
                        Apagar
                      </button>
                    </>
                  )}
                </div>

                {confirmando === marco.id && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded bg-perigo-fundo p-2 text-xs text-perigo">
                    {/*
                      Dizer o que NAO acontece e tao importante quanto o
                      que acontece: "apagar" soa como se levasse o
                      trabalho junto, e aqui a FK e SET NULL.
                    */}
                    <span>
                      Apagar &quot;{marco.nome}&quot;? As tasks dele continuam;
                      elas so deixam de ter marco.
                    </span>
                    <button
                      type="button"
                      className="rounded bg-perigo px-2 py-0.5 font-medium text-tinta-inversa hover:bg-perigo/90 disabled:opacity-50"
                      disabled={ocupado}
                      onClick={() =>
                        executar(async () => {
                          await apagarMarco(marco.id);
                          setConfirmando(null);
                        })
                      }
                    >
                      {ocupado ? "Apagando..." : "Sim, apagar"}
                    </button>
                    <button
                      type="button"
                      className={botao}
                      disabled={ocupado}
                      onClick={() => setConfirmando(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
