import { BIBLIOTECA, POR_ID } from './biblioteca.ts';
import type { Cuidado, Exercicio, Local, Plano, Respostas } from './types.ts';

// Regras de segurança fixas. Valem para tudo o que a IA monta.

const PALAVRAS: Record<Cuidado, RegExp> = {
  joelho: /joelho|menisco|ligamento|\blca\b|condro|patela/,
  lombar: /lombar|h[ée]rnia|coluna|ci[áa]tic/,
  ombro: /ombro|manguito|bursite/,
  cotovelo: /cotovelo|epicondil/,
  punho: /punho|t[úu]nel do carpo/,
  quadril: /quadril|bursite troc/,
  pos_parto: /gr[áa]vida|gesta[çc][ãa]o|p[óo]s-?parto|di[áa]stase/,
  hipermobilidade: /hiperm[óo]vel|hipermobilidade/,
};

const DOR_PARA_CUIDADO: Record<string, Cuidado> = {
  Joelho: 'joelho',
  Lombar: 'lombar',
  Ombro: 'ombro',
  Cotovelo: 'cotovelo',
  Punho: 'punho',
  Quadril: 'quadril',
};

const HISTORICO_PARA_CUIDADO: Record<string, Cuidado> = {
  'Hérnia de disco': 'lombar',
  Condromalácia: 'joelho',
  'Gestação ou pós-parto': 'pos_parto',
  'Diástase abdominal': 'pos_parto',
  Hipermobilidade: 'hipermobilidade',
};

export function cuidadosDe(r: Respostas): Cuidado[] {
  const set = new Set<Cuidado>();
  for (const d of r.dores) if (DOR_PARA_CUIDADO[d]) set.add(DOR_PARA_CUIDADO[d]);
  for (const h of r.historico) if (HISTORICO_PARA_CUIDADO[h]) set.add(HISTORICO_PARA_CUIDADO[h]);
  const texto = [r.historia, r.doresOutro, r.historicoOutro].join(' ').toLowerCase();
  for (const [c, re] of Object.entries(PALAVRAS) as [Cuidado, RegExp][]) if (re.test(texto)) set.add(c);
  return [...set];
}

export function permitido(e: Exercicio, cuidados: Cuidado[], local?: Local): boolean {
  if (e.evitarSe.some((c) => cuidados.includes(c))) return false;
  if (local && !e.locais.includes(local)) return false;
  return true;
}

// Padrões parecidos, em ordem de preferência, para quando não há substituto do mesmo padrão.
const PARECIDOS: Record<string, string[]> = {
  agachar: ['agachar_maquina', 'unilateral'],
  agachar_maquina: ['agachar', 'unilateral'],
  dobradica: ['ponte', 'flexora'],
  flexora: ['dobradica', 'ponte'],
  unilateral: ['agachar', 'ponte'],
  empurrar_v: ['ombro_isolado', 'empurrar_h'],
  empurrar_h: ['empurrar_v'],
  puxar_v: ['puxar_h'],
  puxar_h: ['puxar_v'],
  biceps: ['puxar_h'],
  triceps: ['empurrar_h'],
  core_anti_ext: ['core_resp', 'core_anti_rot'],
  core_anti_rot: ['core_anti_ext', 'core_resp'],
  mob_geral: ['mob_quadril', 'mob_tornozelo'],
  aquecimento: [],
  volta_calma: [],
};

/** Devolve o próprio exercício se ele for permitido, ou o melhor substituto seguro. */
export function substituto(id: string, cuidados: Cuidado[], local?: Local, evitar: string[] = []): Exercicio | null {
  const original = POR_ID[id];
  if (!original) return null;
  if (permitido(original, cuidados, local) && !evitar.includes(id)) return original;
  const padroes = [original.padrao, ...(PARECIDOS[original.padrao] ?? [])];
  for (const p of padroes) {
    const opcoes = BIBLIOTECA.filter(
      (e) => e.padrao === p && e.id !== id && !evitar.includes(e.id) && permitido(e, cuidados, local),
    );
    if (opcoes.length) {
      // Prefere o que tem carga parecida (máquina por máquina, peso do corpo por peso do corpo).
      opcoes.sort((a, b) => Math.abs(a.cargaInicial - original.cargaInicial) - Math.abs(b.cargaInicial - original.cargaInicial));
      return opcoes[0];
    }
  }
  return null;
}

/**
 * Confere um plano: remove IDs inventados, troca exercícios proibidos por substitutos seguros
 * e limita números a faixas razoáveis. Devolve o plano corrigido e a lista de correções.
 */
export function conferirPlano(plano: Plano, r: Respostas): { plano: Plano; correcoes: string[] } {
  const cuidados = cuidadosDe(r);
  const correcoes: string[] = [];
  const treinos = plano.treinos.map((t) => {
    const usados: string[] = [];
    const itens = t.itens.flatMap((it) => {
      const original = POR_ID[it.exercicioId];
      if (!original) {
        correcoes.push(`Removido "${it.exercicioId}", que não existe na biblioteca.`);
        return [];
      }
      // Precisa servir em pelo menos um dos locais da pessoa.
      const local = r.locais.find((l) => original.locais.includes(l)) ?? r.locais[0];
      const ok = substituto(original.id, cuidados, local, usados);
      if (!ok) {
        correcoes.push(`Removido ${original.nome}: sem opção segura.`);
        return [];
      }
      if (ok.id !== original.id) correcoes.push(`${original.nome} trocado por ${ok.nome}.`);
      usados.push(ok.id);
      return [
        {
          ...it,
          exercicioId: ok.id,
          series: clamp(Math.round(it.series), 1, 6),
          alvo: ok.tipo === 'tempo' ? clamp(Math.round(it.alvo), 15, 600) : clamp(Math.round(it.alvo), 3, 30),
          descansoSeg: clamp(Math.round(it.descansoSeg), 0, 240),
          cargaKg: ok.id === original.id ? Math.max(0, it.cargaKg) : ok.cargaInicial,
        },
      ];
    });
    return { ...t, itens };
  });
  return { plano: { ...plano, treinos }, correcoes };
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
}
