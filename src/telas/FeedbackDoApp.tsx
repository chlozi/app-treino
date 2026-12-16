import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/contexto.tsx';
import { enviarFeedbackApp, listarFeedbackApp, mudarStatusFeedback, type FeedbackApp } from '../lib/dados.ts';

const TIPOS: FeedbackApp['tipo'][] = ['Ideia', 'Deu errado', 'Gostei'];
const AREAS = ['Treino', 'Questionário', 'Amigas', 'Coach IA', 'Ciclo', 'Outro'];
const STATUS: FeedbackApp['status'][] = ['Novo', 'Anotado', 'Em andamento', 'Resolvido'];

export default function FeedbackDoApp() {
  const { perfil } = useApp();
  const nav = useNavigate();
  const [lista, setLista] = useState<FeedbackApp[]>([]);
  const [tipo, setTipo] = useState<FeedbackApp['tipo']>('Ideia');
  const [area, setArea] = useState('Treino');
  const [texto, setTexto] = useState('');
  const [enviado, setEnviado] = useState(false);

  const carregar = useCallback(() => {
    if (perfil) listarFeedbackApp(perfil).then(setLista);
  }, [perfil]);
  useEffect(() => {
    carregar();
  }, [carregar]);

  async function enviar() {
    await enviarFeedbackApp(perfil!, { tipo, area, texto: texto.trim() });
    setTexto('');
    setEnviado(true);
    carregar();
  }

  async function status(f: FeedbackApp) {
    const prox = STATUS[(STATUS.indexOf(f.status) + 1) % STATUS.length];
    await mudarStatusFeedback(perfil!, f.id, prox);
    carregar();
  }

  return (
    <div>
      <button className="voltar" onClick={() => nav(-1)}>‹ Voltar</button>
      <h1>Feedback do app</h1>
      <p className="sub">Tudo o que vocês mandarem aparece aqui pro grupo e vira a lista do que melhorar.</p>
      <div className="cartao">
        <div className="chips">{TIPOS.map((t) => <button key={t} className={tipo === t ? 'chip marcado' : 'chip'} onClick={() => setTipo(t)}>{t}</button>)}</div>
        <label>Sobre o quê?</label>
        <div className="chips">{AREAS.map((a) => <button key={a} className={area === a ? 'chip marcado' : 'chip'} onClick={() => setArea(a)}>{a}</button>)}</div>
        <textarea rows={4} value={texto} maxLength={2000} onChange={(e) => { setTexto(e.target.value); setEnviado(false); }} placeholder="Conta aqui" />
        <button className="botao" disabled={!texto.trim()} onClick={enviar}>Enviar</button>
        {enviado && <p className="nota">Recebido, obrigada!</p>}
      </div>

      {lista.map((f) => (
        <div key={f.id} className="cartao feedback-item">
          <div className="feedback-topo">
            <span className={`etiqueta ${f.tipo === 'Deu errado' ? 'erro' : ''}`}>{f.tipo}</span>
            <small>{f.area} · {f.nome}</small>
            <button className="status" onClick={() => status(f)} title="Mudar status">{f.status}</button>
          </div>
          <p>{f.texto}</p>
        </div>
      ))}
    </div>
  );
}
