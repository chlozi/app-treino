/** Extrai o ID de um link do YouTube (watch, youtu.be, shorts, embed). Retorna null se não for válido. */
export function idDoYoutube(link: string): string | null {
  const t = link.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  try {
    const u = new URL(t.startsWith('http') ? t : `https://${t}`);
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1] ?? null;
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function buscaNoYoutube(nomeDoExercicio: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`como fazer ${nomeDoExercicio} execução correta`)}`;
}
