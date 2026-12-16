import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../lib/contexto.tsx';
import { apagarConvite, criarConvite, listarConvites, type Convite, type Membro } from '../lib/dados.ts';

function situacao(c: Convite) {
  if (c.usadoEm) return c.tipo === 'entrar' ? `usado por ${c.usadoPorNome ?? 'alguém'}` : 'usado';
  if (Date.parse(c.expiraEm) < Date.now()) return 'vencido';
  return 'esperando';
}

export default function Convites() {
  const { perfil } = useApp();
  const [lista, setLista] = useState<Convite[]>([]);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [para, setPara] = useState('');
  const [novo, setNovo] = useState<{ codigo: string; tipo: Convite['tipo'] } | null>(null);
  const [quemEsqueceu, setQuemEsqueceu] = useState('');
  const [msg, setMsg] = useState('');

  const carregar = useCallback(() => {
    if (perfil?.souDona) listarConvites().then((r) => {
      setLista(r.convites);
      setMembros(r.membros.filter((m) => m.id !== perfil.id));
    }).catch(() => {});
  }, [perfil]);
  useEffect(() => {
    carregar();
  }, [carregar]);

  if (!perfil?.souDona) return null;
  const link = location.origin + location.pathname;

  async function gerar(tipo: Convite['tipo']) {
    setMsg('');
    try {
      const codigo = await criarConvite(para.trim(), tipo, tipo === 'nova_senha' ? quemEsqueceu : undefined);
      setNovo({ codigo, tipo });
      setPara('');
      carregar();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function compartilhar(codigo: string, tipo: Convite['tipo']) {
    const texto = tipo === 'entrar'
      ? `Vem treinar com a gente! Abre ${link} , toca em "Tenho um convite" e usa o código ${codigo} (vale uma vez só, por 7 dias).`
      : `Seu código de nova senha do app de treino: ${codigo} (vale uma vez, por 24 horas). Abre ${link} e toca em "Esqueci a senha".`;
    if (navigator.share) await navigator.share({ text: texto }).catch(() => {});
    else {
      await navigator.clipboard.writeText(texto);
      setMsg('Mensagem copiada. É só colar no WhatsApp.');
    }
  }

  return (
    <>
      <h3>Convidar amiga</h3>
      <div className="cartao">
        <label>Para quem é?</label>
        <input value={para} onChange={(e) => setPara(e.target.value)} placeholder="Nome da amiga (só pra você lembrar)" />
        <button className="botao" onClick={() => gerar('entrar')}>Gerar convite</button>
        {novo && (
          <div className="convite-novo">
            <small>{novo.tipo === 'entrar' ? 'Convite' : 'Código de nova senha'}</small>
            <b className="codigo grande">{novo.codigo}</b>
            <button className="botao claro" onClick={() => compartilhar(novo.codigo, novo.tipo)}>Mandar pra ela</button>
          </div>
        )}
        {msg && <p className="nota">{msg}</p>}
        <p className="nota">Cada código entra uma pessoa só e vence em 7 dias.</p>
      </div>

      {membros.length > 0 && (
        <div className="cartao">
          <label>Alguém esqueceu a senha?</label>
          <div className="chips">
            {membros.map((m) => (
              <button key={m.id} className={quemEsqueceu === m.id ? 'chip marcado' : 'chip'} onClick={() => setQuemEsqueceu(m.id)}>{m.nome}</button>
            ))}
          </div>
          <button className="botao secundario" disabled={!quemEsqueceu} onClick={() => gerar('nova_senha')}>Gerar código de nova senha</button>
        </div>
      )}

      {lista.length > 0 && (
        <div className="cartao">
          {lista.map((c) => {
            const s = situacao(c);
            return (
              <div key={c.codigo} className="convite">
                <span><b className="codigo">{c.codigo}</b><small>{c.tipo === 'nova_senha' ? 'Nova senha · ' : ''}{c.para || 'Sem nome'} · {s}</small></span>
                {s === 'esperando' && <button className="chip" onClick={() => compartilhar(c.codigo, c.tipo)}>Mandar</button>}
                {!c.usadoEm && <button className="chip" onClick={async () => { await apagarConvite(c.codigo); carregar(); }}>Apagar</button>}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
