import { POR_ID } from './biblioteca.ts';
import { forcaPorTempo } from './planejador.ts';
import { cuidadosDe, substituto } from './regras.ts';
import type { CheckIn, Feedback, ItemTreino, Respostas, Treino } from './types.ts';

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
    if (it.cargaKg > 0) return { item: { ...it, cargaKg: arred(it.cargaKg + 2.5) }, nota: `${nome}: +2,5 kg no próximo treino.` };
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
