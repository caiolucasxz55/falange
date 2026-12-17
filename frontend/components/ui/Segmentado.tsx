"use client";

import { useRef, type KeyboardEvent } from "react";

export interface OpcaoSegmentada<T extends string> {
  valor: T;
  rotulo: string;
}

interface SegmentadoProps<T extends string> {
  /** Nome do grupo para o leitor de tela ("Status"). */
  rotulo: string;
  opcoes: OpcaoSegmentada<T>[];
  valor: T;
  onMudar: (valor: T) => void;
  desabilitado?: boolean;
  /**
   * Ativacao manual: as setas so andam o foco, e Enter, Espaco ou clique
   * escolhem. Para escolha com efeito que nao se desfaz (o status de uma
   * task: ir para em andamento trava os criterios), onde passar pelas
   * opcoes com as setas nao pode gravar cada uma.
   */
  manual?: boolean;
}

/**
 * Escolha entre 2 a 4 opcoes, todas a vista (o status de uma task). E um
 * radiogroup: uma parada de Tab so, e as setas trocam a escolha (ou so o
 * foco, com `manual`). Escolher a opcao que ja esta marcada nao avisa.
 */
export function Segmentado<T extends string>({
  rotulo,
  opcoes,
  valor,
  onMudar,
  desabilitado = false,
  manual = false,
}: SegmentadoProps<T>) {
  const grupo = useRef<HTMLDivElement>(null);

  function escolher(novo: T) {
    if (novo !== valor) onMudar(novo);
  }

  function teclado(e: KeyboardEvent) {
    const botoes = [...(grupo.current?.querySelectorAll<HTMLButtonElement>("[role=radio]") ?? [])];
    const focada = botoes.indexOf(document.activeElement as HTMLButtonElement);
    const i = manual && focada >= 0 ? focada : opcoes.findIndex((o) => o.valor === valor);
    const passo = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const proxima = (i + passo + opcoes.length) % opcoes.length;
    if (!manual) escolher(opcoes[proxima].valor);
    botoes[proxima]?.focus();
  }

  return (
    <div
      ref={grupo}
      role="radiogroup"
      aria-label={rotulo}
      onKeyDown={teclado}
      className="inline-flex rounded-lg border border-linha-campo bg-superficie p-0.5"
    >
      {opcoes.map((opcao) => {
        const marcada = opcao.valor === valor;
        return (
          <button
            key={opcao.valor}
            type="button"
            role="radio"
            aria-checked={marcada}
            tabIndex={marcada ? 0 : -1}
            disabled={desabilitado}
            onClick={() => escolher(opcao.valor)}
            className={`min-h-10 rounded-md px-3 text-sm font-medium transition-colors disabled:opacity-60 sm:min-h-[34px] ${
              marcada ? "bg-marca text-sobre-brasa" : "text-tinta-suave hover:bg-tinta/10 hover:text-tinta"
            }`}
          >
            {opcao.rotulo}
          </button>
        );
      })}
    </div>
  );
}
