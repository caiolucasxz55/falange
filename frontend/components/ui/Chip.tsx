"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "aria-pressed"> & {
  /** Ligado: o filtro esta valendo. */
  ativo: boolean;
  children: ReactNode;
};

/**
 * Filtro que liga e desliga (Todas, Minhas, Bloqueadas). E um botao com
 * aria-pressed: o leitor de tela diz "pressionado". Ligado, a tinta escura,
 * e nao a cor da marca: o unico botao preenchido da tela e a acao principal.
 */
export function Chip({ ativo, className = "", children, ...resto }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors disabled:opacity-60 sm:min-h-[34px] ${
        ativo
          ? "border-tinta bg-tinta text-sobre-tinta"
          : "border-linha-campo bg-superficie text-tinta-suave hover:bg-tinta/10 hover:text-tinta"
      } ${className}`}
      {...resto}
    >
      {children}
    </button>
  );
}
