/**
 * Os conceitos do Falange, num lugar so: a pagina /ajuda lista estes, e cada
 * "?" da tela abre a linha daqui (components/DicaTermo.tsx). Mudar o texto
 * aqui muda nos dois.
 */

import type { Estimativa } from "@/types/task";

export interface Termo {
  /** O nome como aparece na tela. */
  nome: string;
  /** O que e, em uma linha. */
  linha: string;
  /** Um caso concreto. */
  exemplo: string;
}

export const GLOSSARIO = {
  estimativa: {
    nome: "estimativa",
    linha: "O tamanho da task em quatro classes: PP, P, M e G, cada uma com uma faixa de dias.",
    exemplo: "M e de um dia e meio a 4 dias: uma tela nova com a rota que ela chama.",
  },
  calibracao: {
    nome: "calibracao",
    linha: "O quanto cada estimativa valeu na pratica neste projeto, medido pelas tasks ja concluidas.",
    exemplo: "Se as tasks M daqui levam 6 dias, M esta subestimada: a proxima M talvez seja G.",
  },
  criterio: {
    nome: "criterio de aceite",
    linha: "Como se sabe que a task acabou: algo que da para olhar e dizer cumpriu ou nao cumpriu.",
    exemplo: "\"O login com token vencido responde 401\" e criterio; \"funcionar bem\" nao e.",
  },
  evidencia: {
    nome: "evidencia",
    linha: "A prova ligada a um criterio: o commit, o teste ou o link que mostra que ele foi cumprido.",
    exemplo: "O commit que cita #12 no titulo e muda a rota de login prova o criterio do 401.",
  },
  autonomia: {
    nome: "autonomia",
    linha: "Quanto a IA pode fazer sozinha em cada tipo de acao: perguntar, confirmar em lote ou automatico.",
    exemplo: "Com estimar em automatico, a IA estima e so conta depois; em perguntar, pergunta antes.",
  },
  preferencia: {
    nome: "preferencia",
    linha: "Uma regra do time que a IA passa a seguir, so depois que alguem do time confirma.",
    exemplo: "\"Toda task de seguranca nasce com prioridade alta\" vira preferencia ativa.",
  },
  marco: {
    nome: "marco",
    linha: "Uma entrega com data: as tasks dela e a previsao de se o ritmo do time chega a tempo.",
    exemplo: "\"Entrega de janeiro\", dia 31, com 12 tasks: a previsao diz se fecha ate la.",
  },
  warRoom: {
    nome: "war room",
    linha: "O trabalho do time como mapa: cada task e um hexagono, e cada bloco e uma regiao.",
    exemplo: "Uma task concluida com prova acende o hexagono dela; sem prova, ele fica hachurado.",
  },
} as const satisfies Record<string, Termo>;

export type ChaveTermo = keyof typeof GLOSSARIO;

/** Os termos na ordem da /ajuda. */
export const TERMOS: readonly ChaveTermo[] = [
  "estimativa",
  "calibracao",
  "criterio",
  "evidencia",
  "autonomia",
  "preferencia",
  "marco",
  "warRoom",
];

/**
 * O que cada classe de estimativa significa. Mesmas faixas do backend
 * (backend/dominio/calibracao.py, FAIXAS): PP ate 0,5 dia, P de 0,5 a 1,5,
 * M de 1,5 a 4, G acima de 4.
 */
export const SIGNIFICADO_ESTIMATIVA: Record<Estimativa, string> = {
  PP: "ate meio dia",
  P: "de meio dia a um dia e meio",
  M: "de um dia e meio a 4 dias",
  G: "mais de 4 dias",
};

/** "PP - ate meio dia", para o seletor. */
export function rotuloEstimativa(estimativa: Estimativa): string {
  return `${estimativa} - ${SIGNIFICADO_ESTIMATIVA[estimativa]}`;
}
