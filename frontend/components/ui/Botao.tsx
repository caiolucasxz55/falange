import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

export type VarianteBotao = "primario" | "secundario" | "fantasma" | "perigo";
export type TamanhoBotao = "md" | "sm";

// Uma acao principal por tela: so ela e `primario` (o unico preenchido com a
// marca). O resto e secundario, fantasma ou fica num Menu. Cada variante
// junta texto e fundo na mesma string para o checar-ui medir o par, nos dois
// modos (claro e war room).
const VARIANTES: Record<VarianteBotao, string> = {
  primario: "bg-marca text-sobre-brasa hover:bg-marca-hover",
  secundario: "border border-linha-campo bg-superficie text-tinta hover:bg-tinta/10",
  fantasma: "text-tinta-suave hover:bg-tinta/10 hover:text-tinta",
  perigo: "bg-perigo text-tinta-inversa hover:bg-perigo/90",
};

// Alvo de 38px no desktop e 44px no celular (docs/ux.md, "Alvos"). O `sm`
// muda o respiro e a letra, nao o alvo.
const TAMANHOS: Record<TamanhoBotao, string> = {
  md: "min-h-11 px-4 text-base sm:min-h-[38px]",
  sm: "min-h-11 px-3 text-sm sm:min-h-[38px]",
};

const BASE =
  "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60";

export function classesBotao(variante: VarianteBotao = "secundario", tamanho: TamanhoBotao = "md"): string {
  return `${BASE} ${VARIANTES[variante]} ${TAMANHOS[tamanho]}`;
}

export interface BotaoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBotao;
  tamanho?: TamanhoBotao;
  /** Acao em curso: desabilita e mostra o giro, sem trocar a largura do botao a cada clique. */
  carregando?: boolean;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

/** Botao de texto. `type="button"` por padrao: submit e so quando se pede. */
export function Botao({
  variante = "secundario",
  tamanho = "md",
  carregando = false,
  disabled,
  className = "",
  type = "button",
  children,
  ...resto
}: BotaoProps) {
  return (
    <button
      type={type}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={`${classesBotao(variante, tamanho)} ${className}`}
      {...resto}
    >
      {carregando && <Giro />}
      {children}
    </button>
  );
}

/** Indicador de acao em curso. Parado com movimento reduzido. */
export function Giro() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      width={14}
      height={14}
      className="shrink-0 animate-spin motion-reduce:animate-none"
    >
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
      <path d="M8 2a6 6 0 0 1 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
