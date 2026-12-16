# Treino das Amigas

App de treino no celular para um grupo de amigas: cada uma tem um plano montado por IA a partir de um questionário, faz o treino com cronômetro e séries numa lista, e o grupo vê quem está treinando agora.

Custo: só a IA (Claude). Todo o resto roda em planos gratuitos.

## O que já tem

- Questionário completo (objetivos, nível, onde treina, dias, tempo, dores, histórico, teste de mobilidade, ciclo, sono e a história do corpo em texto livre).
- Plano montado pela IA, que só pode escolher exercícios de uma biblioteca revisada. Depois, regras fixas de segurança conferem tudo (ex.: joelho operado nunca recebe agachamento livre). Se a IA falhar, o plano sai pelas regras.
- Check-in do dia: onde vai treinar, quanto tempo tem, energia, dia do ciclo e prontidão do Oura. O treino da rotina se adapta.
- Treino ao vivo em lista, com séries, carga, cronômetro, descanso e feedback por exercício (fácil, no ponto, difícil, doeu). O próximo treino se ajusta.
- Painel das amigas em tempo real, com "mandar força".
- Coach IA com o contexto de cada uma.
- Registro do ciclo dentro do app ("Menstruei hoje").
- Feedback do app, visível para o grupo.
- Instalável no celular (PWA): no iPhone, Safari > Compartilhar > Adicionar à Tela de Início.

Sem o Supabase configurado, o app abre em **modo demonstração**: salva só no aparelho e monta o plano sem IA.

## Privacidade

Dados de saúde (respostas, plano, séries, ciclo, conversas com a coach) só a própria pessoa vê, garantido pelas regras do banco (RLS). O grupo vê apenas quem está treinando, o treino feito, as forças e o feedback do app. Cada uma pode apagar a conta e todos os dados em Meu plano.

## Como colocar no ar

### 1. Supabase (banco, login e funções da IA), grátis

1. Crie uma conta em supabase.com e um projeto novo.
2. Em **SQL Editor**, cole e rode o arquivo `supabase/migrations/20261216000000_inicio.sql`.
3. Em **Authentication > Email Templates > Magic Link**, troque o texto para mostrar o código: `Seu código: {{ .Token }}`.
4. Em **Authentication > URL Configuration**, coloque o endereço do app em Site URL.
5. Em **Settings > API**, copie a Project URL e a chave `anon`.

### 2. Chave da IA (Anthropic)

1. Crie uma conta em console.anthropic.com, adicione crédito (US$ 5 a 10 dura bastante para um grupo pequeno) e **defina um limite de gasto mensal**.
2. Crie uma API key.
3. Publique as funções e guarde a chave só no servidor:

```bash
npx supabase login
npx supabase link --project-ref SEU-PROJETO
npx supabase secrets set ANTHROPIC_API_KEY=sua-chave
npx supabase functions deploy gerar-plano
npx supabase functions deploy coach
```

A chave nunca vai para o código nem para o navegador. Cada pessoa pode gerar até 5 planos e mandar 30 mensagens para a coach por dia, para o custo não fugir do controle.

### 3. Publicar o app

O app é publicado no GitHub Pages a cada mudança na branch `main` (arquivo `.github/workflows/publicar.yml`).

Para ligar ao Supabase, em **GitHub > Settings > Secrets and variables > Actions > Variables**, crie:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

e rode o workflow de novo. Esses dois valores são públicos por natureza; a segurança está nas regras do banco.

## Para quem for mexer no código

```bash
npm install
cp .env.example .env.local   # opcional: sem isso, roda em modo demonstração
npm run dev
npx vitest run               # testes das regras de treino e segurança
npm run build
```

- `supabase/functions/_shared/`: regras do treino, usadas pelo app e pelo servidor (biblioteca de exercícios, regras de segurança, planejador, adaptação do dia).
- `supabase/functions/gerar-plano` e `coach`: chamadas à IA (modelo `claude-opus-5-5`).
- `src/telas/`: telas do app. `src/lib/dados.ts`: acesso ao banco e modo demonstração.

## Próximas etapas

- Vídeos dos exercícios (YouTube não listado, campo `video` na biblioteca).
- Conexão automática com o Oura.
- Notificação quando uma amiga começa a treinar.
