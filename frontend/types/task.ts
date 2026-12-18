// Espelho do modelo do backend (backend/models.py e backend/schemas.py).
// Os nomes dos campos seguem o backend (snake_case) de proposito: assim o
// JSON da API entra direto nestes tipos, sem camada de conversao.

// Os arrays sao a fonte unica: os tipos derivam deles e os <select> do
// formulario iteram sobre eles, entao opcao e tipo nunca divergem.
export const ESTIMATIVAS = ["PP", "P", "M", "G"] as const;
export const BLOCOS = ["frontend", "backend", "infra", "seguranca"] as const;
export const STATUS = ["aberta", "em_andamento", "concluida"] as const;
export const PRIORIDADES = ["alta", "media", "baixa"] as const;

export type Estimativa = (typeof ESTIMATIVAS)[number]; // "PP" | "P" | "M" | "G"
export type Bloco = (typeof BLOCOS)[number]; // "frontend" | "backend" | "infra" | "seguranca"
export type Status = (typeof STATUS)[number]; // "aberta" | "em_andamento" | "concluida"
export type Prioridade = (typeof PRIORIDADES)[number]; // "alta" | "media" | "baixa"

/** Token de conexao do MCP, como a lista devolve (TokenMCPOut).
 *
 * NUNCA carrega o segredo: ele existe uma vez, na resposta da criacao.
 */
export interface TokenMCP {
  id: number;
  nome: string;
  /** O pedaco publico, para reconhecer qual token e qual. */
  prefixo: string;
  projeto_id: number;
  criado_em: string;
  /** null = nunca usado. E o candidato obvio a revogar. */
  ultimo_uso_em: string | null;
  expira_em: string | null;
  revogado_em: string | null;
}

/** A resposta da CRIACAO, a unica que traz o segredo (TokenMCPCriado). */
export interface TokenMCPCriado extends TokenMCP {
  /** Em claro, e so aqui. Nao volta a aparecer. */
  token: string;
  aviso: string;
}

export interface NovoTokenMCP {
  nome: string;
  /** Dias de validade. Omitido, vale ate ser revogado. */
  dias?: number | null;
}

/** Um item do checklist de aceite da task (CriterioOut). */
export interface Criterio {
  id: number;
  texto: string;
  ordem: number;
  /** A prova deste criterio, ou null se ninguem verificou. */
  evidencia_id: number | null;
  /**
   * Data ISO de quando foi verificado, ou null.
   *
   * A tela MOSTRA o checklist, nao marca: clicar para dar por cumprido
   * seria o dev atestando a si mesmo, que e o que a evidencia veio
   * substituir. Quem preenche isto e `registrar_evidencia`.
   */
  cumprido_em: string | null;
}

/** Task como o backend devolve (TaskOut). */
export interface Task {
  id: number;
  titulo: string;
  descricao: string;
  estimativa: Estimativa;
  bloco: Bloco;
  responsavel: string | null;
  /** Id do usuario responsavel. O texto acima e o rotulo de quem nao tem conta. */
  responsavel_id: number | null;
  /** Quem criou. null nas tasks de antes da V2. */
  autor_id: number | null;
  /** De quem esta task depende. Pode ser mais de uma. */
  depende_de: number[];
  /** Quem depende desta task (o grafo cru, inclusive quem ja acabou). */
  travando: number[];
  /**
   * Quem ainda espera por ela: `travando` sem os concluidos, e vazio se esta
   * ja acabou. Calculado sobre o projeto inteiro, entao nao depende do filtro.
   */
  esperando: number[];
  /** Derivada: tem alguma dependencia ainda nao concluida. */
  bloqueada: boolean;
  /** Como se sabe que acabou. Vazia nas tasks antigas, sem criterio escrito. */
  criterios: Criterio[];
  /**
   * Derivado: a task esta concluida e algum criterio ficou sem prova (ou
   * nao ha criterio nenhum).
   *
   * So vem true em task concluida. Nao e acusacao: o humano PODE concluir
   * sem evidencia -- e a diferenca entre "ninguem conferiu" e "ninguem
   * sabe se alguem conferiu".
   */
  concluida_sem_evidencia: boolean;
  status: Status;
  prioridade: Prioridade;
  /** Datas ISO 8601 com timezone, como o backend devolve. */
  criada_em: string;
  atualizada_em: string;
  /** Primeira ida para em_andamento; null se nunca comecou. */
  iniciada_em: string | null;
  concluida_em: string | null;
  /**
   * Quando os criterios travaram (primeira ida para em_andamento). Dali em
   * diante, mexer neles exige `editar_criterio_travado` e fica registrado.
   */
  criterios_travados_em: string | null;
  /** O que mudou nos criterios depois do inicio, do mais antigo ao mais novo. */
  criterios_alterados_apos_inicio: AlteracaoCriterio[];
  /** Derivada pelo backend a partir de quem chamou; nao e declaravel. */
  origem: Origem;
  /** A entrega em que a task entra; null fora de marco. */
  marco_id: number | null;
}

