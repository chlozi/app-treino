import type { Local } from './types.ts';

export interface Opcao {
  valor: string;
  rotulo: string;
  detalhe?: string;
}

export interface Pergunta {
  chave: string;
  secao: string;
  titulo: string;
  dica: string;
  tipo: 'uma' | 'varias' | 'texto';
  max?: number;
  opcoes?: Opcao[];
  /** Valores que desmarcam todos os outros (ex.: "Nenhum"). */
  exclusivos?: string[];
  /** Campo de texto livre opcional abaixo das opções. */
  outro?: { chave: string; rotulo: string; exemplo: string };
  exemplo?: string;
}

export const LOCAIS: { valor: Local; rotulo: string; detalhe: string }[] = [
  { valor: 'academia', rotulo: 'Academia completa', detalhe: 'Máquinas, barras e halteres' },
  { valor: 'academia_pequena', rotulo: 'Academia pequena', detalhe: 'De prédio: halteres e poucas máquinas' },
  { valor: 'casa_equip', rotulo: 'Em casa com equipamento', detalhe: 'Halteres, elásticos, miniband' },
  { valor: 'casa_livre', rotulo: 'Em casa sem nada', detalhe: 'Só o peso do corpo' },
];

export const PERGUNTAS: Pergunta[] = [
  {
    chave: 'objetivos', secao: 'Objetivos', tipo: 'varias', max: 2,
    titulo: 'O que você mais quer agora?', dica: 'Escolha até 2. A primeira define o estilo do treino.',
    opcoes: [
      { valor: 'Hipertrofia e definição', rotulo: 'Hipertrofia e definição', detalhe: 'Ganhar músculo, mais forma' },
      { valor: 'Emagrecer', rotulo: 'Emagrecer', detalhe: 'Mais ritmo, descansos curtos' },
      { valor: 'Ganhar força', rotulo: 'Ganhar força', detalhe: 'Cargas altas, poucas repetições' },
      { valor: 'Mobilidade e postura', rotulo: 'Mobilidade e postura', detalhe: 'Mexer melhor, menos dor' },
      { valor: 'Saúde e disposição', rotulo: 'Saúde e disposição', detalhe: 'Equilíbrio e constância' },
    ],
  },
  {
    chave: 'nivel', secao: 'Experiência', tipo: 'uma',
    titulo: 'Há quanto tempo você treina musculação?', dica: 'Para acertar volume, técnica e velocidade de progressão.',
    opcoes: [
      { valor: 'iniciante', rotulo: 'Estou começando', detalhe: 'Menos de 6 meses' },
      { valor: 'intermediaria', rotulo: 'Intermediária', detalhe: '6 meses a 2 anos' },
      { valor: 'avancada', rotulo: 'Avançada', detalhe: 'Mais de 2 anos sem parar' },
    ],
  },
  {
    chave: 'locais', secao: 'Onde você treina', tipo: 'varias',
    titulo: 'Onde você costuma treinar?', dica: 'Pode marcar mais de um. No dia do treino você escolhe onde está e o treino se adapta.',
    opcoes: LOCAIS.map((l) => ({ valor: l.valor, rotulo: l.rotulo, detalhe: l.detalhe })),
  },
  {
    chave: 'dias', secao: 'Rotina', tipo: 'uma',
    titulo: 'Quantos dias por semana você consegue treinar?', dica: 'O plano se divide nesses dias.',
    opcoes: [
      { valor: '2', rotulo: '2 dias', detalhe: 'Corpo todo A e B' },
      { valor: '3', rotulo: '3 dias', detalhe: 'Divisão ABC' },
      { valor: '4', rotulo: '4 dias', detalhe: 'Inferior e superior, 2x cada' },
      { valor: '5', rotulo: '5 dias', detalhe: 'Divisão ABCDE' },
    ],
  },
  {
    chave: 'minutos', secao: 'Rotina', tipo: 'uma',
    titulo: 'Quanto tempo você costuma ter por treino?', dica: 'É o padrão da sua rotina. No dia dá pra mudar.',
    opcoes: [
      { valor: '30', rotulo: '30 min' }, { valor: '45', rotulo: '45 min' },
      { valor: '60', rotulo: '60 min' }, { valor: '75', rotulo: '75 min ou mais' },
    ],
  },
  {
    chave: 'dores', secao: 'Histórico do corpo', tipo: 'varias',
    titulo: 'Onde você sente dor hoje ou já se machucou?', dica: 'Marque tudo o que se aplica.',
    exclusivos: ['Nenhum lugar'],
    opcoes: ['Nenhum lugar', 'Joelho', 'Lombar', 'Ombro', 'Quadril', 'Cotovelo', 'Punho', 'Pescoço', 'Tornozelo'].map((v) => ({ valor: v, rotulo: v })),
    outro: { chave: 'doresOutro', rotulo: 'Outro lugar ou detalhe (opcional)', exemplo: 'Ex.: tendinite no cotovelo esquerdo, dói ao esticar o braço' },
  },
  {
    chave: 'historico', secao: 'Histórico do corpo', tipo: 'varias',
    titulo: 'Algum destes faz parte da sua história?', dica: 'Isso muda bastante a escolha dos exercícios.',
    exclusivos: ['Nenhum'],
    opcoes: [
      { valor: 'Nenhum', rotulo: 'Nenhum' },
      { valor: 'Cirurgia ortopédica', rotulo: 'Cirurgia ortopédica', detalhe: 'Menisco, ligamento, ombro...' },
      { valor: 'Hérnia de disco', rotulo: 'Hérnia de disco' },
      { valor: 'Condromalácia', rotulo: 'Condromalácia', detalhe: 'Desgaste atrás da patela' },
      { valor: 'Escoliose', rotulo: 'Escoliose' },
      { valor: 'Gestação ou pós-parto', rotulo: 'Gestação ou pós-parto' },
      { valor: 'Diástase abdominal', rotulo: 'Diástase abdominal' },
      { valor: 'Hipermobilidade', rotulo: 'Hipermobilidade', detalhe: 'Articulações muito flexíveis' },
    ],
    outro: { chave: 'historicoOutro', rotulo: 'Outra coisa? Conta aqui (opcional)', exemplo: 'Ex.: fratura no punho em 2019, labirintite, asma' },
  },
  {
    chave: 'mobilidade', secao: 'Teste de mobilidade', tipo: 'varias',
    titulo: 'Quais destes você consegue fazer agora?', dica: 'Levanta e testa rapidinho. Isso define o seu bloco de mobilidade.',
    exclusivos: ['nenhum'],
    opcoes: [
      { valor: 'maos_no_chao', rotulo: 'Encostar as mãos no chão', detalhe: 'Pernas esticadas' },
      { valor: 'agachar_fundo', rotulo: 'Agachar até o fundo', detalhe: 'Com o calcanhar no chão' },
      { valor: 'maos_costas', rotulo: 'Juntar as mãos atrás das costas', detalhe: 'Uma por cima do ombro, outra por baixo' },
      { valor: 'uma_perna', rotulo: '30 segundos numa perna só', detalhe: 'Sem se apoiar' },
      { valor: 'nenhum', rotulo: 'Nenhum desses' },
    ],
  },
  {
    chave: 'ciclo', secao: 'Ciclo e energia', tipo: 'uma',
    titulo: 'Como está o seu ciclo menstrual?', dica: 'A IA ajusta a intensidade conforme a fase. Opcional.',
    opcoes: ['Regular', 'Irregular', 'Anticoncepcional contínuo', 'Menopausa', 'Prefiro não dizer'].map((v) => ({ valor: v, rotulo: v })),
  },
  {
    chave: 'acompanhar', secao: 'Ciclo e energia', tipo: 'varias',
    titulo: 'Quer que a IA acompanhe seu ciclo e sua recuperação?', dica: 'Assim ela ajusta a intensidade de cada treino sem você precisar contar.',
    exclusivos: ['agora_nao'],
    opcoes: [
      { valor: 'ciclo', rotulo: 'Registrar meu ciclo aqui', detalhe: 'Um toque quando a menstruação vier; a IA prevê as fases' },
      { valor: 'oura', rotulo: 'Conectar o Oura', detalhe: 'Prontidão, sono e temperatura' },
      { valor: 'agora_nao', rotulo: 'Agora não' },
    ],
  },
  {
    chave: 'sono', secao: 'Ciclo e energia', tipo: 'uma',
    titulo: 'Como andam seu sono e seu estresse?', dica: 'Recuperação ruim pede menos volume.',
    opcoes: [
      { valor: 'bem', rotulo: 'Durmo bem, pouco estresse' },
      { valor: 'medio', rotulo: 'Mais ou menos' },
      { valor: 'mal', rotulo: 'Durmo mal ou estresse alto' },
    ],
  },
  {
    chave: 'historia', secao: 'Sua história', tipo: 'texto',
    titulo: 'Conta pra IA a sua história com o corpo',
    dica: 'Lesões, cirurgias, esportes que já fez, o que você ama e o que odeia na academia. Quanto mais detalhe, melhor.',
    exemplo: 'Ex.: Fiz ballet até os 15, operei o menisco do joelho direito em 2022, odeio esteira e amo treino de glúteo...',
  },
];
