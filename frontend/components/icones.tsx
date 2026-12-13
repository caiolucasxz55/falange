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

/** Board: as colunas. */
export function Colunas(props: IconeProps) {
  return (
    <Icone {...props}>
      <rect x="3.5" y="4" width="5" height="16" rx="1.5" />
      <rect x="10.5" y="4" width="5" height="11" rx="1.5" />
      <rect x="17.5" y="4" width="3" height="7" rx="1.5" />
    </Icone>
  );
}

/** Evolucao: o grafico do ritmo. */
export function Grafico(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M4 4v16h16" />
      <path d="M8 15l3.5-4 3 2.5L20 7" />
    </Icone>
  );
}

/** IA e aprendizado. */
export function Faisca(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
      <path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7L19 16z" />
    </Icone>
  );
}

/** Time: as pessoas. */
export function Pessoas(props: IconeProps) {
  return (
    <Icone {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" />
      <path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.8c2 .7 3.2 2.4 3.5 5.2" />
    </Icone>
  );
}

/** Ajuda. */
export function Interrogacao(props: IconeProps) {
  return (
    <Icone {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" />
      <path d="M12 17.5h.01" />
    </Icone>
  );
}

/** Busca e paleta de comandos. */
export function Lupa(props: IconeProps) {
  return (
    <Icone {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </Icone>
  );
}

/** Nova task. */
export function Mais(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icone>
  );
}

/** Notas. */
export function Nota(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M5 4h14v11l-5 5H5z" />
      <path d="M14 20v-5h5" />
    </Icone>
  );
}

/** Abrir o menu (celular). */
export function Hamburguer(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Icone>
  );
}

/** Recolher ou abrir a barra lateral: a seta aponta para onde ela vai. */
export function Seta({ para = "esquerda", ...props }: IconeProps & { para?: "esquerda" | "direita" }) {
  return (
    <Icone {...props}>
      <path d={para === "esquerda" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </Icone>
  );
}

/** Projeto (troca de projeto na paleta). */
export function Pasta(props: IconeProps) {
  return (
    <Icone {...props}>
      <path d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
    </Icone>
  );
}
