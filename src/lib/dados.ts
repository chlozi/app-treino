// Camada de dados. Com as variáveis do Supabase configuradas, tudo vai para o banco.
// Sem elas, o app roda em "modo demonstração": salva só neste aparelho e monta o plano sem IA.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { planoPorRegras } from '../../supabase/functions/_shared/planejador.ts';
import type { Feedback, Plano, Respostas } from '../../supabase/functions/_shared/types.ts';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const CHAVE = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const sb: SupabaseClient | null = URL && CHAVE ? createClient(URL, CHAVE) : null;
export const modoDemo = !sb;

export interface Perfil {
  id: string;
  nome: string;
  grupoId: string | null;
  grupoNome: string | null;
  codigoConvite: string | null;
}

export interface Sessao {
  id: string;
  userId: string;
  nome: string;
  treinoCodigo: string;
  treinoNome: string;
  local: string;
  status: 'treinando' | 'concluido' | 'abandonado';
  exercicioAtual: number;
  totalExercicios: number;
  iniciadoEm: string;
  terminadoEm: string | null;
  forcas: number;
  mandeiForca: boolean;
}

export interface FeedbackApp {
  id: string;
  nome: string;
  tipo: 'Ideia' | 'Deu errado' | 'Gostei';
  area: string;
  texto: string;
  status: 'Novo' | 'Anotado' | 'Em andamento' | 'Resolvido';
  criadoEm: string;
}

export interface MensagemCoach {
  papel: 'eu' | 'coach';
  texto: string;
}

// ---------------------------------------------------------------------------
// Armazenamento local (modo demonstração e cache)
const local = {
  ler<T>(chave: string, padrao: T): T {
    try {
      const v = localStorage.getItem('treino:' + chave);
      return v ? (JSON.parse(v) as T) : padrao;
    } catch {
      return padrao;
    }
  },
  gravar(chave: string, valor: unknown) {
    localStorage.setItem('treino:' + chave, JSON.stringify(valor));
  },
};

function id() {
  return crypto.randomUUID();
}

function erro(e: { message: string } | null) {
  if (e) throw new Error(e.message);
}

// ---------------------------------------------------------------------------
// Conta

export async function enviarCodigo(email: string) {
  if (!sb) return;
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  erro(error);
}

export async function confirmarCodigo(email: string, codigo: string) {
  if (!sb) return;
  const { error } = await sb.auth.verifyOtp({ email, token: codigo.trim(), type: 'email' });
  erro(error);
}

export async function sair() {
  if (sb) await sb.auth.signOut();
  else localStorage.removeItem('treino:perfil');
}

export async function meuPerfil(): Promise<Perfil | null> {
  if (!sb) return local.ler<Perfil | null>('perfil', null);
  const { data } = await sb.auth.getUser();
  const user = data.user;
  if (!user) return null;
  const { data: m } = await sb.from('membros').select('nome, grupo_id, grupos(nome, codigo_convite)')
    .eq('user_id', user.id).order('entrou_em', { ascending: false }).limit(1).maybeSingle();
  const g = (m?.grupos ?? null) as unknown as { nome: string; codigo_convite: string } | null;
  return {
    id: user.id,
    nome: m?.nome ?? (user.user_metadata?.nome as string | undefined) ?? '',
    grupoId: m?.grupo_id ?? null,
    grupoNome: g?.nome ?? null,
    codigoConvite: g?.codigo_convite ?? null,
  };
}

export async function salvarNome(nome: string) {
  if (!sb) {
    const p = local.ler<Perfil | null>('perfil', null);
    local.gravar('perfil', { id: p?.id ?? id(), nome, grupoId: null, grupoNome: null, codigoConvite: null });
    return;
  }
  const { error } = await sb.auth.updateUser({ data: { nome } });
  erro(error);
}

