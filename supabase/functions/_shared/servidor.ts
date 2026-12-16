// Utilidades só do servidor (Deno). Não importar no app.
import { createClient } from 'npm:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk';

export const MODELO = 'claude-opus-5-5';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

/** Cliente do Supabase agindo como a usuária que chamou (as regras de RLS valem). */
export async function usuaria(req: Request) {
  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data } = await sb.auth.getUser();
  return { sb, user: data.user };
}

export function claude() {
  // A chave fica só no servidor: `supabase secrets set ANTHROPIC_API_KEY=...`
  return new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
}

/** Texto da resposta, ou null se a IA recusou ou cortou. */
// deno-lint-ignore no-explicit-any
export function textoDa(resp: any): string | null {
  if (resp.stop_reason === 'refusal' || resp.stop_reason === 'max_tokens') return null;
  // deno-lint-ignore no-explicit-any
  const partes = (resp.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text);
  return partes.length ? partes.join('') : null;
}

export function inicioDoDia() {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}
