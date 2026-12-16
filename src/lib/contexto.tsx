import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Plano, Respostas } from '../dominio/types.ts';
import { carregarTudo, detectarServidor, type Perfil } from './dados.ts';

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
    const tudo = await carregarTudo();
    setPerfil(tudo.perfil);
    setRespostas(tudo.respostas);
    setPlano(tudo.plano);
    setCarregando(false);
  }, []);

  useEffect(() => {
    detectarServidor().then(recarregar);
  }, [recarregar]);

  return <Ctx.Provider value={{ carregando, perfil, respostas, plano, recarregar, setPlano }}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp fora do ProvedorApp');
  return c;
}
