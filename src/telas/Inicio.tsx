import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { diaDoCiclo, faseDoCiclo } from '../dominio/adaptar.ts';
import AtualizarPlano from '../componentes/AtualizarPlano.tsx';
import InstalarApp from '../componentes/InstalarApp.tsx';
import { useApp } from '../lib/contexto.tsx';
import { ouvirGrupo, sessoesDoGrupo, ultimaMenstruacao, ultimoTreinoFeito, type Sessao } from '../lib/dados.ts';
import { lerTreinoAtivo } from '../lib/treinoAtivo.ts';

const FASES = { menstruacao: 'menstruação', folicular: 'fase folicular', ovulacao: 'ovulação', lutea: 'fase lútea' };

export default function Inicio() {
  const { perfil, plano, respostas } = useApp();
  const nav = useNavigate();
  const [proximo, setProximo] = useState<string | null>(null);
  const [agora, setAgora] = useState<Sessao[]>([]);
  const [diaCiclo, setDiaCiclo] = useState<number | null>(null);
  const ativo = lerTreinoAtivo();

  useEffect(() => {
    if (!perfil || !plano) return;
    ultimoTreinoFeito().then((ult) => {
      const i = plano.treinos.findIndex((t) => t.codigo === ult);
      setProximo(plano.treinos[(i + 1) % plano.treinos.length]?.codigo ?? plano.treinos[0]?.codigo);
    });
    if (respostas?.acompanharCiclo) ultimaMenstruacao().then((d) => setDiaCiclo(diaDoCiclo(d)));
    const carregar = () => sessoesDoGrupo(perfil).then((s) => setAgora(s.filter((x) => x.status === 'treinando' && x.nome !== 'Você')));
    carregar();
    return ouvirGrupo(carregar);
  }, [perfil, plano, respostas]);

  if (!plano) return null;
  const treino = plano.treinos.find((t) => t.codigo === proximo) ?? plano.treinos[0];
  const fase = faseDoCiclo(diaCiclo);

  return (
    <div>
      <p className="sub">Oi, {perfil?.nome.split(' ')[0]}</p>
      <h1>Bora treinar?</h1>

      {ativo && (
        <button className="cartao destaque" onClick={() => nav('/treino')}>
          <b>Treino {ativo.codigo} em andamento</b>
          <span>Toque para continuar de onde parou</span>
        </button>
      )}

      {agora.length > 0 && (
        <Link to="/amigas" className="cartao ao-vivo">
          <span className="ponto" /> {agora.map((s) => s.nome).join(', ')} {agora.length > 1 ? 'estão' : 'está'} treinando agora
        </Link>
      )}

      <div className="cartao principal">
        <p className="rotulo">Hoje na sua rotina</p>
        <h2>Treino {treino.codigo} · {treino.nome}</h2>
        <p>{treino.itens.length} exercícios · cerca de {respostas?.minutos ?? 45} min</p>
        {fase && <p className="ciclo">Dia {diaCiclo} do ciclo · {FASES[fase]}</p>}
        <button className="botao claro" onClick={() => nav(`/checkin/${treino.codigo}`)}>Treinar agora</button>
      </div>

      <AtualizarPlano discreto />
      <InstalarApp compacto />

      <h3>Outros treinos da rotina</h3>
      <div className="lista-treinos">
        {plano.treinos.filter((t) => t.codigo !== treino.codigo).map((t) => (
          <button key={t.codigo} className="cartao linha" onClick={() => nav(`/checkin/${t.codigo}`)}>
            <span className="letra">{t.codigo}</span>
            <span><b>{t.nome}</b><small>{t.itens.length} exercícios</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}
