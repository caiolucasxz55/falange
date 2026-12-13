import type { HTMLAttributes, ReactNode } from "react";

type Elemento = "div" | "section" | "article" | "li" | "aside";

interface CartaoProps extends HTMLAttributes<HTMLElement> {
  /** O elemento de verdade: section para painel com titulo, article para card. */
  como?: Elemento;
  children: ReactNode;
}

/**
 * Superficie que flutua: raio 10, borda `linha` e sombra leve. O respiro
 * (12/14 no card, mais num painel) fica com quem usa, pelo className.
 */
export function Cartao({ como: Tag = "div", className = "", children, ...resto }: CartaoProps) {
  return (
    <Tag className={`rounded-[10px] border border-linha bg-superficie shadow-sm ${className}`} {...resto}>
      {children}
    </Tag>
  );
}
