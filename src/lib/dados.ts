// Camada de dados. Quando o app roda no Cloudflare, tudo vai para a API (/api) e o banco D1.
// Sem a API (ex.: abrindo só os arquivos), o app roda em "modo demonstração":
// salva só neste aparelho e monta o plano sem IA.
import { planoPorRegras } from '../dominio/planejador.ts';
import type { FimDeTreino } from '../dominio/adaptar.ts';
import type { Feedback, Plano, Respostas } from '../dominio/types.ts';

export let modoDemo = true;

export interface Perfil {
  id: string;
  nome: string;
  usuario: string;
  grupoId: string | null;
  grupoNome: string | null;
  /** Quem criou o grupo: só ela gera convites. */
  souDona: boolean;
  /** Conta de personal: vê só o treino de quem liberou. */
  souPersonal?: boolean;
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

export interface Convite {
  codigo: string;
  tipo: 'entrar' | 'nova_senha' | 'personal';
  para: string;
  expiraEm: string;
  usadoEm: string | null;
  usadoPorNome: string | null;
}

export interface Membro {
  id: string;
  nome: string;
  usuario: string;
  papel?: 'amiga' | 'personal';
}

// ---------------------------------------------------------------------------
// Armazenamento local (modo demonstração e login)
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
  apagar(chave: string) {
    localStorage.removeItem('treino:' + chave);
  },
};

function id() {
  return crypto.randomUUID();
}

// ---------------------------------------------------------------------------
// API

const BASE = import.meta.env.BASE_URL + 'api/';

async function api<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  const token = local.ler<string | null>('token', null);
  const resp = await fetch(BASE + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const dados = (await resp.json().catch(() => ({}))) as T & { erro?: string };
  if (resp.status === 401 && token && !caminho.startsWith('entrar')) local.apagar('token');
  if (!resp.ok) throw new Error(dados.erro ?? 'Não consegui falar com o servidor. Tenta de novo.');
  return dados;
}

/** O app publicado de verdade nunca cai em modo demonstração por causa de uma falha de rede. */
export let semConexao = false;

/** Descobre se a API existe. Chamar uma vez ao abrir o app. */
export async function detectarServidor(): Promise<void> {
  // Modo demonstração só em endereços sem servidor (GitHub Pages) ou pedindo ?demo.
  const demoPermitido = location.hostname.endsWith('github.io') || ['localhost', '127.0.0.1'].includes(location.hostname) || new URLSearchParams(location.search).has('demo');
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const r = await fetch(BASE + 'saude', { cache: 'no-store' });
      if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) {
        modoDemo = false;
        semConexao = false;
        return;
      }
    } catch {
      // tenta de novo
    }
    await new Promise((ok) => setTimeout(ok, 1500));
  }
  modoDemo = demoPermitido;
  semConexao = !demoPermitido;
}

// ---------------------------------------------------------------------------
// Conta

/** O grupo já existe? Se não, a primeira pessoa cria e vira a dona. */
export async function grupoJaExiste(): Promise<boolean> {
  if (modoDemo) return true;
  return (await api<{ temGrupo: boolean }>('GET', 'estado')).temGrupo;
}

export async function criarConta(d: { usuario: string; nome: string; senha: string; convite?: string; nomeGrupo?: string }) {
  if (modoDemo) {
    local.gravar('perfil', { id: id(), nome: d.nome, usuario: d.usuario, grupoId: null, grupoNome: null, souDona: false });
    return;
  }
  const { token } = await api<{ token: string }>('POST', 'cadastro', d);
  local.gravar('token', token);
}

export async function entrar(usuario: string, senha: string) {
  const { token } = await api<{ token: string }>('POST', 'entrar', { usuario, senha });
  local.gravar('token', token);
}

export async function trocarSenhaComCodigo(usuario: string, codigo: string, senha: string) {
  const { token } = await api<{ token: string }>('POST', 'nova-senha', { usuario, codigo, senha });
  local.gravar('token', token);
}

export async function sair() {
  if (modoDemo) return local.apagar('perfil');
  await api('POST', 'sair').catch(() => {});
  local.apagar('token');
}

export async function apagarMinhaConta() {
  if (!modoDemo) await api('DELETE', 'conta');
  Object.keys(localStorage).filter((k) => k.startsWith('treino:')).forEach((k) => localStorage.removeItem(k));
}

/** Perfil, respostas e plano de uma vez. */
export async function carregarTudo(): Promise<{ perfil: Perfil | null; respostas: Respostas | null; plano: Plano | null }> {
  if (modoDemo) {
    return { perfil: local.ler('perfil', null), respostas: local.ler('respostas', null), plano: local.ler('plano', null) };
  }
  if (!local.ler('token', null)) return { perfil: null, respostas: null, plano: null };
  try {
    return await api('GET', 'eu');
  } catch {
    return { perfil: null, respostas: null, plano: null };
  }
}

