import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Plano, Respostas } from '../../supabase/functions/_shared/types.ts';
import { meuPerfil, meuPlano, minhasRespostas, sb, type Perfil } from './dados.ts';

interface Estado {
  carregando: boolean;
  perfil: Perfil | null;
  respostas: Respostas | null;
  plano: Plano | null;
  recarregar: () => Promise<void>;
  setPlano: (p: Plano) => void;
}

const Ctx = createContext<Estado | null>(null);

export function ProvedorApp({ children }: { children: ReactNode }) {
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [respostas, setRespostas] = useState<Respostas | null>(null);
  const [plano, setPlano] = useState<Plano | null>(null);

  const recarregar = useCallback(async () => {
    const p = await meuPerfil();
    setPerfil(p);
    if (p) {
      const [r, pl] = await Promise.all([minhasRespostas(), meuPlano()]);
      setRespostas(r);
      setPlano(pl);
    } else {
      setRespostas(null);
      setPlano(null);
    }
    setCarregando(false);
  }, []);

  useEffect(() => {
    recarregar();
    if (!sb) return;
    const { data } = sb.auth.onAuthStateChange((evento) => {
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT') recarregar();
    });
    return () => data.subscription.unsubscribe();
  }, [recarregar]);

  return <Ctx.Provider value={{ carregando, perfil, respostas, plano, recarregar, setPlano }}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp fora do ProvedorApp');
  return c;
}