/** Uma mudanca de criterio feita com a task ja andando (AlteracaoCriterioOut). */
export interface AlteracaoCriterio {
  criterio_id: number | null;
  acao: "criado" | "editado" | "removido";
  /** null na criacao. */
  antes: string | null;
  /** null na remocao. */
  depois: string | null;
  /** O criterio estava provado e deixou de estar. */
  prova_desligada: boolean;
  autor_id: number | null;
  em: string;
}

/** Payload de criacao (TaskNova). id e status sao definidos pelo backend. */
export interface NovaTask {
  titulo: string;
  descricao?: string;
  estimativa: Estimativa;
  bloco: Bloco;
  prioridade?: Prioridade;
  responsavel?: string | null;
  /** De 1 a 5, 10 a 200 chars cada. A Nova task exige ao menos 1. */
  criterios?: string[];
  marco_id?: number | null;
}

/** Campos que o board consegue editar de uma task existente. */
export interface EdicaoTask {
  titulo?: string;
  descricao?: string;
  estimativa?: Estimativa;
  bloco?: Bloco;
  prioridade?: Prioridade;
  /** "" remove o responsavel, mesma convencao da tool do MCP. */
  responsavel?: string;
  /** null tira a task do marco. */
  marco_id?: number | null;
}

/** Filtros do topo do board. Vazio = sem filtro. */
export interface FiltrosTask {
  bloco?: Bloco | "";
  prioridade?: Prioridade | "";
  responsavel?: string;
  /** "true": so as que esperam por dependencia aberta. Texto, como o resto da query. */
  bloqueada?: "true" | "";
}

export function isEstimativa(valor: string): valor is Estimativa {
  return (ESTIMATIVAS as readonly string[]).includes(valor);
}

export function isBloco(valor: string): valor is Bloco {
  return (BLOCOS as readonly string[]).includes(valor);
}

export function isPrioridade(valor: string): valor is Prioridade {
  return (PRIORIDADES as readonly string[]).includes(valor);
}

