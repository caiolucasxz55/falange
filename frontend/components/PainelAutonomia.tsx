"use client";

import { useEffect, useState } from "react";

import { definirAutonomia, mensagemDoErro, verAutonomia } from "@/lib/api";
import { useSessao } from "@/components/SessaoProvider";
import type { Autonomia, NivelAutonomia } from "@/types/task";
import { Carregando, ErroDeCarga } from "@/components/Estados";

const ROTULO_NIVEL: Record<NivelAutonomia, string> = {
  perguntar: "pergunta sempre",
  confirmar_em_lote: "confirma em lote",
  automatico: "automatico",
};

const ESTILO_NIVEL: Record<NivelAutonomia, string> = {
  perguntar: "bg-superficie-2 text-tinta",
  confirmar_em_lote: "bg-linha text-tinta",
  automatico: "bg-aviso text-tinta",
};

const ROTULO_ACAO: Record<string, string> = {
  definir_prioridade: "definir prioridade",
  definir_estimativa: "definir estimativa",
  marcar_bloqueio: "marcar bloqueio",
  criar_pre_tasks_aprovadas: "criar pre-tasks aprovadas",
  concluir_com_evidencia: "concluir com evidencia",
};

type Resultado =
  | { versao: number; tipo: "ok"; dados: Autonomia }
  | { versao: number; tipo: "erro"; mensagem: string };

/** Nivel de autonomia por acao.
 *
 * Daqui so da para REBAIXAR, com um clique. Subir e sempre pela conversa com
 * a IA, com um sim explicito. A assimetria e de proposito: tirar confianca
 * precisa ser facil; dar confianca precisa ser deliberado. */
export function PainelAutonomia() {
  const { pode } = useSessao();
  const podePromover = pode("promover_autonomia");
  const podeRebaixar = pode("rebaixar_autonomia");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [versao, setVersao] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let ativo = true;
    verAutonomia()
      .then((dados) => {
        if (ativo) setResultado({ versao, tipo: "ok", dados });
      })
      .catch((e: unknown) => {
        if (ativo) setResultado({ versao, tipo: "erro", mensagem: mensagemDoErro(e) });
      });
    return () => {
      ativo = false;
    };
  }, [versao]);

  function mudar(acao: string, nivel: NivelAutonomia) {
    setOcupado(true);
    setErro(null);
    definirAutonomia(acao, nivel)
      .then(() => setVersao((v) => v + 1))
      .catch((e: unknown) => setErro(mensagemDoErro(e)))
      .finally(() => setOcupado(false));
  }

  const dados = resultado?.tipo === "ok" ? resultado.dados : null;

  return (
    <section className="mt-4 rounded border border-linha bg-superficie p-4">
      <h2 className="text-lg font-semibold text-tinta">Autonomia da IA</h2>
      <p className="mt-1 text-xs text-tinta-suave">
        Promover e de admin ou lead: a API recusa promocao vinda da IA,
        entao ela pode pedir, mas quem sobe a confianca e uma pessoa.
        Rebaixar qualquer um faz, inclusive ela. Apagar task ou nota nunca
        entra aqui.
      </p>
      {!podePromover && (
        <p className="mt-1 text-xs text-tinta-suave">
          Seu papel nao promove; voce ve o nivel e pode rebaixar.
        </p>
      )}

      {erro && (
        <p className="mt-2 rounded border border-perigo-linha bg-perigo-fundo p-2 text-xs text-perigo">
          {erro}
        </p>
      )}
      {resultado === null && <Carregando />}

      {resultado?.tipo === "erro" && (
        <ErroDeCarga
          mensagem={`Nao foi possivel carregar: ${resultado.mensagem}`}
          onTentar={() => {
            setResultado(null);
            setVersao((v) => v + 1);
          }}
        />
      )}

      {dados && (
        <ul className="mt-3 space-y-2">
          {Object.entries(dados.acoes).map(([acao, estado]) => {
            const indice = dados.niveis.indexOf(estado.nivel);
            const abaixo = indice > 0 ? dados.niveis[indice - 1] : null;
            return (
              <li key={acao} className="rounded border border-linha p-2">
                <div className="flex flex-wrap items-center gap-2 [&>button:first-of-type]:ml-auto">
                  <span className="text-xs font-medium text-tinta">
                    {ROTULO_ACAO[acao] ?? acao}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${ESTILO_NIVEL[estado.nivel]}`}
                  >
                    {ROTULO_NIVEL[estado.nivel]}
                  </span>
                  {podePromover && estado.pode && estado.proximo_nivel && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => mudar(acao, estado.proximo_nivel!)}
                      className="ml-auto rounded bg-marca px-2 py-0.5 text-xs font-medium text-tinta hover:bg-marca-hover disabled:opacity-50"
                    >
                      Promover para {ROTULO_NIVEL[estado.proximo_nivel]}
                    </button>
                  )}
                  {podeRebaixar && abaixo && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => mudar(acao, abaixo)}
                      className="rounded border border-linha px-2 py-0.5 text-xs text-tinta hover:bg-superficie-2 disabled:opacity-50"
                    >
                      Rebaixar para {ROTULO_NIVEL[abaixo]}
                    </button>
                  )}
                </div>
                <p className="mt-1 text-xs text-tinta-suave">
                  {estado.pode ? `pode subir: ${estado.motivo}` : estado.motivo}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
