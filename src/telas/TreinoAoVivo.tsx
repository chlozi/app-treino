import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ajustarDepoisDoTreino, type Sensacao } from '../dominio/adaptar.ts';
import { POR_ID } from '../dominio/biblioteca.ts';
import type { Feedback } from '../dominio/types.ts';
import { useApp } from '../lib/contexto.tsx';
import VideoExercicio from '../componentes/VideoExercicio.tsx';
import { listarVideos, atualizarSessao, registrarFeedbackExercicio, registrarFimDeTreino, registrarSerie, salvarPlano } from '../lib/dados.ts';
import { gravarTreinoAtivo, lerTreinoAtivo, type TreinoAtivo } from '../lib/treinoAtivo.ts';

const FEEDBACKS: { valor: Feedback; rotulo: string }[] = [
  { valor: 'facil', rotulo: 'Fácil' },
  { valor: 'no_ponto', rotulo: 'No ponto' },
  { valor: 'dificil', rotulo: 'Difícil' },
  { valor: 'dor', rotulo: 'Doeu' },
];

function mmss(seg: number) {
  const s = Math.max(0, Math.round(seg));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function vibrar() {
  navigator.vibrate?.([200, 100, 200]);
}

export default function TreinoAoVivo() {
  const { plano, respostas, setPlano, setRespostas } = useApp();
  const nav = useNavigate();
  const [t, setT] = useState<TreinoAtivo | null>(() => lerTreinoAtivo());
  const [agora, setAgora] = useState(Date.now());
  const [descansoAte, setDescansoAte] = useState<number | null>(null);
  const [cronometro, setCronometro] = useState<{ idx: number; ate: number } | null>(null);
  const [aberto, setAberto] = useState<number | null>(null);
  const [fim, setFim] = useState<string[] | null>(null);
  const [fechando, setFechando] = useState(false);
  const [sensacao, setSensacao] = useState<Sensacao | null>(null);
  const [doresHoje, setDoresHoje] = useState<string[]>([]);
  const [comentario, setComentario] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [videos, setVideos] = useState<Record<string, string>>({});

  useEffect(() => {
    listarVideos().then(setVideos);
  }, []);
  const atualRef = useRef(-1);

  useEffect(() => {
    const i = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);

  const atual = t ? t.itens.findIndex((it, i) => t.feitas[i] < it.series || (!t.feedback[i] && POR_ID[it.exercicioId]?.bloco === 'Força')) : -1;

  // Avisa o grupo em que exercício ela está.
  useEffect(() => {
    if (!t || atual < 0 || atual === atualRef.current) return;
    const primeiro = atualRef.current === -1;
    atualRef.current = atual;
    atualizarSessao(t.sessaoId, { exercicio_atual: atual + 1 });
    if (!primeiro) setTimeout(() => document.querySelector('.exercicio.atual')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  }, [t, atual]);

  // Fim do descanso e do cronômetro.
  useEffect(() => {
    if (descansoAte && agora >= descansoAte) {
      setDescansoAte(null);
      vibrar();
    }
    if (cronometro && agora >= cronometro.ate) {
      const idx = cronometro.idx;
      setCronometro(null);
      vibrar();
      marcarSerie(idx);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agora]);

  if (fim) {
    return (
      <div>
        <div className="centro">
          <div className="medalha">✓</div>
          <h1>Treino concluído!</h1>
          <p className="sub">As amigas já estão vendo.</p>
        </div>
        <div className="cartao">
          <h3>Ajustes para o próximo treino</h3>
          <ul>{fim.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </div>
        <button className="botao" onClick={() => nav('/amigas')}>Ver as amigas</button>
        <button className="link" onClick={() => nav('/')}>Voltar ao início</button>
      </div>
    );
  }

  if (fechando && t) {
    const lugares = ['Joelho', 'Lombar', 'Ombro', 'Quadril', 'Cotovelo', 'Punho', 'Pescoço', 'Tornozelo'];
    return (
      <div>
        <button className="voltar" onClick={() => setFechando(false)}>‹ Voltar ao treino</button>
        <h1>Como foi o treino?</h1>
        <p className="sub">Leva 10 segundos e é assim que o próximo treino fica melhor pra você.</p>
        <div className="opcoes">
          {([['leve', 'Leve demais', 'Dava pra mais: aumento a carga'], ['no_ponto', 'No ponto', 'Cansou do jeito certo'], ['pesado', 'Pesado demais', 'Alivio no próximo']] as const).map(([v, rotulo, detalhe]) => (
            <button key={v} className={sensacao === v ? 'opcao marcada' : 'opcao'} onClick={() => setSensacao(v)}>
              <span>{rotulo}</span><small>{detalhe}</small>
            </button>
          ))}
        </div>
        <h3>Sentiu dor em algum lugar?</h3>
        <div className="chips">
          <button className={doresHoje.length === 0 ? 'chip marcado' : 'chip'} onClick={() => setDoresHoje([])}>Nenhum</button>
          {lugares.map((l) => (
            <button key={l} className={doresHoje.includes(l) ? 'chip marcado' : 'chip'}
              onClick={() => setDoresHoje(doresHoje.includes(l) ? doresHoje.filter((x) => x !== l) : [...doresHoje, l])}>{l}</button>
          ))}
        </div>
        <h3>Quer contar mais alguma coisa? (opcional)</h3>
        <textarea rows={3} value={comentario} maxLength={1000} onChange={(e) => setComentario(e.target.value)} placeholder="Ex.: o búlgaro pegou no joelho, amei o treino de glúteo, faltou tempo pro core" />
        <button className="botao" disabled={!sensacao || salvando} onClick={concluir}>Salvar e concluir</button>
      </div>
    );
  }

  if (!t) {
    return (
      <div className="centro">
        <p>Nenhum treino em andamento.</p>
        <button className="botao" onClick={() => nav('/')}>Voltar</button>
      </div>
    );
  }

  function mudar(novo: TreinoAtivo) {
    setT(novo);
    gravarTreinoAtivo(novo);
  }

  function marcarSerie(idx: number) {
    const it = t!.itens[idx];
    if (t!.feitas[idx] >= it.series) return;
    const feitas = [...t!.feitas];
    feitas[idx]++;
    mudar({ ...t!, feitas });
    const e = POR_ID[it.exercicioId];
    registrarSerie(t!.sessaoId, it.exercicioId, feitas[idx], e?.tipo === 'tempo' ? { segundos: it.alvo } : { reps: it.alvo, cargaKg: t!.cargas[idx] });
    if (it.descansoSeg > 0 && (feitas[idx] < it.series || idx < t!.itens.length - 1)) setDescansoAte(Date.now() + it.descansoSeg * 1000);
  }

  function mudarCarga(idx: number, delta: number) {
    const cargas = [...t!.cargas];
    cargas[idx] = Math.max(0, Math.round((cargas[idx] + delta) * 2) / 2);
    mudar({ ...t!, cargas });
  }

  function darFeedback(idx: number, fb: Feedback) {
    const feedback = [...t!.feedback];
    feedback[idx] = fb;
    mudar({ ...t!, feedback });
    registrarFeedbackExercicio(t!.sessaoId, t!.itens[idx].exercicioId, fb);
  }

  async function abandonar() {
    await atualizarSessao(t!.sessaoId, { status: 'abandonado' });
    gravarTreinoAtivo(null);
    nav('/');
  }

  /** Fecha o treino com o feedback do fim e leva tudo para o próximo treino. */
  async function concluir() {
    if (!sensacao) return;
    setSalvando(true);
    const fimDeTreino = { sensacao, dores: doresHoje, comentario: comentario.trim() };
    let notas: string[] = ['Treino salvo.'];
    if (plano && respostas) {
      const feitos = t!.itens.map((it, i) => ({ exercicioId: it.exercicioId, cargaKg: t!.cargas[i], feedback: t!.feedback[i] }));
      const ajuste = ajustarDepoisDoTreino(plano, t!.codigo, feitos, fimDeTreino, respostas);
      notas = ajuste.notas;
      setPlano(ajuste.plano);
      setRespostas(ajuste.respostas);
      await salvarPlano(ajuste.plano).catch(() => {});
      await registrarFimDeTreino(t!.sessaoId, fimDeTreino, ajuste.respostas).catch(() => {});
    }
    await atualizarSessao(t!.sessaoId, { status: 'concluido' });
    gravarTreinoAtivo(null);
    setSalvando(false);
    setFechando(false);
    setFim(notas);
  }

  const decorrido = (agora - t.inicio) / 1000;
  const feitos = t.itens.filter((it, i) => t.feitas[i] >= it.series).length;

  return (
    <div className="ao-vivo-tela">
      <header className="topo-treino">
        <button className="voltar" onClick={() => nav('/')}>‹</button>
        <div>
          <b>Treino {t.codigo} · {t.nome}</b>
          <small>{mmss(decorrido)} · {feitos} de {t.itens.length} exercícios</small>
        </div>
      </header>
      <div className="progresso"><div style={{ width: `${(feitos / t.itens.length) * 100}%` }} /></div>

      <details className="mudancas">
        <summary>O que mudou hoje</summary>
        <ul>{t.mudancas.map((m, i) => <li key={i}>{m}</li>)}</ul>
      </details>

      {t.itens.map((it, i) => {
        const e = POR_ID[it.exercicioId];
        if (!e) return null;
        const novoBloco = i === 0 || POR_ID[t.itens[i - 1].exercicioId]?.bloco !== e.bloco;
        const cabecalho = novoBloco ? <h3 className="bloco">{e.bloco}</h3> : null;
        const completo = t.feitas[i] >= it.series;
        const expandido = aberto === i || (aberto === null && i === atual);
        const alvo = e.tipo === 'tempo' ? mmss(it.alvo) : `${it.alvo} reps`;
        const rodando = cronometro?.idx === i;

        return (
          <div key={i}>
            {cabecalho}
            <div className={`exercicio ${completo ? 'feito' : ''} ${i === atual ? 'atual' : ''}`}>
              <button className="exercicio-topo" onClick={() => setAberto(expandido ? -1 : i)}>
                <span className="check">{completo ? '✓' : i + 1}</span>
                <span className="exercicio-nome">
                  <b>{e.nome}</b>
                  <small>{it.series}x {alvo}{t.cargas[i] > 0 ? ` · ${t.cargas[i]} kg` : ''}</small>
                </span>
              </button>

              {expandido && (
                <div className="exercicio-corpo">
                  <VideoExercicio e={e} youtubeId={videos[e.id]} aoMudar={(v) => setVideos((x) => { const n = { ...x }; if (v) n[e.id] = v; else delete n[e.id]; return n; })} />
                  <p className="dica">{e.dica}</p>
                  {it.porQue && <p className="porque">Por que pra você: {it.porQue}</p>}

                  {e.tipo === 'reps' && t.cargas[i] > 0 && (
                    <div className="carga">
                      <button onClick={() => mudarCarga(i, -1)}>−</button>
                      <span>{t.cargas[i]} kg</span>
                      <button onClick={() => mudarCarga(i, 1)}>+</button>
                    </div>
                  )}

                  <div className="series">
                    {Array.from({ length: it.series }, (_, s) => (
                      <button key={s} className={s < t.feitas[i] ? 'serie feita' : 'serie'} disabled={s !== t.feitas[i] || rodando} onClick={() => marcarSerie(i)}>
                        {s < t.feitas[i] ? '✓' : `Série ${s + 1}`}
                      </button>
                    ))}
                  </div>

                  {e.tipo === 'tempo' && !completo && (
                    <button className="botao" disabled={rodando} onClick={() => setCronometro({ idx: i, ate: Date.now() + it.alvo * 1000 })}>
                      {rodando ? mmss((cronometro!.ate - agora) / 1000) : `Iniciar ${mmss(it.alvo)}`}
                    </button>
                  )}

                  {completo && e.bloco === 'Força' && (
                    <div className="feedback">
                      <p>Como foi?</p>
                      <div className="chips">
                        {FEEDBACKS.map((f) => (
                          <button key={f.valor} className={t.feedback[i] === f.valor ? 'chip marcado' : 'chip'} onClick={() => darFeedback(i, f.valor)}>{f.rotulo}</button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}

      <button className="botao" onClick={() => setFechando(true)}>{atual < 0 ? 'Concluir treino' : 'Concluir mesmo assim'}</button>
      <button className="link" onClick={abandonar}>Parar e não contar este treino</button>

      {descansoAte && (
        <div className="descanso">
          <span>Descanso</span>
          <b>{mmss((descansoAte - agora) / 1000)}</b>
          <button onClick={() => setDescansoAte(descansoAte + 15000)}>+15s</button>
          <button onClick={() => setDescansoAte(null)}>Pular</button>
        </div>
      )}
    </div>
  );
}
