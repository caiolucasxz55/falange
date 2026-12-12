"use client";

import { useEffect, useState } from "react";

import {
  definirConfiguracao,
  mensagemDoErro,
  verConfiguracao,
  verPriorizacao,
} from "@/lib/api";
import type { Alerta, Configuracao, Priorizacao } from "@/types/task";
import { Carregando, ErroDeCarga } from "@/components/Estados";
import { useSessao } from "@/components/SessaoProvider";

// Cor por tipo de alerta: inversao e o que mais pede acao.
const ESTILO_ALERTA: Record<Alerta["tipo"], string> = {
  inversao: "border-aviso bg-aviso-fundo text-tinta",
  inflacao: "border-linha bg-superficie-2 text-tinta",
  parada: "border-aviso bg-aviso-fundo text-tinta",
  // Aviso cheio (os outros sao aviso claro): e o unico alerta com data real
  // por tras, e o unico cujo custo de ignorar nao e recuperavel depois.
  // Vermelho nao: perigo e erro de formulario e de API.
  marco_em_risco: "border-aviso bg-aviso text-tinta",
};

type Resultado =
  | { versao: number; tipo: "ok"; dados: Priorizacao }
  | { versao: number; tipo: "erro"; mensagem: string };

interface PainelRecomendadasProps {
  /** Muda quando o board muda: a recomendacao precisa acompanhar. */
  versao: number;
}

/** Top 3 do motor de priorizacao, com os motivos e os alertas da fila.
 *
 * So leitura e sem IA: a mesma regra que a IA consulta, na tela. */
export function PainelRecomendadas({ versao }: PainelRecomendadasProps) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // "tentar de novo" depois de erro: o `versao` vem do board e nao muda so
  // porque esta busca falhou.
  const [tentativa, setTentativa] = useState(0);
  const [config, setConfig] = useState<Configuracao | null>(null);
  const [erroConfig, setErroConfig] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    verPriorizacao(3)
      .then((dados) => {
        if (ativo) setResultado({ versao, tipo: "ok", dados });
      })
      .catch((e: unknown) => {
        if (ativo) setResultado({ versao, tipo: "erro", mensagem: mensagemDoErro(e) });
      });
    return () => {
      ativo = false;
    };
  }, [versao, tentativa]);

  useEffect(() => {
    let ativo = true;
    verConfiguracao()
      .then((c) => {
        if (ativo) setConfig(c);
      })
      .catch(() => {
        // Sem configuracao o painel ainda serve; o interruptor e que some.
      });
    return () => {
      ativo = false;
    };
  }, []);

  // So o admin muda (dominio/papeis.py). Os outros veem o estado escrito, sem
  // um checkbox que daria 403 ao clicar.
  const { pode } = useSessao();
  const podeConfigurar = pode("definir_configuracao");

  function alternarPerguntas(ativas: boolean) {
    setErroConfig(null);
    // Otimista: o checkbox e controlado, entao sem isto ele so se mexeria
    // depois da ida e volta ao servidor. Falhou, volta ao que era.
    const anterior = config;
    setConfig({ perguntas_ativas: ativas });
    definirConfiguracao({ perguntas_ativas: ativas })
      .then(setConfig)
      .catch((e: unknown) => {
        setConfig(anterior);
        setErroConfig(mensagemDoErro(e));
      });
  }

  const dados = resultado?.tipo === "ok" ? resultado.dados : null;

  return (
    <section className="mb-4 rounded border border-linha bg-superficie p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-tinta">Proximas recomendadas</h2>
        {config && !podeConfigurar && (
          <p className="text-xs text-tinta-suave">
            {config.perguntas_ativas
              ? "a IA pergunta antes de decidir"
              : "a IA decide sozinha e diz o que escolheu"}
          </p>
        )}
        {config && podeConfigurar && (
          <label className="flex items-center gap-2 text-xs text-tinta-suave">
            <input
              type="checkbox"
              checked={config.perguntas_ativas}
              onChange={(e) => alternarPerguntas(e.target.checked)}
              className="h-3.5 w-3.5"
            />
            a IA pergunta antes de decidir
          </label>
        )}
      </div>

      {erroConfig && (
        <p className="mt-2 rounded border border-perigo-linha bg-perigo-fundo p-2 text-xs text-perigo">
          {erroConfig}
        </p>
      )}

      {resultado === null && <Carregando />}

      {resultado?.tipo === "erro" && (
        <ErroDeCarga
          mensagem={`Nao foi possivel carregar as recomendacoes: ${resultado.mensagem}`}
          onTentar={() => {
            setResultado(null);
            setTentativa((t) => t + 1);
          }}
        />
      )}

      {dados?.avisos.map((aviso) => (
        <p
          key={aviso}
          className="mt-2 rounded border border-aviso bg-aviso-fundo p-2 text-xs text-tinta"
        >
          {aviso}
        </p>
      ))}

      {dados && dados.sugestoes.length > 0 && (
        <ol className="mt-3 space-y-2">
          {dados.sugestoes.map((sugestao, posicao) => (
            <li
              key={sugestao.id}
              className="rounded border border-linha p-2 text-sm"
            >
              <div className="flex items-start gap-2">
                <span className="mt-0.5 text-xs font-medium text-tinta-suave">
                  {posicao + 1}
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-tinta">
                    <span className="mr-1 text-tinta-suave">#{sugestao.id}</span>
                    {sugestao.titulo}
                  </p>
                  <p className="mt-0.5 text-xs text-tinta-suave">
                    {sugestao.motivos.join(" · ")}
                  </p>
                </div>
                <span className="ml-auto shrink-0 rounded bg-superficie-2 px-2 py-0.5 text-xs text-tinta-suave">
                  {sugestao.score}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}

      {dados && dados.sugestoes.length === 0 && (
        <p className="mt-3 text-xs text-tinta-suave">
          Nenhuma task livre: o que resta esta bloqueado ou concluido.
        </p>
      )}

      {dados && dados.alertas.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {dados.alertas.map((alerta, indice) => (
            <li
              key={`${alerta.tipo}-${alerta.task_id ?? indice}`}
              className={`rounded border p-2 text-xs ${ESTILO_ALERTA[alerta.tipo]}`}
            >
              <span className="font-medium">{alerta.tipo}</span> · {alerta.mensagem}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
