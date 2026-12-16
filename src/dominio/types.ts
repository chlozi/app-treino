// Tipos compartilhados entre o app (navegador) e as funções do servidor (Deno).
// Sem dependências externas: este código roda nos dois lugares.

export type Local = 'academia' | 'academia_pequena' | 'casa_equip' | 'casa_livre';
export type Bloco = 'Aquecimento' | 'Mobilidade e ativação' | 'Força' | 'Core' | 'Desaquecimento';
export type Cuidado =
  | 'joelho'
  | 'lombar'
  | 'ombro'
  | 'cotovelo'
  | 'punho'
  | 'quadril'
  | 'pos_parto'
  | 'hipermobilidade';

export interface Exercicio {
  id: string;
  nome: string;
  bloco: Bloco;
  /** reps = conta repetições; tempo = cronômetro */
  tipo: 'reps' | 'tempo';
  /** Onde dá para fazer. */
  locais: Local[];
  /** Situações em que o exercício NÃO entra. */
  evitarSe: Cuidado[];
  /** Grupo de movimento, usado para achar substitutos equivalentes. */
  padrao: string;
  dica: string;
  /** Carga inicial sugerida em kg (0 = peso do corpo). */
  cargaInicial: number;
  /** ID de vídeo do YouTube (não listado). Preenchido quando os vídeos existirem. */
  video?: string;
}

export interface Respostas {
  objetivos: string[];
  nivel: string;
  locais: Local[];
  dias: number;
  minutos: number;
  dores: string[];
  doresOutro: string;
  historico: string[];
  historicoOutro: string;
  mobilidade: string[];
  ciclo: string;
  acompanharCiclo: boolean;
  oura: boolean;
  sono: string;
  historia: string;
}

export interface ItemTreino {
  exercicioId: string;
  series: number;
  /** Repetições (tipo reps) ou segundos (tipo tempo). */
  alvo: number;
  descansoSeg: number;
  cargaKg: number;
  porQue: string;
}

export interface Treino {
  codigo: string; // A, B, C...
  nome: string;
  itens: ItemTreino[];
}

export interface Plano {
  entendimento: string[];
  comoMontei: string[];
  treinos: Treino[];
  geradoPor: 'ia' | 'regras';
  /** Nome do personal que ajustou o plano por último, se algum ajustou. */
  ajustadoPor?: string;
}

export interface CheckIn {
  local: Local;
  minutos: number;
  energia: 'baixa' | 'normal' | 'alta';
  diaDoCiclo?: number | null;
  prontidaoOura?: number | null;
}

export type Feedback = 'facil' | 'no_ponto' | 'dificil' | 'dor';
