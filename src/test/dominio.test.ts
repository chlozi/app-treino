import { describe, expect, it } from 'vitest';
import { BIBLIOTECA } from '../dominio/biblioteca.ts';
import { cuidadosDe, conferirPlano, substituto } from '../dominio/regras.ts';
import { planoPorRegras } from '../dominio/planejador.ts';
import { adaptarTreino, aplicarFeedback, diaDoCiclo, faseDoCiclo } from '../dominio/adaptar.ts';
import type { Respostas } from '../dominio/types.ts';

const base: Respostas = {
  objetivos: ['Hipertrofia e definição'], nivel: 'intermediaria', locais: ['academia'], dias: 4, minutos: 60,
  dores: ['Nenhum lugar'], doresOutro: '', historico: ['Nenhum'], historicoOutro: '',
  mobilidade: ['maos_no_chao', 'agachar_fundo', 'maos_costas', 'uma_perna'], ciclo: 'Regular',
  acompanharCiclo: true, oura: false, sono: 'bem', historia: '',
};

const todosIds = (p: ReturnType<typeof planoPorRegras>) => p.treinos.flatMap((t) => t.itens.map((i) => i.exercicioId));

describe('biblioteca', () => {
  it('tem IDs únicos', () => {
    const ids = BIBLIOTECA.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('regras de segurança', () => {
  it('lê cuidados do texto livre', () => {
    expect(cuidadosDe({ ...base, historia: 'operei o menisco', doresOutro: 'tendinite no cotovelo' })).toEqual(expect.arrayContaining(['joelho', 'cotovelo']));
  });
  it('joelho nunca recebe agachamento livre nem búlgaro com peso', () => {
    const p = planoPorRegras({ ...base, dores: ['Joelho'] });
    expect(todosIds(p)).not.toContain('agachamento-livre');
    expect(todosIds(p)).not.toContain('afundo-bulgaro');
  });
  it('pós-parto não recebe prancha', () => {
    const p = planoPorRegras({ ...base, historico: ['Diástase abdominal'] });
    expect(todosIds(p)).not.toContain('prancha');
    expect(todosIds(p)).toContain('respiracao-360');
  });
  it('cotovelo não recebe tríceps na polia nem rosca', () => {
    const p = planoPorRegras({ ...base, dores: ['Cotovelo'] });
    expect(todosIds(p)).not.toContain('triceps-corda');
    expect(todosIds(p)).not.toContain('rosca-martelo');
  });
  it('conferir troca exercício proibido e remove ID inventado', () => {
    const r = { ...base, dores: ['Joelho'] };
    const { plano, correcoes } = conferirPlano({ entendimento: [], comoMontei: [], geradoPor: 'ia', treinos: [{ codigo: 'A', nome: 'A', itens: [
      { exercicioId: 'agachamento-livre', series: 4, alvo: 10, descansoSeg: 90, cargaKg: 30, porQue: '' },
      { exercicioId: 'inventado', series: 4, alvo: 10, descansoSeg: 90, cargaKg: 30, porQue: '' },
    ] }] }, r);
    expect(plano.treinos[0].itens.map((i) => i.exercicioId)).toEqual(['agachamento-box']);
    expect(correcoes.length).toBe(2);
  });
  it('substituto respeita o local', () => {
    expect(substituto('leg-press', [], 'casa_livre')?.locais).toContain('casa_livre');
  });
});

describe('planejador', () => {
  it('monta um treino por dia, todos com 5 blocos', () => {
    for (const dias of [2, 3, 4, 5]) {
      const p = planoPorRegras({ ...base, dias });
      expect(p.treinos.length).toBe(dias);
      for (const t of p.treinos) {
        const blocos = new Set(t.itens.map((i) => BIBLIOTECA.find((e) => e.id === i.exercicioId)!.bloco));
        expect(blocos.size).toBe(5);
      }
    }
  });
  it('funciona em casa sem equipamento', () => {
    const p = planoPorRegras({ ...base, locais: ['casa_livre'] });
    for (const id of todosIds(p)) expect(BIBLIOTECA.find((e) => e.id === id)!.locais).toContain('casa_livre');
  });
});

describe('adaptação do dia', () => {
  const p = planoPorRegras(base);
  it('troca para exercícios de casa e corta por tempo', () => {
    const d = adaptarTreino(p.treinos[0], { local: 'casa_equip', minutos: 30, energia: 'normal' }, base);
    for (const it of d.itens) expect(BIBLIOTECA.find((e) => e.id === it.exercicioId)!.locais).toContain('casa_equip');
    expect(d.itens.filter((i) => BIBLIOTECA.find((e) => e.id === i.exercicioId)!.bloco === 'Força').length).toBe(3);
  });
  it('Oura baixo tira uma série', () => {
    const d = adaptarTreino(p.treinos[0], { local: 'academia', minutos: 60, energia: 'normal', prontidaoOura: 60 }, base);
    const forca = d.itens.find((i) => BIBLIOTECA.find((e) => e.id === i.exercicioId)!.bloco === 'Força')!;
    expect(forca.series).toBe(3);
  });
  it('fases do ciclo', () => {
    expect(faseDoCiclo(2)).toBe('menstruacao');
    expect(faseDoCiclo(22)).toBe('lutea');
    expect(diaDoCiclo('2026-12-01', new Date('2026-12-16T12:00:00'))).toBe(16);
  });
  it('feedback de dor troca o exercício', () => {
    const it0 = { exercicioId: 'leg-press', series: 4, alvo: 10, descansoSeg: 75, cargaKg: 80, porQue: '' };
    expect(aplicarFeedback(it0, 'dor', base).item.exercicioId).not.toBe('leg-press');
    expect(aplicarFeedback(it0, 'facil', base).item.cargaKg).toBe(82.5);
  });
});

describe('fechamento do treino', () => {
  it('sensação leve sobe carga, dor nova entra no histórico e troca exercícios inseguros', async () => {
    const { ajustarDepoisDoTreino } = await import('../dominio/adaptar.ts');
    const plano = planoPorRegras(base);
    const a = plano.treinos[0];
    const comCarga = a.itens.find((i) => i.cargaKg > 0)!;
    const feitos = a.itens.map((i) => ({ exercicioId: i.exercicioId, cargaKg: i.cargaKg, feedback: null }));
    const leve = ajustarDepoisDoTreino(plano, 'A', feitos, { sensacao: 'leve', dores: [], comentario: '' }, base);
    expect(leve.plano.treinos[0].itens.find((i) => i.exercicioId === comCarga.exercicioId)!.cargaKg).toBe(comCarga.cargaKg + (comCarga.cargaKg < 10 ? 1 : 2.5));
    expect(leve.respostas).toBe(base);

    const dor = ajustarDepoisDoTreino(plano, 'A', feitos, { sensacao: 'no_ponto', dores: ['Joelho'], comentario: 'doeu no agachamento' }, base);
    expect(dor.respostas.dores).toEqual(['Joelho']);
    const ids = dor.plano.treinos.flatMap((t) => t.itens.map((i) => i.exercicioId));
    expect(ids).not.toContain('agachamento-livre');
    expect(dor.notas.join(' ')).toContain('joelho');

    const leveComDor = ajustarDepoisDoTreino(plano, 'A', feitos, { sensacao: 'leve', dores: ['Ombro'], comentario: '' }, { ...base, dores: ['Ombro'] });
    expect(leveComDor.plano.treinos[0].itens.find((i) => i.exercicioId === comCarga.exercicioId)!.cargaKg).toBe(comCarga.cargaKg);
    expect(leveComDor.notas.join(' ')).toContain('não aumentei');

    const ok = ajustarDepoisDoTreino(plano, 'A', feitos, { sensacao: 'no_ponto', dores: [], comentario: '' }, base);
    expect(ok.notas[0]).toContain('Tudo no ponto');
  });
});

describe('links do YouTube', () => {
  it('extrai o ID de vários formatos e recusa o resto', async () => {
    const { idDoYoutube } = await import('../dominio/video.ts');
    expect(idDoYoutube('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toBe('dQw4w9WgXcQ');
    expect(idDoYoutube('https://youtu.be/dQw4w9WgXcQ?si=abc')).toBe('dQw4w9WgXcQ');
    expect(idDoYoutube('youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(idDoYoutube('https://m.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(idDoYoutube('https://vimeo.com/123')).toBeNull();
    expect(idDoYoutube('qualquer coisa')).toBeNull();
  });
});
