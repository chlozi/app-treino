import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BIBLIOTECA, POR_ID } from '../../dominio/biblioteca.ts';
import { LOCAIS } from '../../dominio/perguntas.ts';
import type { Bloco, ItemTreino, Plano } from '../../dominio/types.ts';
import { dadosDaAluna, salvarPlanoDaAluna, type DadosAluna } from '../../lib/dados.ts';

const BLOCOS: Bloco[] = ['Aquecimento', 'Mobilidade e ativação', 'Força', 'Core', 'Desaquecimento'];
const SENSACAO = { leve: 'Leve demais', no_ponto: 'No ponto', pesado: 'Pesado demais' };
const FEEDBACK = { facil: 'fácil', no_ponto: 'no ponto', dificil: 'difícil', dor: 'dor' };
const rotuloLocal = (v: string) => LOCAIS.find((l) => l.valor === v)?.rotulo ?? v;

function data(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

function Numero({ valor, rotulo, passo = 1, mudar }: { valor: number; rotulo: string; passo?: number; mudar: (n: number) => void }) {
  return (
    <label className="numero">
      <small>{rotulo}</small>
      <input type="number" inputMode="decimal" step={passo} min={0} value={valor} onChange={(e) => mudar(Number(e.target.value))} />
    </label>
  );
}

export default function Aluna() {
  const { id = '' } = useParams();
  const [dados, setDados] = useState<DadosAluna | null>(null);
  const [plano, setPlano] = useState<Plano | null>(null);
  const [mudou, setMudou] = useState(false);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);

  useEffect(() => {
    dadosDaAluna(id).then((d) => {
      setDados(d);
      setPlano(d.plano ? structuredClone(d.plano) : null);
    }).catch((e) => setErro((e as Error).message));
  }, [id]);

  if (erro) return <><Link to="/" className="link">‹ Alunas</Link><p className="nota">{erro}</p></>;
  if (!dados) return <p>Carregando…</p>;
  const nome = dados.aluna.nome.split(' ')[0];
  const s = dados.sobre;

  function mexer(t: number, f: (itens: ItemTreino[]) => ItemTreino[]) {
    setPlano((p) => p && { ...p, treinos: p.treinos.map((tr, i) => (i === t ? { ...tr, itens: f(tr.itens) } : tr)) });
    setMudou(true);
    setMsg('');
  }

  async function salvar() {
    if (!plano) return;
    setSalvando(true);
    setMsg('');
    try {
      setPlano(await salvarPlanoDaAluna(id, plano));
      setMudou(false);
      setMsg(`Salvo. ${nome} já vê o plano novo.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
    setSalvando(false);
  }

  return (
    <>
      <Link to="/" className="link">‹ Alunas</Link>
      <h1>{dados.aluna.nome}</h1>

      {s && (
        <div className="cartao">
          <p><b>Objetivos:</b> {s.objetivos.join(', ') || '—'}</p>
          <p><b>Nível:</b> {s.nivel} · {s.dias}x por semana · {s.minutos} min</p>
          <p><b>Onde treina:</b> {s.locais.map(rotuloLocal).join(', ')}</p>
          <p><b>Dores:</b> {[...s.dores, s.doresOutro].filter(Boolean).join(', ') || 'nenhuma'}</p>
          <p><b>Histórico do corpo:</b> {[...s.historico, s.historicoOutro].filter(Boolean).join(', ') || '—'}</p>
          {s.mobilidade.length > 0 && <p><b>Mobilidade:</b> {s.mobilidade.join(', ')}</p>}
          <p className="nota">Ciclo, Oura e o que ela contou pra coach ficam só com ela.</p>
        </div>
      )}

      <h3>Plano</h3>
      {!plano && <p className="nota">{nome} ainda não tem plano. Ela precisa responder o questionário primeiro.</p>}
      {plano?.treinos.map((t, ti) => (
        <div key={t.codigo} className="cartao editor-treino">
          <button className="linha-treino" onClick={() => setAberto(aberto === t.codigo ? null : t.codigo)}>
            <span><b>Treino {t.codigo}</b> · {t.nome}</span>
            <small>{t.itens.length} exercícios {aberto === t.codigo ? '▲' : '▼'}</small>
          </button>
          {aberto === t.codigo && t.itens.map((it, ii) => {
            const e = POR_ID[it.exercicioId];
            return (
              <div key={ii} className="editor-item">
                <select value={it.exercicioId} onChange={(ev) => mexer(ti, (l) => l.map((x, k) => (k === ii ? { ...x, exercicioId: ev.target.value, porQue: '' } : x)))}>
                  {BLOCOS.map((b) => (
                    <optgroup key={b} label={b}>
                      {BIBLIOTECA.filter((x) => x.bloco === b).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                    </optgroup>
                  ))}
                </select>
                <div className="editor-numeros">
                  <Numero rotulo="Séries" valor={it.series} mudar={(n) => mexer(ti, (l) => l.map((x, k) => (k === ii ? { ...x, series: n } : x)))} />
                  <Numero rotulo={e?.tipo === 'tempo' ? 'Segundos' : 'Reps'} valor={it.alvo} mudar={(n) => mexer(ti, (l) => l.map((x, k) => (k === ii ? { ...x, alvo: n } : x)))} />
                  <Numero rotulo="Carga kg" passo={0.5} valor={it.cargaKg} mudar={(n) => mexer(ti, (l) => l.map((x, k) => (k === ii ? { ...x, cargaKg: n } : x)))} />
                  <Numero rotulo="Descanso s" passo={5} valor={it.descansoSeg} mudar={(n) => mexer(ti, (l) => l.map((x, k) => (k === ii ? { ...x, descansoSeg: n } : x)))} />
                </div>
                <div className="editor-acoes">
                  <button className="chip" disabled={ii === 0} onClick={() => mexer(ti, (l) => { const c = [...l]; [c[ii - 1], c[ii]] = [c[ii], c[ii - 1]]; return c; })}>Subir</button>
                  <button className="chip" onClick={() => mexer(ti, (l) => l.filter((_, k) => k !== ii))}>Tirar</button>
                </div>
              </div>
            );
          })}
          {aberto === t.codigo && <button className="link" onClick={() => mexer(ti, (l) => [...l, { exercicioId: BIBLIOTECA.find((x) => x.bloco === 'Força')!.id, series: 3, alvo: 10, descansoSeg: 60, cargaKg: 0, porQue: '' }])}>
            + Adicionar exercício
          </button>}
        </div>
      ))}
      {plano && (
        <div className="salvar-fixo">
          <button className="botao" disabled={!mudou || salvando} onClick={salvar}>{salvando ? 'Salvando…' : mudou ? 'Salvar plano' : 'Plano salvo'}</button>
          {msg && <p className="nota">{msg}</p>}
        </div>
      )}

      <h3>Treinos feitos</h3>
      {!dados.treinos.length && <p className="nota">Nenhum treino registrado ainda.</p>}
      {dados.treinos.map((t) => {
        const series = dados.series.filter((x) => x.treino_id === t.id);
        const feitos = [...new Set(series.map((x) => x.exercicio_id))];
        const fb = (ex: string) => dados.feedbacks.filter((f) => f.treino_id === t.id && f.exercicio_id === ex).at(-1)?.feedback;
        const dores: string[] = t.dores ? JSON.parse(t.dores) : [];
        return (
          <div key={t.id} className="cartao">
            <p><b>{data(t.iniciado_em)} · Treino {t.treino_codigo}</b> · {rotuloLocal(t.local)}{t.status === 'treinando' ? ' · treinando agora' : ''}</p>
            {t.sensacao && <p>Sensação: <b>{SENSACAO[t.sensacao]}</b>{dores.length ? ` · dor: ${dores.join(', ')}` : ''}</p>}
            {t.comentario && <p className="nota">“{t.comentario}”</p>}
            <ul className="historico-series">
              {feitos.map((ex) => {
                const ss = series.filter((x) => x.exercicio_id === ex);
                const carga = Math.max(0, ...ss.map((x) => x.carga_kg ?? 0));
                const alvo = ss.map((x) => x.reps ?? (x.segundos ? `${x.segundos}s` : '')).filter(Boolean).join('/');
                const f = fb(ex);
                return (
                  <li key={ex}>
                    {POR_ID[ex]?.nome ?? ex}: {ss.length}x {alvo}{carga ? ` · ${carga} kg` : ''}{f ? ` · ${FEEDBACK[f]}` : ''}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}