/** Dias inteiros desde uma data ISO do backend. */
export function diasDesde(iso: string): number {
  const ms = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

/** Um dos primeiros passos do projeto (GET /primeiros-passos). */
export interface PassoInicial {
  id: "criar_task" | "conectar_ia" | "convidar_time" | "definir_marco";
  titulo: string;
  feito: boolean;
  /** O que fazer, ou o que ja aconteceu, ja no alcance do papel de quem le. */
  texto: string;
  /** "nova-task" abre a gaveta; o resto e rota. null: o papel nao alcanca, ou ja esta feito. */
  acao: { rotulo: string; destino: string } | null;
}

export interface PrimeirosPassos {
  passos: PassoInicial[];
  feitos: number;
  total: number;
}

/** A prova ligada a uma task (GET /tasks/{id}/evidencias). */
export interface Evidencia {
  id: number;
  task_id: number;
  tipo: "commit" | "teste" | "link" | "manual";
  /** sha, nome do teste ou URL; vazio na prova manual. */
  referencia: string;
  resumo: string;
  autor_id: number | null;
  criada_em: string;
}

/** Registro solto do time: problema, decisao ou duvida. Nao e task. */
export interface Nota {
  id: number;
  texto: string;
  autor: string | null;
  autor_id: number | null;
  /** Task ligada; volta a null se a task for apagada. */
  task_id: number | null;
  resolvida: boolean;
  criada_em: string;
}

export interface NovaNota {
  texto: string;
  autor?: string | null;
  task_id?: number | null;
}

/** Edicao parcial da nota. `resolvida: false` reabre uma nota fechada. */
export interface EdicaoNota {
  texto?: string;
  autor?: string | null;
  task_id?: number | null;
  resolvida?: boolean;
}

/** Uma sugestao do motor de priorizacao do backend. */
export interface Sugestao {
  id: number;
  titulo: string;
  prioridade: Prioridade;
  estimativa: Estimativa;
  bloco: Bloco;
  responsavel: string | null;
  status: Status;
  score: number;
  /** Frases prontas explicando o score; vem do backend. */
  motivos: string[];
  /** Ids que esperam por esta task, direta ou transitivamente. */
  destrava: number[];
}

export interface Alerta {
  tipo: "inversao" | "inflacao" | "parada" | "marco_em_risco";
  task_id: number | null;
  mensagem: string;
  tasks_afetadas: number[];
}

export interface Priorizacao {
  sugestoes: Sugestao[];
  alertas: Alerta[];
  avisos: string[];
}

export interface Configuracao {
  perguntas_ativas: boolean;
}

/** Um marco: a entrega com data (MarcoOut). */
export interface Marco {
  id: number;
  nome: string;
  /** Data ISO (so o dia), ou null quando nao ha prazo. */
  data_alvo: string | null;
  fechado_em: string | null;
  criado_em: string;
}

export interface NovoMarco {
  nome: string;
  data_alvo?: string | null;
}

export type VereditoMarco =
  | "no_prazo"
  | "em_risco"
  | "atrasado"
  | "sem_data"
  | "concluido";

/** O veredito de prazo de um marco, COM a conta que o sustenta. */
export interface PrevisaoMarco {
  id: number;
  nome: string;
  data_alvo: string | null;
  veredito: VereditoMarco;
  /** Negativo quando a data ja passou. null quando nao ha data. */
  dias_ate_alvo: number | null;
  dias_de_trabalho_restante: number;
  tasks_total: number;
  tasks_concluidas: number;
  tasks_abertas: number;
  /** A frase com a conta: "12 dias de trabalho para 5 de calendario". */
  motivo: string;
}

/** `GET /evolucao`. Sai dos eventos, nao do estado atual. */
export interface Evolucao {
  throughput: {
    /** Datas ISO das segundas-feiras, da mais antiga para a mais nova. */
    semanas: string[];
    concluidas: number[];
    por_bloco: Record<string, number[]>;
  };
  tempo_de_ciclo: {
    mediana_dias: number | null;
    n: number;
    mais_rapido: number | null;
    mais_lento: number | null;
    /**
     * Conclusoes cujo inicio ficou fora da janela lida.
     *
     * Sao ciclos descartados, e so os LONGOS sao descartados -- entao a
     * mediana fica enviesada para baixo. Mostre quando for > 0.
     */
    sem_inicio_na_janela: number;
  };
  por_tipo: Record<string, number>;
  eventos_no_periodo: number;
  marcos: PrevisaoMarco[];
  /**
   * Presente quando ha pouco historico.
   *
   * Mostre ANTES dos numeros: "nao ha historico suficiente" e diferente
   * de "o time nao fez nada", e um grafico quase vazio diz a segunda
   * coisa sozinho.
   */
  aviso?: string;
}

export type OrigemPreferencia = "explicita" | "inferida";

export interface Preferencia {
  id: number;
  descricao: string;
  origem: OrigemPreferencia;
  ativa: boolean;
  criada_em: string;
}

/** Habito detectado nos dados que ainda nao virou preferencia. */
export interface PadraoCandidato {
  descricao: string;
  tipo: string;
  rotulo: string;
  ocorrencias: number;
  total: number;
  consistencia: number;
}

export interface ClasseCalibrada {
  n: number;
  mediana_dias: number | null;
  faixa: { minimo_dias: number | null; maximo_dias: number | null };
  veredito: "coerente" | "superestimada" | "subestimada" | "sem_dados";
}

/** GET /calibracao: o que cada estimativa valeu na pratica, no projeto e por bloco. */
export interface Calibracao {
  por_estimativa: Record<string, ClasseCalibrada>;
  por_bloco: Record<string, Record<string, ClasseCalibrada>>;
  amostra_minima?: number;
  n_total: number;
}

export interface Perfil {
  calibracao: Calibracao | null;
  aceitacao_por_tipo: Record<string, { n: number; aceitas: number; taxa: number }>;
  ajustes_comuns: string[];
  preferencias_ativas: Preferencia[];
  padroes_candidatos: PadraoCandidato[];
}

export type NivelAutonomia = "perguntar" | "confirmar_em_lote" | "automatico";

export interface AcaoAutonoma {
  nivel: NivelAutonomia;
  pode: boolean;
  proximo_nivel: NivelAutonomia | null;
  aceitas_seguidas: number;
  motivo: string;
}

export interface Autonomia {
  acoes: Record<string, AcaoAutonoma>;
  janela: number;
  niveis: NivelAutonomia[];
}

export type Origem = "ia" | "humano";

// ---------------------------------------------------------------------------
// identidade e papel
// ---------------------------------------------------------------------------

/** Os quatro papeis humanos mais a conta de servico da IA. */
export type Papel = "admin" | "lead" | "dev" | "leitor" | "ia";

/**
 * Acoes que a API protege.
 *
 * Espelha `ACOES` de `backend/dominio/papeis.py`, e precisa ser mantida em
 * sincronia a mao: acao nova la sem a entrada aqui vira erro de tipo na
 * primeira vez que a tela consultar `pode(...)`, que e o aviso barato.
 */
export type Acao =
  | "ler"
  | "criar_task"
  | "editar_task"
  | "definir_prioridade"
  | "atribuir_responsavel"
  | "mudar_status_task"
  | "marcar_bloqueio"
  | "apagar_task"
  | "apagar_task_propria"
  | "criar_nota"
  | "editar_nota"
  | "resolver_nota"
  | "apagar_nota"
  | "apagar_nota_propria"
  | "registrar_evidencia"
  | "apagar_evidencia"
  | "registrar_decisao"
  | "criar_preferencia"
  | "ativar_preferencia"
  | "promover_autonomia"
  | "rebaixar_autonomia"
  | "definir_configuracao"
  | "gerir_usuarios"
  | "gerir_projetos"
  | "gerir_marcos"
  | "editar_criterio_travado";

export interface Usuario {
  id: number;
  email: string;
  nome: string;
  papel: Papel;
  ativo: boolean;
  criado_em: string;
}

/** GET /eu: quem a API acha que sou e o que eu alcanco. */
export interface Eu {
  usuario: Usuario | null;
  papel: Papel | null;
  acoes: Acao[];
  /** true quando nao ha login e a API esta tratando a chamada como admin. */
  sem_login: boolean;
}

export interface Credenciais {
  email: string;
  senha: string;
}

/** O que o login devolve a tela. Os tokens ficam nos cookies, no proxy. */
export interface SessaoAberta {
  expira_em_minutos: number;
  usuario: Usuario;
}

export interface NovoUsuario {
  email: string;
  nome: string;
  senha: string;
  papel: Papel;
}

export interface EdicaoUsuario {
  nome?: string;
  papel?: Papel;
  ativo?: boolean;
}

// ---------------------------------------------------------------------------
// projetos
// ---------------------------------------------------------------------------

export interface Projeto {
  id: number;
  slug: string;
  nome: string;
  criado_em: string;
}

/** GET /projeto: em qual projeto a chamada caiu. */
export interface ProjetoAtual {
  projeto: Projeto;
  /** true quando a tela nao escolheu nada e caiu no projeto comum. */
  padrao: boolean;
}

export interface NovoProjeto {
  slug: string;
  nome: string;
}