export async function criarGrupo(nomeGrupo: string, meuNome: string) {
  if (!sb) throw new Error('Grupos precisam do Supabase configurado.');
  const { error } = await sb.rpc('criar_grupo', { nome_grupo: nomeGrupo, meu_nome: meuNome });
  erro(error);
}

export async function entrarNoGrupo(codigo: string, meuNome: string) {
  if (!sb) throw new Error('Grupos precisam do Supabase configurado.');
  const { error } = await sb.rpc('entrar_no_grupo', { codigo, meu_nome: meuNome });
  erro(error);
}

export async function apagarMinhaConta() {
  if (!sb) {
    Object.keys(localStorage).filter((k) => k.startsWith('treino:')).forEach((k) => localStorage.removeItem(k));
    return;
  }
  const { error } = await sb.rpc('apagar_minha_conta');
  erro(error);
  await sb.auth.signOut();
}

// ---------------------------------------------------------------------------
// Questionário e plano

export async function minhasRespostas(): Promise<Respostas | null> {
  if (!sb) return local.ler<Respostas | null>('respostas', null);
  const { data } = await sb.from('respostas').select('dados').maybeSingle();
  return (data?.dados as Respostas) ?? null;
}

export async function meuPlano(): Promise<Plano | null> {
  if (!sb) return local.ler<Plano | null>('plano', null);
  const { data } = await sb.from('planos').select('plano').eq('ativo', true).maybeSingle();
  return (data?.plano as Plano) ?? null;
}

/** Gera o plano (com IA no servidor; sem servidor, pelas regras) e salva. */
export async function gerarPlano(respostas: Respostas): Promise<{ plano: Plano; correcoes: string[] }> {
  if (!sb) {
    const plano = planoPorRegras(respostas);
    local.gravar('respostas', respostas);
    local.gravar('plano', plano);
    return { plano, correcoes: [] };
  }
  const { data, error } = await sb.functions.invoke('gerar-plano', { body: { respostas } });
  if (error || !data?.plano) {
    // Servidor fora do ar: monta pelas regras para não travar ninguém.
    const plano = planoPorRegras(respostas);
    await sb.from('respostas').upsert({ user_id: (await sb.auth.getUser()).data.user!.id, dados: respostas });
    await sb.from('planos').update({ ativo: false }).eq('ativo', true);
    await sb.from('planos').insert({ plano, ativo: true });
    return { plano, correcoes: [] };
  }
  return data as { plano: Plano; correcoes: string[] };
}

export async function salvarPlano(plano: Plano) {
  if (!sb) return local.gravar('plano', plano);
  const { error } = await sb.from('planos').update({ plano }).eq('ativo', true);
  erro(error);
}

// ---------------------------------------------------------------------------
// Ciclo

export async function ultimaMenstruacao(): Promise<string | null> {
  if (!sb) return local.ler<string | null>('ciclo', null);
  const { data } = await sb.from('ciclo').select('inicio').order('inicio', { ascending: false }).limit(1);
  return data?.[0]?.inicio ?? null;
}

export async function registrarMenstruacao(dia: string) {
  if (!sb) return local.gravar('ciclo', dia);
  const { error } = await sb.from('ciclo').upsert({ inicio: dia }, { onConflict: 'user_id,inicio' });
  erro(error);
}

// ---------------------------------------------------------------------------
// Sessões de treino

interface LinhaSessao {
  id: string; user_id: string; treino_codigo: string; treino_nome: string; local: string;
  status: Sessao['status']; exercicio_atual: number; total_exercicios: number;
  iniciado_em: string; terminado_em: string | null;
}

export async function iniciarSessao(perfil: Perfil, treinoCodigo: string, treinoNome: string, localTreino: string, total: number): Promise<string> {
  const nova: LinhaSessao = {
    id: id(), user_id: perfil.id, treino_codigo: treinoCodigo, treino_nome: treinoNome, local: localTreino,
    status: 'treinando', exercicio_atual: 1, total_exercicios: total,
    iniciado_em: new Date().toISOString(), terminado_em: null,
  };
  if (!sb) {
    local.gravar('sessoes', [nova, ...local.ler<LinhaSessao[]>('sessoes', [])].slice(0, 100));
    return nova.id;
  }
  const { error } = await sb.from('sessoes').insert({ ...nova, grupo_id: perfil.grupoId });
  erro(error);
  return nova.id;
}

