import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PERGUNTAS, type Pergunta } from '../dominio/perguntas.ts';
import type { Local, Plano, Respostas } from '../dominio/types.ts';
import InstalarApp from '../componentes/InstalarApp.tsx';
import { useApp } from '../lib/contexto.tsx';
import { gerarPlano, modoDemo } from '../lib/dados.ts';

type Valores = Record<string, string | string[]>;

function paraValores(r: Respostas | null): Valores {
  if (!r) return {};
  const acompanhar = [...(r.acompanharCiclo ? ['ciclo'] : []), ...(r.oura ? ['oura'] : [])];
  return {
    objetivos: r.objetivos, nivel: r.nivel, locais: r.locais, dias: String(r.dias), minutos: String(r.minutos),
    dores: r.dores, doresOutro: r.doresOutro, historico: r.historico, historicoOutro: r.historicoOutro,
    mobilidade: r.mobilidade, ciclo: r.ciclo, acompanhar: acompanhar.length ? acompanhar : ['agora_nao'],
    sono: r.sono, historia: r.historia,
  };
}

function paraRespostas(v: Valores): Respostas {
  const lista = (k: string) => (Array.isArray(v[k]) ? (v[k] as string[]) : []);
  const texto = (k: string) => (typeof v[k] === 'string' ? (v[k] as string) : '');
  const acompanhar = lista('acompanhar');
  return {
    objetivos: lista('objetivos').length ? lista('objetivos') : ['Hipertrofia e definição'],
    nivel: texto('nivel') || 'iniciante',
    locais: (lista('locais').length ? lista('locais') : ['academia']) as Local[],
    dias: Number(texto('dias')) || 3,
    minutos: Number(texto('minutos')) || 45,
    dores: lista('dores'), doresOutro: texto('doresOutro').trim(),
    historico: lista('historico'), historicoOutro: texto('historicoOutro').trim(),
    mobilidade: lista('mobilidade'),
    ciclo: texto('ciclo'),
    acompanharCiclo: acompanhar.includes('ciclo'),
    oura: acompanhar.includes('oura'),
    sono: texto('sono') || 'medio',
    historia: texto('historia').trim(),
  };
}

function respondida(p: Pergunta, v: Valores) {
  if (p.tipo === 'texto') return true;
  const x = v[p.chave];
  return Array.isArray(x) ? x.length > 0 : !!x;
}

export default function Questionario() {
  const { respostas, setPlano, recarregar } = useApp();
  const nav = useNavigate();
  const [passo, setPasso] = useState(0);
  const [v, setV] = useState<Valores>(() => paraValores(respostas));
  const [gerando, setGerando] = useState(false);
  const [resultado, setResultado] = useState<Plano | null>(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  const p = PERGUNTAS[passo];

  function marcar(valor: string) {
    if (p.tipo === 'uma') return setV({ ...v, [p.chave]: valor });
    const atual = (v[p.chave] as string[] | undefined) ?? [];
    let novo: string[];
    if (atual.includes(valor)) novo = atual.filter((x) => x !== valor);
    else if (p.exclusivos?.includes(valor)) novo = [valor];
    else {
      novo = [...atual.filter((x) => !p.exclusivos?.includes(x)), valor];
      if (p.max && novo.length > p.max) novo = novo.slice(novo.length - p.max);
    }
    setV({ ...v, [p.chave]: novo });
  }

  async function terminar() {
    setGerando(true);
    setErro('');
    try {
      const { plano, aviso } = await gerarPlano(paraRespostas(v));
      setAviso(aviso ?? null);
      setPlano(plano);
      setResultado(plano);
      await recarregar();
    } catch (e) {
      setErro((e as Error).message);
    }
    setGerando(false);
  }

  if (gerando) {
    return (
      <div className="centro">
        <div className="pulso" />
        <h2>{modoDemo ? 'Montando seu plano…' : 'A IA está montando seu plano…'}</h2>
        <p className="sub">Lendo seu histórico, escolhendo exercícios seguros pra você e ajustando o volume. Leva até um minuto.</p>
      </div>
    );
  }

  if (resultado) {
    return (
      <div>
        <h1>Seu plano está pronto</h1>
        <div className="cartao">
          <h3>O que eu entendi de você</h3>
          <ul>{resultado.entendimento.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </div>
        <div className="cartao">
          <h3>Como montei</h3>
          <ul>{resultado.comoMontei.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </div>
        <div className="cartao">
          <h3>Sua rotina</h3>
          {resultado.treinos.map((t) => <p key={t.codigo}><b>Treino {t.codigo}</b> · {t.nome} · {t.itens.length} exercícios</p>)}
        </div>
        {resultado.geradoPor === 'regras' && !modoDemo && <p className="nota">{aviso ?? 'A IA não respondeu agora, então montei pelas regras do app. Dá pra refazer depois em Meu plano.'}</p>}
        {!modoDemo && <InstalarApp />}
        <button className="botao" onClick={() => nav('/')}>Começar</button>
      </div>
    );
  }

  const selecionados = Array.isArray(v[p.chave]) ? (v[p.chave] as string[]) : [v[p.chave] as string];
  const ultimo = passo === PERGUNTAS.length - 1;

  return (
    <div className="quiz">
      <div className="progresso"><div style={{ width: `${((passo + 1) / PERGUNTAS.length) * 100}%` }} /></div>
      <p className="secao">{p.secao} · {passo + 1} de {PERGUNTAS.length}</p>
      <h1>{p.titulo}</h1>
      <p className="sub">{p.dica}</p>

      {p.tipo === 'texto' ? (
        <textarea rows={7} value={(v[p.chave] as string) ?? ''} placeholder={p.exemplo} onChange={(e) => setV({ ...v, [p.chave]: e.target.value })} />
      ) : (
        <div className="opcoes">
          {p.opcoes!.map((o) => (
            <button key={o.valor} className={selecionados.includes(o.valor) ? 'opcao marcada' : 'opcao'} onClick={() => marcar(o.valor)}>
              <span>{o.rotulo}</span>
              {o.detalhe && <small>{o.detalhe}</small>}
            </button>
          ))}
        </div>
      )}

      {p.outro && (
        <div className="outro">
          <label>{p.outro.rotulo}</label>
          <input value={(v[p.outro.chave] as string) ?? ''} placeholder={p.outro.exemplo} onChange={(e) => setV({ ...v, [p.outro!.chave]: e.target.value })} />
        </div>
      )}

      {erro && <p className="erro">{erro}</p>}
      <div className="rodape">
        {passo > 0 && <button className="botao secundario" onClick={() => setPasso(passo - 1)}>Voltar</button>}
        <button className="botao" disabled={!respondida(p, v)} onClick={() => (ultimo ? terminar() : setPasso(passo + 1))}>
          {ultimo ? 'Montar meu plano' : 'Próxima'}
        </button>
      </div>
    </div>
  );
}
