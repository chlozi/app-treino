// Chamadas à IA (Claude). A chave fica só no servidor, como segredo do Cloudflare.
import Anthropic from '@anthropic-ai/sdk';
import { BIBLIOTECA } from '../src/dominio/biblioteca.ts';
import { planoPorRegras, nomeDoExercicio } from '../src/dominio/planejador.ts';
import { conferirPlano, cuidadosDe, permitido } from '../src/dominio/regras.ts';
import type { Plano, Respostas } from '../src/dominio/types.ts';

export const MODELO = 'claude-opus-5-5';

function cliente(chave: string) {
  return new Anthropic({ apiKey: chave });
}

/** Texto da resposta, ou null se a IA recusou ou cortou. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function textoDa(resp: any): string | null {
  if (resp.stop_reason === 'refusal' || resp.stop_reason === 'max_tokens') return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const partes = (resp.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text as string);
  return partes.length ? partes.join('') : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function chamar(chave: string, corpo: Record<string, unknown>): Promise<any> {
  // Se o filtro de segurança recusar por engano, a própria API tenta de novo num modelo reserva.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (cliente(chave).beta.messages.create as any)({
    model: MODELO,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    ...corpo,
  });
}

function esquema(ids: string[]) {
  const item = {
    type: 'object', additionalProperties: false,
    required: ['exercicioId', 'series', 'alvo', 'descansoSeg', 'cargaKg', 'porQue'],
    properties: {
      exercicioId: { type: 'string', enum: ids },
      series: { type: 'integer' }, alvo: { type: 'integer' }, descansoSeg: { type: 'integer' },
      cargaKg: { type: 'number' }, porQue: { type: 'string' },
    },
  };
  return {
    type: 'object', additionalProperties: false, required: ['entendimento', 'comoMontei', 'treinos'],
    properties: {
      entendimento: { type: 'array', items: { type: 'string' } },
      comoMontei: { type: 'array', items: { type: 'string' } },
      treinos: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['codigo', 'nome', 'itens'],
          properties: { codigo: { type: 'string' }, nome: { type: 'string' }, itens: { type: 'array', items: item } },
        },
      },
    },
  };
}

const SISTEMA_PLANO = `Você é uma treinadora experiente que monta treinos de musculação para mulheres.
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

/** Plano pela IA, conferido pelas regras de segurança. Se algo falhar, plano pelas regras. */
export async function planoComIA(chave: string, r: Respostas): Promise<{ plano: Plano; correcoes: string[] }> {
  try {
    const cuidados = cuidadosDe(r);
    const biblioteca = BIBLIOTECA.map((e) => ({
      id: e.id, nome: e.nome, bloco: e.bloco, tipo: e.tipo, locais: e.locais, padrao: e.padrao,
      proibidoParaEla: !permitido(e, cuidados),
    }));
    const resp = await chamar(chave, {
      max_tokens: 16000,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: esquema(BIBLIOTECA.map((e) => e.id)) } },
      system: SISTEMA_PLANO,
      messages: [{
        role: 'user',
        content: `Respostas do questionário:\n${JSON.stringify(r, null, 2)}\n\n` +
          `Cuidados detectados: ${cuidados.join(', ') || 'nenhum'}\n\n` +
          `Biblioteca de exercícios:\n${JSON.stringify(biblioteca)}\n\n` +
          `Monte ${r.dias} treinos (códigos A, B, C...) de cerca de ${r.minutos} minutos.`,
      }],
    });
    const texto = textoDa(resp);
    if (texto) {
      const bruto = JSON.parse(texto) as Omit<Plano, 'geradoPor'>;
      const conferido = conferirPlano({ ...bruto, geradoPor: 'ia' }, r);
      if (conferido.plano.treinos.length) return conferido;
    }
  } catch (e) {
    console.error('IA falhou, usando regras', e);
  }
  return { plano: planoPorRegras(r), correcoes: [] };
}

export async function respostaDaCoach(
  chave: string,
  contexto: { respostas: Respostas | null; plano: Plano | null; ultimaMenstruacao: string | null },
  historico: { papel: 'eu' | 'coach'; texto: string }[],
  mensagem: string,
): Promise<string> {
  const resumo = contexto.plano?.treinos.map((t) => `${t.codigo} ${t.nome}: ${t.itens.map((i) => nomeDoExercicio(i.exercicioId)).join(', ')}`).join('\n');
  const sistema = `Você é a coach de treino do app das amigas. Responda em português do Brasil, curto (até 5 frases), acolhedor e prático.
Você não é médica: diante de dor forte, lesão ou sintoma estranho, oriente procurar um profissional.
Perfil dela: ${JSON.stringify(contexto.respostas ?? {})}
Plano atual:\n${resumo ?? 'ainda sem plano'}
Última menstruação registrada: ${contexto.ultimaMenstruacao ?? 'não registrada'}
Hoje: ${new Date().toISOString().slice(0, 10)}`;
  const mensagens = historico.map((m) => ({ role: m.papel === 'eu' ? 'user' : 'assistant', content: m.texto }));
  while (mensagens.length && mensagens[0].role !== 'user') mensagens.shift();
  mensagens.push({ role: 'user', content: mensagem });
  try {
    const resp = await chamar(chave, { max_tokens: 4000, output_config: { effort: 'low' }, system: sistema, messages: mensagens });
    return textoDa(resp) ?? 'Não consegui pensar agora. Tenta de novo daqui a pouco?';
  } catch (e) {
    console.error('coach falhou', e);
    return 'Não consegui pensar agora. Tenta de novo daqui a pouco?';
  }
}
