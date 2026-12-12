import type { ReactNode } from "react";

import { Alerta } from "@/components/icones";

/**
 * Busca que falhou: a mensagem e o que fazer. Sem o botao, a unica saida era
 * recarregar a pagina inteira -- e perder o que estava aberto nela.
 */
export function ErroDeCarga({
  mensagem,
  onTentar,
  className = "mt-2",
}: {
  /** O texto inteiro, ja com o contexto ("Nao foi possivel carregar ..."). */
  mensagem: string;
  onTentar: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex items-start gap-2 rounded border border-perigo-linha bg-perigo-fundo p-2 text-xs text-perigo ${className}`}
    >
      <Alerta className="mt-0.5 shrink-0" tamanho={14} />
      <p className="min-w-0 flex-1">{mensagem}</p>
      <button
        type="button"
        onClick={onTentar}
        className="shrink-0 font-medium underline hover:no-underline"
      >
        tentar de novo
      </button>
    </div>
  );
}

/** Lista vazia: o que falta e como chegar la, nao so "nada aqui". */
export function Vazio({ children, className = "mt-2" }: { children: ReactNode; className?: string }) {
  return <p className={`text-xs text-tinta-suave ${className}`}>{children}</p>;
}

/**
 * Primeira busca (ou "tentar de novo") ainda sem resposta. So aparece sem
 * dado nenhum: a recarga do polling mantem o que ja estava na tela.
 */
export function Carregando({ className = "mt-2" }: { className?: string }) {
  return (
    <p role="status" className={`text-xs text-tinta-suave ${className}`}>
      Carregando...
    </p>
  );
}