export async function atualizarSessao(sessaoId: string, mudanca: { exercicio_atual?: number; status?: Sessao['status'] }) {
  const extra = mudanca.status && mudanca.status !== 'treinando' ? { terminado_em: new Date().toISOString() } : {};
  if (!sb) {
    const lista = local.ler<LinhaSessao[]>('sessoes', []).map((s) => (s.id === sessaoId ? { ...s, ...mudanca, ...extra } : s));
    return local.gravar('sessoes', lista);
  }
  await sb.from('sessoes').update({ ...mudanca, ...extra }).eq('id', sessaoId);
}

export async function registrarSerie(sessaoId: string, exercicioId: string, serie: number, valores: { reps?: number; segundos?: number; cargaKg?: number }) {
  if (!sb) return;
  await sb.from('series_feitas').insert({
    sessao_id: sessaoId, exercicio_id: exercicioId, serie,
    reps: valores.reps ?? null, segundos: valores.segundos ?? null, carga_kg: valores.cargaKg ?? null,
  });
}

export async function registrarFeedbackExercicio(sessaoId: string, exercicioId: string, feedback: Feedback) {
  if (!sb) return;
  await sb.from('feedback_exercicio').insert({ sessao_id: sessaoId, exercicio_id: exercicioId, feedback });
}

/** Código do último treino concluído, para sugerir o próximo da rotina. */
export async function ultimoTreinoFeito(perfil: Perfil): Promise<string | null> {
  if (!sb) return local.ler<LinhaSessao[]>('sessoes', []).find((s) => s.status === 'concluido')?.treino_codigo ?? null;
  const { data } = await sb.from('sessoes').select('treino_codigo').eq('user_id', perfil.id).eq('status', 'concluido')
    .order('iniciado_em', { ascending: false }).limit(1);
  return data?.[0]?.treino_codigo ?? null;
}

/** Sessões do grupo nos últimos 7 dias, com nomes e forças. */
export async function sessoesDoGrupo(perfil: Perfil): Promise<Sessao[]> {
  if (!sb) {
    return local.ler<LinhaSessao[]>('sessoes', []).slice(0, 30).map((s) => ({
      ...converter(s), nome: perfil.nome || 'Você', forcas: 0, mandeiForca: false,
    }));
  }
  const desde = new Date(Date.now() - 7 * 864e5).toISOString();
  let consulta = sb.from('sessoes').select('*, forcas(de_user)').gte('iniciado_em', desde)
    .order('iniciado_em', { ascending: false }).limit(60);
  consulta = perfil.grupoId ? consulta.or(`grupo_id.eq.${perfil.grupoId},user_id.eq.${perfil.id}`) : consulta.eq('user_id', perfil.id);
  const [{ data: linhas }, { data: membros }] = await Promise.all([
    consulta,
    perfil.grupoId ? sb.from('membros').select('user_id, nome').eq('grupo_id', perfil.grupoId) : Promise.resolve({ data: [] }),
  ]);
  const nomes = new Map((membros ?? []).map((m: { user_id: string; nome: string }) => [m.user_id, m.nome]));
  return (linhas ?? []).map((l: LinhaSessao & { forcas: { de_user: string }[] }) => ({
    ...converter(l),
    nome: l.user_id === perfil.id ? 'Você' : nomes.get(l.user_id) ?? 'Amiga',
    forcas: l.forcas?.length ?? 0,
    mandeiForca: !!l.forcas?.some((f) => f.de_user === perfil.id),
  }));
}

