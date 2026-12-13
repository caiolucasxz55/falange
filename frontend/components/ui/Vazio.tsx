import type { ReactNode } from "react";

/**
 * Lista vazia: o que falta e como chegar la, nao so "nada aqui". Com
 * `acao`, o botao que resolve vem junto (docs/ux.md: "nunca deixar a pessoa
 * sem caminho").
 */
export function Vazio({
  children,
  acao,
  className = "mt-2",
}: {
  children: ReactNode;
  acao?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`text-sm text-tinta-suave ${className}`}>
      <p>{children}</p>
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  );
}
