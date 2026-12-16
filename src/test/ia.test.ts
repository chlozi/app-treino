import { describe, expect, it } from 'vitest';
import { aplicarPersonalizacao, planoComIA } from '../../servidor/ia.ts';
import { planoPorRegras } from '../dominio/planejador.ts';
import type { Respostas } from '../dominio/types.ts';

const r: Respostas = {
  objetivos: ['Hipertrofia e definição'], nivel: 'intermediaria', locais: ['academia'], dias: 3, minutos: 60,
  dores: ['Joelho'], doresOutro: '', historico: ['Nenhum'], historicoOutro: '', mobilidade: [],
  ciclo: 'Regular', acompanharCiclo: true, oura: false, sono: 'bem', historia: 'Fiz ballet, amo glúteo',
};

const aiFalsa = (resposta: unknown) => ({ run: async () => ({ response: resposta }) }) as unknown as Ai;
const base = planoPorRegras(r);
const forcaA = base.treinos[0].itens.find((i) => i.cargaKg > 0)!;

describe('personalização pela IA', () => {
  it('mantém a estrutura das regras, aplica textos e limpa vírgulas soltas', () => {
    const p = aplicarPersonalizacao(r, {
      entendimento: [', você tem base de ballet e cuida do joelho operado.'],
      comoMontei: ['Mantive glúteo em todos os treinos porque você ama.'],
      trocas: [],
      porQue: [{ exercicioId: forcaA.exercicioId, texto: 'fortalece sem forçar o joelho.' }],
    })!;
    expect(p.plano.geradoPor).toBe('ia');
    expect(p.plano.entendimento[0]).toBe('Você tem base de ballet e cuida do joelho operado.');
    expect(p.plano.treinos.map((t) => t.itens.length)).toEqual(base.treinos.map((t) => t.itens.length));
    expect(p.plano.treinos[0].itens.find((i) => i.exercicioId === forcaA.exercicioId)!.porQue).toBe('Fortalece sem forçar o joelho.');
    expect(p.plano.treinos[0].itens.find((i) => i.exercicioId === forcaA.exercicioId)!.cargaKg).toBe(forcaA.cargaKg);
  });
  it('recusa trocas proibidas, de outro bloco ou inventadas', () => {
    const p = aplicarPersonalizacao(r, {
      entendimento: ['Frase de entendimento comprida o bastante.'],
      trocas: [
        { treino: 'A', sai: forcaA.exercicioId, entra: 'agachamento-livre', motivo: 'x' },
        { treino: 'A', sai: forcaA.exercicioId, entra: 'prancha', motivo: 'x' },
        { treino: 'A', sai: forcaA.exercicioId, entra: 'inventado', motivo: 'x' },
      ],
    })!;
    const ids = p.plano.treinos.flatMap((t) => t.itens.map((i) => i.exercicioId));
    expect(ids).not.toContain('agachamento-livre');
    expect(p.plano.treinos[0].itens.map((i) => i.exercicioId)).toEqual(base.treinos[0].itens.map((i) => i.exercicioId));
  });
  it('sem nada útil da IA, fica com as regras', async () => {
    expect(aplicarPersonalizacao(r, {})).toBeNull();
    expect((await planoComIA(aiFalsa('não é json'), r)).plano.geradoPor).toBe('regras');
    const quebrada = { run: async () => { throw new Error('cota acabou'); } } as unknown as Ai;
    expect((await planoComIA(quebrada, r)).plano.geradoPor).toBe('regras');
    expect((await planoComIA(aiFalsa(JSON.stringify({ entendimento: ['Você treina há um ano e quer definir.'] })), r)).plano.geradoPor).toBe('ia');
  });
});

describe('troca válida', () => {
  it('troca por outro exercício de força permitido e usa a carga inicial dele', async () => {
    const { BIBLIOTECA } = await import('../dominio/biblioteca.ts');
    const { permitido, cuidadosDe } = await import('../dominio/regras.ts');
    const usados = base.treinos[0].itens.map((i) => i.exercicioId);
    const entra = BIBLIOTECA.find((e) => e.bloco === 'Força' && !usados.includes(e.id) && e.locais.includes('academia') && permitido(e, cuidadosDe(r)))!;
    const p = aplicarPersonalizacao(r, { trocas: [{ treino: 'A', sai: forcaA.exercicioId, entra: entra.id, motivo: 'combina com você' }] })!;
    const item = p.plano.treinos[0].itens.find((i) => i.exercicioId === entra.id)!;
    expect(item).toBeTruthy();
    expect(item.series).toBe(forcaA.series);
    expect(p.correcoes[0]).toContain('Combina com você');
  });
});

describe('limpeza de texto', () => {
  it('troca inglês solto, tira vírgula inicial e fecha com ponto', async () => {
    const { limparFrase } = await import('../../servidor/ia.ts');
    expect(limparFrase(', You tem experiência em ballet')).toBe('Você tem experiência em ballet.');
    expect(limparFrase('com exercícios que protegem your joelho')).toBe('Com exercícios que protegem seu joelho.');
    expect(limparFrase('Tudo certo!')).toBe('Tudo certo!');
  });
});
