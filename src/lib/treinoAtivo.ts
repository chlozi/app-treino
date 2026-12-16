// Treino em andamento, guardado no aparelho para sobreviver a um recarregar da página.
import type { Feedback, ItemTreino, Local } from '../../supabase/functions/_shared/types.ts';

export interface TreinoAtivo {
  sessaoId: string;
  codigo: string;
  nome: string;
  local: Local;
  itens: ItemTreino[];
  mudancas: string[];
  /** Séries feitas por exercício (índice do item). */
  feitas: number[];
  /** Carga usada por exercício, se ela mudar durante o treino. */
  cargas: number[];
  feedback: (Feedback | null)[];
  inicio: number;
}

const CHAVE = 'treino:ativo';

export function lerTreinoAtivo(): TreinoAtivo | null {
  try {
    const v = localStorage.getItem(CHAVE);
    return v ? (JSON.parse(v) as TreinoAtivo) : null;
  } catch {
    return null;
  }
}

export function gravarTreinoAtivo(t: TreinoAtivo | null) {
  if (t) localStorage.setItem(CHAVE, JSON.stringify(t));
  else localStorage.removeItem(CHAVE);
}
