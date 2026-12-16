import { useRegisterSW } from 'virtual:pwa-register/react';

/** Quando sai uma versão nova do app, mostra um aviso com o botão Atualizar. Nada se perde. */
export default function AvisoVersao() {
  const { needRefresh: [temNova], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      if (!registro) return;
      // Procura versão nova a cada 30 minutos e sempre que o app volta para a tela.
      setInterval(() => registro.update(), 30 * 60_000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registro.update();
      });
    },
  });
  if (!temNova) return null;
  return (
    <div className="aviso-versao">
      <span>Tem versão nova do app.</span>
      <button onClick={() => updateServiceWorker(true)}>Atualizar</button>
    </div>
  );
}
