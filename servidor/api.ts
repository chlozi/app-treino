// API do app, rodando como Cloudflare Pages Function em /api/*.
// Toda consulta é filtrada pela usuária logada: dados de saúde só a dona lê;
// o grupo vê apenas treinos (quem está treinando), forças e feedback do app.
import type { Feedback, Plano, Respostas } from '../src/dominio/types.ts';
import { planoPorRegras } from '../src/dominio/planejador.ts';
import { POR_ID } from '../src/dominio/biblioteca.ts';
import { idDoYoutube } from '../src/dominio/video.ts';
import { planoComIA, respostaDaCoach } from './ia.ts';
import { aleatorio, codigoLegivel, hashSenha, iguais, sha256 } from './seguranca.ts';
import * as oura from './oura.ts';

export interface Env {
  DB: D1Database;
  /** IA do Cloudflare (Workers AI). */
  AI?: Ai;
  OURA_CLIENT_ID?: string;
  OURA_CLIENT_SECRET?: string;
  LIMITE_PLANOS_DIA?: string;
  LIMITE_PLANOS_MES?: string;
  LIMITE_COACH_DIA?: string;
  LIMITE_COACH_MES?: string;
}

interface Eu {
  id: string;
  nome: string;
  usuario: string;
  grupoId: string | null;
  grupoNome: string | null;
  souDona: boolean;
  /** Personal: vê e edita só o treino de quem liberou. Nunca vê ciclo nem Oura. */
  souPersonal: boolean;
}

class Erro extends Error {
  status: number;
  constructor(status: number, msg: string) {
    super(msg);
    this.status = status;
  }
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const agora = () => new Date().toISOString();
const id = () => crypto.randomUUID();

function limite(env: Env, nome: keyof Env, padrao: number): number {
  const v = Number(env[nome]);
  return env[nome] && Number.isFinite(v) && v >= 0 ? v : padrao;
}

function inicioDoDia() {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

function inicioDoMes() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

function texto(v: unknown, max: number, campo: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new Erro(400, `Preencha ${campo}.`);
  return v.trim().slice(0, max);
}

function normalizarUsuario(v: unknown): string {
  const u = texto(v, 40, 'o usuário').toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(u)) throw new Erro(400, 'O usuário precisa ter de 3 a 40 letras, números, ponto ou traço, sem espaço.');
  return u;
}

function validarSenha(v: unknown): string {
  if (typeof v !== 'string' || v.length < 8) throw new Erro(400, 'A senha precisa ter pelo menos 8 caracteres.');
  return v.slice(0, 200);
}

// ---------------------------------------------------------------------------
// Login

async function criarAcesso(env: Env, userId: string): Promise<string> {
  const token = aleatorio(32);
  await env.DB.prepare('INSERT INTO acessos (token_hash, user_id) VALUES (?, ?)').bind(await sha256(token), userId).run();
  return token;
}

async function quemSou(env: Env, req: Request): Promise<Eu | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  if (!token) return null;
  const linha = await env.DB.prepare(
    `SELECT u.id, u.nome, u.usuario, coalesce(m.grupo_id, p.grupo_id) AS grupo_id, g.nome AS grupo_nome, g.dona, p.user_id AS personal
     FROM acessos a JOIN usuarias u ON u.id = a.user_id
     LEFT JOIN membros m ON m.user_id = u.id LEFT JOIN personais p ON p.user_id = u.id
     LEFT JOIN grupos g ON g.id = coalesce(m.grupo_id, p.grupo_id)
     WHERE a.token_hash = ? LIMIT 1`,
  ).bind(await sha256(token)).first<{ id: string; nome: string; usuario: string; grupo_id: string | null; grupo_nome: string | null; dona: string | null; personal: string | null }>();
  if (!linha) return null;
  return {
    id: linha.id, nome: linha.nome, usuario: linha.usuario, grupoId: linha.grupo_id, grupoNome: linha.grupo_nome,
    souDona: linha.dona === linha.id, souPersonal: !!linha.personal,
  };
}

/** Barra quem erra a senha muitas vezes: 10 erros em 15 minutos bloqueiam aquele usuário. */
async function conferirTentativas(env: Env, chave: string) {
  const desde = new Date(Date.now() - 15 * 60_000).toISOString();
  const r = await env.DB.prepare('SELECT count(*) AS n FROM tentativas WHERE chave = ? AND em > ?').bind(chave, desde).first<{ n: number }>();
  if ((r?.n ?? 0) >= 10) throw new Erro(429, 'Muitas tentativas. Espera 15 minutos e tenta de novo.');
}

async function registrarErro(env: Env, chave: string) {
  await env.DB.prepare('INSERT INTO tentativas (chave) VALUES (?)').bind(chave).run();
}

/** Gasta um convite (uso único). Retorna o convite ou erro. */
async function gastarConvite(env: Env, codigo: string, tipo: 'entrar' | 'nova_senha', userId: string) {
  const c = await env.DB.prepare(
    `UPDATE convites SET usado_por = ?, usado_em = ?
     WHERE codigo = ? AND tipo = ? AND usado_em IS NULL AND expira_em > ?
     RETURNING codigo, grupo_id, para_user`,
  ).bind(userId, agora(), codigo.trim().toUpperCase(), tipo, agora()).first<{ codigo: string; grupo_id: string; para_user: string | null }>();
  if (!c) throw new Erro(400, 'Código inválido, vencido ou já usado. Peça um novo.');
  return c;
}

