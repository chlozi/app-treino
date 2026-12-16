import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LOCAIS } from '../../supabase/functions/_shared/perguntas.ts';
import { useApp } from '../lib/contexto.tsx';
import { mandarForca, modoDemo, ouvirGrupo, sessoesDoGrupo, type Sessao } from '../lib/dados.ts';

function quando(iso: string) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 60) return `há ${Math.max(1, min)} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
}

function duracao(s: Sessao) {
  if (!s.terminadoEm) return '';
  return `${Math.round((Date.parse(s.terminadoEm) - Date.parse(s.iniciadoEm)) / 60000)} min`;
}

export default function Amigas() {
  const { perfil } = useApp();
  const [sessoes, setSessoes] = useState<Sessao[]>([]);

  const carregar = useCallback(() => {
    if (perfil) sessoesDoGrupo(perfil).then(setSessoes);
  }, [perfil]);

  useEffect(() => {
    carregar();
    return ouvirGrupo(carregar);
  }, [carregar]);

  const treinando = sessoes.filter((s) => s.status === 'treinando');
  const feitas = sessoes.filter((s) => s.status === 'concluido');
  const porPessoa = new Map<string, number>();
  feitas.forEach((s) => porPessoa.set(s.nome, (porPessoa.get(s.nome) ?? 0) + 1));
  const ranking = [...porPessoa.entries()].sort((a, b) => b[1] - a[1]);

  async function forca(s: Sessao) {
    await mandarForca(s.id);
    carregar();
  }

  const nomeLocal = (v: string) => LOCAIS.find((l) => l.valor === v)?.rotulo ?? v;

  return (
    <div>
      <h1>{perfil?.grupoNome ?? 'Amigas'}</h1>
      {perfil?.codigoConvite && <p className="sub">Código para chamar amigas: <b className="codigo">{perfil.codigoConvite}</b></p>}
      {!perfil?.grupoId && (
        <div className="cartao">
          {modoDemo ? <p>No modo demonstração você vê só os seus treinos.</p> : <p>Você ainda não está num grupo.</p>}
          {!modoDemo && <Link className="botao" to="/grupo">Criar ou entrar num grupo</Link>}
        </div>
      )}

      {treinando.length > 0 && <h3>Treinando agora</h3>}
      {treinando.map((s) => (
        <div key={s.id} className="cartao ao-vivo-cartao">
          <div className="linha-amiga">
            <span className="avatar">{s.nome[0]}</span>
            <span>
              <b>{s.nome}</b>
              <small>Treino {s.treinoCodigo} · {nomeLocal(s.local)} · exercício {s.exercicioAtual} de {s.totalExercicios}</small>
            </span>
            <span className="ponto" />
          </div>
          <div className="barra"><div style={{ width: `${(s.exercicioAtual / s.totalExercicios) * 100}%` }} /></div>
          {s.nome !== 'Você' && (
            <button className="chip" disabled={s.mandeiForca} onClick={() => forca(s)}>{s.mandeiForca ? 'Força enviada' : 'Mandar força 💪'}</button>
          )}
        </div>
      ))}

      {ranking.length > 0 && (
        <>
          <h3>Treinos nos últimos 7 dias</h3>
          <div className="cartao">
            {ranking.map(([nome, n]) => (
              <div key={nome} className="ranking">
                <span>{nome}</span>
                <span className="bolinhas">{'●'.repeat(Math.min(n, 7))}</span>
                <b>{n}</b>
              </div>
            ))}
          </div>
        </>
      )}

      <h3>Atividade</h3>
      {feitas.length === 0 && <p className="nota">Ninguém treinou nos últimos 7 dias ainda. Que tal ser a primeira?</p>}
      {feitas.map((s) => (
        <div key={s.id} className="cartao linha-amiga">
          <span className="avatar">{s.nome[0]}</span>
          <span>
            <b>{s.nome}</b> fez o treino {s.treinoCodigo} · {s.treinoNome}
            <small>{quando(s.iniciadoEm)} · {duracao(s)} · {nomeLocal(s.local)}{s.forcas ? ` · ${s.forcas} 💪` : ''}</small>
          </span>
        </div>
      ))}
    </div>
  );
}
