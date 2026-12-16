import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/contexto.tsx';
import { criarGrupo, entrarNoGrupo, modoDemo } from '../lib/dados.ts';

export default function Grupo() {
  const { perfil, plano, recarregar } = useApp();
  const nav = useNavigate();
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar');
  const [valor, setValor] = useState('');
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function confirmar() {
    setOcupado(true);
    setMsg('');
    try {
      if (modo === 'criar') await criarGrupo(valor.trim(), perfil!.nome);
      else await entrarNoGrupo(valor.trim(), perfil!.nome);
      await recarregar();
      nav(plano ? '/amigas' : '/questionario');
    } catch (e) {
      setMsg((e as Error).message);
    }
    setOcupado(false);
  }

  if (modoDemo) {
    return (
      <div className="cartao">
        <h2>Grupo das amigas</h2>
        <p>No modo demonstração não tem grupo. Quando o app estiver ligado ao servidor, dá pra criar o grupo e mandar o código pras amigas.</p>
        <button className="botao" onClick={() => nav(plano ? '/' : '/questionario')}>Continuar</button>
      </div>
    );
  }

  return (
    <div>
      <h1>Seu grupo</h1>
      <p className="sub">É aqui que vocês se veem treinando.</p>
      <div className="abas">
        <button className={modo === 'entrar' ? 'ativa' : ''} onClick={() => setModo('entrar')}>Tenho um código</button>
        <button className={modo === 'criar' ? 'ativa' : ''} onClick={() => setModo('criar')}>Criar grupo</button>
      </div>
      <div className="cartao">
        <label>{modo === 'entrar' ? 'Código que a amiga mandou' : 'Nome do grupo'}</label>
        <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder={modo === 'entrar' ? 'Ex.: 4F9A2C' : 'Ex.: Amigas do treino'} />
        <button className="botao" disabled={!valor.trim() || ocupado} onClick={confirmar}>
          {modo === 'entrar' ? 'Entrar no grupo' : 'Criar e pegar o código'}
        </button>
        {msg && <p className="erro">{msg}</p>}
      </div>
      <button className="link" onClick={() => nav(plano ? '/' : '/questionario')}>Fazer isso depois</button>
    </div>
  );
}