async function cadastro(env: Env, req: Request) {
  const b = (await req.json()) as Record<string, unknown>;
  const usuario = normalizarUsuario(b.usuario);
  const nome = texto(b.nome, 60, 'seu nome');
  const senha = validarSenha(b.senha);
  const convite = typeof b.convite === 'string' ? b.convite.trim() : '';
  const nomeGrupo = typeof b.nomeGrupo === 'string' ? b.nomeGrupo.trim().slice(0, 60) : '';

  const existe = await env.DB.prepare('SELECT 1 FROM usuarias WHERE usuario = ?').bind(usuario).first();
  if (existe) throw new Erro(400, 'Esse usuário já existe. Escolhe outro.');

  const temGrupo = await env.DB.prepare('SELECT 1 FROM grupos LIMIT 1').first();
  if (!convite && (temGrupo || !nomeGrupo)) throw new Erro(400, 'Para criar a conta, use o convite que você recebeu.');

  const chaveIp = 'convite:' + (req.headers.get('CF-Connecting-IP') ?? 'local');
  await conferirTentativas(env, chaveIp);
  const userId = id();
  const sal = aleatorio(16);
  await env.DB.prepare('INSERT INTO usuarias (id, usuario, nome, senha_hash, senha_sal) VALUES (?, ?, ?, ?, ?)')
    .bind(userId, usuario, nome, await hashSenha(senha, sal), sal).run();

  try {
    if (convite) {
      const c = await gastarConvite(env, convite, 'entrar', userId);
      const papel = await env.DB.prepare('SELECT papel FROM convite_papel WHERE codigo = ?').bind(c.codigo).first<{ papel: string }>();
      if (papel?.papel === 'personal') {
        await env.DB.prepare('INSERT INTO personais (grupo_id, user_id) VALUES (?, ?)').bind(c.grupo_id, userId).run();
      } else {
        await env.DB.prepare('INSERT INTO membros (grupo_id, user_id) VALUES (?, ?)').bind(c.grupo_id, userId).run();
      }
    } else {
      // Primeiro acesso de todos: quem cria o grupo vira a dona. Só funciona uma vez.
      const grupoId = id();
      const r = await env.DB.prepare('INSERT INTO grupos (id, nome, dona) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM grupos)')
        .bind(grupoId, nomeGrupo, userId).run();
      if (!r.meta.changes) throw new Erro(400, 'O grupo já existe. Peça um convite para a dona do grupo.');
      await env.DB.prepare('INSERT INTO membros (grupo_id, user_id) VALUES (?, ?)').bind(grupoId, userId).run();
    }
  } catch (e) {
    await env.DB.prepare('DELETE FROM usuarias WHERE id = ?').bind(userId).run();
    await registrarErro(env, chaveIp);
    throw e;
  }
  return json({ token: await criarAcesso(env, userId) });
}

async function entrar(env: Env, req: Request) {
  const b = (await req.json()) as Record<string, unknown>;
  const usuario = normalizarUsuario(b.usuario);
  const senha = typeof b.senha === 'string' ? b.senha : '';
  await conferirTentativas(env, 'login:' + usuario);
  const u = await env.DB.prepare('SELECT id, senha_hash, senha_sal FROM usuarias WHERE usuario = ?').bind(usuario)
    .first<{ id: string; senha_hash: string; senha_sal: string }>();
  const ok = u ? iguais(await hashSenha(senha, u.senha_sal), u.senha_hash) : false;
  if (!u || !ok) {
    await registrarErro(env, 'login:' + usuario);
    throw new Erro(401, 'Usuário ou senha errados.');
  }
  return json({ token: await criarAcesso(env, u.id) });
}

/** Esqueceu a senha: a dona gera um código de uso único para ela. */
async function novaSenha(env: Env, req: Request) {
  const b = (await req.json()) as Record<string, unknown>;
  const usuario = normalizarUsuario(b.usuario);
  const senha = validarSenha(b.senha);
  const codigo = texto(b.codigo, 20, 'o código');
  await conferirTentativas(env, 'senha:' + usuario);
  const u = await env.DB.prepare('SELECT id FROM usuarias WHERE usuario = ?').bind(usuario).first<{ id: string }>();
  if (!u) {
    await registrarErro(env, 'senha:' + usuario);
    throw new Erro(400, 'Código inválido, vencido ou já usado. Peça um novo.');
  }
  const c = await env.DB.prepare(
    `SELECT codigo FROM convites WHERE codigo = ? AND tipo = 'nova_senha' AND para_user = ? AND usado_em IS NULL AND expira_em > ?`,
  ).bind(codigo.toUpperCase(), u.id, agora()).first();
  if (!c) {
    await registrarErro(env, 'senha:' + usuario);
    throw new Erro(400, 'Código inválido, vencido ou já usado. Peça um novo.');
  }
  await gastarConvite(env, codigo, 'nova_senha', u.id);
  const sal = aleatorio(16);
  await env.DB.batch([
    env.DB.prepare('UPDATE usuarias SET senha_hash = ?, senha_sal = ? WHERE id = ?').bind(await hashSenha(senha, sal), sal, u.id),
    env.DB.prepare('DELETE FROM acessos WHERE user_id = ?').bind(u.id),
  ]);
  return json({ token: await criarAcesso(env, u.id) });
}

// ---------------------------------------------------------------------------
// Dados da própria usuária

async function respostasDe(env: Env, eu: Eu): Promise<Respostas | null> {
  const r = await env.DB.prepare('SELECT dados FROM respostas WHERE user_id = ?').bind(eu.id).first<{ dados: string }>();
  return r ? (JSON.parse(r.dados) as Respostas) : null;
}

