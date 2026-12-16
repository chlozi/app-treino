// Todas as rotas /api/* caem aqui. A lógica fica em servidor/api.ts.
import { atender, type Env } from '../../servidor/api.ts';

export const onRequest: PagesFunction<Env> = ({ request, env }) => atender(request, env);
