import { POR_ID } from './biblioteca.ts';
import { forcaPorTempo } from './planejador.ts';
import { conferirPlano, cuidadosDe, substituto } from './regras.ts';
import type { CheckIn, Feedback, ItemTreino, Plano, Respostas, Treino } from './types.ts';

export type FaseCiclo = 'menstruacao' | 'folicular' | 'ovulacao' | 'lutea';

export function faseDoCiclo(dia: number | null | undefined, duracao = 28): FaseCiclo | null {
  if (!dia || dia < 1) return null;
  const d = ((dia - 1) % duracao) + 1;
  if (d <= 5) return 'menstruacao';
  if (d <= 12) return 'folicular';
  if (d <= 15) return 'ovulacao';
  return 'lutea';
}

/** Dia do ciclo hoje a partir da data da última menstruação registrada (AAAA-MM-DD). */
export function diaDoCiclo(ultimaMenstruacao: string | null | undefined, hoje = new Date()): number | null {
  if (!ultimaMenstruacao) return null;
  const inicio = Date.parse(ultimaMenstruacao + 'T00:00:00');
  if (Number.isNaN(inicio)) return null;
  const dias = Math.floor((hoje.getTime() - inicio) / 864e5) + 1;
  return dias >= 1 ? dias : null;
}

export interface TreinoDoDia {
  itens: ItemTreino[];
  mudancas: string[];
}

/** Adapta o treino da rotina ao check-in do dia: local, tempo, energia, ciclo e Oura. */
export function adaptarTreino(t: Treino, ci: CheckIn, r: Respostas): TreinoDoDia {
  const cuidados = cuidadosDe(r);
  const mudancas: string[] = [];
  const usados: string[] = [];
  let itens: ItemTreino[] = [];

  for (const it of t.itens) {
    const e = substituto(it.exercicioId, cuidados, ci.local, usados);
    if (!e) continue;
    usados.push(e.id);
    if (e.id !== it.exercicioId) {
      mudancas.push(`${POR_ID[it.exercicioId]?.nome ?? it.exercicioId} → ${e.nome} (dá pra fazer onde você está).`);
      itens.push({ ...it, exercicioId: e.id, cargaKg: e.cargaInicial });
    } else itens.push({ ...it });
  }

  // Tempo disponível: corta exercícios de força do fim e encurta aquecimento.
  if (ci.minutos !== r.minutos) {
    const n = forcaPorTempo(ci.minutos);
    let forca = 0;
    itens = itens.filter((it) => {
      if (POR_ID[it.exercicioId]?.bloco !== 'Força') return true;
      forca++;
      return forca <= n;
    });
    if (ci.minutos <= 30) itens = itens.map((it) => (POR_ID[it.exercicioId]?.bloco === 'Aquecimento' ? { ...it, alvo: Math.min(it.alvo, 180) } : it));
    mudancas.push(`Tempo de ${ci.minutos} min: ficaram ${Math.min(n, forca)} exercícios de força.`);
  }

  // Recuperação: energia baixa ou prontidão do Oura abaixo de 70 tiram uma série da força.
  const recuperacaoBaixa = ci.energia === 'baixa' || (ci.prontidaoOura != null && ci.prontidaoOura < 70);
  if (recuperacaoBaixa) {
    itens = itens.map((it) => (POR_ID[it.exercicioId]?.bloco === 'Força' ? { ...it, series: Math.max(2, it.series - 1) } : it));
    mudancas.push(ci.prontidaoOura != null && ci.prontidaoOura < 70 ? `Oura com prontidão ${ci.prontidaoOura}: uma série a menos nos exercícios de força.` : 'Energia baixa: uma série a menos nos exercícios de força.');
  }

  const fase = faseDoCiclo(ci.diaDoCiclo);
  if (fase === 'menstruacao') {
    itens = itens.map((it) => (POR_ID[it.exercicioId]?.bloco === 'Força' && it.cargaKg > 0 ? { ...it, cargaKg: arred(it.cargaKg * 0.9) } : it));
    mudancas.push(`Dia ${ci.diaDoCiclo} do ciclo (menstruação): cargas 10% mais leves. Se estiver bem, pode manter.`);
  } else if (fase === 'lutea') {
    itens = itens.map((it) => (POR_ID[it.exercicioId]?.bloco === 'Força' ? { ...it, descansoSeg: it.descansoSeg + 15 } : it));
    mudancas.push(`Dia ${ci.diaDoCiclo} do ciclo (fase lútea): 15 s a mais de descanso.`);
  } else if (fase === 'folicular' && ci.energia !== 'baixa') {
    mudancas.push(`Dia ${ci.diaDoCiclo} do ciclo (fase folicular): bom momento para tentar subir a carga.`);
  }

  if (ci.energia === 'alta' && !recuperacaoBaixa) mudancas.push('Energia alta: se estiver fácil, aumenta a carga que fica anotado.');
  if (!mudancas.length) mudancas.push('Nada muda: é o treino da sua rotina, do jeito que foi planejado.');
  return { itens, mudancas };
}

