// Conexão com o Oura (API v2, OAuth). Usa só o escopo "daily" para ler a prontidão do dia.
// Precisa dos segredos OURA_CLIENT_ID e OURA_CLIENT_SECRET no Cloudflare.
import type { Env } from './api.ts';
import { aleatorio } from './seguranca.ts';

const AUTORIZAR = 'https://cloud.ouraring.com/oauth/authorize';
const TOKEN = 'https://api.ouraring.com/oauth/token';
const API = 'https://api.ouraring.com/v2/usercollection';
const AGENTE = { 'User-Agent': 'app-treino-amigas/1.0' };

export function ouraDisponivel(env: Env): boolean {
  return !!(env.OURA_CLIENT_ID && env.OURA_CLIENT_SECRET);
}

export function enderecoDeRetorno(req: Request): string {
  return new URL('/api/oura/retorno', req.url).toString();
}

/** Link para a pessoa autorizar no site do Oura. O "estado" amarra a volta à conta dela. */
export async function linkDeConexao(env: Env, userId: string, req: Request): Promise<string> {
  const estado = aleatorio(24);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM oura_estados WHERE criado_em < ?").bind(new Date(Date.now() - 15 * 60_000).toISOString()),
    env.DB.prepare('INSERT INTO oura_estados (estado, user_id) VALUES (?, ?)').bind(estado, userId),
  ]);
  const u = new URL(AUTORIZAR);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('client_id', env.OURA_CLIENT_ID!);
  u.searchParams.set('redirect_uri', enderecoDeRetorno(req));
  u.searchParams.set('scope', 'daily');
  u.searchParams.set('state', estado);
  return u.toString();
}

async function pedirToken(env: Env, corpo: Record<string, string>) {
  const r = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...AGENTE },
    body: new URLSearchParams({ ...corpo, client_id: env.OURA_CLIENT_ID!, client_secret: env.OURA_CLIENT_SECRET! }),
  });
  if (!r.ok) throw new Error(`Oura recusou o token (${r.status})`);
  return (await r.json()) as { access_token: string; refresh_token?: string; expires_in: number };
}

async function guardar(env: Env, userId: string, t: { access_token: string; refresh_token?: string; expires_in: number }) {
  await env.DB.prepare(
    `INSERT INTO oura_tokens (user_id, access_token, refresh_token, expira_em) VALUES (?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET access_token = excluded.access_token, refresh_token = excluded.refresh_token, expira_em = excluded.expira_em`,
  ).bind(userId, t.access_token, t.refresh_token ?? null, new Date(Date.now() + (t.expires_in - 60) * 1000).toISOString()).run();
}

/** Volta do site do Oura: troca o código pelo token e manda a pessoa de volta para o app. */
export async function retorno(env: Env, req: Request): Promise<Response> {
  const url = new URL(req.url);
  const volta = (resultado: string) => Response.redirect(new URL(`/#/plano?oura=${resultado}`, req.url).toString(), 302);
  const estado = url.searchParams.get('state') ?? '';
  const codigo = url.searchParams.get('code');
  const linha = await env.DB.prepare('DELETE FROM oura_estados WHERE estado = ? AND criado_em > ? RETURNING user_id')
    .bind(estado, new Date(Date.now() - 15 * 60_000).toISOString()).first<{ user_id: string }>();
  if (!linha || !codigo || !ouraDisponivel(env)) return volta('erro');
  try {
    await guardar(env, linha.user_id, await pedirToken(env, { grant_type: 'authorization_code', code: codigo, redirect_uri: enderecoDeRetorno(req) }));
    return volta('ok');
  } catch (e) {
    console.error('oura retorno', e);
    return volta('erro');
  }
}

async function tokenValido(env: Env, userId: string): Promise<string | null> {
  const t = await env.DB.prepare('SELECT access_token, refresh_token, expira_em FROM oura_tokens WHERE user_id = ?').bind(userId)
    .first<{ access_token: string; refresh_token: string | null; expira_em: string }>();
  if (!t) return null;
  if (Date.parse(t.expira_em) > Date.now()) return t.access_token;
  if (!t.refresh_token) return null;
  const novo = await pedirToken(env, { grant_type: 'refresh_token', refresh_token: t.refresh_token });
  await guardar(env, userId, novo);
  return novo.access_token;
}

export async function conectado(env: Env, userId: string): Promise<boolean> {
  return !!(await env.DB.prepare('SELECT 1 FROM oura_tokens WHERE user_id = ?').bind(userId).first());
}

/** Prontidão (0 a 100) mais recente, de hoje ou de ontem. */
export async function prontidao(env: Env, userId: string): Promise<{ score: number; dia: string } | null> {
  const token = await tokenValido(env, userId);
  if (!token) return null;
  const hoje = new Date();
  const ontem = new Date(hoje.getTime() - 864e5);
  const dia = (d: Date) => d.toISOString().slice(0, 10);
  const r = await fetch(`${API}/daily_readiness?start_date=${dia(ontem)}&end_date=${dia(new Date(hoje.getTime() + 864e5))}`, {
    headers: { Authorization: `Bearer ${token}`, ...AGENTE },
  });
  if (r.status === 401) {
    await env.DB.prepare('DELETE FROM oura_tokens WHERE user_id = ?').bind(userId).run();
    return null;
  }
  if (!r.ok) throw new Error(`Oura respondeu ${r.status}`);
  const { data } = (await r.json()) as { data: { day: string; score: number | null }[] };
  const ultimo = (data ?? []).filter((d) => typeof d.score === 'number').sort((a, b) => b.day.localeCompare(a.day))[0];
  return ultimo ? { score: ultimo.score!, dia: ultimo.day } : null;
}

export async function desconectar(env: Env, userId: string) {
  const t = await env.DB.prepare('SELECT access_token FROM oura_tokens WHERE user_id = ?').bind(userId).first<{ access_token: string }>();
  if (t) await fetch(`https://api.ouraring.com/oauth/revoke?access_token=${encodeURIComponent(t.access_token)}`, { headers: AGENTE }).catch(() => {});
  await env.DB.prepare('DELETE FROM oura_tokens WHERE user_id = ?').bind(userId).run();
}
