import { BIBLIOTECA, POR_ID } from './biblioteca.ts';
import { cuidadosDe, permitido } from './regras.ts';
import type { Cuidado, Exercicio, ItemTreino, Local, Plano, Respostas, Treino } from './types.ts';

// Planejador por regras. Serve para três coisas:
// 1) modo demonstração, sem servidor; 2) plano reserva se a IA falhar;
// 3) referência do que a IA deve seguir.

type TipoDia = 'corpo' | 'inferior' | 'superior' | 'gluteo' | 'quadriceps' | 'costas' | 'peito_ombro' | 'posterior';

const DIVISAO: Record<number, { codigo: string; nome: string; tipo: TipoDia }[]> = {
  2: [
    { codigo: 'A', nome: 'Corpo todo A', tipo: 'corpo' },
    { codigo: 'B', nome: 'Corpo todo B', tipo: 'corpo' },
  ],
  3: [
    { codigo: 'A', nome: 'Inferior', tipo: 'inferior' },
    { codigo: 'B', nome: 'Superior', tipo: 'superior' },
    { codigo: 'C', nome: 'Glúteo e core', tipo: 'gluteo' },
  ],
  4: [
    { codigo: 'A', nome: 'Inferior A', tipo: 'inferior' },
    { codigo: 'B', nome: 'Superior A', tipo: 'superior' },
    { codigo: 'C', nome: 'Inferior B', tipo: 'gluteo' },
    { codigo: 'D', nome: 'Superior B', tipo: 'superior' },
  ],
  5: [
    { codigo: 'A', nome: 'Quadríceps', tipo: 'quadriceps' },
    { codigo: 'B', nome: 'Costas e bíceps', tipo: 'costas' },
    { codigo: 'C', nome: 'Glúteo', tipo: 'gluteo' },
    { codigo: 'D', nome: 'Peito e ombro', tipo: 'peito_ombro' },
    { codigo: 'E', nome: 'Posterior e core', tipo: 'posterior' },
  ],
};

const PADROES_FORCA: Record<TipoDia, string[]> = {
  corpo: ['agachar', 'puxar_h', 'empurrar_h', 'dobradica', 'unilateral', 'puxar_v'],
  inferior: ['agachar', 'dobradica', 'unilateral', 'agachar_maquina', 'abducao', 'flexora'],
  superior: ['puxar_v', 'empurrar_h', 'puxar_h', 'empurrar_v', 'biceps', 'triceps', 'ombro_isolado'],
  gluteo: ['ponte', 'unilateral', 'abducao', 'dobradica', 'agachar_maquina'],
  quadriceps: ['agachar', 'agachar_maquina', 'unilateral', 'abducao', 'ponte'],
  costas: ['puxar_v', 'puxar_h', 'biceps', 'ombro_isolado'],
  peito_ombro: ['empurrar_h', 'empurrar_v', 'ombro_isolado', 'triceps'],
  posterior: ['dobradica', 'flexora', 'ponte', 'unilateral'],
};

const EH_INFERIOR = (t: TipoDia) => t !== 'superior' && t !== 'costas' && t !== 'peito_ombro';

export function forcaPorTempo(minutos: number): number {
  return minutos <= 45 ? 3 : minutos <= 60 ? 4 : 5;
}

interface Ctx {
  r: Respostas;
  cuidados: Cuidado[];
  local: Local;
  reps: number;
  descanso: number;
  series: number;
  faltaMob: { tornozelo: boolean; posterior: boolean; ombro: boolean; equilibrio: boolean };
  texto: string;
}

export function contexto(r: Respostas, local?: Local, minutos?: number): Ctx & { minutos: number } {
  const objetivo = r.objetivos[0] ?? 'Hipertrofia e definição';
  let reps = 10, descanso = 75;
  if (objetivo === 'Emagrecer') { reps = 15; descanso = 45; }
  if (objetivo === 'Ganhar força') { reps = 6; descanso = 150; }
  if (objetivo === 'Mobilidade e postura' || objetivo === 'Saúde e disposição') { reps = 12; descanso = 60; }
  const lugar = local ?? r.locais[0] ?? 'academia';
  if (lugar === 'casa_livre') reps = Math.max(reps, 15);
  let series = r.nivel === 'iniciante' ? 3 : 4;
  if (r.sono === 'mal') series = Math.max(2, series - 1);
  return {
    r,
    cuidados: cuidadosDe(r),
    local: lugar,
    reps,
    descanso,
    series,
    minutos: minutos ?? r.minutos,
    faltaMob: {
      tornozelo: !r.mobilidade.includes('agachar_fundo'),
      posterior: !r.mobilidade.includes('maos_no_chao'),
      ombro: !r.mobilidade.includes('maos_costas'),
      equilibrio: !r.mobilidade.includes('uma_perna'),
    },
    texto: [r.historia, r.doresOutro, r.historicoOutro].join(' ').toLowerCase(),
  };
}