/** Ajuste para o próximo treino a partir do feedback de um exercício. */
export function aplicarFeedback(it: ItemTreino, fb: Feedback, r: Respostas): { item: ItemTreino; nota: string } {
  const e = POR_ID[it.exercicioId];
  const nome = e?.nome ?? it.exercicioId;
  if (fb === 'facil') {
    // Cargas leves (halteres pequenos) sobem 1 kg; as maiores, 2,5 kg.
    const passo = it.cargaKg < 10 ? 1 : 2.5;
    if (it.cargaKg > 0) return { item: { ...it, cargaKg: arred(it.cargaKg + passo) }, nota: `${nome}: +${String(passo).replace('.', ',')} kg no próximo treino.` };
    return { item: { ...it, alvo: it.alvo + 2 }, nota: `${nome}: +2 repetições no próximo treino.` };
  }
  if (fb === 'dificil') return { item: { ...it, alvo: Math.max(3, it.alvo - 2) }, nota: `${nome}: mesma carga, 2 repetições a menos até a técnica firmar.` };
  if (fb === 'dor') {
    const novo = substituto(it.exercicioId, cuidadosDe(r), r.locais[0], [it.exercicioId]);
    if (novo) return { item: { ...it, exercicioId: novo.id, cargaKg: novo.cargaInicial }, nota: `${nome} trocado por ${novo.nome}. Se a dor continuar, procure um fisioterapeuta.` };
    return { item: it, nota: `${nome}: sem troca segura disponível. Pule o exercício e procure um fisioterapeuta se a dor continuar.` };
  }
  return { item: it, nota: `${nome}: mantém tudo, está no ponto.` };
}

function arred(kg: number) {
  return Math.round(kg * 2) / 2;
}

// ---------------------------------------------------------------------------
// Fechamento do treino: o feedback do fim ajusta o próximo treino.

export type Sensacao = 'leve' | 'no_ponto' | 'pesado';

export interface FimDeTreino {
  sensacao: Sensacao;
  /** Lugares onde doeu hoje (mesmos rótulos do questionário). */
  dores: string[];
  comentario: string;
}

export interface ExercicioFeito {
  exercicioId: string;
  cargaKg: number;
  feedback: Feedback | null;
}

/**
 * Leva o treino de hoje para o plano: carga usada, feedback de cada exercício e a sensação geral.
 * Sensação "leve" sobe a carga dos exercícios de força sem feedback próprio; "pesado" alivia.
 * Dor nova entra no histórico e troca, no plano inteiro, o que deixou de ser seguro.
 */
export function ajustarDepoisDoTreino(
  plano: Plano,
  codigo: string,
  feitos: ExercicioFeito[],
  fim: FimDeTreino,
  r: Respostas,
): { plano: Plano; respostas: Respostas; notas: string[] } {
  const notas: string[] = [];
  const doresNovas = fim.dores.filter((d) => d && !r.dores.includes(d));
  const respostas: Respostas = doresNovas.length
    ? { ...r, dores: [...r.dores.filter((d) => d !== 'Nenhum lugar'), ...doresNovas] }
    : r;

  const doeuHoje = fim.dores.some(Boolean);
  let novo: Plano = structuredClone(plano);
  const treino = novo.treinos.find((t) => t.codigo === codigo);
  if (treino) {
    for (const f of feitos) {
      const pos = treino.itens.findIndex((x) => x.exercicioId === f.exercicioId);
      if (pos < 0) continue;
      let item = { ...treino.itens[pos], cargaKg: f.cargaKg };
      const ehForca = POR_ID[f.exercicioId]?.bloco === 'Força';
      let fb: Feedback | null = f.feedback ?? (ehForca && fim.sensacao === 'leve' ? 'facil' : ehForca && fim.sensacao === 'pesado' ? 'dificil' : null);
      // Treino com dor não sobe carga de nada, mesmo que tenha parecido leve.
      if (fb === 'facil' && doeuHoje) fb = null;
      if (fb && fb !== 'no_ponto') {
        const r2 = aplicarFeedback(item, fb, respostas);
        item = r2.item;
        notas.push(r2.nota);
      }
      treino.itens[pos] = item;
    }
  }

  if (doresNovas.length) {
    const conferido = conferirPlano(novo, respostas);
    novo = conferido.plano;
    notas.push(`Anotei dor em ${doresNovas.join(', ').toLowerCase()}. Os próximos treinos evitam o que pode piorar.`);
    notas.push(...conferido.correcoes);
    notas.push('Se a dor continuar, procure um fisioterapeuta.');
  }
  const doresRepetidas = fim.dores.filter((d) => d && r.dores.includes(d));
  if (doresRepetidas.length) {
    notas.push(`Dor de novo em ${doresRepetidas.join(', ').toLowerCase()}: anotei pra coach acompanhar. Se continuar, procure um fisioterapeuta.`);
  }
  if (doeuHoje && (fim.sensacao === 'leve' || feitos.some((f) => f.feedback === 'facil'))) {
    notas.push('Como doeu hoje, não aumentei nenhuma carga. Quando o treino vier sem dor, a progressão volta.');
  }
  if (!notas.length) notas.push('Tudo no ponto: o próximo treino segue igual, com a progressão normal do plano.');
  return { plano: novo, respostas, notas };
}
