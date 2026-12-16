import { useState } from 'react';
import { useApp } from '../lib/contexto.tsx';
import { confirmarCodigo, enviarCodigo, modoDemo, salvarNome } from '../lib/dados.ts';

export default function Entrar() {
  const { perfil, recarregar } = useApp();
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [nome, setNome] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState('');

  const pedirNome = modoDemo || !!perfil;

  async function agir(f: () => Promise<void>) {
    setOcupado(true);
    setMsg('');
    try {
      await f();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setOcupado(false);
  }

  return (
    <main className="tela entrar">
      <div className="logo">Treino<span>.</span></div>
      <p className="sub">O treino de vocês, montado pra cada uma.</p>

      {pedirNome ? (
        <form className="cartao" onSubmit={(e) => { e.preventDefault(); agir(async () => { await salvarNome(nome.trim()); await recarregar(); }); }}>
          <label>Como as amigas te chamam?</label>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" autoFocus />
          <button className="botao" disabled={!nome.trim() || ocupado}>Continuar</button>
          {modoDemo && <p className="nota">Modo demonstração: tudo fica salvo só neste celular e o plano é montado sem IA.</p>}
        </form>
      ) : !enviado ? (
        <form className="cartao" onSubmit={(e) => { e.preventDefault(); agir(async () => { await enviarCodigo(email.trim()); setEnviado(true); }); }}>
          <label>Seu e-mail</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" autoFocus />
          <button className="botao" disabled={!email.includes('@') || ocupado}>Receber código</button>
          <p className="nota">Sem senha: a gente manda um código para o seu e-mail.</p>
        </form>
      ) : (
        <form className="cartao" onSubmit={(e) => { e.preventDefault(); agir(async () => { await confirmarCodigo(email.trim(), codigo); await recarregar(); }); }}>
          <label>Código que chegou em {email}</label>
          <input inputMode="numeric" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="123456" autoFocus />
          <button className="botao" disabled={codigo.trim().length < 6 || ocupado}>Entrar</button>
          <button type="button" className="link" onClick={() => setEnviado(false)}>Trocar e-mail</button>
        </form>
      )}
      {msg && <p className="erro">{msg}</p>}
    </main>
  );
}
