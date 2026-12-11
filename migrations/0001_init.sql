PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  icon TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id),
  keywords TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  image_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id),
  suggested_category_id TEXT NOT NULL REFERENCES categories(id),
  priority TEXT NOT NULL CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  suggested_priority TEXT NOT NULL CHECK (suggested_priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL CHECK (status IN ('new', 'in_progress', 'waiting', 'resolved')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT,
  resolution_minutes INTEGER
);

CREATE TABLE IF NOT EXISTS suggestions (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  answer TEXT,
  edited_answer TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending_review', 'approved', 'rejected', 'insufficient_evidence')),
  source_ids TEXT NOT NULL DEFAULT '[]',
  source_snapshot TEXT NOT NULL DEFAULT '[]',
  model TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  neurons INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  reviewer TEXT,
  decision_note TEXT
);

CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT REFERENCES requests(id) ON DELETE SET NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_usage (
  utc_day TEXT PRIMARY KEY,
  used_neurons INTEGER NOT NULL DEFAULT 0,
  reserved_neurons INTEGER NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_requests_status_created ON requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_category ON requests(category_id);
CREATE INDEX IF NOT EXISTS idx_articles_status_category ON articles(status, category_id);
CREATE INDEX IF NOT EXISTS idx_suggestions_request ON suggestions(request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_request ON history(request_id, created_at DESC);

INSERT OR IGNORE INTO categories (id, name, color, icon, keywords, sort_order) VALUES
('access', 'Acesso e identidade', '#6B4E78', 'key', 'senha, login, acesso, autenticação, autenticar, conta, perfil, permissão, permissões, pasta, usuário, bloqueado, desbloquear', 1),
('devices', 'Equipamentos', '#D97862', 'laptop', 'notebook, laptop, computador, teclado, monitor, mouse, headset, equipamento, aquecimento, lento, periférico, tela', 2),
('network', 'Conectividade', '#3B8277', 'wifi', 'internet, rede, vpn, wi-fi, wifi, conexão, conectividade, remoto, lentidão, roteador', 3),
('finance', 'Financeiro', '#B88738', 'receipt', 'reembolso, despesa, pagamento, nota fiscal, comprovante, financeiro, viagem, prestação', 4),
('workflow', 'Processos internos', '#7886B4', 'layers', 'sistema, processo, solicitação, licença, ferramenta, formulário, fluxo, aprovação, procedimento', 5);

INSERT OR IGNORE INTO articles (id, title, summary, body, category_id, keywords, status, image_url, updated_at) VALUES
('kb-password', 'Recuperar acesso à conta', 'Passos seguros para redefinir a senha e voltar ao portal interno.', 'Para recuperar a senha do portal interno, abra a página de acesso e selecione “Esqueci minha senha”. Informe o e-mail corporativo e use o link enviado para criar uma nova senha. O link expira em 30 minutos. Se a conta continuar bloqueada depois da redefinição, abra uma solicitação para a equipe de identidade. Nunca compartilhe sua senha ou códigos de autenticação.', 'access', 'senha, login, portal, redefinir, bloqueio, conta', 'published', 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=900&q=82', '2026-12-09T15:00:00-03:00'),
('kb-folder', 'Solicitar acesso a uma pasta compartilhada', 'Como pedir uma permissão de leitura ou edição para arquivos da equipe.', 'A solicitação deve indicar o nome da pasta, o nível necessário (leitura ou edição) e a justificativa de trabalho. O responsável pela pasta valida o pedido antes da liberação. Evite solicitar acesso amplo quando apenas uma pasta específica é necessária. Depois da aprovação, o acesso costuma aparecer em até um dia útil.', 'access', 'pasta, compartilhada, drive, leitura, edição, permissão, acesso', 'published', 'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=900&q=82', '2026-12-08T10:20:00-03:00'),
('kb-vpn', 'Resolver falha de conexão na VPN', 'Verificações básicas antes de escalar uma falha de acesso remoto.', 'Confirme se a conexão com a internet está ativa. Feche e abra novamente o cliente VPN e confira se está usando a versão corporativa instalada pela equipe. Se aparecer a mensagem “sessão expirada”, encerre a sessão e autentique novamente. Se a falha persistir, registre o horário, a mensagem de erro e se outros serviços internos também estão indisponíveis. Não altere certificados ou configurações de rede por conta própria.', 'network', 'vpn, rede, conexão, internet, sessão, remoto, erro', 'published', 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=900&q=82', '2026-12-10T08:45:00-03:00'),
('kb-device-care', 'Cuidados com aquecimento do notebook', 'Boas práticas de ventilação e registro de falhas do equipamento.', 'Use o notebook sobre uma superfície firme e plana, sem cobrir as saídas de ar. Feche aplicativos que não estiverem em uso e reinicie o equipamento se o aquecimento começou após uma sessão longa. Não aplique líquidos nem abra o equipamento. Se o calor persistir, descreva quando ocorre e se há ruído, desligamento ou perda de desempenho para que a equipe avalie o hardware.', 'devices', 'notebook, aquecimento, calor, ventilação, desempenho, hardware', 'published', 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=82', '2026-12-06T13:10:00-03:00'),
('kb-reimbursement', 'Enviar pedido de reembolso', 'Documentos necessários para a análise de uma despesa elegível.', 'Para solicitar reembolso, preencha o formulário financeiro com a data, a categoria da despesa, o valor e o motivo. Anexe o comprovante legível e informe o centro de custo. A equipe financeira confirma a elegibilidade e o prazo de pagamento após revisar a documentação. Este artigo não define valores máximos nem exceções; consulte a política financeira vigente antes de assumir que uma despesa será reembolsada.', 'finance', 'reembolso, comprovante, despesa, financeiro, recibo, pagamento, centro de custo', 'published', 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=900&q=82', '2026-12-04T11:30:00-03:00'),
('kb-headset', 'Troca de headset com defeito', 'Como registrar falha de áudio em periféricos corporativos.', 'Antes de pedir troca, confira se o headset está conectado à porta correta e se a saída de áudio selecionada no sistema corresponde ao dispositivo. Teste em uma chamada de demonstração e verifique o volume. Se o problema continuar, abra uma solicitação informando o modelo do headset e o sintoma observado. A equipe de equipamentos confirma disponibilidade e combina a substituição.', 'devices', 'headset, áudio, periférico, troca, equipamento, microfone', 'published', 'https://images.unsplash.com/photo-1599669454699-248893623440?auto=format&fit=crop&w=900&q=82', '2026-12-03T09:20:00-03:00'),
('kb-app-license', 'Solicitar uma licença de software', 'Fluxo para avaliar uma nova licença necessária ao trabalho.', 'Informe o nome do software, a atividade que depende dele, a equipe responsável e a duração estimada do uso. A liderança avalia a necessidade e o orçamento antes da aprovação. A equipe de tecnologia verifica compatibilidade e disponibilidade de licenças. Este procedimento não garante aprovação nem informa uma lista de softwares permitidos.', 'workflow', 'licença, software, aplicativo, ferramenta, sistema, aprovação', 'published', 'https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=900&q=82', '2026-12-02T16:40:00-03:00');

INSERT OR IGNORE INTO requests (id, code, subject, description, category_id, suggested_category_id, priority, suggested_priority, status, created_at, updated_at, resolved_at, resolution_minutes) VALUES
('req-2401', 'CC-2401', 'VPN desconecta ao iniciar o trabalho remoto', 'A conexão cai poucos minutos depois da autenticação. A internet funciona para outros sites e a mensagem exibida é “sessão expirada”.', 'network', 'network', 'high', 'high', 'new', '2026-12-10T08:10:00-03:00', '2026-12-10T08:10:00-03:00', NULL, NULL),
('req-2402', 'CC-2402', 'Não consigo redefinir a senha do portal', 'O link de recuperação expira antes de eu concluir a troca. Preciso acessar o portal interno hoje.', 'access', 'access', 'normal', 'high', 'in_progress', '2026-12-10T07:35:00-03:00', '2026-12-10T09:05:00-03:00', NULL, NULL),
('req-2403', 'CC-2403', 'Notebook esquenta durante videoconferência', 'Depois de uma chamada longa, a parte inferior fica muito quente e o desempenho cai. Não houve desligamento.', 'devices', 'devices', 'normal', 'normal', 'waiting', '2026-12-09T14:30:00-03:00', '2026-12-10T08:30:00-03:00', NULL, NULL),
('req-2404', 'CC-2404', 'Quais documentos anexar ao reembolso?', 'Tenho uma despesa de deslocamento e quero confirmar quais informações e comprovantes enviar para análise.', 'finance', 'finance', 'normal', 'normal', 'new', '2026-12-09T11:20:00-03:00', '2026-12-09T11:20:00-03:00', NULL, NULL),
('req-2405', 'CC-2405', 'Acesso de edição a uma pasta do projeto', 'Consigo abrir a pasta compartilhada, mas preciso editar dois arquivos para concluir uma tarefa aprovada pela equipe.', 'access', 'access', 'normal', 'normal', 'new', '2026-12-08T16:45:00-03:00', '2026-12-08T16:45:00-03:00', NULL, NULL),
('req-2406', 'CC-2406', 'Headset sem áudio em chamadas', 'O sistema reconhece o headset, mas o áudio não sai. Já testei outra porta e reiniciei o computador.', 'devices', 'devices', 'high', 'high', 'in_progress', '2026-12-08T10:15:00-03:00', '2026-12-08T12:00:00-03:00', NULL, NULL),
('req-2407', 'CC-2407', 'Posso instalar uma ferramenta de transcrição?', 'Preciso de uma ferramenta que grave e transcreva reuniões. Não encontrei uma política ou artigo explicando quais opções são permitidas.', 'workflow', 'workflow', 'normal', 'normal', 'new', '2026-12-07T15:55:00-03:00', '2026-12-07T15:55:00-03:00', NULL, NULL),
('req-2408', 'CC-2408', 'Wi-Fi instável após mudança de sala', 'A conexão oscila na sala nova, enquanto funciona normalmente no corredor. O problema começou depois da mudança de lugar.', 'network', 'network', 'low', 'normal', 'resolved', '2026-12-04T09:00:00-03:00', '2026-12-04T12:10:00-03:00', '2026-12-04T12:10:00-03:00', 190);

INSERT OR IGNORE INTO history (request_id, actor, action, detail, created_at) VALUES
('req-2401', 'Sistema', 'solicitação_criada', '{"demo":true}', '2026-12-10T08:10:00-03:00'),
('req-2402', 'Atendente de demonstração', 'prioridade_sugerida', '{"priority":"high","selected":"normal"}', '2026-12-10T07:35:00-03:00'),
('req-2402', 'Atendente de demonstração', 'status_alterado', '{"status":"in_progress"}', '2026-12-10T09:05:00-03:00'),
('req-2403', 'Sistema', 'solicitação_criada', '{"demo":true}', '2026-12-09T14:30:00-03:00'),
('req-2404', 'Sistema', 'solicitação_criada', '{"demo":true}', '2026-12-09T11:20:00-03:00'),
('req-2405', 'Sistema', 'solicitação_criada', '{"demo":true}', '2026-12-08T16:45:00-03:00'),
('req-2406', 'Atendente de demonstração', 'status_alterado', '{"status":"in_progress"}', '2026-12-08T12:00:00-03:00'),
('req-2407', 'Sistema', 'solicitação_criada', '{"demo":true}', '2026-12-07T15:55:00-03:00'),
('req-2408', 'Atendente de demonstração', 'solicitação_resolvida', '{"resolution_minutes":190}', '2026-12-04T12:10:00-03:00');
