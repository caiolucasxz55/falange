import type { SVGProps } from "react";

/**
 * Icones da tela, em SVG inline e sem biblioteca (docs/visual.md, Etapa 2).
 *
 * Traco em `currentColor`: o icone pega a cor do texto em volta, entao segue
 * o token do lugar (text-perigo, text-sucesso...) sem cor propria. Decorativo
 * por padrao (aria-hidden): quem da o sentido e o rotulo escrito ao lado.
 * Com `titulo`, vira imagem com nome, para o caso raro de icone sozinho.
 */
interface IconeProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  /** Lado em px. Padrao 16. */
  tamanho?: number;
  /** Nome acessivel; sem ele o icone e decorativo. */
  titulo?: string;
}

function Icone({ tamanho = 16, titulo, children, ...resto }: IconeProps & { children: React.ReactNode }) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={titulo ? "img" : undefined}
      aria-hidden={titulo ? undefined : true}
      aria-label={titulo}
      focusable="false"
      {...resto}
    >
      {children}
    </svg>
  );
}

/** Bloqueada e fortaleza. */
export function Cadeado(props: IconeProps) {
  return (
    <Icone {...props}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </Icone>
  );
}

/** Criterio provado, evidencia, sucesso. */
export function Check(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Icone>
  );
}

/** Erro e aviso. */
export function Alerta(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M12 3.5L2.5 20h19L12 3.5z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.5h.01" />
    </Icone>
  );
}

/** Tempo: parada, prazo, idade da task. */
export function Relogio(props: IconeProps) {
  return (
    <Icone {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Icone>
  );
}

/** Prioridade alta, frente em combate. */
export function Fogo(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M12 21c-3.9 0-7-2.8-7-6.6 0-3.1 2-5.3 3.6-7 .3 1.8 1.2 3 2.4 3.6C11 7.6 12.4 4.8 15 3c-.2 2.6.8 4.3 2.2 6 1.1 1.3 1.8 2.8 1.8 5.1C19 18.1 15.9 21 12 21z" />
    </Icone>
  );
}

/** Seguranca, protecao, regiao conquistada. */
export function Escudo(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M12 3l7.5 3v5.5c0 4.6-3.1 8.2-7.5 9.5-4.4-1.3-7.5-4.9-7.5-9.5V6L12 3z" />
    </Icone>
  );
}
