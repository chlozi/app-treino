// Chamadas à IA do próprio Cloudflare (Workers AI), dentro da cota grátis diária.
// Não precisa de chave: o app usa o binding "AI" do projeto.
import { BIBLIOTECA, POR_ID } from '../src/dominio/biblioteca.ts';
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

// A estrutura do plano (divisão, volume, cargas, equilíbrio entre grupos) vem das regras do app,
// que são previsíveis e seguras. A IA personaliza: troca até 6 exercícios por opções da biblioteca
// que façam mais sentido para a história dela e escreve as explicações. Tudo é conferido de novo.
function esquema(ids: string[]) {
  return {
    type: 'object',
    required: ['entendimento', 'comoMontei', 'trocas', 'porQue'],
    properties: {
      entendimento: { type: 'array', items: { type: 'string' } },
      comoMontei: { type: 'array', items: { type: 'string' } },
      trocas: {
        type: 'array',
        items: {
          type: 'object',
          required: ['treino', 'sai', 'entra', 'motivo'],
          properties: {
            treino: { type: 'string' },
            sai: { type: 'string', enum: ids },
            entra: { type: 'string', enum: ids },
            motivo: { type: 'string' },
          },
        },
      },
      porQue: {
        type: 'array',
        items: {
          type: 'object',
          required: ['exercicioId', 'texto'],
          properties: { exercicioId: { type: 'string', enum: ids }, texto: { type: 'string' } },
        },
      },
    },
  };
}

const SISTEMA_PLANO = `Você é uma treinadora experiente de musculação para mulheres.
Você recebe o questionário de uma aluna e um RASCUNHO de plano já montado por regras (divisão, séries, cargas e equilíbrio entre grupos musculares estão certos).
Sua tarefa é personalizar, sem desmontar o rascunho:
1. "entendimento": 3 a 5 frases curtas, em segunda pessoa ("você"), sobre o que você entendeu da história e do corpo dela.
2. "comoMontei": 3 a 5 frases curtas explicando as escolhas do plano para ela.
3. "trocas": no máximo 6 trocas de um exercício do rascunho ("sai") por outro da biblioteca ("entra") quando isso combinar mais com a história dela (gostos, esportes, lesões). Troque só dentro do mesmo bloco e do mesmo grupo muscular, e só por exercícios com proibidoParaEla=false que dê para fazer nos locais dela. Se o rascunho já está bom, mande poucas ou nenhuma troca.
4. "porQue": uma frase curta para cada exercício de força e core do plano final, dizendo por que ele está ali para ela.
Escreva em português do Brasil correto (verbos no tempo certo, ex.: "você operou"), frases completas, tom próximo e claro, sem jargão. Use só ids da biblioteca. Você não é médica: não faça diagnóstico.`;

interface RespostaIA {
  entendimento?: unknown;
  comoMontei?: unknown;
  trocas?: { treino?: unknown; sai?: unknown; entra?: unknown; motivo?: unknown }[];
  porQue?: { exercicioId?: unknown; texto?: unknown }[];
}

/** Limpa uma frase da IA: tira pontuação solta no começo, palavras em inglês comuns, e fecha com ponto. */
export function limparFrase(v: unknown): string {
  let t = String(v ?? '').trim().replace(/^[,;.:\s-]+/, '').replace(/\s+/g, ' ');
  t = t.replace(/\bYou\b/g, 'Você').replace(/\byou\b/g, 'você').replace(/\bYour\b/g, 'Seu').replace(/\byour\b/g, 'seu');
  if (!t) return '';
  t = t[0].toUpperCase() + t.slice(1);
  if (!/[.!?]$/.test(t)) t += '.';
  return t;
}

function frases(v: unknown): string[] {
  return (Array.isArray(v) ? v : []).map(limparFrase).filter((x) => x.length > 8).slice(0, 5);
}

