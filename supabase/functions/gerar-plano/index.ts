// Gera o plano de treino com a IA.
// A IA só escolhe exercícios da biblioteca revisada; depois as regras fixas de segurança conferem tudo.
// Se a IA falhar ou recusar, o plano sai pelas regras (sem IA) e o app continua funcionando.
import { BIBLIOTECA } from '../_shared/biblioteca.ts';
import { planoPorRegras } from '../_shared/planejador.ts';
import { conferirPlano, cuidadosDe, permitido } from '../_shared/regras.ts';
import type { Plano, Respostas } from '../_shared/types.ts';
import { MODELO, claude, cors, inicioDoDia, json, textoDa, usuaria } from '../_shared/servidor.ts';

const LIMITE_POR_DIA = 5;

function esquema(ids: string[]) {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['entendimento', 'comoMontei', 'treinos'],
    properties: {
      entendimento: { type: 'array', items: { type: 'string' } },
      comoMontei: { type: 'array', items: { type: 'string' } },
      treinos: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['codigo', 'nome', 'itens'],
          properties: {
            codigo: { type: 'string' },
            nome: { type: 'string' },
            itens: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['exercicioId', 'series', 'alvo', 'descansoSeg', 'cargaKg', 'porQue'],
                properties: {
                  exercicioId: { type: 'string', enum: ids },
                  series: { type: 'integer' },
                  alvo: { type: 'integer' },
                  descansoSeg: { type: 'integer' },
                  cargaKg: { type: 'number' },
                  porQue: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
  };
}

const SISTEMA = `Você é uma treinadora experiente que monta treinos de musculação para mulheres.
Escreva em português do Brasil, num tom próximo e claro, sem jargão.
Monte o plano só com exercícios da biblioteca enviada (use o id exato). Cada treino segue a ordem:
Aquecimento, Mobilidade e ativação, Força, Core, Desaquecimento.
Respeite o tempo por treino, o nível, os locais onde ela treina e tudo o que ela contou sobre o corpo.
Nunca use um exercício marcado como proibido para ela. Na dúvida, escolha a opção mais segura.
"entendimento": 3 a 5 frases curtas sobre o que você entendeu dela.
"comoMontei": 3 a 5 frases curtas explicando as escolhas.
"porQue": uma frase curta por exercício, dizendo por que ele está ali para ela.
"alvo" é repetições (exercícios de reps) ou segundos (exercícios de tempo). "cargaKg" 0 = peso do corpo.
Você não é médica: não faça diagnóstico.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { sb, user } = await usuaria(req);
  if (!user) return json({ erro: 'Precisa estar logada.' }, 401);

  const { respostas } = (await req.json()) as { respostas: Respostas };
  if (!respostas?.locais?.length) return json({ erro: 'Respostas incompletas.' }, 400);

  const { count } = await sb.from('planos').select('id', { count: 'exact', head: true })
    .gte('criado_em', inicioDoDia());
  let plano: Plano = planoPorRegras(respostas);
  let correcoes: string[] = [];

  if ((count ?? 0) < LIMITE_POR_DIA && Deno.env.get('ANTHROPIC_API_KEY')) {
    try {
      const cuidados = cuidadosDe(respostas);
      const biblioteca = BIBLIOTECA.map((e) => ({
        id: e.id, nome: e.nome, bloco: e.bloco, tipo: e.tipo, locais: e.locais,
        padrao: e.padrao, proibidoParaEla: !permitido(e, cuidados),
      }));
      // deno-lint-ignore no-explicit-any
      const resp = await (claude().beta.messages.create as any)({
        model: MODELO,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: esquema(BIBLIOTECA.map((e) => e.id)) } },
        system: SISTEMA,
        messages: [{
          role: 'user',
          content: `Respostas do questionário:\n${JSON.stringify(respostas, null, 2)}\n\n` +
            `Cuidados detectados: ${cuidados.join(', ') || 'nenhum'}\n\n` +
            `Biblioteca de exercícios:\n${JSON.stringify(biblioteca)}\n\n` +
            `Monte ${respostas.dias} treinos (códigos A, B, C...) de cerca de ${respostas.minutos} minutos.`,
        }],
      });
      const texto = textoDa(resp);
      if (texto) {
        const bruto = JSON.parse(texto) as Omit<Plano, 'geradoPor'>;
        const conferido = conferirPlano({ ...bruto, geradoPor: 'ia' }, respostas);
        if (conferido.plano.treinos.length) {
          plano = conferido.plano;
          correcoes = conferido.correcoes;
        }
      }
    } catch (e) {
      console.error('IA falhou, usando regras', e);
    }
  }

  await sb.from('respostas').upsert({ user_id: user.id, dados: respostas, atualizado_em: new Date().toISOString() });
  await sb.from('planos').update({ ativo: false }).eq('ativo', true);
  const { error } = await sb.from('planos').insert({ plano, ativo: true });
  if (error) return json({ erro: error.message }, 500);
  return json({ plano, correcoes });
});