function converter(l: LinhaSessao): Omit<Sessao, 'nome' | 'forcas' | 'mandeiForca'> {
  return {
    id: l.id, userId: l.user_id, treinoCodigo: l.treino_codigo, treinoNome: l.treino_nome, local: l.local,
    status: l.status, exercicioAtual: l.exercicio_atual, totalExercicios: l.total_exercicios,
    iniciadoEm: l.iniciado_em, terminadoEm: l.terminado_em,
  };
}

export async function mandarForca(sessaoId: string) {
  if (!sb) return;
  const { error } = await sb.from('forcas').insert({ sessao_id: sessaoId });
  erro(error);
}

/** Avisa quando algo muda no painel do grupo. Retorna a função para parar. */
export function ouvirGrupo(aoMudar: () => void): () => void {
  if (!sb) return () => {};
  const canal = sb.channel('painel')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sessoes' }, aoMudar)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'forcas' }, aoMudar)
    .subscribe();
  return () => {
    sb!.removeChannel(canal);
  };
}

// ---------------------------------------------------------------------------
// Feedback do app

export async function listarFeedbackApp(perfil: Perfil): Promise<FeedbackApp[]> {
  if (!sb || !perfil.grupoId) return local.ler<FeedbackApp[]>('feedback_app', []);
  const [{ data }, { data: membros }] = await Promise.all([
    sb.from('feedback_app').select('*').eq('grupo_id', perfil.grupoId).order('criado_em', { ascending: false }),
    sb.from('membros').select('user_id, nome').eq('grupo_id', perfil.grupoId),
  ]);
  const nomes = new Map((membros ?? []).map((m: { user_id: string; nome: string }) => [m.user_id, m.nome]));
  return (data ?? []).map((f) => ({
    id: f.id, nome: f.user_id === perfil.id ? 'Você' : nomes.get(f.user_id) ?? 'Amiga',
    tipo: f.tipo, area: f.area, texto: f.texto, status: f.status, criadoEm: f.criado_em,
  }));
}

export async function enviarFeedbackApp(perfil: Perfil, f: Pick<FeedbackApp, 'tipo' | 'area' | 'texto'>) {
  if (!sb || !perfil.grupoId) {
    const novo: FeedbackApp = { ...f, id: id(), nome: 'Você', status: 'Novo', criadoEm: new Date().toISOString() };
    return local.gravar('feedback_app', [novo, ...local.ler<FeedbackApp[]>('feedback_app', [])]);
  }
  const { error } = await sb.from('feedback_app').insert({ ...f, grupo_id: perfil.grupoId });
  erro(error);
}

export async function mudarStatusFeedback(perfil: Perfil, feedbackId: string, status: FeedbackApp['status']) {
  if (!sb || !perfil.grupoId) {
    return local.gravar('feedback_app', local.ler<FeedbackApp[]>('feedback_app', []).map((f) => (f.id === feedbackId ? { ...f, status } : f)));
  }
  await sb.from('feedback_app').update({ status }).eq('id', feedbackId);
}

// ---------------------------------------------------------------------------
// Coach

export async function conversaCoach(): Promise<MensagemCoach[]> {
  if (!sb) return local.ler<MensagemCoach[]>('coach', []);
  const { data } = await sb.from('coach_mensagens').select('papel, texto').order('criado_em', { ascending: true }).limit(60);
  return (data ?? []) as MensagemCoach[];
}

export async function perguntarCoach(mensagem: string): Promise<string> {
  if (!sb) {
    const resposta = 'No modo demonstração a coach não fala ainda. Quando o app estiver ligado ao servidor, a IA responde aqui com base no seu plano e no seu histórico.';
    local.gravar('coach', [...local.ler<MensagemCoach[]>('coach', []), { papel: 'eu', texto: mensagem }, { papel: 'coach', texto: resposta }]);
    return resposta;
  }
  const { data, error } = await sb.functions.invoke('coach', { body: { mensagem } });
  if (error) return 'Não consegui falar com a coach agora. Tenta de novo daqui a pouco?';
  return (data?.resposta as string) ?? '';
}
