import { useEffect, useRef, useState } from 'react';
import { conversaCoach, perguntarCoach, type MensagemCoach } from '../lib/dados.ts';

const SUGESTOES = ['Posso treinar menstruada?', 'Meu joelho incomodou no agachamento', 'Quanto tempo até ver resultado?'];

export default function Coach() {
  const [msgs, setMsgs] = useState<MensagemCoach[]>([]);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    conversaCoach().then(setMsgs);
  }, []);
  useEffect(() => {
    if (msgs.length) fim.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs, pensando]);

  async function enviar(m: string) {
    const limpo = m.trim();
    if (!limpo || pensando) return;
    setTexto('');
    setMsgs((x) => [...x, { papel: 'eu', texto: limpo }]);
    setPensando(true);
    const resposta = await perguntarCoach(limpo);
    setMsgs((x) => [...x, { papel: 'coach', texto: resposta }]);
    setPensando(false);
  }

  return (
    <div className="tela-coach">
      <h1>Coach IA</h1>
      <p className="sub">Ela conhece seu plano, seu histórico e seu ciclo. Não substitui médica nem fisioterapeuta.</p>
      <div className="conversa">
        {msgs.length === 0 && (
          <div className="chips">
            {SUGESTOES.map((s) => <button key={s} className="chip" onClick={() => enviar(s)}>{s}</button>)}
          </div>
        )}
        {msgs.map((m, i) => <div key={i} className={`balao ${m.papel}`}>{m.texto.trim()}</div>)}
        {pensando && <div className="balao coach pensando">…</div>}
        <div ref={fim} />
      </div>
      <form className="enviar" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Pergunta qualquer coisa do treino" />
        <button className="botao" disabled={!texto.trim() || pensando}>Enviar</button>
      </form>
    </div>
  );
}
