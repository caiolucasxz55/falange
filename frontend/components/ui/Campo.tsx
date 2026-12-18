"use client";

import {
  createContext,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

/**
 * Campo de formulario: rotulo, o controle, ajuda e erro, ligados por id.
 *
 *   <Campo rotulo="Titulo" ajuda="imperativo, sem ponto final" erro={erro}>
 *     <Entrada value={titulo} onChange={...} />
 *   </Campo>
 *
 * O controle acha o id, a ajuda e o erro pelo contexto. Fora de um Campo
 * (um filtro sem rotulo visivel), o controle vai sozinho com `aria-label`.
 */

interface Ligacao {
  id: string;
  descricao: string | undefined;
  invalido: boolean;
}

const LigacaoCampo = createContext<Ligacao | null>(null);

interface CampoProps {
  rotulo: ReactNode;
  /** Esconde o rotulo da vista, mas nao do leitor de tela. */
  rotuloOculto?: boolean;
  ajuda?: ReactNode;
  erro?: ReactNode;
  /** O "?" do conceito, ao lado do rotulo e fora do <label> (botao dentro de label e interativo aninhado). */
  dica?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Campo({ rotulo, rotuloOculto = false, ajuda, erro, dica, className = "", children }: CampoProps) {
  const id = useId();
  const idAjuda = ajuda ? `${id}-ajuda` : undefined;
  const idErro = erro ? `${id}-erro` : undefined;
  const descricao = [idAjuda, idErro].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {dica && !rotuloOculto ? (
        <span className="flex items-center gap-1.5">
          <label htmlFor={id} className="text-sm font-medium text-tinta">
            {rotulo}
          </label>
          {dica}
        </span>
      ) : (
        <label htmlFor={id} className={rotuloOculto ? "sr-only" : "text-sm font-medium text-tinta"}>
          {rotulo}
        </label>
      )}
      <LigacaoCampo value={{ id, descricao, invalido: Boolean(erro) }}>{children}</LigacaoCampo>
      {ajuda && (
        <p id={idAjuda} className="text-xs text-tinta-suave">
          {ajuda}
        </p>
      )}
      {erro && (
        <p id={idErro} className="rounded-md bg-perigo-fundo px-2 py-1 text-sm text-perigo">
          {erro}
        </p>
      )}
    </div>
  );
}

function useLigacao(id: string | undefined, descritoPor: string | undefined) {
  const ligacao = useContext(LigacaoCampo);
  return {
    // Dentro de um Campo, o controle ocupa a linha; sozinho (um filtro numa
    // barra), fica do tamanho do conteudo e quem chama da a largura.
    largura: ligacao ? "w-full" : "",
    id: id ?? ligacao?.id,
    "aria-describedby": [descritoPor, ligacao?.descricao].filter(Boolean).join(" ") || undefined,
    "aria-invalid": ligacao?.invalido || undefined,
  };
}

// Corpo e controle em 15px; 16px no celular, para o navegador nao dar zoom
// ao focar. Alvo de 38px no desktop e 44px no celular. A borda e a
// linha-campo (3.0 contra o fundo): a `linha` some.
const CONTROLE =
  "rounded-lg border border-linha-campo bg-superficie px-3 text-[16px] text-tinta placeholder:text-tinta-fraca disabled:cursor-not-allowed disabled:opacity-60 sm:text-base";
const ALTURA = "min-h-11 sm:min-h-[38px]";

type EntradaProps = InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> };

export function Entrada({ id, className = "", "aria-describedby": descritoPor, ...resto }: EntradaProps) {
  const { largura, ...ligacao } = useLigacao(id, descritoPor);
  return <input {...ligacao} className={`${CONTROLE} ${ALTURA} ${largura} ${className}`} {...resto} />;
}

type AreaTextoProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> };

export function AreaTexto({ id, className = "", "aria-describedby": descritoPor, ...resto }: AreaTextoProps) {
  const { largura, ...ligacao } = useLigacao(id, descritoPor);
  return <textarea {...ligacao} className={`${CONTROLE} py-2 ${largura} ${className}`} {...resto} />;
}

type EscolhaProps = SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLSelectElement> };

export function Escolha({ id, className = "", "aria-describedby": descritoPor, ...resto }: EscolhaProps) {
  const { largura, ...ligacao } = useLigacao(id, descritoPor);
  return <select {...ligacao} className={`${CONTROLE} ${ALTURA} pr-8 ${largura} ${className}`} {...resto} />;
}

type CaixaProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /** O texto ao lado da caixa: clicar nele marca. */
  rotulo: ReactNode;
  ref?: Ref<HTMLInputElement>;
};

/**
 * Caixa de marcar com o rotulo clicavel; a linha inteira e o alvo (44px no celular).
 * Ela ja e o proprio rotulo: nao vai dentro de um Campo, que so liga
 * Entrada, AreaTexto e Escolha.
 */
export function Caixa({ rotulo, className = "", ...resto }: CaixaProps) {
  return (
    <label className={`inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-tinta sm:min-h-8 ${className}`}>
      <input type="checkbox" className="size-4 shrink-0 accent-marca-forte" {...resto} />
      <span>{rotulo}</span>
    </label>
  );
}