async function planoDe(env: Env, eu: Eu): Promise<Plano | null> {
  const r = await env.DB.prepare('SELECT plano FROM planos WHERE user_id = ? AND ativo = 1 ORDER BY criado_em DESC LIMIT 1').bind(eu.id).first<{ plano: string }>();
  return r ? (JSON.parse(r.plano) as Plano) : null;
}

async function ultimaMenstruacao(env: Env, eu: Eu): Promise<string | null> {
  const r = await env.DB.prepare('SELECT inicio FROM ciclo WHERE user_id = ? ORDER BY inicio DESC LIMIT 1').bind(eu.id).first<{ inicio: string }>();
  return r?.inicio ?? null;
}

async function gerarPlano(env: Env, eu: Eu, req: Request) {
  const { respostas } = (await req.json()) as { respostas: Respostas };
  if (!respostas?.locais?.length) throw new Erro(400, 'Respostas incompletas.');

  const conta = (desde: string) =>
    env.DB.prepare("SELECT count(*) AS n FROM planos WHERE user_id = ? AND gerado_por = 'ia' AND criado_em >= ?").bind(eu.id, desde).first<{ n: number }>();
  const [hoje, mes] = await Promise.all([conta(inicioDoDia()), conta(inicioDoMes())]);
  const dentroDoLimite = (hoje?.n ?? 0) < limite(env, 'LIMITE_PLANOS_DIA', 3) && (mes?.n ?? 0) < limite(env, 'LIMITE_PLANOS_MES', 10);

  let plano: Plano;
  let correcoes: string[] = [];
  let aviso: string | null = null;
  if (!eu.grupoId) {
    plano = planoPorRegras(respostas);
    aviso = 'Você ainda não está no grupo, então o plano foi montado pelas regras do app.';
  } else if (!env.AI) {
    plano = planoPorRegras(respostas);
    aviso = 'A IA ainda não foi ligada, então o plano foi montado pelas regras do app.';
  } else if (!dentroDoLimite) {
    plano = planoPorRegras(respostas);
    aviso = 'Você chegou no limite de planos com IA por agora, então este foi montado pelas regras do app.';
  } else {
    ({ plano, correcoes } = await planoComIA(env.AI, respostas));
    if (plano.geradoPor === 'regras') aviso = 'A IA não conseguiu montar agora, então o plano saiu pelas regras do app. Dá pra tentar de novo em Meu plano.';
  }

  // Sem IA agora e nada mudou nas respostas: mantém o plano que ela já tem em vez de trocar por um das regras.
  const anterior = await planoDe(env, eu);
  if (anterior && plano.geradoPor === 'regras' && anterior.geradoPor === 'ia') {
    const atuais = await respostasDe(env, eu);
    if (atuais && JSON.stringify(atuais) === JSON.stringify(respostas)) {
      return json({ plano: anterior, correcoes: [], aviso: (aviso ?? '').replace(/,? ?então (este|o plano) .*$/, '') + '. Seu plano atual continua igual.' });
    }
  }

  // Atualizar o plano não pode zerar o progresso: exercícios que continuam mantêm a carga que ela já usa.
  if (anterior) {
    const cargas = new Map<string, number>();
    for (const t of anterior.treinos) for (const i of t.itens) if (i.cargaKg > 0) cargas.set(i.exercicioId, Math.max(cargas.get(i.exercicioId) ?? 0, i.cargaKg));
    for (const t of plano.treinos) for (const i of t.itens) if (cargas.has(i.exercicioId)) i.cargaKg = cargas.get(i.exercicioId)!;
  }

  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO respostas (user_id, dados, atualizado_em) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em',
    ).bind(eu.id, JSON.stringify(respostas), agora()),
    env.DB.prepare('UPDATE planos SET ativo = 0 WHERE user_id = ?').bind(eu.id),
    env.DB.prepare('INSERT INTO planos (id, user_id, plano, gerado_por) VALUES (?, ?, ?, ?)').bind(id(), eu.id, JSON.stringify(plano), plano.geradoPor),
  ]);
  return json({ plano, correcoes, aviso });
}

// ---------------------------------------------------------------------------
// Roteador

type Rota = (env: Env, eu: Eu, req: Request, p: string[]) => Promise<Response>;

async function alunaLiberada(env: Env, eu: Eu, alunaId: string) {
  if (!eu.souPersonal) throw new Erro(403, 'Só para o personal.');
  const a = await env.DB.prepare(
    'SELECT u.id, u.nome FROM acesso_personal a JOIN usuarias u ON u.id = a.aluna_id WHERE a.personal_id = ? AND a.aluna_id = ?',
  ).bind(eu.id, alunaId ?? '').first<{ id: string; nome: string }>();
  if (!a) throw new Erro(403, 'Ela não liberou o treino para você.');
  return a;
}

/** Plano sem os textos da IA, que partem do questionário inteiro e podem citar ciclo ou a história dela. */
function paraPersonal(plano: Plano): Plano {
  return {
    ...plano, entendimento: [], comoMontei: [],
    treinos: plano.treinos.map((t) => ({ ...t, itens: t.itens.map((i) => ({ ...i, porQue: '' })) })),
  };
}

const entre = (v: unknown, min: number, max: number, padrao: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};

