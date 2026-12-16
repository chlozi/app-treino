import { useEffect, useState } from 'react';

// O Android (Chrome) avisa quando dá pra instalar; guardamos o aviso para mostrar um botão.
interface PedidoInstalacao extends Event {
  prompt: () => Promise<void>;
}
let pedidoGuardado: PedidoInstalacao | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pedidoGuardado = e as PedidoInstalacao;
});

export function jaInstalado() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

const ehIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ehSafari = ehIphone && !/CriOS|FxiOS|EdgiOS|Instagram|FBAN|FBAV|WhatsApp/.test(navigator.userAgent);

/** Passo a passo para colocar o app como ícone na tela do celular. */
export default function InstalarApp({ compacto = false }: { compacto?: boolean }) {
  const [fechado, setFechado] = useState(() => localStorage.getItem('treino:instalar-fechado') === '1');
  const [aberto, setAberto] = useState(!compacto);
  const [podeInstalar, setPodeInstalar] = useState(!!pedidoGuardado);

  useEffect(() => {
    const ouvir = () => setPodeInstalar(true);
    window.addEventListener('beforeinstallprompt', ouvir);
    return () => window.removeEventListener('beforeinstallprompt', ouvir);
  }, []);

  if (jaInstalado() || (compacto && fechado)) return null;

  async function instalarAndroid() {
    await pedidoGuardado?.prompt();
    pedidoGuardado = null;
    setPodeInstalar(false);
  }

  return (
    <div className="cartao instalar">
      <div className="instalar-topo">
        <span className="letra">📲</span>
        <span>
          <b>Coloca o app na tela do celular</b>
          <small>Abre como app, em tela cheia, com um toque.</small>
        </span>
        {compacto && (
          <button className="fechar" aria-label="Fechar" onClick={() => { localStorage.setItem('treino:instalar-fechado', '1'); setFechado(true); }}>×</button>
        )}
      </div>

      {compacto && !aberto ? (
        <button className="link" onClick={() => setAberto(true)}>Ver como</button>
      ) : podeInstalar ? (
        <button className="botao" onClick={instalarAndroid}>Instalar o app</button>
      ) : ehIphone ? (
        <>
          {!ehSafari && <p className="aviso">Abra este link no <b>Safari</b> primeiro (no WhatsApp ou Instagram, toque nos três pontinhos e em "Abrir no Safari").</p>}
          <ol className="passos">
            <li>Toque no botão <b>Compartilhar</b> <span className="icone-compartilhar">⬆︎</span> na barra do Safari (embaixo, ou nos três pontinhos ao lado do endereço).</li>
            <li>Role a lista e toque em <b>Adicionar à Tela de Início</b>.</li>
            <li>Deixe ligado <b>Abrir como App Web</b> e toque em <b>Adicionar</b>.</li>
            <li>Pronto: abra pelo ícone <b>Treino</b> na tela do iPhone e entre com seu usuário e senha.</li>
          </ol>
        </>
      ) : (
        <ol className="passos">
          <li>No Chrome, toque nos <b>três pontinhos</b> ⋮ no canto de cima.</li>
          <li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
          <li>Confirme e abra pelo ícone <b>Treino</b>.</li>
        </ol>
      )}
    </div>
  );
}