function escolher(padrao: string, c: Ctx, usados: string[]): Exercicio | undefined {
  return BIBLIOTECA.find((e) => e.padrao === padrao && !usados.includes(e.id) && permitido(e, c.cuidados, c.local));
}

function porQue(e: Exercicio, c: Ctx): string {
  const cu = c.cuidados;
  switch (e.id) {
    case 'agachamento-box': return cu.includes('joelho') ? 'Por causa do seu joelho: o banco limita a profundidade e tira a pressão da patela.' : 'Agachamento com profundidade controlada.';
    case 'agachamento-hack': return 'Com as costas apoiadas, sua lombar fica protegida e as pernas trabalham sozinhas.';
    case 'elevacao-pelvica': return cu.includes('lombar') ? 'Trabalha o posterior sem dobrar a coluna, bom para a sua lombar.' : 'Glúteo forte protege joelho e lombar.';
    case 'stiff-halteres': return c.faltaMob.posterior ? 'Fortalece o posterior de coxa, que apareceu encurtado no seu teste de mobilidade.' : 'Fortalece o posterior de coxa e o glúteo.';
    case 'step-up': return 'Trabalha uma perna de cada vez com pouca pressão no joelho.';
    case 'mob-tornozelo-parede': return c.faltaMob.tornozelo ? 'Você não agachou até o fundo com o calcanhar no chão. Tornozelo mais solto deixa o agachamento mais fundo e seguro.' : 'Tornozelo mais solto tira carga do joelho.';
    case 'mob-90-90': return /sentada|escrit[óo]rio|computador/.test(c.texto) ? 'Você passa muito tempo sentada: isso trava o quadril e sobrecarrega a lombar.' : 'Libera a rotação do quadril.';
    case 'mob-livro-aberto': return 'Mexer a coluna torácica protege o ombro nos exercícios de puxar e empurrar.';
    case 'equilibrio-alcance': return 'Você não ficou 30 segundos numa perna. Isso treina a estabilidade do tornozelo e do quadril.';
    case 'respiracao-360': return 'Pós-parto ou diástase: primeiro reconectamos o core profundo, nada de prancha nem abdominal tradicional por enquanto.';
    case 'dead-bug': return 'Core que segura a coluna parada, ótimo para a lombar.';
    case 'respiracao-diafragmatica': return cu.includes('hipermobilidade') ? 'Você é hipermóvel: em vez de alongar mais, acalmamos o corpo com respiração.' : 'Ajuda a desacelerar e recuperar.';
    case 'puxada-frente': return cu.includes('cotovelo') ? 'Pegada neutra poupa o seu cotovelo.' : 'Costas largas e postura melhor.';
    case 'supino-halteres': return cu.includes('cotovelo') || cu.includes('punho') ? 'Pegada neutra, mais confortável para cotovelo e punho.' : 'Peito e tríceps com amplitude segura.';
    default:
      if (e.bloco === 'Aquecimento') return /odeio (a )?esteira/.test(c.texto) ? 'Você contou que odeia esteira, então ficou outra opção.' : 'Sobe a temperatura do corpo e prepara as articulações.';
      return 'Faz parte do equilíbrio do seu treino.';
  }
}

function item(e: Exercicio, c: Ctx, over: Partial<ItemTreino> = {}): ItemTreino {
  return { exercicioId: e.id, series: c.series, alvo: c.reps, descansoSeg: c.descanso, cargaKg: e.cargaInicial, porQue: porQue(e, c), ...over };
}

