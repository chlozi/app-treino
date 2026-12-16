# Treino das Amigas

App de treino no celular para um grupo de amigas: cada uma tem um plano montado por IA a partir de um questionário, faz o treino com cronômetro e séries numa lista, e o grupo vê quem está treinando agora.

Roda inteiro no Cloudflare, no plano grátis (Pages + Functions + banco D1). O único custo é a IA (Claude).

## O que já tem

- **Só entra quem tem convite.** A primeira pessoa cria o grupo e vira a dona. Depois disso, cada amiga precisa de um código de convite de uso único (vale 7 dias), que só a dona gera. Login com usuário e senha; se alguém esquecer, a dona gera um código de nova senha (vale 24 horas).
- Questionário completo (objetivos, nível, onde treina, dias, tempo, dores, histórico, teste de mobilidade, ciclo, sono e a história do corpo em texto livre).
- Plano montado pela IA, que só pode escolher exercícios de uma biblioteca revisada. Depois, regras fixas de segurança conferem tudo (ex.: joelho operado nunca recebe agachamento livre). Se a IA falhar, o plano sai pelas regras.
- Check-in do dia: onde vai treinar, quanto tempo tem, energia, dia do ciclo e prontidão do Oura. O treino da rotina se adapta.
- Treino ao vivo em lista, com séries, carga, cronômetro, descanso e feedback por exercício. O próximo treino se ajusta.
- Painel das amigas (atualiza a cada 15 segundos), com "mandar força".
- Coach IA com o contexto de cada uma.
- Registro do ciclo dentro do app ("Menstruei hoje").
- Feedback do app, visível para o grupo.
- Instalável no celular (PWA): no iPhone, Safari > Compartilhar > Adicionar à Tela de Início.

## Limites de IA

Para o custo não fugir do controle, cada pessoa pode, por padrão:

| | por dia | por mês |
|---|---|---|
| Gerar plano com IA | 3 | 10 |
| Mensagens para a coach | 20 | 100 |

Passou do limite, o plano sai pelas regras do app e a coach avisa que volta depois. Dá pra mudar com as variáveis `LIMITE_PLANOS_DIA`, `LIMITE_PLANOS_MES`, `LIMITE_COACH_DIA` e `LIMITE_COACH_MES` no Cloudflare. Além disso, defina um **limite de gasto mensal** no console da Anthropic: é a trava final.

## Privacidade

Dados de saúde (respostas, plano, séries, ciclo, conversas com a coach) só a própria pessoa vê: toda consulta da API é filtrada pela usuária logada. O grupo vê apenas quem está treinando, o treino feito, as forças e o feedback do app. Senhas são guardadas só como hash (PBKDF2), e 10 erros de senha em 15 minutos bloqueiam novas tentativas. Cada uma pode apagar a conta e todos os dados em Meu plano.

## Como colocar no ar (Cloudflare, grátis)

1. **Banco:** no painel do Cloudflare, **Storage & Databases > D1 > Create**, nome `treino`. Abra o banco, vá em **Console**, cole todo o arquivo [`banco/esquema.sql`](banco/esquema.sql) e rode.
2. **App:** **Workers & Pages > Create > Pages > Connect to Git**, escolha este repositório e use:
   - Framework preset: `None`
   - Build command: `npm run build`
   - Build output directory: `dist`
3. **Ligar o banco ao app:** no projeto do Pages, **Settings > Bindings > Add > D1 database**. Variable name: `DB`, banco: `treino`. Faça um novo deploy (**Deployments > ... > Retry deployment**).
4. **Chave da IA:** em console.anthropic.com, adicione crédito, **defina um limite de gasto mensal** e crie uma API key. No projeto do Pages, **Settings > Variables and Secrets > Add**, tipo **Secret**, nome `ANTHROPIC_API_KEY`. Faça um novo deploy.
5. Abra o endereço `*.pages.dev`, crie o grupo (você vira a dona) e gere os convites na aba Amigas.

A chave da IA nunca vai para o código nem para o navegador.

## Para quem for mexer no código

```bash
npm install
npm run dev          # só o app, em modo demonstração (sem API)
npx vitest run       # testes das regras de treino e segurança
npm run build
npm run local        # app + API + banco D1 locais (precisa de um wrangler.toml local com o D1 "treino")
```

- `src/dominio/`: regras do treino, usadas pelo app e pelo servidor (biblioteca de exercícios, regras de segurança, planejador, adaptação do dia).
- `servidor/api.ts`: API (login, convites, dados, painel, limites). `servidor/ia.ts`: chamadas à IA (modelo `claude-opus-5-5`).
- `functions/api/[[rota]].ts`: liga a API ao Cloudflare Pages.
- `src/telas/`: telas do app. `src/lib/dados.ts`: acesso à API e modo demonstração.
- `banco/esquema.sql`: tabelas do D1.

## Próximas etapas

- Vídeos dos exercícios (YouTube não listado, campo `video` na biblioteca).
- Conexão automática com o Oura.
- Notificação quando uma amiga começa a treinar.
