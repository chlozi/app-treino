import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../lib/contexto.tsx';
import { listarAlunas, type AlunaResumo } from '../../lib/dados.ts';

function quando(iso: string | null) {
  if (!iso) return 'ainda não treinou pelo app';
  const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
  return d === 0 ? 'treinou hoje' : d === 1 ? 'treinou ontem' : `último treino há ${d} dias`;
}

export default function Alunas() {
  const { perfil } = useApp();
  const [alunas, setAlunas] = useState<AlunaResumo[] | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    listarAlunas().then(setAlunas).catch((e) => setErro((e as Error).message));
  }, []);

  return (
    <>
      <h1>Oi, {perfil?.nome.split(' ')[0]}!</h1>
      <p className="sub">Suas alunas no {perfil?.grupoNome ?? 'grupo'}.</p>
      {erro && <p className="nota">{erro}</p>}
      {alunas && !alunas.length && (
        <div className="cartao">
          <p>Nenhuma aluna liberou o treino ainda.</p>
          <p className="nota">Cada uma libera em Meu plano, no cartão "Personal". Assim que liberar, ela aparece aqui.</p>
        </div>
      )}
      {alunas?.map((a) => (
        <Link key={a.id} className="cartao linha" to={`/aluna/${a.id}`}>
          <span className="letra">{a.nome[0]?.toUpperCase()}</span>
          <span>
            <b>{a.nome}</b>
            <small>{quando(a.ultimo_treino)} · {a.treinos_7d} {a.treinos_7d === 1 ? 'treino' : 'treinos'} nos últimos 7 dias</small>
          </span>
        </Link>
      ))}
    </>
  );
}
