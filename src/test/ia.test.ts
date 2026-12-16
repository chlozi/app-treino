import { describe, expect, it } from 'vitest';
import { planoComIA } from '../../servidor/ia.ts';
import type { Respostas } from '../dominio/types.ts';

const r: Respostas = {
  objetivos: ['Emagrecer'], nivel: 'iniciante', locais: ['casa_livre'], dias: 2, minutos: 45,
  dores: ['Joelho'], doresOutro: '', historico: ['Nenhum'], historicoOutro: '', mobilidade: [],
  ciclo: 'Regular', acompanharCiclo: true, oura: false, sono: 'bem', historia: '',
};

function aiFalsa(resposta: unknown) {
  return { run: async () => ({ response: resposta }) } as unknown as Ai;
}

const item = (exercicioId: string) => ({ exercicioId, series: '3', alvo: 12, descansoSeg: 60, porQue: 'ok' });
const treino = (nome: string) => ({
  nome,
  itens: ['polichinelo-marcha', 'mob-90-90', 'agachamento-livre', 'inventado', 'sentar-levantar', 'step-up', 'flexao-inclinada', 'dead-bug', 'respiracao-diafragmatica'].map(item),
});

describe('IA do Cloudflare', () => {
  it('aceita o plano, normaliza tipos e aplica as regras de segurança', async () => {
    const { plano, correcoes } = await planoComIA(aiFalsa({ entendimento: ['a'], comoMontei: ['b'], treinos: [treino('Inferior'), treino('Superior')] }), r);
    expect(plano.geradoPor).toBe('ia');
    expect(plano.treinos.map((t) => t.codigo)).toEqual(['A', 'B']);
    const ids = plano.treinos.flatMap((t) => t.itens.map((i) => i.exercicioId));
    expect(ids).not.toContain('agachamento-livre');
    expect(ids).not.toContain('inventado');
    expect(plano.treinos[0].itens.every((i) => i.series === 3 && Number.isFinite(i.cargaKg))).toBe(true);
    expect(correcoes.length).toBeGreaterThan(0);
  });
  it('aceita a resposta como texto JSON', async () => {
    const { plano } = await planoComIA(aiFalsa(JSON.stringify({ entendimento: [], comoMontei: [], treinos: [treino('X'), treino('Y')] })), r);
    expect(plano.geradoPor).toBe('ia');
    expect(plano.entendimento.length).toBeGreaterThan(0);
  });
  it('cai para as regras se faltar treino, vier lixo ou a IA falhar', async () => {
    expect((await planoComIA(aiFalsa({ treinos: [treino('só um')] }), r)).plano.geradoPor).toBe('regras');
    expect((await planoComIA(aiFalsa('não é json'), r)).plano.geradoPor).toBe('regras');
    const quebrada = { run: async () => { throw new Error('cota acabou'); } } as unknown as Ai;
    expect((await planoComIA(quebrada, r)).plano.geradoPor).toBe('regras');
  });
});
