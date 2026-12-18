"use client";

import { useEffect, useState } from "react";

import { definirAutonomia, mensagemDoErro, verAutonomia } from "@/lib/api";
import { useSessao } from "@/components/SessaoProvider";
import type { Autonomia, NivelAutonomia } from "@/types/task";
import { Carregando, ErroDeCarga } from "@/components/Estados";
import { Botao } from "@/components/ui/Botao";
import { Etiqueta, type TomEtiqueta } from "@/components/ui/Etiqueta";
import { DicaTermo } from "@/components/DicaTermo";

const ROTULO_NIVEL: Record<NivelAutonomia, string> = {
  perguntar: "pergunta sempre",
  confirmar_em_lote: "confirma em lote",
  automatico: "automatico",
};

// O nivel que age sem perguntar e o que leva cor; os outros dizem pelo nome.
const TOM_NIVEL: Record<NivelAutonomia, TomEtiqueta> = {
  perguntar: "neutro",
  confirmar_em_lote: "neutro",
  automatico: "aviso",
};

/** O que cada nivel quer dizer na pratica, para quem le a tabela. */
const SIGNIFICADO_NIVEL: Record<NivelAutonomia, string> = {
  perguntar: "A IA pergunta antes de cada caso.",
  confirmar_em_lote: "A IA faz tudo e mostra um resumo para aprovar ou desfazer.",
  automatico: "A IA faz sozinha e so conta depois.",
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
    <section className="mt-4 rounded-xl border border-linha bg-superficie p-4">
      <div className="flex items-center gap-1.5">
        {/* O ? fica ao lado do titulo, fora dele: dentro, o botao entraria no nome da secao. */}
        <h2 className="text-lg font-semibold text-tinta">Autonomia da IA</h2>
        <DicaTermo termo="autonomia" />
      </div>
      <p className="mt-1 text-sm text-tinta-suave">
        Promover e de admin ou lead: a API recusa promocao vinda da IA,
        entao ela pode pedir, mas quem sobe a confianca e uma pessoa.
        Rebaixar qualquer um faz, inclusive ela. Apagar task ou nota nunca
        entra aqui.
      </p>
      {!podePromover && (
        <p className="mt-1 text-sm text-tinta-suave">
          Seu papel nao promove; voce ve o nivel e pode rebaixar.
        </p>
      )}

      {erro && (
        <p className="mt-2 rounded-lg border border-perigo-linha bg-perigo-fundo p-2 text-sm text-perigo">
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
        // Tabela: ler o nivel de cada acao e uma comparacao, linha a linha.
        <table className="mt-3 w-full text-left text-sm">
          <thead className="text-tinta-suave">
            <tr className="border-b border-linha">
              <th scope="col" className="py-2 pr-2 font-medium">Acao</th>
              <th scope="col" className="py-2 pr-2 font-medium">Nivel atual</th>
              <th scope="col" className="hidden py-2 pr-2 font-medium md:table-cell">O que isso significa</th>
              <th scope="col" className="py-2 text-right font-medium">
                <span className="sr-only">Mudar o nivel</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(dados.acoes).map(([acao, estado]) => {
              const indice = dados.niveis.indexOf(estado.nivel);
              const abaixo = indice > 0 ? dados.niveis[indice - 1] : null;
              return (
                <tr key={acao} className="border-b border-linha align-top last:border-b-0">
                  <td className="py-2 pr-2">
                    <span className="text-base font-medium text-tinta">{ROTULO_ACAO[acao] ?? acao}</span>
                    {/* O significado vai junto da acao quando a coluna dele some. */}
                    <span className="mt-0.5 block text-tinta-suave md:hidden">{SIGNIFICADO_NIVEL[estado.nivel]}</span>
                    <span className="mt-0.5 block text-xs text-tinta-suave">
                      {estado.pode ? `pode subir: ${estado.motivo}` : estado.motivo}
                    </span>
                  </td>
                  <td className="py-2 pr-2">
                    <Etiqueta tom={TOM_NIVEL[estado.nivel]}>{ROTULO_NIVEL[estado.nivel]}</Etiqueta>
                  </td>
                  <td className="hidden py-2 pr-2 text-tinta-suave md:table-cell">{SIGNIFICADO_NIVEL[estado.nivel]}</td>
                  <td className="py-1 text-right">
                    <div className="flex flex-col items-end gap-1">
                      {podeRebaixar && abaixo && (
                        <Botao variante="secundario" tamanho="sm" disabled={ocupado} onClick={() => mudar(acao, abaixo)}>
                          Rebaixar para {ROTULO_NIVEL[abaixo]}
                        </Botao>
                      )}
                      {podePromover && estado.pode && estado.proximo_nivel && (
                        // Secundario: na tabela seriam varios preenchidos, e
                        // subir a confianca nao e a acao principal da pagina.
                        <Botao variante="secundario" tamanho="sm" disabled={ocupado} onClick={() => mudar(acao, estado.proximo_nivel!)}>
                          Promover para {ROTULO_NIVEL[estado.proximo_nivel]}
                        </Botao>
                      )}
                      {!abaixo && !(podePromover && estado.pode && estado.proximo_nivel) && (
                        <span className="text-xs text-tinta-suave">no nivel mais baixo</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
