/**
 * Cor de cada regiao e rotulo de cada estado (docs/visual.md, Etapa 4).
 *
 * As classes vao escritas por inteiro: o Tailwind so gera o que encontra no
 * fonte, e montar "fill-" + cor em tempo de execucao nao geraria nada.
 */
import type { EstadoHexagono } from "@/types/campanha";
import type { Bloco } from "@/types/task";

interface CorRegiao {
  /** Preenchimento do hexagono conquistado. */
  preenche: string;
  /** Contorno cheio (em combate). */
  contorno: string;
  /** Contorno a 20% (livre). */
  contornoFraco: string;
  /**
   * Nome da regiao. Sempre com `bg-fundo` junto: brasa-1 sobre a
   * `superficie` do war room da 4.37, abaixo de 4.5 (nota 60). Sobre o
   * `fundo` as quatro passam, e o checar-cores mede este par.
   */
  nome: string;
  /** Barra do painel lateral. */
  barra: string;
  /** Filete do aviso de conquista (nao-texto: 3.0 basta). */
  borda: string;
  /**
   * Faixa "Regiao conquistada": a cor da regiao de fundo e o `fundo` como
   * texto -- o mesmo par do nome da regiao, invertido, com o mesmo contraste.
   */
  faixa: string;
}

export const COR_REGIAO: Record<Bloco, CorRegiao> = {
  frontend: {
    preenche: "fill-brasa-4",
    contorno: "stroke-brasa-4",
    contornoFraco: "stroke-brasa-4/20",
    nome: "bg-fundo text-brasa-4",
    barra: "bg-brasa-4",
    borda: "border-brasa-4",
    faixa: "bg-brasa-4 text-fundo",
  },
  backend: {
    preenche: "fill-brasa-3",
    contorno: "stroke-brasa-3",
    contornoFraco: "stroke-brasa-3/20",
    nome: "bg-fundo text-brasa-3",
    barra: "bg-brasa-3",
    borda: "border-brasa-3",
    faixa: "bg-brasa-3 text-fundo",
  },
  infra: {
    preenche: "fill-brasa-2",
    contorno: "stroke-brasa-2",
    contornoFraco: "stroke-brasa-2/20",
    nome: "bg-fundo text-brasa-2",
    barra: "bg-brasa-2",
    borda: "border-brasa-2",
    faixa: "bg-brasa-2 text-fundo",
  },
  seguranca: {
    preenche: "fill-brasa-1",
    contorno: "stroke-brasa-1",
    contornoFraco: "stroke-brasa-1/20",
    nome: "bg-fundo text-brasa-1",
    barra: "bg-brasa-1",
    borda: "border-brasa-1",
    faixa: "bg-brasa-1 text-fundo",
  },
};

export const NOME_REGIAO: Record<Bloco, string> = {
  frontend: "Frontend",
  backend: "Backend",
  infra: "Infra",
  seguranca: "Seguranca",
};

export const ROTULO_ESTADO: Record<EstadoHexagono, string> = {
  livre: "livre",
  em_combate: "em combate",
  fortaleza: "fortaleza",
  conquistado: "conquistado",
  sem_prova: "conquistado sem prova",
};

/** O que cada estado quer dizer, para a legenda. */
export const EXPLICA_ESTADO: Record<EstadoHexagono, string> = {
  livre: "ainda ninguem pegou",
  em_combate: "em andamento",
  fortaleza: "travada por outra task",
  conquistado: "concluida, com prova em todo criterio",
  sem_prova: "concluida sem prova; fica fora do %",
};
