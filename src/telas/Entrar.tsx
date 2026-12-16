import { useEffect, useState } from 'react';
import { useApp } from '../lib/contexto.tsx';
import { criarConta, entrar, grupoJaExiste, modoDemo, trocarSenhaComCodigo } from '../lib/dados.ts';

type Modo = 'entrar' | 'convite' | 'senha';

export default function Entrar() {
  const { recarregar } = useApp();
  const [modo, setModo] = useState<Modo>('entrar');
  const [temGrupo, setTemGrupo] = useState(true);
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [nomeGrupo, setNomeGrupo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    grupoJaExiste().then((g) => {
      setTemGrupo(g);
      if (!g) setModo('convite');
    }).catch(() => {});
  }, []);

  async function agir(e: React.FormEvent, f: () => Promise<void>) {
    e.preventDefault();
    setOcupado(true);
    setMsg('');
    try {
      await f();
      await recarregar(true);
    } catch (err) {
      setMsg((err as Error).message);
    }
    setOcupado(false);
  }

  const usuarioLimpo = usuario.trim().toLowerCase();
  const campoUsuario = (
    <>
      <label>Usuário</label>
      <input value={usuario} onChange={(e) => setUsuario(e.target.value.replace(/\s/g, '').toLowerCase())} placeholder="Ex.: chloe" autoCapitalize="none" autoComplete="username" />
    </>
  );

  if (modoDemo) {
    return (
      <main className="tela entrar">
        <div className="logo">Treino<span>.</span></div>
        <p className="sub">O treino de vocês, montado pra cada uma.</p>
        <form className="cartao" onSubmit={(e) => agir(e, () => criarConta({ usuario: 'demo', nome: nome.trim(), senha: '' }))}>
          <label>Como as amigas te chamam?</label>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" autoFocus />
          <button className="botao" disabled={!nome.trim() || ocupado}>Continuar</button>
          <p className="nota">Modo demonstração: tudo fica salvo só neste celular e o plano é montado sem IA.</p>
        </form>
      </main>
    );
  }

  return (
    <main className="tela entrar">
      <div className="logo">Treino<span>.</span></div>
      <p className="sub">O treino de vocês, montado pra cada uma.</p>

      {temGrupo && (
        <div className="abas">
          <button className={modo === 'entrar' ? 'ativa' : ''} onClick={() => setModo('entrar')}>Já tenho conta</button>
          <button className={modo === 'convite' ? 'ativa' : ''} onClick={() => setModo('convite')}>Tenho um convite</button>
        </div>
      )}

      {modo === 'entrar' && (
        <form className="cartao" onSubmit={(e) => agir(e, () => entrar(usuarioLimpo, senha))}>
          {campoUsuario}
          <label>Senha</label>
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" />
          <button className="botao" disabled={!usuarioLimpo || !senha || ocupado}>Entrar</button>
          <button type="button" className="link" onClick={() => setModo('senha')}>Esqueci a senha</button>
        </form>
      )}

      {modo === 'convite' && (
        <form className="cartao" onSubmit={(e) => agir(e, () => criarConta({
          usuario: usuarioLimpo, nome: nome.trim(), senha,
          ...(temGrupo ? { convite: codigo.trim() } : { nomeGrupo: nomeGrupo.trim() }),
        }))}>
          {temGrupo ? (
            <>
              <label>Código do convite</label>
              <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="Ex.: K7QH2M9X" autoCapitalize="characters" />
            </>
          ) : (
            <>
              <p className="nota">Você é a primeira pessoa aqui: crie o grupo e vire a dona. Depois disso, só entra quem receber um convite seu.</p>
              <label>Nome do grupo</label>
              <input value={nomeGrupo} onChange={(e) => setNomeGrupo(e.target.value)} placeholder="Ex.: Amigas do treino" />
            </>
          )}
          <label>Seu nome (como o grupo te chama)</label>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" />
          {campoUsuario}
          <label>Crie uma senha</label>
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Pelo menos 8 caracteres" autoComplete="new-password" />
          <button className="botao" disabled={(temGrupo ? !codigo.trim() : !nomeGrupo.trim()) || !nome.trim() || usuarioLimpo.length < 3 || senha.length < 8 || ocupado}>
            {temGrupo ? 'Criar minha conta' : 'Criar o grupo'}
          </button>
          {temGrupo && <p className="nota">Cada convite funciona uma única vez.</p>}
        </form>
      )}

      {modo === 'senha' && (
        <form className="cartao" onSubmit={(e) => agir(e, () => trocarSenhaComCodigo(usuarioLimpo, codigo.trim(), senha))}>
          <p className="nota">Peça para a dona do grupo um código de nova senha (ela gera na aba Amigas).</p>
          {campoUsuario}
          <label>Código de nova senha</label>
          <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} autoCapitalize="characters" />
          <label>Nova senha</label>
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Pelo menos 8 caracteres" autoComplete="new-password" />
          <button className="botao" disabled={!usuarioLimpo || !codigo.trim() || senha.length < 8 || ocupado}>Trocar senha e entrar</button>
          <button type="button" className="link" onClick={() => setModo('entrar')}>Voltar</button>
        </form>
      )}
      {msg && <p className="erro">{msg}</p>}
    </main>
  );
}
