import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { diaDoCiclo, faseDoCiclo } from '../dominio/adaptar.ts';
import { POR_ID } from '../dominio/biblioteca.ts';
import AtualizarPlano from '../componentes/AtualizarPlano.tsx';
import InstalarApp from '../componentes/InstalarApp.tsx';
import { useApp } from '../lib/contexto.tsx';
import { apagarMinhaConta, liberarPersonal, listarPersonais, type Personal, conectarOura, desconectarOura, estadoOura, registrarMenstruacao, sair, ultimaMenstruacao } from '../lib/dados.ts';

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
    try {
      await apagarMinhaConta();
      await recarregar();
    } catch (e) {
      window.alert((e as Error).message);
    }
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
      {plano?.ajustadoPor && <p className="nota">Este plano tem ajustes de {plano.ajustadoPor}, seu personal.</p>}
      <AtualizarPlano />
      <button className="botao secundario" onClick={() => nav('/questionario')}>Mudar minhas respostas</button>
      <p className="nota">Suas respostas antigas já vêm marcadas: é só trocar o que mudou.</p>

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
      <CartaoOura />
      <CartaoPersonal />

      <h3>O app</h3>
      <InstalarApp />
      <Link className="cartao linha" to="/feedback">
        <span className="letra">💬</span>
        <span><b>Dar feedback do app</b><small>Ideias, coisas que deram errado, o que vocês amaram</small></span>
      </Link>

      {perfil?.usuario && <p className="nota centralizado">Você entra como <b>{perfil.usuario}</b>{perfil.grupoNome ? ` no grupo ${perfil.grupoNome}` : ''}.</p>}
      <button className="link" onClick={async () => { await sair(); await recarregar(); }}>Sair</button>
      <button className="link perigo" onClick={apagar}>Apagar minha conta e meus dados</button>
    </div>
  );
}

function CartaoOura() {
  const { search } = useLocation();
  const resultado = new URLSearchParams(search).get('oura');
  const [estado, setEstado] = useState<{ disponivel: boolean; conectado: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    estadoOura().then(setEstado).catch(() => setEstado({ disponivel: false, conectado: false }));
  }, []);

  async function conectar() {
    setOcupado(true);
    setErro('');
    try {
      await conectarOura();
    } catch {
      setErro('Não deu pra abrir o Oura agora. Tenta de novo daqui a pouco.');
      setOcupado(false);
    }
  }

  async function desconectar() {
    setOcupado(true);
    await desconectarOura().catch(() => {});
    setEstado((e) => (e ? { ...e, conectado: false } : e));
    setOcupado(false);
  }

  if (!estado) return null;
  if (!estado.disponivel) {
    return (
      <div className="cartao">
        <p><b>Oura</b> · a conexão automática ainda não foi ligada. Por enquanto, dá pra digitar a prontidão no check-in do treino.</p>
      </div>
    );
  }
  return (
    <div className="cartao">
      <p><b>Oura</b> · {estado.conectado ? 'conectado. A prontidão de hoje entra sozinha no check-in.' : 'conecta pra prontidão de hoje entrar sozinha no check-in.'}</p>
      {resultado === 'ok' && estado.conectado && <p className="nota">Pronto, Oura conectado.</p>}
      {resultado === 'erro' && !estado.conectado && <p className="nota">A conexão com o Oura não terminou. Tenta de novo.</p>}
      {erro && <p className="nota">{erro}</p>}
      {estado.conectado ? (
        <button className="link" disabled={ocupado} onClick={desconectar}>Desconectar o Oura</button>
      ) : (
        <button className="botao" disabled={ocupado} onClick={conectar}>Conectar o Oura</button>
      )}
      <p className="nota">O app só lê a pontuação de prontidão. As amigas nunca veem.</p>
    </div>
  );
}

function CartaoPersonal() {
  const [personais, setPersonais] = useState<Personal[]>([]);
  useEffect(() => {
    listarPersonais().then(setPersonais).catch(() => {});
  }, []);
  if (!personais.length) return null;

  async function trocar(p: Personal) {
    await liberarPersonal(p.id, !p.liberado);
    setPersonais((l) => l.map((x) => (x.id === p.id ? { ...x, liberado: !x.liberado } : x)));
  }

  return (
    <div className="cartao">
      <p><b>Personal</b></p>
      {personais.map((p) => (
        <div key={p.id} className="convite">
          <span><b>{p.nome}</b><small>{p.liberado ? 'vê e ajusta seu treino' : 'não vê seu treino'}</small></span>
          <button className={p.liberado ? 'chip marcado' : 'chip'} onClick={() => trocar(p)}>{p.liberado ? 'Liberado' : 'Liberar'}</button>
        </div>
      ))}
      <p className="nota">Liberando, o personal vê seu plano, seus treinos, cargas e feedbacks, e pode ajustar o plano. Do questionário, ele vê objetivos, dores, histórico do corpo (inclui gestação e pós-parto, se você marcou) e mobilidade. Ciclo, Oura, sua história e as conversas com a coach ele nunca vê. Dá pra tirar quando quiser.</p>
    </div>
  );
}
