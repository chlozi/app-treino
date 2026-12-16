import { useState } from 'react';
import { useApp } from '../lib/contexto.tsx';
import { gerarPlano } from '../lib/dados.ts';

/** Refaz o plano com as respostas que já estão salvas, sem repetir o questionário. As cargas são mantidas. */
export default function AtualizarPlano({ discreto = false }: { discreto?: boolean }) {
  const { respostas, plano, setPlano, recarregar } = useApp();
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  if (!respostas) return null;

  async function atualizar() {
    // Plano ajustado pelo personal: confirma antes de trocar por um novo.
    if (plano?.ajustadoPor && !confirmar) {
      setConfirmar(true);
      setMsg(`Seu plano tem ajustes de ${plano.ajustadoPor}. Atualizar troca por um plano novo. Toca de novo pra confirmar.`);
      return;
    }
    setConfirmar(false);
    setOcupado(true);
    setMsg('');
    try {
      const r = await gerarPlano(respostas!);
      setPlano(r.plano);
      await recarregar();
      setMsg(r.aviso ?? 'Plano atualizado com as suas respostas. As cargas que você já usa foram mantidas.');
    } catch (e) {
      setMsg((e as Error).message);
    }
    setOcupado(false);
  }

  return (
    <div className={discreto ? 'atualizar-plano discreto' : 'atualizar-plano'}>
      <button className={discreto ? 'link' : 'botao'} disabled={ocupado} onClick={atualizar}>
        {ocupado ? 'Atualizando seu plano…' : 'Atualizar meu plano'}
      </button>
      {!msg && !discreto && <p className="nota">Usa as respostas que você já deu, sem refazer o questionário.</p>}
      {msg && <p className="nota">{msg}</p>}
    </div>
  );
}
