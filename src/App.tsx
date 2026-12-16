import { HashRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { ProvedorApp, useApp } from './lib/contexto.tsx';
import Entrar from './telas/Entrar.tsx';
import { semConexao } from './lib/dados.ts';
import AvisoVersao from './componentes/AvisoVersao.tsx';
import Questionario from './telas/Questionario.tsx';
import Inicio from './telas/Inicio.tsx';
import CheckIn from './telas/CheckIn.tsx';
import TreinoAoVivo from './telas/TreinoAoVivo.tsx';
import Amigas from './telas/Amigas.tsx';
import Coach from './telas/Coach.tsx';
import MeuPlano from './telas/MeuPlano.tsx';
import FeedbackDoApp from './telas/FeedbackDoApp.tsx';
import Alunas from './telas/personal/Alunas.tsx';
import Aluna from './telas/personal/Aluna.tsx';
import Conta from './telas/personal/Conta.tsx';

/** O personal tem outro app: as alunas que liberaram, o plano delas e o histórico. */
function RotasDoPersonal() {
  return (
    <>
      <main className="tela com-menu">
        <Routes>
          <Route path="/" element={<Alunas />} />
          <Route path="/aluna/:id" element={<Aluna />} />
          <Route path="/conta" element={<Conta />} />
          <Route path="/feedback" element={<FeedbackDoApp />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="menu">
        <NavLink to="/" end>Alunas</NavLink>
        <NavLink to="/conta">Conta</NavLink>
      </nav>
    </>
  );
}

function Rotas() {
  const { carregando, perfil, plano } = useApp();
  const { pathname } = useLocation();
  if (carregando) return <div className="carregando">Carregando…</div>;
  if (semConexao) {
    return (
      <div className="carregando">
        <h2>Sem conexão com o app</h2>
        <p className="sub">Confere a internet e tenta de novo.</p>
        <button className="botao" onClick={() => location.reload()}>Tentar de novo</button>
      </div>
    );
  }
  if (!perfil || !perfil.nome) return <Entrar />;
  if (perfil.souPersonal) return <RotasDoPersonal />;
  if (!plano && pathname !== '/questionario') return <Navigate to="/questionario" replace />;

  const semMenu = ['/questionario', '/treino'].some((p) => pathname.startsWith(p)) || pathname.startsWith('/checkin');
  return (
    <>
      <main className={semMenu ? 'tela' : 'tela com-menu'}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/questionario" element={<Questionario />} />
          <Route path="/checkin/:codigo" element={<CheckIn />} />
          <Route path="/treino" element={<TreinoAoVivo />} />
          <Route path="/amigas" element={<Amigas />} />
          <Route path="/coach" element={<Coach />} />
          <Route path="/plano" element={<MeuPlano />} />
          <Route path="/feedback" element={<FeedbackDoApp />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!semMenu && (
        <nav className="menu">
          <NavLink to="/" end>Início</NavLink>
          <NavLink to="/amigas">Amigas</NavLink>
          <NavLink to="/coach">Coach IA</NavLink>
          <NavLink to="/plano">Meu plano</NavLink>
        </nav>
      )}
    </>
  );
}

export default function App() {
  return (
    <ProvedorApp>
      <AvisoVersao />
      <HashRouter>
        <Rotas />
      </HashRouter>
    </ProvedorApp>
  );
}