/** Confere o plano que o personal mandou: só exercícios da biblioteca e números possíveis. */
function conferirEdicao(plano: Plano): Plano {
  if (!plano?.treinos?.length || plano.treinos.length > 7) throw new Erro(400, 'O plano precisa ter de 1 a 7 treinos.');
  return {
    entendimento: (plano.entendimento ?? []).map(String).slice(0, 10),
    comoMontei: (plano.comoMontei ?? []).map(String).slice(0, 10),
    geradoPor: plano.geradoPor === 'ia' ? 'ia' : 'regras',
    treinos: plano.treinos.map((t) => {
      const itens = (t.itens ?? []).filter((i) => POR_ID[i.exercicioId]).slice(0, 20).map((i) => ({
        exercicioId: i.exercicioId,
        series: Math.round(entre(i.series, 1, 10, 3)),
        alvo: Math.round(entre(i.alvo, 1, 600, 10)),
        descansoSeg: Math.round(entre(i.descansoSeg, 0, 600, 60)),
        cargaKg: Math.round(entre(i.cargaKg, 0, 500, 0) * 2) / 2,
        porQue: String(i.porQue ?? '').slice(0, 400),
      }));
      if (!itens.length) throw new Erro(400, `O treino ${t.codigo} ficou sem exercícios.`);
      return { codigo: String(t.codigo).slice(0, 4), nome: String(t.nome).slice(0, 60), itens };
    }),
  };
}

