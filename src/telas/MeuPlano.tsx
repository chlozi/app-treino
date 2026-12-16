import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { diaDoCiclo, faseDoCiclo } from '../../supabase/functions/_shared/adaptar.ts';
import { POR_ID } from '../../supabase/functions/_shared/biblioteca.ts';
import { useApp } from '../lib/contexto.tsx';
import { apagarMinhaConta, modoDemo, registrarMenstruacao, sair, ultimaMenstruacao } from '../lib/dados.ts';

const FASES = { menstruacao: 'Menstruação', folicular: 'Fase folicular', ovulacao: 'Ovulação', lutea: 'Fase lútea' };

function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function MeuPlano() {
  const { plano, perfil, recarregar } = useApp();
  const nav = useNavigate();
  const [ultima, setUltima] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [outraData, setOutraData] = useState(false);

  useEffect(() => {
    ultimaMenstruacao().then(setUltima);
  }, []);

  async function menstruei(dia: string) {
    await registrarMenstruacao(dia);
    setUltima(dia);
    setOutraData(false);
  }

  async function apagar() {
    if (!window.confirm('Apagar sua conta e todos os seus dados? Não tem volta.')) return;
    await apagarMinhaConta();
    await recarregar();
  }

  const dia = diaDoCiclo(ultima);
  const fase = faseDoCiclo(dia);

  return (
    <div>
      <h1>Meu plano</h1>
      {plano?.geradoPor === 'ia' ? <p className="sub">Montado pela IA e conferido pelas regras de segurança.</p> : <p className="sub">Montado pelas regras do app.</p>}

      {plano?.treinos.map((t) => (
        <div key={t.codigo} className="cartao">
          <button className="linha" onClick={() => setAberto(aberto === t.codigo ? null : t.codigo)}>
            <span className="letra">{t.codigo}</span>
            <span><b>{t.nome}</b><small>{t.itens.length} exercícios</small></span>
          </button>
          {aberto === t.codigo && (
            <ul className="itens">
              {t.itens.map((it, i) => {
                const e = POR_ID[it.exercicioId];
                return (
                  <li key={i}>
                    <b>{e?.nome}</b> · {it.series}x {e?.tipo === 'tempo' ? `${it.alvo}s` : it.alvo}{it.cargaKg ? ` · ${it.cargaKg} kg` : ''}
                    {it.porQue && <small>{it.porQue}</small>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
      <button className="botao secundario" onClick={() => nav('/questionario')}>Refazer o questionário</button>

      <h3>Ciclo e conexões</h3>
      <div className="cartao">
        <p>{fase ? <><b>Dia {dia}</b> · {FASES[fase]}</> : 'Nenhuma menstruação registrada ainda.'}</p>
        <button className="botao" onClick={() => menstruei(hoje())}>Menstruei hoje</button>
        {outraData ? (
          <input type="date" max={hoje()} onChange={(e) => e.target.value && menstruei(e.target.value)} />
        ) : (
          <button className="link" onClick={() => setOutraData(true)}>Foi em outro dia</button>
        )}
        <p className="nota">Seus dados de ciclo só você vê. As amigas nunca veem.</p>
      </div>
      <div className="cartao">
        <p><b>Oura</b> · conexão automática em breve. Por enquanto, dá pra digitar a prontidão no check-in do treino.</p>
      </div>

      <h3>O app</h3>
      <Link className="cartao linha" to="/feedback">
        <span className="letra">💬</span>
        <span><b>Dar feedback do app</b><small>Ideias, coisas que deram errado, o que vocês amaram</small></span>
      </Link>
      {!modoDemo && <Link className="cartao linha" to="/grupo"><span className="letra">👯</span><span><b>Grupo</b><small>{perfil?.grupoNome ?? 'Criar ou entrar num grupo'}</small></span></Link>}

      <button className="link" onClick={async () => { await sair(); await recarregar(); }}>Sair</button>
      <button className="link perigo" onClick={apagar}>Apagar minha conta e meus dados</button>
    </div>
  );
}
