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
}

/**
 * Escolha entre 2 a 4 opcoes, todas a vista (o status de uma task). E um
 * radiogroup: uma parada de Tab so, e as setas trocam a escolha.
 */
export function Segmentado<T extends string>({ rotulo, opcoes, valor, onMudar, desabilitado = false }: SegmentadoProps<T>) {
  const grupo = useRef<HTMLDivElement>(null);

  function teclado(e: KeyboardEvent) {
    const i = opcoes.findIndex((o) => o.valor === valor);
    const passo = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const proxima = (i + passo + opcoes.length) % opcoes.length;
    onMudar(opcoes[proxima].valor);
    grupo.current?.querySelectorAll<HTMLButtonElement>("[role=radio]")[proxima]?.focus();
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
            onClick={() => onMudar(opcao.valor)}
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
