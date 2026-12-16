import { Link } from 'react-router-dom';
import InstalarApp from '../../componentes/InstalarApp.tsx';
import { useApp } from '../../lib/contexto.tsx';
import { apagarMinhaConta, sair } from '../../lib/dados.ts';

export default function Conta() {
  const { perfil, recarregar } = useApp();

  async function apagar() {
    if (!confirm('Apagar sua conta de personal? As alunas deixam de aparecer pra você.')) return;
    await apagarMinhaConta();
    await recarregar();
  }

  return (
    <>
      <h1>Sua conta</h1>
      <p className="sub">{perfil?.nome} · @{perfil?.usuario} · personal</p>
      <div className="cartao">
        <p>Você vê e ajusta o treino só de quem liberou. Ciclo e Oura das alunas ficam sempre escondidos.</p>
      </div>
      <InstalarApp />
      <Link className="cartao linha" to="/feedback">
        <span className="letra">💬</span>
        <span><b>Ideias e problemas do app</b><small>Manda sugestão pra melhorar</small></span>
      </Link>
      <button className="link" onClick={async () => { await sair(); await recarregar(); }}>Sair</button>
      <button className="link perigo" onClick={apagar}>Apagar minha conta</button>
    </>
  );
}
