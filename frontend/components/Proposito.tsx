import type { ReactNode } from "react";

/**
 * A frase do topo de cada pagina: para que ela serve, antes de qualquer
 * numero ou controle (docs/ux.md, U5). Quem chega pela primeira vez nao
 * sabe o que e "IA e aprendizado"; a frase diz.
 */
export function Proposito({ children }: { children: ReactNode }) {
  return <p className="mb-5 max-w-3xl text-base text-tinta-suave">{children}</p>;
}
