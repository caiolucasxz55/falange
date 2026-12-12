/**
 * Resposta de GET /campanha (backend/dominio/campanha.py). O mapa do war
 * room: hexagonos por regiao, as contas e o resumo das tasks.
 */
import type { Bloco, PrevisaoMarco } from "@/types/task";

export type EstadoHexagono = "livre" | "em_combate" | "fortaleza" | "conquistado" | "sem_prova";

export const ESTADOS_HEXAGONO: EstadoHexagono[] = [
  "livre",
  "em_combate",
  "fortaleza",
  "conquistado",
  "sem_prova",
];

export interface Hexagono {
  /** Coordenada axial LOCAL da regiao: o centro dela e (0, 0). */
  q: number;
  r: number;
  task_id: number;
  /** Qual dos N hexagonos da task (0 e o primeiro). */
  parte: number;
  estado: EstadoHexagono;
}

export interface FrenteParada {
  task_id: number;
  titulo: string;
  dias: number;
}

export interface QueTrava {
  task_id: number;
  titulo: string;
  /** Quem ainda espera por ela (dependente ja concluido nao entra). */
  travando: number[];
  estado: EstadoHexagono;
}

export interface Regiao {
  bloco: Bloco;
  tasks: number;
  hexagonos: Hexagono[];
  contagem: Record<EstadoHexagono, number>;
  total: number;
  pct_conquistado: number;
  pct_sem_prova: number;
  frentes_paradas: FrenteParada[];
  mais_travam: QueTrava[];
}

export interface TaskDaCampanha {
  id: number;
  titulo: string;
  bloco: Bloco;
  estimativa: string;
  status: string;
  estado: EstadoHexagono;
  hexagonos: number;
  travando: number[];
  depende_de: number[];
  criterios: { texto: string; provado: boolean }[];
  concluida_em: string | null;
}

export interface Campanha {
  regioes: Regiao[];
  total: {
    contagem: Record<EstadoHexagono, number>;
    total: number;
    pct_conquistado: number;
    pct_sem_prova: number;
  };
  escala: Record<string, { hexagonos: number; fonte: "medida" | "nominal"; no_teto: boolean }>;
  tasks: TaskDaCampanha[];
  dias_parada: number;
  marco: null | {
    id: number;
    nome: string;
    data_alvo: string | null;
    fechado_em: string | null;
    previsao: Omit<PrevisaoMarco, "id">;
  };
}
