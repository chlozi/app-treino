import { useState } from 'react';
import type { Exercicio } from '../dominio/types.ts';
import { buscaNoYoutube } from '../dominio/video.ts';
import { removerVideo, salvarVideo } from '../lib/dados.ts';

/**
 * Vídeo do exercício. Se o grupo já escolheu um, ele aparece aqui.
 * Se não, dá pra ver no YouTube e colar o link do melhor vídeo: fica salvo para todas.
 */
export default function VideoExercicio({ e, youtubeId, aoMudar }: { e: Exercicio; youtubeId?: string; aoMudar: (id: string | null) => void }) {
  const [editando, setEditando] = useState(false);
  const [link, setLink] = useState('');
  const [msg, setMsg] = useState('');
  const id = youtubeId ?? e.video;

  async function salvar() {
    setMsg('');
    try {
      aoMudar(await salvarVideo(e.id, link));
      setEditando(false);
      setLink('');
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="video-bloco">
      {id ? (
        <iframe className="video" src={`https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`} title={e.nome} allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
      ) : (
        <a className="video vazio" href={buscaNoYoutube(e.nome)} target="_blank" rel="noreferrer">
          <span className="play">▶</span>
          <span>Ver como fazer no YouTube</span>
        </a>
      )}
      {editando ? (
        <div className="video-editar">
          <input value={link} onChange={(ev) => setLink(ev.target.value)} placeholder="Cole aqui o link do YouTube" autoFocus />
          <div className="chips">
            <button className="chip marcado" disabled={!link.trim()} onClick={salvar}>Salvar pra todas</button>
            {youtubeId && <button className="chip" onClick={async () => { await removerVideo(e.id); aoMudar(null); setEditando(false); }}>Tirar vídeo</button>}
            <button className="chip" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
          {msg && <p className="erro">{msg}</p>}
        </div>
      ) : (
        <button className="link pequeno" onClick={() => setEditando(true)}>{id ? 'Trocar o vídeo' : 'Achou um vídeo bom? Cole o link pra todas'}</button>
      )}
    </div>
  );
}
