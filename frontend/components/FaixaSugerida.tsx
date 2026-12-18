"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

import { ErroDeCarga } from "@/components/Estados";
import { Fogo } from "@/components/icones";
import { useSessao } from "@/components/SessaoProvider";
import { hrefDaTask } from "@/components/TaskCard";
import { Botao } from "@/components/ui/Botao";
import { Caixa } from "@/components/ui/Campo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { definirConfiguracao, mensagemDoErro, verConfiguracao, verPriorizacao } from "@/lib/api";
import type { Alerta, Configuracao, Priorizacao } from "@/types/task";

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

interface FaixaSugeridaProps {
  /** Muda quando o board muda: a sugestao precisa acompanhar. */
  versao: number;
}

/**
 * A proxima sugerida, em uma linha: a primeira do motor de priorizacao (o
 * mesmo que a IA consulta), com o motivo. Clicar abre a task no painel de
 * detalhe. "Ver outras opcoes" abre o resto: as outras sugestoes, os
 * alertas da fila e o interruptor de a IA perguntar antes de decidir.
 */
export function FaixaSugerida({ versao }: FaixaSugeridaProps) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // "tentar de novo" depois de erro: o `versao` vem do board e nao muda so
  // porque esta busca falhou.
  const [tentativa, setTentativa] = useState(0);
  const [config, setConfig] = useState<Configuracao | null>(null);
  const [erroConfig, setErroConfig] = useState<string | null>(null);
  const [aberta, setAberta] = useState(false);
  const idMais = useId();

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
        // Sem configuracao a faixa ainda serve; o interruptor e que some.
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
  const [primeira, ...outras] = dados?.sugestoes ?? [];
  // Marco em risco fica sempre a vista; o resto dos alertas, no "ver mais".
  const alertasFixos = (dados?.alertas ?? []).filter((a) => a.tipo === "marco_em_risco");
  const alertas = (dados?.alertas ?? []).filter((a) => a.tipo !== "marco_em_risco");
  const rotuloMais = [
    outras.length > 0 && `ver outra${outras.length > 1 ? "s" : ""} ${outras.length} opc${outras.length > 1 ? "oes" : "ao"}`,
    alertas.length > 0 && `${alertas.length} alerta${alertas.length > 1 ? "s" : ""}`,
  ]
    .filter(Boolean)
    .join(" e ");

  return (
    <section aria-label="Proxima sugerida" className="mb-4 rounded-xl border border-linha bg-superficie px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span aria-hidden className="text-marca-forte">
          <Fogo tamanho={18} />
        </span>
        {/* Uma linha do sm para cima; no celular, a linha inteira e ate duas,
            senao o corte come o titulo da task e sobra so "Proxima sugerida". */}
        <p className="line-clamp-2 min-w-0 basis-[calc(100%-2.5rem)] text-base text-tinta sm:flex-1 sm:basis-auto sm:truncate">
          {resultado === null && <span className="text-tinta-suave">Buscando a proxima sugerida...</span>}
          {primeira && (
            <>
              <span className="font-medium">Proxima sugerida: </span>
              <Link
                href={hrefDaTask(primeira.id)}
                scroll={false}
                className="font-medium underline decoration-linha-campo underline-offset-2 hover:decoration-tinta"
              >
                #{primeira.id} {primeira.titulo}
              </Link>
              {primeira.motivos.length > 0 && <span className="text-tinta-suave"> · {primeira.motivos.join(" · ")}</span>}
            </>
          )}
          {dados && !primeira && (
            // Vale para o projeto cheio e para o vazio: "o que resta esta
            // bloqueado" mentia quando nao restava nada.
            <span className="text-tinta-suave">Nenhuma sugestao: nao ha task livre para pegar agora.</span>
          )}
        </p>
        {dados && (
          <Botao
            variante="fantasma"
            tamanho="sm"
            aria-expanded={aberta}
            aria-controls={idMais}
            onClick={() => setAberta((a) => !a)}
            className="shrink-0"
          >
            {aberta ? "fechar" : rotuloMais || "mais"}
          </Botao>
        )}
      </div>

      {resultado?.tipo === "erro" && (
        <ErroDeCarga
          className="mt-2"
          mensagem={`Nao foi possivel carregar a sugestao: ${resultado.mensagem}`}
          onTentar={() => {
            setResultado(null);
            setTentativa((t) => t + 1);
          }}
        />
      )}

      {/* Aviso do motor e alerta de marco em risco nao esperam o clique: e o
          que tem custo de ignorar. */}
      {dados?.avisos.map((aviso) => (
        <p key={aviso} className="mt-2 rounded-lg border border-aviso bg-aviso-fundo p-2 text-sm text-tinta">
          {aviso}
        </p>
      ))}
      {alertasFixos.map((alerta, indice) => (
        <p key={`${alerta.tipo}-${alerta.task_id ?? indice}`} className={`mt-2 rounded-lg border p-2 text-sm ${ESTILO_ALERTA[alerta.tipo]}`}>
          <span className="font-medium">marco em risco</span> · {alerta.mensagem}
        </p>
      ))}

      {aberta && dados && (
        <div id={idMais} className="mt-2 space-y-3 border-t border-linha pt-3">
          {outras.length > 0 && (
            <ol className="space-y-2" start={2}>
              {outras.map((sugestao, posicao) => (
                <li key={sugestao.id} className="flex items-start gap-2 text-base">
                  <span className="mt-0.5 text-sm font-medium text-tinta-suave">{posicao + 2}</span>
                  <div className="min-w-0">
                    <Link
                      href={hrefDaTask(sugestao.id)}
                      scroll={false}
                      className="font-medium text-tinta underline decoration-linha-campo underline-offset-2 hover:decoration-tinta"
                    >
                      #{sugestao.id} {sugestao.titulo}
                    </Link>
                    <p className="mt-0.5 text-sm text-tinta-suave">{sugestao.motivos.join(" · ")}</p>
                  </div>
                  <Etiqueta className="ml-auto shrink-0" title="pontuacao do motor de priorizacao">
                    {sugestao.score}
                  </Etiqueta>
                </li>
              ))}
            </ol>
          )}

          {alertas.length > 0 && (
            <ul className="space-y-1.5">
              {alertas.map((alerta, indice) => (
                <li key={`${alerta.tipo}-${alerta.task_id ?? indice}`} className={`rounded-lg border p-2 text-sm ${ESTILO_ALERTA[alerta.tipo]}`}>
                  <span className="font-medium">{alerta.tipo}</span> · {alerta.mensagem}
                </li>
              ))}
            </ul>
          )}

          {config && !podeConfigurar && (
            <p className="text-sm text-tinta-suave">
              {config.perguntas_ativas ? "A IA pergunta antes de decidir." : "A IA decide sozinha e diz o que escolheu."}
            </p>
          )}
          {config && podeConfigurar && (
            <Caixa
              rotulo="a IA pergunta antes de decidir"
              checked={config.perguntas_ativas}
              onChange={(e) => alternarPerguntas(e.target.checked)}
            />
          )}
          {erroConfig && (
            <p className="rounded-lg border border-perigo-linha bg-perigo-fundo p-2 text-sm text-perigo">{erroConfig}</p>
          )}
        </div>
      )}
    </section>
  );
}
