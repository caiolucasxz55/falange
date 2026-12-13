import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

type VarianteIcone = "fantasma" | "secundario";

const VARIANTES: Record<VarianteIcone, string> = {
  fantasma: "text-tinta-suave hover:bg-tinta/10 hover:text-tinta",
  secundario: "border border-linha-campo bg-superficie text-tinta hover:bg-tinta/10",
};

export interface BotaoIconeProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  /** Obrigatorio: e o unico nome que o leitor de tela tem para o botao. */
  rotulo: string;
  variante?: VarianteIcone;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

/** Botao so de icone: 38x38 no desktop, 44x44 no celular, sempre com nome. */
export function BotaoIcone({
  rotulo,
  variante = "fantasma",
  className = "",
  type = "button",
  title,
  children,
  ...resto
}: BotaoIconeProps) {
  return (
    <button
      type={type}
      aria-label={rotulo}
      title={title ?? rotulo}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:size-[38px] ${VARIANTES[variante]} ${className}`}
      {...resto}
    >
      {children}
    </button>
  );
}