// ---------------------------------------------------------------------------
// Convites (só a dona)

export async function listarConvites(): Promise<{ convites: Convite[]; membros: Membro[] }> {
  if (modoDemo) return { convites: [], membros: [] };
  const r = await api<{ convites: Record<string, string | null>[]; membros: Membro[] }>('GET', 'convites');
  return {
    membros: r.membros,
    convites: r.convites.map((c) => ({
      codigo: c.codigo!, tipo: c.tipo as Convite['tipo'], para: c.para ?? '', expiraEm: c.expira_em!,
      usadoEm: c.usado_em, usadoPorNome: c.usado_por_nome,
    })),
  };
}

export async function criarConvite(para: string, tipo: Convite['tipo'] = 'entrar', paraUser?: string): Promise<string> {
  return (await api<{ codigo: string }>('POST', 'convites', { para, tipo, paraUser })).codigo;
}

export async function apagarConvite(codigo: string) {
  await api('DELETE', `convites/${encodeURIComponent(codigo)}`);
}

// ---------------------------------------------------------------------------
// Questionário e plano

/** Gera o plano (com IA no servidor; sem servidor, pelas regras) e salva. */
export async function gerarPlano(respostas: Respostas): Promise<{ plano: Plano; correcoes: string[]; aviso?: string | null }> {
  if (modoDemo) {
    const plano = planoPorRegras(respostas);
    const anterior = local.ler<Plano | null>('plano', null);
    if (anterior) {
      const cargas = new Map(anterior.treinos.flatMap((t) => t.itens).filter((i) => i.cargaKg > 0).map((i) => [i.exercicioId, i.cargaKg]));
      for (const t of plano.treinos) for (const i of t.itens) if (cargas.has(i.exercicioId)) i.cargaKg = cargas.get(i.exercicioId)!;
    }
    local.gravar('respostas', respostas);
    local.gravar('plano', plano);
    return { plano, correcoes: [] };
  }
  return api('POST', 'plano', { respostas });
}

export async function salvarPlano(plano: Plano) {
  if (modoDemo) return local.gravar('plano', plano);
  await api('PUT', 'plano', { plano });
}

// ---------------------------------------------------------------------------
// Ciclo

export async function ultimaMenstruacao(): Promise<string | null> {
  if (modoDemo) return local.ler<string | null>('ciclo', null);
  return (await api<{ ultima: string | null }>('GET', 'ciclo')).ultima;
}

export async function registrarMenstruacao(dia: string) {
  if (modoDemo) return local.gravar('ciclo', dia);
  await api('POST', 'ciclo', { inicio: dia });
}

// ---------------------------------------------------------------------------
// Treinos

interface LinhaTreino {
  id: string; user_id: string; nome?: string; treino_codigo: string; treino_nome: string; local: string;
  status: Sessao['status']; exercicio_atual: number; total_exercicios: number;
  iniciado_em: string; terminado_em: string | null; forcas?: number; mandei?: number;
}

export async function iniciarSessao(perfil: Perfil, codigo: string, nome: string, localTreino: string, total: number): Promise<string> {
  const novoId = id();
  if (modoDemo) {
    const nova: LinhaTreino = {
      id: novoId, user_id: perfil.id, treino_codigo: codigo, treino_nome: nome, local: localTreino, status: 'treinando',
      exercicio_atual: 1, total_exercicios: total, iniciado_em: new Date().toISOString(), terminado_em: null,
    };
    local.gravar('treinos', [nova, ...local.ler<LinhaTreino[]>('treinos', [])].slice(0, 100));
    return novoId;
  }
  await api('POST', 'treinos', { id: novoId, codigo, nome, local: localTreino, total });
  return novoId;
}

export async function atualizarSessao(treinoId: string, mudanca: { exercicio_atual?: number; status?: Sessao['status'] }) {
  if (modoDemo) {
    const extra = mudanca.status && mudanca.status !== 'treinando' ? { terminado_em: new Date().toISOString() } : {};
    return local.gravar('treinos', local.ler<LinhaTreino[]>('treinos', []).map((s) => (s.id === treinoId ? { ...s, ...mudanca, ...extra } : s)));
  }
  await api('PATCH', `treinos/${treinoId}`, mudanca).catch(() => {});
}

export async function registrarSerie(treinoId: string, exercicioId: string, serie: number, valores: { reps?: number; segundos?: number; cargaKg?: number }) {
  if (modoDemo) return;
  await api('POST', 'series', { treinoId, exercicioId, serie, ...valores }).catch(() => {});
}

