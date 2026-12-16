// Coach IA: conversa curta sobre o treino, com o contexto de cada uma.
import { nomeDoExercicio } from '../_shared/planejador.ts';
import type { Plano, Respostas } from '../_shared/types.ts';
import { MODELO, claude, cors, inicioDoDia, json, textoDa, usuaria } from '../_shared/servidor.ts';

const LIMITE_POR_DIA = 30;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { sb, user } = await usuaria(req);
  if (!user) return json({ erro: 'Precisa estar logada.' }, 401);

  const { mensagem } = (await req.json()) as { mensagem: string };
  const texto = (mensagem ?? '').trim().slice(0, 2000);
  if (!texto) return json({ erro: 'Mensagem vazia.' }, 400);

  const { count } = await sb.from('coach_mensagens').select('id', { count: 'exact', head: true })
    .eq('papel', 'eu').gte('criado_em', inicioDoDia());
  if ((count ?? 0) >= LIMITE_POR_DIA) {
    return json({ resposta: 'Por hoje chega de conversa. Amanhã eu volto, combinado?' });
  }

  const [{ data: r }, { data: p }, { data: ciclo }, { data: historico }] = await Promise.all([
    sb.from('respostas').select('dados').maybeSingle(),
    sb.from('planos').select('plano').eq('ativo', true).maybeSingle(),
    sb.from('ciclo').select('inicio').order('inicio', { ascending: false }).limit(1),
    sb.from('coach_mensagens').select('papel, texto').order('criado_em', { ascending: false }).limit(12),
  ]);
  const respostas = r?.dados as Respostas | undefined;
  const plano = p?.plano as Plano | undefined;
  const resumoPlano = plano?.treinos.map((t) => `${t.codigo} ${t.nome}: ${t.itens.map((i) => nomeDoExercicio(i.exercicioId)).join(', ')}`).join('\n');

  const sistema = `Você é a coach de treino do app das amigas. Responda em português do Brasil, curto (até 5 frases), acolhedor e prático.
Você não é médica: diante de dor forte, lesão ou sintoma estranho, oriente procurar um profissional.
Perfil dela: ${JSON.stringify(respostas ?? {})}
Plano atual:\n${resumoPlano ?? 'ainda sem plano'}
Última menstruação registrada: ${ciclo?.[0]?.inicio ?? 'não registrada'}
Hoje: ${new Date().toISOString().slice(0, 10)}`;

  const mensagens = (historico ?? []).reverse().map((m) => ({
    role: m.papel === 'eu' ? 'user' as const : 'assistant' as const, content: m.texto,
  }));
  // A conversa precisa começar com a usuária.
  while (mensagens.length && mensagens[0].role !== 'user') mensagens.shift();
  mensagens.push({ role: 'user', content: texto });

  let resposta = 'Não consegui pensar agora. Tenta de novo daqui a pouco?';
  try {
    // deno-lint-ignore no-explicit-any
    const resp = await (claude().beta.messages.create as any)({
      model: MODELO,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: sistema,
      messages: mensagens,
    });
    resposta = textoDa(resp) ?? resposta;
  } catch (e) {
    console.error('coach falhou', e);
  }

  const agora = Date.now();
  await sb.from('coach_mensagens').insert([
    { papel: 'eu', texto, criado_em: new Date(agora).toISOString() },
    { papel: 'coach', texto: resposta, criado_em: new Date(agora + 1).toISOString() },
  ]);
  return json({ resposta });
});
