import type { Exercicio, Local } from './types.ts';

const TODOS: Local[] = ['academia', 'academia_pequena', 'casa_equip', 'casa_livre'];
const COM_PESO: Local[] = ['academia', 'academia_pequena', 'casa_equip'];
const ACADEMIA: Local[] = ['academia'];
const ACADEMIAS: Local[] = ['academia', 'academia_pequena'];

// Biblioteca revisável de exercícios. A IA só monta treinos com estes IDs.
// Antes de usar de verdade, vale um educador físico revisar "evitarSe" e as dicas.
export const BIBLIOTECA: Exercicio[] = [
  // Aquecimento
  { id: 'bike-leve', nome: 'Bike ou elíptico leve', bloco: 'Aquecimento', tipo: 'tempo', locais: ACADEMIAS, evitarSe: [], padrao: 'aquecimento', dica: 'Ritmo em que dá pra conversar, mas não cantar.', cargaInicial: 0 },
  { id: 'escada-leve', nome: 'Escada leve', bloco: 'Aquecimento', tipo: 'tempo', locais: ACADEMIA, evitarSe: ['joelho'], padrao: 'aquecimento', dica: 'Passos curtos, sem pressa.', cargaInicial: 0 },
  { id: 'polichinelo-marcha', nome: 'Polichinelo e marcha no lugar', bloco: 'Aquecimento', tipo: 'tempo', locais: TODOS, evitarSe: [], padrao: 'aquecimento', dica: 'Alterne 30 s de cada.', cargaInicial: 0 },

  // Mobilidade e ativação
  { id: 'mob-tornozelo-parede', nome: 'Mobilidade de tornozelo na parede', bloco: 'Mobilidade e ativação', tipo: 'tempo', locais: TODOS, evitarSe: [], padrao: 'mob_tornozelo', dica: 'Joelho vai à frente até encostar na parede, calcanhar no chão.', cargaInicial: 0 },
  { id: 'mob-90-90', nome: '90/90 de quadril', bloco: 'Mobilidade e ativação', tipo: 'tempo', locais: TODOS, evitarSe: [], padrao: 'mob_quadril', dica: 'Troque de lado devagar, sem usar as mãos se conseguir.', cargaInicial: 0 },
  { id: 'mob-livro-aberto', nome: 'Livro aberto (rotação torácica)', bloco: 'Mobilidade e ativação', tipo: 'tempo', locais: TODOS, evitarSe: [], padrao: 'mob_toracica', dica: 'Deitada de lado, abra o braço de cima acompanhando com o olhar.', cargaInicial: 0 },
  { id: 'mob-gato-camelo', nome: 'Gato-camelo', bloco: 'Mobilidade e ativação', tipo: 'tempo', locais: TODOS, evitarSe: [], padrao: 'mob_coluna', dica: 'Uma vértebra de cada vez, sem pressa.', cargaInicial: 0 },
  { id: 'equilibrio-alcance', nome: 'Equilíbrio numa perna com alcance', bloco: 'Mobilidade e ativação', tipo: 'tempo', locais: TODOS, evitarSe: [], padrao: 'equilibrio', dica: 'Leve a mão ao chão à frente e volte, sem apoiar o outro pé.', cargaInicial: 0 },
  { id: 'agachamento-profundo-rotacao', nome: 'Agachamento profundo com rotação', bloco: 'Mobilidade e ativação', tipo: 'tempo', locais: TODOS, evitarSe: ['joelho'], padrao: 'mob_geral', dica: 'Fique no fundo e gire o tronco abrindo um braço.', cargaInicial: 0 },
  { id: 'ponte-miniband', nome: 'Ponte de glúteo com miniband', bloco: 'Mobilidade e ativação', tipo: 'reps', locais: TODOS, evitarSe: [], padrao: 'ativacao_gluteo', dica: 'Empurre os joelhos para fora contra o elástico.', cargaInicial: 0 },
  { id: 'wall-slide', nome: 'Deslize de braços na parede', bloco: 'Mobilidade e ativação', tipo: 'reps', locais: TODOS, evitarSe: [], padrao: 'ativacao_ombro', dica: 'Costas e braços colados na parede, suba devagar.', cargaInicial: 0 },

  // Força: inferiores
  { id: 'agachamento-livre', nome: 'Agachamento livre', bloco: 'Força', tipo: 'reps', locais: ACADEMIAS, evitarSe: ['joelho', 'lombar', 'pos_parto'], padrao: 'agachar', dica: 'Desça controlando, coxa paralela ao chão.', cargaInicial: 30 },
  { id: 'agachamento-hack', nome: 'Agachamento no hack', bloco: 'Força', tipo: 'reps', locais: ACADEMIA, evitarSe: ['joelho'], padrao: 'agachar', dica: 'Costas apoiadas o tempo todo.', cargaInicial: 40 },
  { id: 'agachamento-box', nome: 'Agachamento no banco (até 90°)', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: [], padrao: 'agachar', dica: 'Encoste no banco sem relaxar e suba empurrando o chão.', cargaInicial: 12 },
  { id: 'agachamento-goblet', nome: 'Agachamento goblet', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: ['joelho'], padrao: 'agachar', dica: 'Halter colado no peito, cotovelos para dentro dos joelhos.', cargaInicial: 14 },
  { id: 'sentar-levantar', nome: 'Sentar e levantar do banco', bloco: 'Força', tipo: 'reps', locais: TODOS, evitarSe: [], padrao: 'agachar', dica: 'Desça em 3 segundos, suba rápido.', cargaInicial: 0 },
  { id: 'leg-press', nome: 'Leg press 45°', bloco: 'Força', tipo: 'reps', locais: ACADEMIA, evitarSe: [], padrao: 'agachar_maquina', dica: 'Empurre com o calcanhar e não trave o joelho no alto.', cargaInicial: 80 },
  { id: 'stiff-halteres', nome: 'Stiff com halteres', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: ['lombar', 'cotovelo', 'punho'], padrao: 'dobradica', dica: 'Quadril para trás, coluna neutra, halteres rentes à perna.', cargaInicial: 12 },
  { id: 'elevacao-pelvica', nome: 'Elevação pélvica', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: [], padrao: 'ponte', dica: 'Segure 1 segundo no alto apertando o glúteo.', cargaInicial: 40 },
  { id: 'elevacao-pelvica-unilateral', nome: 'Elevação pélvica unilateral', bloco: 'Força', tipo: 'reps', locais: TODOS, evitarSe: [], padrao: 'ponte', dica: 'Quadril alinhado, sem girar.', cargaInicial: 0 },
  { id: 'afundo-bulgaro', nome: 'Afundo búlgaro com halteres', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: ['joelho', 'cotovelo', 'punho'], padrao: 'unilateral', dica: 'Tronco levemente inclinado para pegar mais glúteo.', cargaInicial: 8 },
  { id: 'afundo-bulgaro-livre', nome: 'Afundo búlgaro sem peso', bloco: 'Força', tipo: 'reps', locais: TODOS, evitarSe: ['joelho'], padrao: 'unilateral', dica: 'Pé de trás apoiado no sofá ou banco.', cargaInicial: 0 },
  { id: 'step-up', nome: 'Step-up baixo', bloco: 'Força', tipo: 'reps', locais: TODOS, evitarSe: [], padrao: 'unilateral', dica: 'Suba com a perna de cima fazendo a força.', cargaInicial: 0 },
  { id: 'cadeira-flexora', nome: 'Cadeira flexora', bloco: 'Força', tipo: 'reps', locais: ACADEMIA, evitarSe: [], padrao: 'flexora', dica: 'Desça devagar, em 3 segundos.', cargaInicial: 25 },
  { id: 'abducao-maquina', nome: 'Abdução na máquina', bloco: 'Força', tipo: 'reps', locais: ACADEMIA, evitarSe: [], padrao: 'abducao', dica: 'Tronco levemente à frente.', cargaInicial: 35 },
  { id: 'abducao-miniband', nome: 'Abdução deitada com miniband', bloco: 'Força', tipo: 'reps', locais: TODOS, evitarSe: [], padrao: 'abducao', dica: 'Quadril parado, só a perna sobe.', cargaInicial: 0 },

  // Força: superiores
  { id: 'remada-maquina', nome: 'Remada sentada na máquina', bloco: 'Força', tipo: 'reps', locais: ACADEMIA, evitarSe: [], padrao: 'puxar_h', dica: 'Puxe com as costas, ombros longe da orelha.', cargaInicial: 30 },
  { id: 'remada-halter', nome: 'Remada unilateral com halter', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: ['lombar'], padrao: 'puxar_h', dica: 'Mão e joelho apoiados no banco, cotovelo rente ao corpo.', cargaInicial: 10 },
  { id: 'remada-elastico', nome: 'Remada com elástico', bloco: 'Força', tipo: 'reps', locais: ['academia_pequena', 'casa_equip', 'casa_livre'], evitarSe: [], padrao: 'puxar_h', dica: 'Elástico preso na porta, puxe até a linha do umbigo.', cargaInicial: 0 },
  { id: 'puxada-frente', nome: 'Puxada na frente, pegada neutra', bloco: 'Força', tipo: 'reps', locais: ACADEMIA, evitarSe: [], padrao: 'puxar_v', dica: 'Puxe até o queixo, sem balançar o tronco.', cargaInicial: 30 },
  { id: 'supino-halteres', nome: 'Supino com halteres, pegada neutra', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: ['ombro'], padrao: 'empurrar_h', dica: 'Desça até os cotovelos passarem um pouco do banco.', cargaInicial: 10 },
  { id: 'flexao-inclinada', nome: 'Flexão inclinada no banco', bloco: 'Força', tipo: 'reps', locais: TODOS, evitarSe: ['punho'], padrao: 'empurrar_h', dica: 'Corpo em linha reta, quanto mais alto o apoio, mais fácil.', cargaInicial: 0 },
  { id: 'desenvolvimento-halteres', nome: 'Desenvolvimento com halteres sentada', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: ['ombro'], padrao: 'empurrar_v', dica: 'Suba sem arquear a lombar.', cargaInicial: 6 },
  { id: 'elevacao-lateral', nome: 'Elevação lateral', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: [], padrao: 'ombro_isolado', dica: 'Suba até a linha do ombro, cotovelo levemente dobrado.', cargaInicial: 4 },
  { id: 'rosca-martelo', nome: 'Rosca martelo', bloco: 'Força', tipo: 'reps', locais: COM_PESO, evitarSe: ['cotovelo'], padrao: 'biceps', dica: 'Cotovelos parados ao lado do corpo.', cargaInicial: 6 },
  { id: 'triceps-corda', nome: 'Tríceps na polia com corda', bloco: 'Força', tipo: 'reps', locais: ACADEMIA, evitarSe: ['cotovelo'], padrao: 'triceps', dica: 'Abra a corda no final do movimento.', cargaInicial: 15 },

  // Core
  { id: 'dead-bug', nome: 'Dead bug', bloco: 'Core', tipo: 'reps', locais: TODOS, evitarSe: [], padrao: 'core_anti_ext', dica: 'Lombar colada no chão o tempo todo.', cargaInicial: 0 },
  { id: 'pallof-cabo', nome: 'Pallof press no cabo', bloco: 'Core', tipo: 'reps', locais: ACADEMIA, evitarSe: [], padrao: 'core_anti_rot', dica: 'Não deixe o tronco girar.', cargaInicial: 10 },
  { id: 'pallof-elastico', nome: 'Pallof press com elástico', bloco: 'Core', tipo: 'reps', locais: ['academia_pequena', 'casa_equip', 'casa_livre'], evitarSe: [], padrao: 'core_anti_rot', dica: 'Não deixe o tronco girar.', cargaInicial: 0 },
  { id: 'prancha', nome: 'Prancha', bloco: 'Core', tipo: 'tempo', locais: TODOS, evitarSe: ['pos_parto'], padrao: 'core_anti_ext', dica: 'Quadril alinhado, glúteo contraído.', cargaInicial: 0 },
  { id: 'respiracao-360', nome: 'Respiração 360° com ativação do transverso', bloco: 'Core', tipo: 'reps', locais: TODOS, evitarSe: [], padrao: 'core_resp', dica: 'Solte o ar puxando o umbigo para dentro, sem prender a respiração.', cargaInicial: 0 },

  // Desaquecimento
  { id: 'alongamento-quadril', nome: 'Alongamento de quadril e posterior', bloco: 'Desaquecimento', tipo: 'tempo', locais: TODOS, evitarSe: ['hipermobilidade'], padrao: 'volta_calma', dica: 'Respire fundo e solte devagar.', cargaInicial: 0 },
  { id: 'respiracao-diafragmatica', nome: 'Respiração diafragmática', bloco: 'Desaquecimento', tipo: 'tempo', locais: TODOS, evitarSe: [], padrao: 'volta_calma', dica: 'Mão na barriga, ela sobe na inspiração.', cargaInicial: 0 },
];

export const POR_ID: Record<string, Exercicio> = Object.fromEntries(BIBLIOTECA.map((e) => [e.id, e]));

export function exercicio(id: string): Exercicio {
  const e = POR_ID[id];
  if (!e) throw new Error(`Exercício desconhecido: ${id}`);
  return e;
}
