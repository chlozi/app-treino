import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { adaptarTreino, diaDoCiclo } from '../dominio/adaptar.ts';
import { POR_ID } from '../dominio/biblioteca.ts';
import { LOCAIS } from '../dominio/perguntas.ts';
import type { CheckIn as TipoCheckIn, Local } from '../dominio/types.ts';
import { useApp } from '../lib/contexto.tsx';
import { iniciarSessao, prontidaoOura, ultimaMenstruacao } from '../lib/dados.ts';
import { gravarTreinoAtivo } from '../lib/treinoAtivo.ts';

const TEMPOS = [20, 30, 45, 60, 75];

export default function CheckIn() {
  const { codigo } = useParams();
  const { plano, respostas, perfil } = useApp();
  const nav = useNavigate();
  const treino = plano?.treinos.find((t) => t.codigo === codigo);
  const [local, setLocal] = useState<Local>(respostas?.locais[0] ?? 'academia');
  const [minutos, setMinutos] = useState(respostas?.minutos ?? 45);
  const [energia, setEnergia] = useState<TipoCheckIn['energia']>('normal');
  const [oura, setOura] = useState('');
  const [ouraAutomatico, setOuraAutomatico] = useState(false);
  const [dia, setDia] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (respostas?.acompanharCiclo) ultimaMenstruacao().then((d) => setDia(diaDoCiclo(d)));
  }, [respostas]);

  useEffect(() => {
    prontidaoOura().then((p) => {
      if (!p) return;
      setOura(String(p.score));
      setOuraAutomatico(true);
    });
  }, []);

  const doDia = useMemo(() => {
    if (!treino || !respostas) return null;
    const prontidao = oura ? Number(oura) : null;
    return adaptarTreino(treino, { local, minutos, energia, diaDoCiclo: dia, prontidaoOura: prontidao }, respostas);
  }, [treino, respostas, local, minutos, energia, dia, oura]);

  if (!treino || !doDia || !perfil) return <p>Treino não encontrado.</p>;

  // Os locais que ela marcou vêm primeiro.
  const locais = [...LOCAIS].sort((a, b) => Number(respostas!.locais.includes(b.valor)) - Number(respostas!.locais.includes(a.valor)));

  async function comecar() {
    setOcupado(true);
    const sessaoId = await iniciarSessao(perfil!, treino!.codigo, treino!.nome, local, doDia!.itens.length);
    gravarTreinoAtivo({
      sessaoId, codigo: treino!.codigo, nome: treino!.nome, local, itens: doDia!.itens, mudancas: doDia!.mudancas,
      feitas: doDia!.itens.map(() => 0), cargas: doDia!.itens.map((i) => i.cargaKg), feedback: doDia!.itens.map(() => null),
      inicio: Date.now(),
    });
    nav('/treino');
  }

  return (
    <div>
      <button className="voltar" onClick={() => nav(-1)}>‹ Voltar</button>
      <h1>Treino {treino.codigo} de hoje</h1>
      <p className="sub">Conta como você está e o treino da rotina se ajusta.</p>

      <h3>Onde você vai treinar?</h3>
      <div className="chips">
        {locais.map((l) => (
          <button key={l.valor} className={local === l.valor ? 'chip marcado' : 'chip'} onClick={() => setLocal(l.valor)}>{l.rotulo}</button>
        ))}
      </div>

      <h3>Quanto tempo você tem?</h3>
      <div className="chips">
        {TEMPOS.map((t) => (
          <button key={t} className={minutos === t ? 'chip marcado' : 'chip'} onClick={() => setMinutos(t)}>{t} min</button>
        ))}
      </div>

      <h3>Como está sua energia?</h3>
      <div className="chips">
        {(['baixa', 'normal', 'alta'] as const).map((e) => (
          <button key={e} className={energia === e ? 'chip marcado' : 'chip'} onClick={() => setEnergia(e)}>{e[0].toUpperCase() + e.slice(1)}</button>
        ))}
      </div>

      {(respostas?.oura || ouraAutomatico) && (
        <>
          <h3>Prontidão do Oura hoje {ouraAutomatico ? '(veio do seu Oura)' : '(opcional)'}</h3>
          <input inputMode="numeric" value={oura} onChange={(e) => setOura(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="Ex.: 82" />
        </>
      )}

      <div className="cartao">
        <h3>O que muda hoje</h3>
        <ul>{doDia.mudancas.map((m, i) => <li key={i}>{m}</li>)}</ul>
        <p className="nota">{doDia.itens.length} exercícios: {doDia.itens.map((i) => POR_ID[i.exercicioId]?.nome).join(', ')}.</p>
      </div>

      <button className="botao" disabled={ocupado} onClick={comecar}>Começar treino</button>
    </div>
  );
}
