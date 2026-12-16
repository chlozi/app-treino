// Chamadas à IA do próprio Cloudflare (Workers AI), dentro da cota grátis diária.
// Não precisa de chave: o app usa o binding "AI" do projeto.
import { BIBLIOTECA } from '../src/dominio/biblioteca.ts';
import { planoPorRegras, nomeDoExercicio } from '../src/dominio/planejador.ts';
import { conferirPlano, cuidadosDe, permitido } from '../src/dominio/regras.ts';
import type { Plano, Respostas } from '../src/dominio/types.ts';

/** Modelo com suporte a JSON estruturado no Workers AI. */
export const MODELO = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

type Mensagem = { role: 'system' | 'user' | 'assistant'; content: string };

async function rodar(ai: Ai, mensagens: Mensagem[], extra: Record<string, unknown> = {}): Promise<unknown> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = (await (ai.run as any)(MODELO, { messages: mensagens, ...extra })) as { response?: unknown };
  return r?.response ?? null;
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
export async function planoComIA(ai: Ai, r: Respostas): Promise<{ plano: Plano; correcoes: string[] }> {
  try {
    const cuidados = cuidadosDe(r);
    const biblioteca = BIBLIOTECA.map((e) => ({
      id: e.id, nome: e.nome, bloco: e.bloco, tipo: e.tipo, locais: e.locais, padrao: e.padrao,
      proibidoParaEla: !permitido(e, cuidados),
    }));
    const resposta = await rodar(ai, [
      { role: 'system', content: SISTEMA_PLANO },
      {
        role: 'user',
        content: `Respostas do questionário:\n${JSON.stringify(r)}\n\n` +
          `Cuidados detectados: ${cuidados.join(', ') || 'nenhum'}\n\n` +
          `Biblioteca de exercícios (use só estes ids):\n${JSON.stringify(biblioteca)}\n\n` +
          `Monte ${r.dias} treinos (códigos A, B, C...) de cerca de ${r.minutos} minutos, cada um com 8 a 11 exercícios. Responda só com o JSON.`,
      },
    ], { response_format: { type: 'json_schema', json_schema: esquema(BIBLIOTECA.map((e) => e.id)) }, max_tokens: 4096, temperature: 0.4 });
    const bruto = (typeof resposta === 'string' ? JSON.parse(resposta) : resposta) as Omit<Plano, 'geradoPor'> | null;
    if (bruto?.treinos?.length) {
      const conferido = conferirPlano({
        entendimento: Array.isArray(bruto.entendimento) ? bruto.entendimento.map(String).slice(0, 6) : [],
        comoMontei: Array.isArray(bruto.comoMontei) ? bruto.comoMontei.map(String).slice(0, 6) : [],
        // Normaliza o que veio da IA: um modelo menor às vezes erra tipos ou campos.
        treinos: bruto.treinos.slice(0, r.dias).map((t, i) => ({
          codigo: 'ABCDE'[i],
          nome: String(t?.nome ?? '').slice(0, 40) || `Treino ${'ABCDE'[i]}`,
          itens: (Array.isArray(t?.itens) ? t.itens : []).slice(0, 14).map((it) => ({
            exercicioId: String(it?.exercicioId ?? ''),
            series: Number(it?.series),
            alvo: Number(it?.alvo),
            descansoSeg: Number(it?.descansoSeg),
            cargaKg: Number(it?.cargaKg) || 0,
            porQue: String(it?.porQue ?? '').slice(0, 200),
          })),
        })),
        geradoPor: 'ia',
      }, r);
      const regras = planoPorRegras(r);
      if (!conferido.plano.entendimento.length) conferido.plano.entendimento = regras.entendimento;
      if (!conferido.plano.comoMontei.length) conferido.plano.comoMontei = regras.comoMontei;
      // Só aceita se veio a rotina completa e cada treino ficou com exercícios suficientes.
      if (conferido.plano.treinos.length === r.dias && conferido.plano.treinos.every((t) => t.itens.length >= 5)) return conferido;
    }
  } catch (e) {
    console.error('IA falhou, usando regras', e);
  }
  return { plano: planoPorRegras(r), correcoes: [] };
}

export async function respostaDaCoach(
  ai: Ai,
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
  const mensagens: Mensagem[] = historico.map((m) => ({ role: m.papel === 'eu' ? 'user' as const : 'assistant' as const, content: m.texto }));
  while (mensagens.length && mensagens[0].role !== 'user') mensagens.shift();
  mensagens.unshift({ role: 'system', content: sistema });
  mensagens.push({ role: 'user', content: mensagem });
  try {
    const resposta = await rodar(ai, mensagens, { max_tokens: 600, temperature: 0.6 });
    return typeof resposta === 'string' && resposta.trim() ? resposta.trim() : 'Não consegui pensar agora. Tenta de novo daqui a pouco?';
  } catch (e) {
    console.error('coach falhou', e);
    return 'Não consegui pensar agora. Tenta de novo daqui a pouco?';
  }
}