export async function registrarFeedbackExercicio(treinoId: string, exercicioId: string, feedback: Feedback) {
  if (modoDemo) return;
  await api('POST', 'feedback-exercicio', { treinoId, exercicioId, feedback }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Vídeos dos exercícios (escolhidos pelo grupo)

export async function listarVideos(): Promise<Record<string, string>> {
  if (modoDemo) return local.ler<Record<string, string>>('videos', {});
  try {
    const { videos } = await api<{ videos: Record<string, string> }>('GET', 'videos');
    local.gravar('videos', videos);
    return videos;
  } catch {
    return local.ler<Record<string, string>>('videos', {});
  }
}

export async function salvarVideo(exercicioId: string, link: string): Promise<string> {
  if (modoDemo) {
    const { idDoYoutube } = await import('../dominio/video.ts');
    const youtubeId = idDoYoutube(link);
    if (!youtubeId) throw new Error('Cole um link do YouTube (ex.: youtube.com/watch?v=... ou youtu.be/...).');
    local.gravar('videos', { ...local.ler<Record<string, string>>('videos', {}), [exercicioId]: youtubeId });
    return youtubeId;
  }
  return (await api<{ youtubeId: string }>('PUT', `videos/${encodeURIComponent(exercicioId)}`, { link })).youtubeId;
}

export async function removerVideo(exercicioId: string) {
  if (modoDemo) {
    const v = local.ler<Record<string, string>>('videos', {});
    delete v[exercicioId];
    return local.gravar('videos', v);
  }
  await api('DELETE', `videos/${encodeURIComponent(exercicioId)}`);
}

// ---------------------------------------------------------------------------
// Oura

export async function estadoOura(): Promise<{ disponivel: boolean; conectado: boolean }> {
  if (modoDemo) return { disponivel: false, conectado: false };
  return api('GET', 'oura');
}

/** Leva para o site do Oura para autorizar. Volta sozinho para Meu plano. */
export async function conectarOura() {
  const { link } = await api<{ link: string }>('POST', 'oura');
  location.href = link;
}

export async function desconectarOura() {
  await api('DELETE', 'oura');
}

export async function prontidaoOura(): Promise<{ score: number; dia: string } | null> {
  if (modoDemo) return null;
  try {
    return (await api<{ prontidao: { score: number; dia: string } | null }>('GET', 'oura/prontidao')).prontidao;
  } catch {
    return null;
  }
}

/** Fechamento do treino. No modo demonstração, a dor nova entra nas respostas do aparelho. */
export async function registrarFimDeTreino(treinoId: string, fim: FimDeTreino, respostasNovas: Respostas) {
  if (modoDemo) return local.gravar('respostas', respostasNovas);
  await api('POST', 'fim-treino', { treinoId, ...fim });
}

/** Código do último treino concluído, para sugerir o próximo da rotina. */
export async function ultimoTreinoFeito(): Promise<string | null> {
  if (modoDemo) return local.ler<LinhaTreino[]>('treinos', []).find((s) => s.status === 'concluido')?.treino_codigo ?? null;
  return (await api<{ codigo: string | null }>('GET', 'ultimo-treino')).codigo;
}

/** Treinos do grupo nos últimos 7 dias, com nomes e forças. */
export async function sessoesDoGrupo(perfil: Perfil): Promise<Sessao[]> {
  const linhas = modoDemo
    ? local.ler<LinhaTreino[]>('treinos', []).filter((s) => s.status !== 'abandonado').slice(0, 30)
    : (await api<{ treinos: LinhaTreino[] }>('GET', 'painel')).treinos;
  return linhas.map((l) => ({
    id: l.id, userId: l.user_id, treinoCodigo: l.treino_codigo, treinoNome: l.treino_nome, local: l.local,
    status: l.status, exercicioAtual: l.exercicio_atual, totalExercicios: l.total_exercicios,
    iniciadoEm: l.iniciado_em, terminadoEm: l.terminado_em,
    nome: l.user_id === perfil.id ? 'Você' : l.nome ?? 'Amiga',
    forcas: l.forcas ?? 0, mandeiForca: !!l.mandei,
  }));
}

export async function mandarForca(treinoId: string) {
  if (modoDemo) return;
  await api('POST', 'forcas', { treinoId });
}

/** Atualiza o painel do grupo a cada 15 segundos enquanto a tela está aberta. Retorna a função para parar. */
export function ouvirGrupo(aoMudar: () => void): () => void {
  if (modoDemo) return () => {};
  const t = setInterval(() => {
    if (document.visibilityState === 'visible') aoMudar();
  }, 15_000);
  return () => clearInterval(t);
}

// ---------------------------------------------------------------------------
// Feedback do app

export async function listarFeedbackApp(perfil: Perfil): Promise<FeedbackApp[]> {
  if (modoDemo) return local.ler<FeedbackApp[]>('feedback_app', []);
  const { feedback } = await api<{ feedback: (Omit<FeedbackApp, 'criadoEm'> & { user_id: string; criado_em: string })[] }>('GET', 'feedback-app');
  return feedback.map((f) => ({ ...f, nome: f.user_id === perfil.id ? 'Você' : f.nome, criadoEm: f.criado_em }));
}

export async function enviarFeedbackApp(f: Pick<FeedbackApp, 'tipo' | 'area' | 'texto'>) {
  if (modoDemo) {
    const novo: FeedbackApp = { ...f, id: id(), nome: 'Você', status: 'Novo', criadoEm: new Date().toISOString() };
    return local.gravar('feedback_app', [novo, ...local.ler<FeedbackApp[]>('feedback_app', [])]);
  }
  await api('POST', 'feedback-app', f);
}

export async function mudarStatusFeedback(feedbackId: string, status: FeedbackApp['status']) {
  if (modoDemo) {
    return local.gravar('feedback_app', local.ler<FeedbackApp[]>('feedback_app', []).map((f) => (f.id === feedbackId ? { ...f, status } : f)));
  }
  await api('PATCH', `feedback-app/${feedbackId}`, { status });
}

// ---------------------------------------------------------------------------
// Coach

export async function conversaCoach(): Promise<MensagemCoach[]> {
  if (modoDemo) return local.ler<MensagemCoach[]>('coach', []);
  return (await api<{ mensagens: MensagemCoach[] }>('GET', 'coach')).mensagens;
}

export async function perguntarCoach(mensagem: string): Promise<string> {
  if (modoDemo) {
    const resposta = 'No modo demonstração a coach não fala ainda. Quando o app estiver no Cloudflare com a chave da IA, ela responde aqui com base no seu plano e no seu histórico.';
    local.gravar('coach', [...local.ler<MensagemCoach[]>('coach', []), { papel: 'eu', texto: mensagem }, { papel: 'coach', texto: resposta }]);
    return resposta;
  }
  try {
    return (await api<{ resposta: string }>('POST', 'coach', { mensagem })).resposta;
  } catch (e) {
    return (e as Error).message;
  }
}

// ---------------------------------------------------------------------------
// Personal

export interface Personal {
  id: string;
  nome: string;
  liberado: boolean;
}

/** Do lado da aluna: os personais do grupo e se ela liberou o treino. */
export async function listarPersonais(): Promise<Personal[]> {
  if (modoDemo) return [];
  return (await api<{ personais: Personal[] }>('GET', 'personal')).personais;
}

export async function liberarPersonal(personalId: string, liberar: boolean) {
  await api(liberar ? 'PUT' : 'DELETE', `personal/${encodeURIComponent(personalId)}`);
}

export async function removerPersonal(personalId: string) {
  await api('DELETE', `personais/${encodeURIComponent(personalId)}`);
}

export interface AlunaResumo {
  id: string;
  nome: string;
  ultimo_treino: string | null;
  treinos_7d: number;
}

export async function listarAlunas(): Promise<AlunaResumo[]> {
  return (await api<{ alunas: AlunaResumo[] }>('GET', 'alunas')).alunas;
}

export interface SobreAluna {
  objetivos: string[];
  nivel: string;
  locais: string[];
  dias: number;
  minutos: number;
  dores: string[];
  doresOutro: string;
  historico: string[];
  historicoOutro: string;
  mobilidade: string[];
}

export interface TreinoDaAluna {
  id: string;
  treino_codigo: string;
  treino_nome: string;
  local: string;
  status: string;
  iniciado_em: string;
  terminado_em: string | null;
  sensacao: 'leve' | 'no_ponto' | 'pesado' | null;
  dores: string | null;
  comentario: string | null;
}

export interface DadosAluna {
  aluna: { id: string; nome: string };
  sobre: SobreAluna | null;
  plano: Plano | null;
  treinos: TreinoDaAluna[];
  series: { treino_id: string; exercicio_id: string; serie: number; reps: number | null; segundos: number | null; carga_kg: number | null }[];
  feedbacks: { treino_id: string; exercicio_id: string; feedback: Feedback }[];
}

export async function dadosDaAluna(alunaId: string): Promise<DadosAluna> {
  return api('GET', `aluna/${encodeURIComponent(alunaId)}`);
}

export async function salvarPlanoDaAluna(alunaId: string, plano: Plano): Promise<Plano> {
  return (await api<{ plano: Plano }>('PUT', `aluna/${encodeURIComponent(alunaId)}`, { plano })).plano;
}
