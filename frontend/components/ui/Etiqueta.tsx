import type { HTMLAttributes, ReactNode } from "react";

export type TomEtiqueta = "neutro" | "sucesso" | "aviso" | "perigo" | "alta" | "media" | "baixa";

// Texto e fundo juntos, para o checar-ui medir o par nos dois modos. O neutro
// e a `linha` (nao a superficie-2, que o war room nao tem): serve no claro e
// no escuro.
const TONS: Record<TomEtiqueta, string> = {
  neutro: "bg-linha text-tinta",
  sucesso: "bg-sucesso font-medium text-sobre-sucesso",
  aviso: "bg-aviso font-medium text-sobre-brasa",
  perigo: "bg-perigo-fundo font-medium text-perigo",
  alta: "bg-prioridade-alta font-medium text-sobre-brasa",
  media: "bg-prioridade-media font-medium text-sobre-brasa",
  baixa: "bg-prioridade-baixa font-medium text-sobre-brasa",
};

/** So a cor do tom, para quem pinta outra coisa igual (a barra da prioridade do card). */
export function corDoTom(tom: TomEtiqueta): string {
  return TONS[tom];
}

interface EtiquetaProps extends HTMLAttributes<HTMLSpanElement> {
  tom?: TomEtiqueta;
  children: ReactNode;
}

/**
 * Chip de prioridade, bloco, estado. Metadado: 13px, e a cor nunca anda
 * sem a palavra. Quebra linha em vez de cortar: card tem overflow escondido,
 * e um responsavel longo cortado some sem aviso.
 */
export function Etiqueta({ tom = "neutro", className = "", children, ...resto }: EtiquetaProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 max-w-full text-xs break-words ${TONS[tom]} ${className}`}
      {...resto}
    >
      {children}
    </span>
  );
}