const rotas: Record<string, Rota> = {
  'GET eu': async (env, eu) => json({ perfil: eu, respostas: await respostasDe(env, eu), plano: await planoDe(env, eu) }),

  'POST plano': (env, eu, req) => gerarPlano(env, eu, req),

  'PUT plano': async (env, eu, req) => {
    const { plano } = (await req.json()) as { plano: Plano };
    if (!plano?.treinos?.length) throw new Erro(400, 'Plano vazio.');
    await env.DB.prepare('UPDATE planos SET plano = ? WHERE user_id = ? AND ativo = 1').bind(JSON.stringify(plano), eu.id).run();
    return json({ ok: true });
  },

  'GET ciclo': async (env, eu) => json({ ultima: await ultimaMenstruacao(env, eu) }),

  'POST ciclo': async (env, eu, req) => {
    const { inicio } = (await req.json()) as { inicio: string };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio ?? '')) throw new Erro(400, 'Data inválida.');
    await env.DB.prepare('INSERT OR IGNORE INTO ciclo (user_id, inicio) VALUES (?, ?)').bind(eu.id, inicio).run();
    return json({ ok: true });
  },

  'POST treinos': async (env, eu, req) => {
    const b = (await req.json()) as { id: string; codigo: string; nome: string; local: string; total: number };
    await env.DB.prepare(
      'INSERT INTO treinos (id, user_id, grupo_id, treino_codigo, treino_nome, local, total_exercicios) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(b.id, eu.id, eu.grupoId, String(b.codigo).slice(0, 4), String(b.nome).slice(0, 60), String(b.local).slice(0, 30), Number(b.total) || 1).run();
    return json({ ok: true });
  },

  'PATCH treinos': async (env, eu, req, [treinoId]) => {
    const b = (await req.json()) as { exercicio_atual?: number; status?: string };
    if (b.status && !['treinando', 'concluido', 'abandonado'].includes(b.status)) throw new Erro(400, 'Status inválido.');
    await env.DB.prepare(
      `UPDATE treinos SET exercicio_atual = coalesce(?, exercicio_atual), status = coalesce(?, status),
       terminado_em = CASE WHEN ? IN ('concluido', 'abandonado') THEN ? ELSE terminado_em END
       WHERE id = ? AND user_id = ?`,
    ).bind(b.exercicio_atual ?? null, b.status ?? null, b.status ?? null, agora(), treinoId, eu.id).run();
    return json({ ok: true });
  },

  'POST series': async (env, eu, req) => {
    const b = (await req.json()) as { treinoId: string; exercicioId: string; serie: number; reps?: number; segundos?: number; cargaKg?: number };
    await env.DB.prepare(
      'INSERT INTO series_feitas (treino_id, user_id, exercicio_id, serie, reps, segundos, carga_kg) SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM treinos WHERE id = ? AND user_id = ?)',
    ).bind(b.treinoId, eu.id, String(b.exercicioId).slice(0, 60), b.serie, b.reps ?? null, b.segundos ?? null, b.cargaKg ?? null, b.treinoId, eu.id).run();
    return json({ ok: true });
  },

  'POST feedback-exercicio': async (env, eu, req) => {
    const b = (await req.json()) as { treinoId: string; exercicioId: string; feedback: Feedback };
    await env.DB.prepare(
      'INSERT INTO feedback_exercicio (treino_id, user_id, exercicio_id, feedback) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM treinos WHERE id = ? AND user_id = ?)',
    ).bind(b.treinoId, eu.id, String(b.exercicioId).slice(0, 60), b.feedback, b.treinoId, eu.id).run();
    return json({ ok: true });
  },

  // Fechamento do treino: guarda a sensação, as dores e o comentário. Dor nova entra no histórico.
  'POST fim-treino': async (env, eu, req) => {
    const b = (await req.json()) as { treinoId: string; sensacao: string; dores?: unknown; comentario?: string };
    if (!['leve', 'no_ponto', 'pesado'].includes(b.sensacao)) throw new Erro(400, 'Conta como foi o treino.');
    const dores = (Array.isArray(b.dores) ? b.dores : []).map((d) => String(d).slice(0, 30)).slice(0, 10);
    const comentario = String(b.comentario ?? '').trim().slice(0, 1000);
    await env.DB.prepare(
      `INSERT INTO feedback_treino (treino_id, user_id, sensacao, dores, comentario)
       SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM treinos WHERE id = ? AND user_id = ?)
       ON CONFLICT (treino_id) DO UPDATE SET sensacao = excluded.sensacao, dores = excluded.dores, comentario = excluded.comentario`,
    ).bind(b.treinoId, eu.id, b.sensacao, JSON.stringify(dores), comentario, b.treinoId, eu.id).run();
    const r = await respostasDe(env, eu);
    const novas = dores.filter((d) => r && !r.dores.includes(d));
    if (r && novas.length) {
      const atualizadas = { ...r, dores: [...r.dores.filter((d) => d !== 'Nenhum lugar'), ...novas] };
      await env.DB.prepare('UPDATE respostas SET dados = ?, atualizado_em = ? WHERE user_id = ?').bind(JSON.stringify(atualizadas), agora(), eu.id).run();
    }
    return json({ ok: true });
  },

  // Vídeos dos exercícios: qualquer uma do grupo escolhe, todas veem.
  'GET videos': async (env, eu) => {
    if (!eu.grupoId) return json({ videos: {} });
    const { results } = await env.DB.prepare('SELECT exercicio_id, youtube_id FROM videos WHERE grupo_id = ?').bind(eu.grupoId).all<{ exercicio_id: string; youtube_id: string }>();
    return json({ videos: Object.fromEntries(results.map((v) => [v.exercicio_id, v.youtube_id])) });
  },

  'PUT videos': async (env, eu, req, [exercicioId]) => {
    if (!eu.grupoId) throw new Erro(400, 'Entre no grupo primeiro.');
    if (!POR_ID[exercicioId]) throw new Erro(400, 'Exercício não encontrado.');
    const { link } = (await req.json()) as { link: string };
    const youtubeId = idDoYoutube(String(link ?? ''));
    if (!youtubeId) throw new Erro(400, 'Cole um link do YouTube (ex.: youtube.com/watch?v=... ou youtu.be/...).');
    await env.DB.prepare(
      'INSERT INTO videos (grupo_id, exercicio_id, youtube_id, user_id) VALUES (?, ?, ?, ?) ON CONFLICT (grupo_id, exercicio_id) DO UPDATE SET youtube_id = excluded.youtube_id, user_id = excluded.user_id, criado_em = excluded.criado_em',
    ).bind(eu.grupoId, exercicioId, youtubeId, eu.id).run();
    return json({ youtubeId });
  },

  'DELETE videos': async (env, eu, _req, [exercicioId]) => {
    await env.DB.prepare('DELETE FROM videos WHERE grupo_id = ? AND exercicio_id = ?').bind(eu.grupoId, exercicioId).run();
    return json({ ok: true });
  },

  // Oura: estado da conexão, link para conectar, prontidão do dia e desconectar.
  'GET oura': async (env, eu, _req, [acao]) => {
    if (acao === 'prontidao') {
      try {
        return json({ prontidao: await oura.prontidao(env, eu.id) });
      } catch (e) {
        console.error('oura prontidao', e);
        return json({ prontidao: null });
      }
    }
    return json({ disponivel: oura.ouraDisponivel(env), conectado: await oura.conectado(env, eu.id) });
  },

  'POST oura': async (env, eu, req) => {
    if (!oura.ouraDisponivel(env)) throw new Erro(400, 'A conexão com o Oura ainda não foi configurada no app.');
    return json({ link: await oura.linkDeConexao(env, eu.id, req) });
  },

  'DELETE oura': async (env, eu) => {
    await oura.desconectar(env, eu.id);
    return json({ ok: true });
  },

  'GET ultimo-treino': async (env, eu) => {
    const r = await env.DB.prepare("SELECT treino_codigo FROM treinos WHERE user_id = ? AND status = 'concluido' ORDER BY iniciado_em DESC LIMIT 1")
      .bind(eu.id).first<{ treino_codigo: string }>();
    return json({ codigo: r?.treino_codigo ?? null });
  },

  // Painel do grupo: o que as amigas veem (sem nenhum dado de saúde).
  'GET painel': async (env, eu) => {
    const desde = new Date(Date.now() - 7 * 864e5).toISOString();
    const { results } = await env.DB.prepare(
      `SELECT t.id, t.user_id, u.nome, t.treino_codigo, t.treino_nome, t.local, t.status, t.exercicio_atual, t.total_exercicios,
              t.iniciado_em, t.terminado_em,
              (SELECT count(*) FROM forcas f WHERE f.treino_id = t.id) AS forcas,
              EXISTS (SELECT 1 FROM forcas f WHERE f.treino_id = t.id AND f.de_user = ?) AS mandei
       FROM treinos t JOIN usuarias u ON u.id = t.user_id
       WHERE t.iniciado_em > ? AND t.status <> 'abandonado' AND (t.user_id = ? OR (t.grupo_id IS NOT NULL AND t.grupo_id = ?))
         AND (? = 0 OR t.user_id IN (SELECT aluna_id FROM acesso_personal WHERE personal_id = ?))
       ORDER BY t.iniciado_em DESC LIMIT 60`,
    ).bind(eu.id, desde, eu.id, eu.grupoId, eu.souPersonal ? 1 : 0, eu.id).all();
    return json({ treinos: results });
  },

  'POST forcas': async (env, eu, req) => {
    const { treinoId } = (await req.json()) as { treinoId: string };
    await env.DB.prepare(
      'INSERT OR IGNORE INTO forcas (treino_id, de_user) SELECT id, ? FROM treinos WHERE id = ? AND grupo_id = ? AND user_id <> ?',
    ).bind(eu.id, treinoId, eu.grupoId, eu.id).run();
    return json({ ok: true });
  },

  'GET feedback-app': async (env, eu) => {
    const { results } = await env.DB.prepare(
      `SELECT f.id, f.user_id, u.nome, f.tipo, f.area, f.texto, f.status, f.criado_em
       FROM feedback_app f JOIN usuarias u ON u.id = f.user_id WHERE f.grupo_id = ? ORDER BY f.criado_em DESC LIMIT 200`,
    ).bind(eu.grupoId).all();
    return json({ feedback: results });
  },

  'POST feedback-app': async (env, eu, req) => {
    const b = (await req.json()) as { tipo: string; area: string; texto: string };
    if (!eu.grupoId) throw new Erro(400, 'Entre no grupo primeiro.');
    if (!['Ideia', 'Deu errado', 'Gostei'].includes(b.tipo)) throw new Erro(400, 'Tipo inválido.');
    await env.DB.prepare('INSERT INTO feedback_app (id, grupo_id, user_id, tipo, area, texto) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id(), eu.grupoId, eu.id, b.tipo, texto(b.area, 30, 'a área'), texto(b.texto, 2000, 'o texto')).run();
    return json({ ok: true });
  },

  'PATCH feedback-app': async (env, eu, req, [feedbackId]) => {
    const { status } = (await req.json()) as { status: string };
    if (!['Novo', 'Anotado', 'Em andamento', 'Resolvido'].includes(status)) throw new Erro(400, 'Status inválido.');
    await env.DB.prepare('UPDATE feedback_app SET status = ? WHERE id = ? AND grupo_id = ?').bind(status, feedbackId, eu.grupoId).run();
    return json({ ok: true });
  },

  'GET coach': async (env, eu) => {
    const { results } = await env.DB.prepare('SELECT papel, texto FROM coach_mensagens WHERE user_id = ? ORDER BY id DESC LIMIT 60').bind(eu.id).all();
    return json({ mensagens: results.reverse() });
  },

  'POST coach': async (env, eu, req) => {
    const { mensagem } = (await req.json()) as { mensagem: string };
    const pergunta = texto(mensagem, 2000, 'a mensagem');
    let resposta: string;
    const conta = (desde: string) =>
      env.DB.prepare("SELECT count(*) AS n FROM coach_mensagens WHERE user_id = ? AND papel = 'eu' AND criado_em >= ?").bind(eu.id, desde).first<{ n: number }>();
    const [hoje, mes] = await Promise.all([conta(inicioDoDia()), conta(inicioDoMes())]);

    if (eu.souPersonal) throw new Erro(403, 'A coach é só para as alunas.');
    if (!eu.grupoId) resposta = 'A coach só conversa com quem já entrou no grupo pelo convite.';
    else if (!env.AI) resposta = 'A IA ainda não foi ligada. Assim que estiver, eu respondo aqui.';
    else if ((hoje?.n ?? 0) >= limite(env, 'LIMITE_COACH_DIA', 20)) resposta = 'Por hoje chega de conversa. Amanhã eu volto, combinado?';
    else if ((mes?.n ?? 0) >= limite(env, 'LIMITE_COACH_MES', 100)) resposta = 'Você usou todas as conversas deste mês. No mês que vem eu volto!';
    else {
      const { results } = await env.DB.prepare('SELECT papel, texto FROM coach_mensagens WHERE user_id = ? ORDER BY id DESC LIMIT 12').bind(eu.id).all<{ papel: 'eu' | 'coach'; texto: string }>();
      resposta = await respostaDaCoach(
        env.AI,
        {
          respostas: await respostasDe(env, eu), plano: await planoDe(env, eu), ultimaMenstruacao: await ultimaMenstruacao(env, eu),
          ultimosTreinos: (await env.DB.prepare(
            `SELECT t.treino_codigo AS codigo, f.sensacao, f.dores, f.comentario, f.criado_em
             FROM feedback_treino f JOIN treinos t ON t.id = f.treino_id WHERE f.user_id = ? ORDER BY f.criado_em DESC LIMIT 3`,
          ).bind(eu.id).all()).results,
        },
        results.reverse(),
        pergunta,
      );
    }
    await env.DB.batch([
      env.DB.prepare("INSERT INTO coach_mensagens (user_id, papel, texto) VALUES (?, 'eu', ?)").bind(eu.id, pergunta),
      env.DB.prepare("INSERT INTO coach_mensagens (user_id, papel, texto) VALUES (?, 'coach', ?)").bind(eu.id, resposta),
    ]);
    return json({ resposta });
  },

  // Personal, do lado da aluna: quem existe no grupo e se ela liberou o treino para ele.
  'GET personal': async (env, eu) => {
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.nome, EXISTS (SELECT 1 FROM acesso_personal a WHERE a.aluna_id = ? AND a.personal_id = u.id) AS liberado
       FROM personais p JOIN usuarias u ON u.id = p.user_id WHERE p.grupo_id = ? ORDER BY u.nome`,
    ).bind(eu.id, eu.grupoId).all<{ id: string; nome: string; liberado: number }>();
    return json({ personais: results.map((p) => ({ id: p.id, nome: p.nome, liberado: !!p.liberado })) });
  },

  'PUT personal': async (env, eu, _req, [personalId]) => {
    if (eu.souPersonal) throw new Erro(403, 'Só as alunas liberam o treino.');
    await env.DB.prepare(
      'INSERT OR IGNORE INTO acesso_personal (aluna_id, personal_id) SELECT ?, user_id FROM personais WHERE user_id = ? AND grupo_id = ?',
    ).bind(eu.id, personalId, eu.grupoId).run();
    return json({ ok: true });
  },

  'DELETE personal': async (env, eu, _req, [personalId]) => {
    await env.DB.prepare('DELETE FROM acesso_personal WHERE aluna_id = ? AND personal_id = ?').bind(eu.id, personalId).run();
    return json({ ok: true });
  },

  // Personal: as alunas que liberaram, o treino e o histórico delas (sem ciclo e sem Oura).
  'GET alunas': async (env, eu) => {
    if (!eu.souPersonal) throw new Erro(403, 'Só para o personal.');
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.nome,
              (SELECT max(t.iniciado_em) FROM treinos t WHERE t.user_id = u.id AND t.status = 'concluido') AS ultimo_treino,
              (SELECT count(*) FROM treinos t WHERE t.user_id = u.id AND t.status = 'concluido' AND t.iniciado_em > ?) AS treinos_7d
       FROM acesso_personal a JOIN usuarias u ON u.id = a.aluna_id WHERE a.personal_id = ? ORDER BY u.nome`,
    ).bind(new Date(Date.now() - 7 * 864e5).toISOString(), eu.id).all();
    return json({ alunas: results });
  },

  'GET aluna': async (env, eu, _req, [alunaId]) => {
    const aluna = await alunaLiberada(env, eu, alunaId);
    const r = await respostasDe(env, { ...eu, id: alunaId });
    const sobre = r ? {
      objetivos: r.objetivos, nivel: r.nivel, locais: r.locais, dias: r.dias, minutos: r.minutos,
      dores: r.dores, doresOutro: r.doresOutro, historico: r.historico, historicoOutro: r.historicoOutro, mobilidade: r.mobilidade,
    } : null;
    const { results: treinos } = await env.DB.prepare(
      `SELECT t.id, t.treino_codigo, t.treino_nome, t.local, t.status, t.iniciado_em, t.terminado_em,
              f.sensacao, f.dores, f.comentario
       FROM treinos t LEFT JOIN feedback_treino f ON f.treino_id = t.id
       WHERE t.user_id = ? AND t.status <> 'abandonado' ORDER BY t.iniciado_em DESC LIMIT 20`,
    ).bind(alunaId).all<Record<string, string | null>>();
    const ids = treinos.map((t) => t.id as string);
    const marcas = ids.map(() => '?').join(',') || "''";
    const [{ results: series }, { results: feedbacks }] = await Promise.all([
      env.DB.prepare(`SELECT treino_id, exercicio_id, serie, reps, segundos, carga_kg FROM series_feitas WHERE treino_id IN (${marcas}) ORDER BY id`).bind(...ids).all(),
      env.DB.prepare(`SELECT treino_id, exercicio_id, feedback FROM feedback_exercicio WHERE treino_id IN (${marcas}) ORDER BY id`).bind(...ids).all(),
    ]);
    // Os textos que a IA escreveu (entendimento, comoMontei, porQue) partem do questionário inteiro e podem citar ciclo ou a história dela: não vão pro personal.
    const plano = await planoDe(env, { ...eu, id: alunaId });
    return json({ aluna, sobre, plano: plano && paraPersonal(plano), treinos, series, feedbacks });
  },

  'PUT aluna': async (env, eu, req, [alunaId]) => {
    await alunaLiberada(env, eu, alunaId);
    const { plano } = (await req.json()) as { plano: Plano };
    const limpo = conferirEdicao(plano);
    limpo.ajustadoPor = eu.nome;
    // Mantém no servidor os textos da IA que o personal não recebe.
    const atual = await planoDe(env, { ...eu, id: alunaId });
    if (atual) {
      limpo.entendimento = atual.entendimento;
      limpo.comoMontei = atual.comoMontei;
      limpo.geradoPor = atual.geradoPor;
      const porQue = new Map(atual.treinos.flatMap((t) => t.itens.map((i) => [i.exercicioId, i.porQue] as const)));
      for (const t of limpo.treinos) for (const i of t.itens) i.porQue = porQue.get(i.exercicioId) ?? '';
    }
    const r = await env.DB.prepare('UPDATE planos SET plano = ? WHERE user_id = ? AND ativo = 1').bind(JSON.stringify(limpo), alunaId).run();
    if (!r.meta.changes) throw new Erro(400, 'Ela ainda não tem plano. Peça pra ela responder o questionário primeiro.');
    return json({ plano: paraPersonal(limpo) });
  },

  'DELETE personais': async (env, eu, _req, [personalId]) => {
    if (!eu.souDona) throw new Erro(403, 'Só a dona do grupo remove o personal.');
    // A conta do personal só existe para este grupo: removendo, ela é apagada (acessos e liberações vão junto).
    await env.DB.prepare('DELETE FROM usuarias WHERE id = ? AND id IN (SELECT user_id FROM personais WHERE grupo_id = ?)').bind(personalId, eu.grupoId).run();
    return json({ ok: true });
  },

  // Convites: só a dona do grupo vê, cria e apaga.
  'GET convites': async (env, eu) => {
    if (!eu.souDona) throw new Erro(403, 'Só a dona do grupo vê os convites.');
    const [{ results: convites }, { results: membros }] = await Promise.all([
      env.DB.prepare(
        `SELECT c.codigo, CASE WHEN cp.papel = 'personal' THEN 'personal' ELSE c.tipo END AS tipo, c.para, c.expira_em, c.usado_em, u.nome AS usado_por_nome
         FROM convites c LEFT JOIN usuarias u ON u.id = c.usado_por LEFT JOIN convite_papel cp ON cp.codigo = c.codigo
         WHERE c.grupo_id = ? ORDER BY c.criado_em DESC LIMIT 50`,
      ).bind(eu.grupoId).all(),
      env.DB.prepare(
        `SELECT u.id, u.nome, u.usuario, 'amiga' AS papel FROM membros m JOIN usuarias u ON u.id = m.user_id WHERE m.grupo_id = ?
         UNION ALL SELECT u.id, u.nome, u.usuario, 'personal' FROM personais p JOIN usuarias u ON u.id = p.user_id WHERE p.grupo_id = ?
         ORDER BY 2`,
      ).bind(eu.grupoId, eu.grupoId).all(),
    ]);
    return json({ convites, membros });
  },

  'POST convites': async (env, eu, req) => {
    if (!eu.souDona) throw new Erro(403, 'Só a dona do grupo cria convites.');
    const b = (await req.json()) as { para?: string; tipo?: string; paraUser?: string };
    const tipo = b.tipo === 'nova_senha' ? 'nova_senha' : 'entrar';
    const personal = b.tipo === 'personal';
    const pendentes = await env.DB.prepare('SELECT count(*) AS n FROM convites WHERE grupo_id = ? AND usado_em IS NULL AND expira_em > ?')
      .bind(eu.grupoId, agora()).first<{ n: number }>();
    if ((pendentes?.n ?? 0) >= 20) throw new Erro(400, 'Já tem 20 convites esperando. Apague algum antes de criar outro.');
    let para = (b.para ?? '').trim().slice(0, 60);
    if (tipo === 'nova_senha') {
      const m = await env.DB.prepare(
        `SELECT u.nome FROM usuarias u WHERE u.id = ? AND (
           EXISTS (SELECT 1 FROM membros m WHERE m.user_id = u.id AND m.grupo_id = ?) OR
           EXISTS (SELECT 1 FROM personais p WHERE p.user_id = u.id AND p.grupo_id = ?))`,
      ).bind(b.paraUser ?? '', eu.grupoId, eu.grupoId).first<{ nome: string }>();
      if (!m) throw new Erro(400, 'Escolha alguém do grupo.');
      para = m.nome;
    }
    const codigo = codigoLegivel(8);
    const validade = tipo === 'nova_senha' ? 864e5 : 7 * 864e5;
    await env.DB.batch([
      env.DB.prepare('INSERT INTO convites (codigo, grupo_id, tipo, para, para_user, expira_em) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(codigo, eu.grupoId, tipo, para, tipo === 'nova_senha' ? b.paraUser : null, new Date(Date.now() + validade).toISOString()),
      ...(personal ? [env.DB.prepare("INSERT INTO convite_papel (codigo, papel) VALUES (?, 'personal')").bind(codigo)] : []),
    ]);
    return json({ codigo });
  },

  'DELETE convites': async (env, eu, _req, [codigo]) => {
    if (!eu.souDona) throw new Erro(403, 'Só a dona do grupo apaga convites.');
    await env.DB.prepare('DELETE FROM convites WHERE codigo = ? AND grupo_id = ? AND usado_em IS NULL').bind(codigo, eu.grupoId).run();
    return json({ ok: true });
  },

  'POST sair': async (env, _eu, req) => {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    await env.DB.prepare('DELETE FROM acessos WHERE token_hash = ?').bind(await sha256(token)).run();
    return json({ ok: true });
  },

  // Apaga a conta e todos os dados dela (as tabelas apagam em cascata).
  'DELETE conta': async (env, eu) => {
    if (eu.souDona) {
      const outras = await env.DB.prepare('SELECT count(*) AS n FROM membros WHERE grupo_id = ? AND user_id <> ?').bind(eu.grupoId, eu.id).first<{ n: number }>();
      if ((outras?.n ?? 0) > 0) throw new Erro(400, 'Você é a dona do grupo. Enquanto houver amigas nele, a conta não pode ser apagada.');
    }
    await env.DB.prepare('DELETE FROM usuarias WHERE id = ?').bind(eu.id).run();
    return json({ ok: true });
  },
};

export async function atender(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const partes = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [recurso, ...params] = partes;
  try {
    if (!env.DB) throw new Erro(500, 'Banco de dados não ligado (falta o binding DB).');
    if (req.method === 'GET' && recurso === 'saude') return json({ ok: true });
    if (req.method === 'GET' && recurso === 'estado') {
      const g = await env.DB.prepare('SELECT 1 FROM grupos LIMIT 1').first();
      return json({ temGrupo: !!g });
    }
    if (req.method === 'GET' && recurso === 'oura' && params[0] === 'retorno') return await oura.retorno(env, req);
    if (req.method === 'POST' && recurso === 'cadastro') return await cadastro(env, req);
    if (req.method === 'POST' && recurso === 'entrar') return await entrar(env, req);
    if (req.method === 'POST' && recurso === 'nova-senha') return await novaSenha(env, req);

    const rota = rotas[`${req.method} ${recurso}`];
    if (!rota) throw new Erro(404, 'Rota não encontrada.');
    const eu = await quemSou(env, req);
    if (!eu) throw new Erro(401, 'Precisa entrar de novo.');
    return await rota(env, eu, req, params);
  } catch (e) {
    if (e instanceof Erro) return json({ erro: e.message }, e.status);
    console.error(e);
    return json({ erro: 'Algo deu errado no servidor.' }, 500);
  }
}
