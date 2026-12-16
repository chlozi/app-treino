-- Banco do app (Cloudflare D1, SQLite). Cole tudo no console do D1 e rode uma vez.
-- Privacidade: dados de saúde (respostas, plano, séries, ciclo, feedback, coach) só a dona lê.
-- A API (functions/api) filtra toda consulta pela usuária logada; o grupo só vê treinos, forças e feedback do app.

CREATE TABLE IF NOT EXISTS usuarias (
  id TEXT PRIMARY KEY,
  usuario TEXT NOT NULL UNIQUE,          -- apelido de login, minúsculo
  nome TEXT NOT NULL,
  senha_hash TEXT NOT NULL,
  senha_sal TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS acessos (       -- sessões de login (guardamos só o hash do token)
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS grupos (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  dona TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS membros (
  grupo_id TEXT NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  entrou_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (grupo_id, user_id)
);

CREATE TABLE IF NOT EXISTS convites (      -- uso único, vencem em 7 dias
  codigo TEXT PRIMARY KEY,
  grupo_id TEXT NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'entrar' CHECK (tipo IN ('entrar', 'nova_senha')),
  para TEXT NOT NULL DEFAULT '',
  para_user TEXT REFERENCES usuarias (id) ON DELETE CASCADE,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expira_em TEXT NOT NULL,
  usado_por TEXT REFERENCES usuarias (id) ON DELETE SET NULL,
  usado_em TEXT
);

CREATE TABLE IF NOT EXISTS respostas (
  user_id TEXT PRIMARY KEY REFERENCES usuarias (id) ON DELETE CASCADE,
  dados TEXT NOT NULL,
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS planos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  plano TEXT NOT NULL,
  ativo INTEGER NOT NULL DEFAULT 1,
  gerado_por TEXT NOT NULL DEFAULT 'regras',
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS planos_user ON planos (user_id, ativo);

CREATE TABLE IF NOT EXISTS ciclo (
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  inicio TEXT NOT NULL,
  PRIMARY KEY (user_id, inicio)
);

CREATE TABLE IF NOT EXISTS coach_mensagens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  papel TEXT NOT NULL CHECK (papel IN ('eu', 'coach')),
  texto TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS coach_user ON coach_mensagens (user_id, criado_em);

CREATE TABLE IF NOT EXISTS treinos (       -- cada treino feito; o resumo aparece para o grupo
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  grupo_id TEXT REFERENCES grupos (id) ON DELETE SET NULL,
  treino_codigo TEXT NOT NULL,
  treino_nome TEXT NOT NULL,
  local TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'treinando' CHECK (status IN ('treinando', 'concluido', 'abandonado')),
  exercicio_atual INTEGER NOT NULL DEFAULT 1,
  total_exercicios INTEGER NOT NULL,
  iniciado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  terminado_em TEXT
);
CREATE INDEX IF NOT EXISTS treinos_grupo ON treinos (grupo_id, iniciado_em);

CREATE TABLE IF NOT EXISTS series_feitas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  treino_id TEXT NOT NULL REFERENCES treinos (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  exercicio_id TEXT NOT NULL,
  serie INTEGER NOT NULL,
  reps INTEGER,
  segundos INTEGER,
  carga_kg REAL,
  feita_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS feedback_exercicio (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  treino_id TEXT NOT NULL REFERENCES treinos (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  exercicio_id TEXT NOT NULL,
  feedback TEXT NOT NULL CHECK (feedback IN ('facil', 'no_ponto', 'dificil', 'dor')),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS forcas (
  treino_id TEXT NOT NULL REFERENCES treinos (id) ON DELETE CASCADE,
  de_user TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (treino_id, de_user)
);

CREATE TABLE IF NOT EXISTS feedback_app (
  id TEXT PRIMARY KEY,
  grupo_id TEXT NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('Ideia', 'Deu errado', 'Gostei')),
  area TEXT NOT NULL,
  texto TEXT NOT NULL CHECK (length(texto) BETWEEN 1 AND 2000),
  status TEXT NOT NULL DEFAULT 'Novo' CHECK (status IN ('Novo', 'Anotado', 'Em andamento', 'Resolvido')),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Tentativas de login, para barrar quem tenta adivinhar senha.
CREATE TABLE IF NOT EXISTS tentativas (
  chave TEXT NOT NULL,
  em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS tentativas_chave ON tentativas (chave, em);

-- Feedback do fim de cada treino (privado). Ajusta o próximo treino e dá contexto para a coach.
CREATE TABLE IF NOT EXISTS feedback_treino (
  treino_id TEXT PRIMARY KEY REFERENCES treinos (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  sensacao TEXT NOT NULL CHECK (sensacao IN ('leve', 'no_ponto', 'pesado')),
  dores TEXT NOT NULL DEFAULT '[]',
  comentario TEXT NOT NULL DEFAULT '',
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Vídeos dos exercícios escolhidos pelo grupo (link do YouTube). Vale para todas do grupo.
CREATE TABLE IF NOT EXISTS videos (
  grupo_id TEXT NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  exercicio_id TEXT NOT NULL,
  youtube_id TEXT NOT NULL,
  user_id TEXT REFERENCES usuarias (id) ON DELETE SET NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (grupo_id, exercicio_id)
);

-- Conexão com o Oura (OAuth). Os tokens só o servidor lê; nunca vão para o app.
CREATE TABLE IF NOT EXISTS oura_tokens (
  user_id TEXT PRIMARY KEY REFERENCES usuarias (id) ON DELETE CASCADE,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  expira_em TEXT NOT NULL,
  conectado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS oura_estados (
  estado TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Personal: entra com convite próprio, não é membro do grupo (não aparece para as amigas).
CREATE TABLE IF NOT EXISTS personais (
  user_id TEXT PRIMARY KEY REFERENCES usuarias (id) ON DELETE CASCADE,
  grupo_id TEXT NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  entrou_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Convites que criam conta de personal (o resto do convite fica na tabela convites).
CREATE TABLE IF NOT EXISTS convite_papel (
  codigo TEXT PRIMARY KEY REFERENCES convites (codigo) ON DELETE CASCADE,
  papel TEXT NOT NULL CHECK (papel IN ('personal'))
);

-- Cada amiga escolhe se o personal vê e edita o treino dela. Ciclo e Oura nunca entram.
CREATE TABLE IF NOT EXISTS acesso_personal (
  aluna_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  personal_id TEXT NOT NULL REFERENCES usuarias (id) ON DELETE CASCADE,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (aluna_id, personal_id)
);