/** Aplica a personalização da IA sobre o plano das regras. Exportado para testes. */
export function aplicarPersonalizacao(r: Respostas, bruto: RespostaIA): { plano: Plano; correcoes: string[] } | null {
  const base = planoPorRegras(r);
  const cuidados = cuidadosDe(r);
  const notas: string[] = [];
  let trocasFeitas = 0;

  for (const t of (Array.isArray(bruto.trocas) ? bruto.trocas : []).slice(0, 6)) {
    const sai = POR_ID[String(t?.sai ?? '')];
    const entra = POR_ID[String(t?.entra ?? '')];
    if (!sai || !entra || sai.id === entra.id) continue;
    if (sai.bloco !== entra.bloco || !permitido(entra, cuidados) || !entra.locais.some((l) => r.locais.includes(l))) continue;
    const treinos = base.treinos.filter((x) => x.codigo === String(t?.treino ?? '').trim().toUpperCase() || !t?.treino);
    for (const treino of treinos.length ? treinos : base.treinos) {
      const pos = treino.itens.findIndex((i) => i.exercicioId === sai.id);
      if (pos < 0 || treino.itens.some((i) => i.exercicioId === entra.id)) continue;
      const it = treino.itens[pos];
      const alvo = entra.tipo === sai.tipo ? it.alvo : entra.tipo === 'tempo' ? 40 : 12;
      const motivo = limparFrase(t?.motivo);
      // A explicação do exercício antigo não serve mais: usa o motivo da troca até a IA mandar outra.
      const porQueTroca = motivo.length > 8 ? motivo : `Escolhido no lugar de ${sai.nome} pensando em você.`;
      treino.itens[pos] = { ...it, exercicioId: entra.id, alvo, cargaKg: entra.cargaInicial, porQue: porQueTroca };
      trocasFeitas++;
      notas.push(`Treino ${treino.codigo}: ${sai.nome} → ${entra.nome}${motivo ? ` (${motivo.replace(/\.$/, '')})` : ''}.`);
      break;
    }
  }

  const porQue = new Map<string, string>();
  for (const p of Array.isArray(bruto.porQue) ? bruto.porQue : []) {
    const texto = limparFrase(p?.texto);
    if (POR_ID[String(p?.exercicioId ?? '')] && texto.length > 8) porQue.set(String(p.exercicioId), texto.slice(0, 200));
  }
  for (const t of base.treinos) for (const it of t.itens) {
    const novo = porQue.get(it.exercicioId);
    if (novo) it.porQue = novo;
  }

  const entendimento = frases(bruto.entendimento);
  const comoMontei = frases(bruto.comoMontei);
  // Sem texto da IA, não há personalização de verdade: melhor ficar com as regras.
  if (!entendimento.length && !trocasFeitas && !porQue.size) return null;

  const conferido = conferirPlano({
    ...base,
    entendimento: entendimento.length ? entendimento : base.entendimento,
    comoMontei: comoMontei.length ? comoMontei : base.comoMontei,
    geradoPor: 'ia',
  }, r);
  return { plano: conferido.plano, correcoes: [...notas, ...conferido.correcoes] };
}

/** Plano personalizado pela IA e conferido pelas regras de segurança. Se algo falhar, plano pelas regras. */
export async function planoComIA(ai: Ai, r: Respostas): Promise<{ plano: Plano; correcoes: string[] }> {
  try {
    const cuidados = cuidadosDe(r);
    const rascunho = planoPorRegras(r);
    const biblioteca = BIBLIOTECA
      .filter((e) => e.locais.some((l) => r.locais.includes(l)))
      .map((e) => ({ id: e.id, nome: e.nome, bloco: e.bloco, padrao: e.padrao, proibidoParaEla: !permitido(e, cuidados) }));
    const resumo = rascunho.treinos.map((t) => ({
      treino: t.codigo, nome: t.nome,
      exercicios: t.itens.map((i) => ({ id: i.exercicioId, nome: POR_ID[i.exercicioId]?.nome, bloco: POR_ID[i.exercicioId]?.bloco, series: i.series, alvo: i.alvo })),
    }));
    const resposta = await rodar(ai, [
      { role: 'system', content: SISTEMA_PLANO },
      {
        role: 'user',
        content: `Questionário da aluna:\n${JSON.stringify(r)}\n\n` +
          `Cuidados detectados pelas regras: ${cuidados.join(', ') || 'nenhum'}\n\n` +
          `Rascunho do plano:\n${JSON.stringify(resumo)}\n\n` +
          `Biblioteca (ids permitidos):\n${JSON.stringify(biblioteca)}\n\nResponda só com o JSON.`,
      },
    ], { response_format: { type: 'json_schema', json_schema: esquema(BIBLIOTECA.map((e) => e.id)) }, max_tokens: 2500, temperature: 0.4 });
    const bruto = (typeof resposta === 'string' ? JSON.parse(resposta) : resposta) as RespostaIA | null;
    if (bruto) {
      const pronto = aplicarPersonalizacao(r, bruto);
      if (pronto) return pronto;
    }
  } catch (e) {
    console.error('IA falhou, usando regras', e);
  }
  return { plano: planoPorRegras(r), correcoes: [] };
}

export async function respostaDaCoach(
  ai: Ai,
  contexto: { respostas: Respostas | null; plano: Plano | null; ultimaMenstruacao: string | null; ultimosTreinos?: unknown[] },
  historico: { papel: 'eu' | 'coach'; texto: string }[],
  mensagem: string,
): Promise<string> {
  const resumo = contexto.plano?.treinos.map((t) => `${t.codigo} ${t.nome}: ${t.itens.map((i) => nomeDoExercicio(i.exercicioId)).join(', ')}`).join('\n');
  const sistema = `Você é a coach de treino do app das amigas. Responda em português do Brasil, curto (até 5 frases), acolhedor e prático.
Você não é médica: diante de dor forte, lesão ou sintoma estranho, oriente procurar um profissional.
Perfil dela: ${JSON.stringify(contexto.respostas ?? {})}
Plano atual:\n${resumo ?? 'ainda sem plano'}
Última menstruação registrada: ${contexto.ultimaMenstruacao ?? 'não registrada'}
Como foram os últimos treinos (sensação, dores, comentário dela): ${JSON.stringify(contexto.ultimosTreinos ?? [])}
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