export function montarTreino(codigo: string, nome: string, tipo: TipoDia, c: Ctx & { minutos: number }): Treino {
  const itens: ItemTreino[] = [];
  const usados: string[] = [];
  const add = (e: Exercicio | undefined, over: Partial<ItemTreino>) => {
    if (!e || usados.includes(e.id)) return;
    usados.push(e.id);
    itens.push(item(e, c, over));
  };
  const curto = c.minutos <= 30;

  // Aquecimento: evita esteira; escolhe o primeiro permitido no local.
  add(escolher('aquecimento', c, usados), { series: 1, alvo: curto ? 180 : 300, descansoSeg: 0, cargaKg: 0 });

  // Mobilidade conforme o teste e o tipo do dia.
  const mob: string[] = [];
  if (EH_INFERIOR(tipo)) {
    if (c.faltaMob.tornozelo || c.cuidados.includes('joelho')) mob.push('mob_tornozelo');
    if (c.faltaMob.posterior || c.cuidados.includes('quadril') || c.cuidados.includes('lombar')) mob.push('mob_quadril');
    if (c.faltaMob.equilibrio) mob.push('equilibrio');
  } else {
    if (c.faltaMob.ombro || c.cuidados.includes('ombro')) mob.push('mob_toracica');
    if (c.cuidados.includes('lombar')) mob.push('mob_coluna');
  }
  if (!mob.length) mob.push(EH_INFERIOR(tipo) ? 'mob_geral' : 'mob_toracica');
  for (const p of mob.slice(0, curto ? 2 : 3)) add(escolher(p, c, usados) ?? escolher('mob_quadril', c, usados), { series: 2, alvo: 40, descansoSeg: 10, cargaKg: 0 });
  add(escolher(EH_INFERIOR(tipo) ? 'ativacao_gluteo' : 'ativacao_ombro', c, usados), { series: 2, alvo: 12, descansoSeg: 15, cargaKg: 0 });

  // Força.
  const n = forcaPorTempo(c.minutos);
  let colocados = 0;
  for (const p of PADROES_FORCA[tipo]) {
    if (colocados >= n) break;
    const e = escolher(p, c, usados);
    if (e) { add(e, {}); colocados++; }
  }

  // Core.
  const core = c.cuidados.includes('pos_parto') ? 'core_resp' : c.cuidados.includes('lombar') ? 'core_anti_ext' : 'core_anti_rot';
  add(escolher(core, c, usados) ?? escolher('core_resp', c, usados), { series: curto ? 2 : 3, alvo: core === 'core_resp' ? 8 : 10, descansoSeg: 30, cargaKg: 0 });

  // Desaquecimento.
  add(escolher('volta_calma', c, usados), { series: 1, alvo: 120, descansoSeg: 0, cargaKg: 0 });

  return { codigo, nome, itens };
}

export function planoPorRegras(r: Respostas): Plano {
  const c = contexto(r);
  const dias = DIVISAO[r.dias] ? r.dias : 4;
  const treinos = DIVISAO[dias].map((d) => montarTreino(d.codigo, d.nome, d.tipo, c));
  return { treinos, entendimento: entendimento(r, c), comoMontei: comoMontei(r, c, dias), geradoPor: 'regras' };
}

export function tipoDoTreino(dias: number, codigo: string): TipoDia {
  return (DIVISAO[dias] ?? DIVISAO[4]).find((d) => d.codigo === codigo)?.tipo ?? 'corpo';
}

function entendimento(r: Respostas, c: Ctx): string[] {
  const out: string[] = [];
  const cu = c.cuidados;
  if (cu.includes('joelho')) out.push('Seu joelho pede cuidado' + (/menisco/.test(c.texto) ? ' por causa da cirurgia de menisco' : '') + ': nada de agachamento profundo com carga por enquanto.');
  if (cu.includes('lombar')) out.push('Sua lombar pede exercícios com a coluna apoiada e core forte.');
  if (cu.includes('ombro')) out.push('Seu ombro precisa de mobilidade antes de carga acima da cabeça.');
  if (cu.includes('cotovelo') || cu.includes('punho')) out.push('Cotovelo e punho pedem pegada neutra e menos halter pesado na mão.');
  if (cu.includes('pos_parto')) out.push('Pós-parto ou diástase: o core começa pela respiração e pelo transverso.');
  if (cu.includes('hipermobilidade')) out.push('Você é hipermóvel: o foco é força e controle, não alongar mais.');
  if (/ballet|bal[ée]|dan[çc]a|gin[áa]stica/.test(c.texto)) out.push('Você tem base de dança ou ginástica: boa consciência corporal, a técnica deve evoluir rápido.');
  const lim: string[] = [];
  if (c.faltaMob.tornozelo) lim.push('tornozelo');
  if (c.faltaMob.posterior) lim.push('posterior de coxa');
  if (c.faltaMob.ombro) lim.push('ombro');
  if (c.faltaMob.equilibrio) lim.push('equilíbrio');
  out.push(lim.length ? `No teste de mobilidade, os pontos a melhorar são: ${lim.join(', ')}.` : 'Sua mobilidade está boa nos 4 testes.');
  if (r.sono === 'mal') out.push('Sono ruim atrapalha a recuperação: comecei com uma série a menos por exercício.');
  return out;
}

function comoMontei(r: Respostas, c: Ctx, dias: number): string[] {
  const obj = r.objetivos[0] ?? 'Hipertrofia e definição';
  return [
    `Rotina de ${dias}x por semana, com cerca de ${r.minutos} min cada. No dia você diz onde está e quanto tempo tem, e o treino se adapta.`,
    'Cada treino tem 5 blocos: aquecimento, mobilidade e ativação, força, core e desaquecimento.',
    `Objetivo principal ${obj.toLowerCase()}: ${c.series} séries de ${c.reps} repetições e ${c.descanso}s de descanso.`,
    'Plano de 8 semanas com aumento de carga gradual e uma semana mais leve no fim.',
    'Depois de cada exercício você conta se foi fácil, no ponto, difícil ou se doeu, e o próximo treino se ajusta.',
  ];
}

export function nomeDoExercicio(id: string): string {
  return POR_ID[id]?.nome ?? id;
}
