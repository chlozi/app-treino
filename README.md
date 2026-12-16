# Treino das Amigas

App de treino no celular para um grupo de amigas: cada uma tem um plano montado por IA a partir de um questionário, faz o treino com cronômetro e séries numa lista, e o grupo vê quem está treinando agora.

Roda inteiro no Cloudflare, no plano grátis: Pages + Functions + banco D1 + IA do Workers AI (modelo Llama 3.3 70B, dentro da cota grátis de 10 mil neurons por dia). Não precisa de chave de IA nem de cartão.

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

Passou do limite, o plano sai pelas regras do app e a coach avisa que volta depois. Dá pra mudar com as variáveis `LIMITE_PLANOS_DIA`, `LIMITE_PLANOS_MES`, `LIMITE_COACH_DIA` e `LIMITE_COACH_MES` no Cloudflare. Um plano gasta uns 800 neurons e uma mensagem da coach uns 150, então a cota grátis diária dá para uns 10 planos ou 60 mensagens por dia no grupo todo. Se a cota acabar, o plano sai pelas regras e a coach pede pra tentar no dia seguinte (no plano grátis do Workers não há cobrança extra).

## Privacidade

Dados de saúde (respostas, plano, séries, ciclo, conversas com a coach) só a própria pessoa vê: toda consulta da API é filtrada pela usuária logada. O grupo vê apenas quem está treinando, o treino feito, as forças e o feedback do app. Senhas são guardadas só como hash (PBKDF2), e 10 erros de senha em 15 minutos bloqueiam novas tentativas. Cada uma pode apagar a conta e todos os dados em Meu plano.

## Como colocar no ar (Cloudflare, grátis)

Tudo está no `wrangler.toml` (banco `DB` e IA `AI`). Com o wrangler logado na conta:

```bash
npx wrangler d1 create treino                          # só na primeira vez; ponha o id no wrangler.toml
npx wrangler d1 execute treino --remote --file banco/esquema.sql
npx wrangler pages project create app-treino --production-branch main   # só na primeira vez
npm run build && npx wrangler pages deploy dist --project-name app-treino --branch main
```

Depois, abra o endereço `*.pages.dev`, crie o grupo (você vira a dona) e gere os convites na aba Amigas.

## Para quem for mexer no código

```bash
npm install
npm run dev          # só o app, em modo demonstração (sem API)
npx vitest run       # testes das regras de treino e segurança
npm run build
npm run local        # app + API + banco D1 locais (a IA usa a conta do Cloudflare logada)
```

- `src/dominio/`: regras do treino, usadas pelo app e pelo servidor (biblioteca de exercícios, regras de segurança, planejador, adaptação do dia).
- `servidor/api.ts`: API (login, convites, dados, painel, limites). `servidor/ia.ts`: chamadas à IA (Workers AI), sempre conferidas pelas regras de segurança.
- `functions/api/[[rota]].ts`: liga a API ao Cloudflare Pages.
- `src/telas/`: telas do app. `src/lib/dados.ts`: acesso à API e modo demonstração.
- `banco/esquema.sql`: tabelas do D1.

## Próximas etapas

- Vídeos dos exercícios (YouTube não listado, campo `video` na biblioteca).
- Conexão automática com o Oura.
- Notificação quando uma amiga começa a treinar.
