const API = "https://contracampo-copiloto-api.aresta-mobilidade.workers.dev";
const state = {
  role: null,
  user: null,
  view: "overview",
  data: null,
  team: null,
  detail: null,
  requestFilter: "all",
  articleFilter: "all",
  search: "",
  busy: false,
  landingStep: "triage"
};

const icons = Object.fromEntries(["grid","inbox","book","clock","spark","search","bell","info","shield","swap","chevron","plus","arrow","arrowUp","calendar","key","laptop","wifi","receipt","layers","home","check","close","edit","send","file","sparkle","alert","users","filter","dots","tag","chart","checkCircle","refresh","image","bookOpen","timer","more","note","flag","inboxCheck","star","closeCircle"].map(name => [name, "/assets/icons/" + name + ".png"]));

const categoryIcons = { access: "key", devices: "laptop", network: "wifi", finance: "receipt", workflow: "layers", collaboration: "users", security: "shield", software: "layers", facilities: "home", other: "file", people: "users" };
const viewLabels = { overview: "Visão geral", requests: "Solicitações", knowledge: "Conhecimento", history: "Histórico", usage: "Consumo de IA", team: "Equipe" };

function icon(name, cls = "") {
  const file = icons[name] || icons.spark;
  return '<span class="' + escapeHtml(cls) + '" data-icon="' + escapeHtml(name) + '" aria-hidden="true"><img src="' + file + '" alt="" width="160" height="160" decoding="async" draggable="false"/></span>';
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  return fetch(`${API}${path}`, { ...options, headers, mode: "cors", credentials: "include" }).then(async response => {
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && body.error === "AUTH_REQUIRED" && !path.startsWith("/api/auth/")) showLogin();
      throw Object.assign(new Error(body.message || "Não foi possível concluir a operação."), { status: response.status, code: body.error, usage: body.usage });
    }
    return body;
  });
}

function toast(message, kind = "success") {
  const root = document.getElementById("toastRoot");
  const node = document.createElement("div");
  node.className = `toast ${kind}`;
  node.innerHTML = `${icon(kind === "error" ? "alert" : "checkCircle")}<span>${escapeHtml(message)}</span>`;
  root.append(node);
  setTimeout(() => node.remove(), 4300);
}

function imageFallbacks(root = document) {
  root.querySelectorAll("img[data-fallback]").forEach(img => {
    if (img.dataset.bound) return;
    img.dataset.bound = "1";
    img.addEventListener("error", () => { img.style.visibility = "hidden"; img.parentElement?.classList.add("image-unavailable"); }, { once: true });
  });
}

function updateRoleUI() {
  const admin = state.user?.role === "admin";
  const name = state.user?.display_name || "Atendente";
  const initials = name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toLocaleUpperCase("pt-BR").slice(0, 2);
  document.getElementById("roleName").textContent = name;
  document.getElementById("topRoleName").textContent = name;
  document.getElementById("roleHint").textContent = admin ? "Administrador" : "Atendente";
  document.getElementById("teamNav").hidden = !admin;
  const usageAlert = document.getElementById("usageAlertDot");
  if (usageAlert) usageAlert.hidden = !state.data?.usage?.blocked;
  for (const id of ["roleAvatar", "topAvatar"]) {
    const el = document.getElementById(id);
    el.textContent = initials;
    el.classList.toggle("admin", admin);
  }
}

function updateNav() {
  document.querySelectorAll(".nav-item[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === state.view));
  document.getElementById("pageName").textContent = viewLabels[state.view] || "Visão geral";
}

function hydrateStaticIcons() {
  document.querySelectorAll("[data-icon]").forEach(node => {
    if (node.querySelector("img")) return;
    const file = icons[node.dataset.icon] || icons.spark;
    node.setAttribute("aria-hidden", "true");
    node.innerHTML = '<img src="' + file + '" alt="" width="160" height="160" decoding="async" draggable="false"/>';
  });
}

function localDate(value, options = { day: "2-digit", month: "short" }) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: "America/Sao_Paulo" }).format(date);
}

function relativeDate(value) {
  if (!value) return "";
  const then = new Date(value).getTime();
  const minutes = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (minutes < 60) return `há ${Math.max(1, minutes)} min`;
  if (minutes < 1440) return `há ${Math.floor(minutes / 60)} h`;
  if (minutes < 10080) return `há ${Math.floor(minutes / 1440)} d`;
  return localDate(value);
}

function formatDuration(minutes) {
  if (!minutes) return "—";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 1) return `${rest} min`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function number(value) { return new Intl.NumberFormat("pt-BR").format(Number(value || 0)); }
function priorityLabel(value) { return ({ urgent: "Urgente", high: "Alta", normal: "Normal", low: "Baixa" })[value] || "Normal"; }
function statusLabel(value) { return ({ new: "Nova", in_progress: "Em andamento", waiting: "Aguardando", resolved: "Resolvida", pending_review: "Em revisão", approved: "Aprovada", sent: "Enviada", rejected: "Rejeitada", insufficient_evidence: "Sem evidência suficiente", published: "Publicado", draft: "Rascunho", archived: "Arquivado" })[value] || value; }
function actionLabel(value) { return ({ solicitacao_criada: "Solicitação criada", solicitação_criada: "Solicitação criada", prioridade_sugerida: "Prioridade sugerida", status_alterado: "Status atualizado", solicitação_resolvida: "Solicitação resolvida", solicitação_atualizada: "Solicitação atualizada", busca_sem_evidência: "Busca sem evidência suficiente", falha_geração_ia: "Falha na geração da IA", rascunho_gerado: "Rascunho criado para revisão", resposta_abstida: "Resposta bloqueada por falta de evidência", rascunho_aprovado: "Resposta revisada e aprovada", rascunho_rejeitado: "Sugestão rejeitada", resposta_marcada_como_enviada: "Resposta marcada como enviada", artigo_criado: "Artigo adicionado", artigo_atualizado: "Artigo atualizado", administrador_inicial_criado: "Acesso administrador configurado", usuario_criado: "Conta da equipe criada", usuario_atualizado: "Permissão da equipe atualizada", senha_usuario_redefinida: "Senha da equipe redefinida", senha_alterada: "Senha pessoal alterada" })[value] || value.replaceAll("_", " "); }

function categoryName(id) { return state.data?.categories?.find(c => c.id === id)?.name || "Sem categoria"; }
function categoryColor(id) { return state.data?.categories?.find(c => c.id === id)?.color || "#5b3b68"; }
function categoryIcon(id) { return categoryIcons[id] || "file"; }
function statusChip(status) { return `<span class="status-pill ${escapeHtml(status)}"><span></span>${escapeHtml(statusLabel(status))}</span>`; }
function priorityChip(priority) { return `<span class="priority-pill ${escapeHtml(priority)}">${escapeHtml(priorityLabel(priority))}</span>`; }
function categoryChip(request) { return `<span class="category-pill" style="--pill-color:${escapeHtml(request.category_color || categoryColor(request.category_id))}">${escapeHtml(request.category_name || categoryName(request.category_id))}</span>`; }

async function refreshData() {
  const [bootstrap, history] = await Promise.all([api("/api/bootstrap"), api("/api/history")]);
  state.data = { ...bootstrap, history: history.events || [] };
  document.getElementById("openCount").textContent = number(bootstrap.metrics.active);
  render();
}

function render() {
  updateRoleUI();
  updateNav();
  const host = document.getElementById("viewHost");
  if (!state.data) { host.innerHTML = `<div class="loading-state"><span class="spinner"></span></div>`; return; }
  const views = { overview: renderOverview, requests: renderRequests, knowledge: renderKnowledge, history: renderHistory, usage: renderUsage, team: renderTeam };
  host.innerHTML = (views[state.view] || renderOverview)();
  imageFallbacks(host);
  const navSource = document.getElementById("mainNav");
  const mobileNav = document.getElementById("mobileNav");
  mobileNav.innerHTML = [...navSource.querySelectorAll(".nav-item[data-view]:not([hidden])")].map(item => item.outerHTML).join("");
  mobileNav.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === state.view));
}

function heading(eyebrow, title, description, actions = "") {
  return `<div class="page-heading"><div><div class="eyebrow"><span class="pulse"></span>${escapeHtml(eyebrow)}</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></div><div class="heading-actions">${actions}</div></div>`;
}

function renderOverview() {
  const { metrics, requests, usage } = state.data;
  const activeRequests = requests.filter(row => row.status !== "resolved").slice(0, 4);
  const categories = metrics.categories || [];
  const maxCategory = Math.max(1, ...categories.map(item => Number(item.count)));
  const priorities = Object.fromEntries((metrics.priorities || []).map(item => [item.priority, Number(item.count)]));
  const today = localDate(new Date(), { weekday: "long", day: "2-digit", month: "long" });
  const actions = `<span class="date-pill">${icon("calendar")} ${escapeHtml(today)}</span><button class="button primary" data-action="new-request">${icon("plus","button-icon")} Nova solicitação</button>`;
  return `${heading("Painel de suporte", "Bom trabalho, equipe.", "Veja o que precisa de atenção e prepare respostas com fontes rastreáveis.", actions)}
    <section class="hero-card">
      <div class="hero-copy"><div class="hero-kicker"><span></span> ASSISTÊNCIA COM REVISÃO HUMANA</div><h2>Mais contexto para cada decisão de suporte.</h2><p>Encontre artigos, organize a fila e prepare um rascunho verificável. Toda resposta fica nas mãos da equipe.</p><button class="button hero-button" data-view="requests">Abrir solicitações</button></div>
      <div class="hero-visual"><div class="hero-photo"><img data-fallback src="https://images.unsplash.com/photo-1551434678-e076c223a692?auto=format&fit=crop&w=800&q=82" alt="Equipe revisando uma solicitação de suporte" /></div><div class="hero-photo-caption"><span></span> fontes sempre visíveis</div></div>
    </section>
    <section class="stats-grid" aria-label="Indicadores de suporte">
      <div class="stat-card"><div class="stat-top">Solicitações ativas <span class="stat-icon">${icon("inbox")}</span></div><div class="stat-bottom"><strong class="stat-value">${number(metrics.active)}</strong><span class="stat-note">de ${number(metrics.total)} no total</span></div></div>
      <div class="stat-card jade"><div class="stat-top">Tempo médio de resolução <span class="stat-icon">${icon("timer")}</span></div><div class="stat-bottom"><strong class="stat-value">${escapeHtml(formatDuration(metrics.averageResolutionMinutes))}</strong><span class="stat-note">casos concluídos</span></div></div>
      <div class="stat-card coral"><div class="stat-top">Sugestões aprovadas <span class="stat-icon">${icon("checkCircle")}</span></div><div class="stat-bottom"><strong class="stat-value">${number(metrics.approvedRate)}%</strong><span class="stat-note">${number(metrics.reviewedSuggestions)} decisões</span></div></div>
      <div class="stat-card gold"><div class="stat-top">Aguardando revisão <span class="stat-icon">${icon("spark")}</span></div><div class="stat-bottom"><strong class="stat-value">${number(metrics.pendingReviews)}</strong><span class="stat-note">respostas não enviadas</span></div></div>
    </section>
    <section class="dashboard-grid">
      <div class="panel"><div class="panel-head"><div><h3>Fila que pede atenção</h3><p>Solicitações recentes ordenadas pelo que está aberto.</p></div><button class="text-link" data-view="requests">Ver fila</button></div>
        ${activeRequests.length ? `<div class="request-list">${activeRequests.map(row => requestRow(row)).join("")}</div>` : `<div class="empty-state">Tudo resolvido por enquanto.</div>`}
      </div>
      <div class="metrics-stack">
        <div class="panel quota-card"><div class="panel-head"><div><h3>Consumo diário de IA</h3><p>Trava própria do Contracampo Copiloto.</p></div>${icon("spark","stat-icon")}</div>
          ${quotaRing(usage, false)}
          <div class="quota-bottom"><span>${number(usage.calls)} chamadas hoje</span><span>renova ${escapeHtml(resetTime(usage.resetAt))}</span></div>
        </div>
        <div class="panel"><div class="panel-head"><div><h3>Volume por categoria</h3><p>Distribuição das solicitações cadastradas.</p></div></div>
          ${categories.length ? `<div class="bar-chart">${categories.slice(0,4).map(item => `<div class="bar-line"><span>${escapeHtml(item.name)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(5, Number(item.count) / maxCategory * 100)}%"></div></div><span class="bar-number">${number(item.count)}</span></div>`).join("")}</div>` : `<div class="empty-state">Ainda não há categorias.</div>`}
        </div>
      </div>
    </section>
    <section class="bottom-grid">
      <div class="panel"><div class="panel-head"><div><h3>Prioridades em circulação</h3><p>Volume por nível definido pela equipe.</p></div>${icon("flag","stat-icon")}</div><div class="priority-distribution">${["urgent","high","normal","low"].map(p => `<div class="priority-tile ${p}"><strong>${number(priorities[p] || 0)}</strong><span>${escapeHtml(priorityLabel(p))}</span></div>`).join("")}</div></div>
      <div class="panel"><div class="panel-head"><div><h3>Base consultável</h3><p>Artigos publicados disponíveis para busca.</p></div><button class="text-link" data-view="knowledge">Abrir base</button></div>
        <div class="review-card"><div class="review-icon">${icon("bookOpen")}</div><div class="review-text"><strong>${number(state.data.articles.filter(a => a.status === "published").length)} artigos publicados</strong><p>Fontes aprovadas para orientar rascunhos.</p></div><button class="button small soft" data-view="knowledge">Explorar</button></div>
      </div>
    </section>`;
}

function requestRow(row) {
  const iconName = categoryIcon(row.category_id);
  const tone = row.category_id === "network" ? "jade" : row.category_id === "devices" ? "coral" : row.category_id === "finance" ? "gold" : "";
  return `<button class="request-row" data-open-ticket="${escapeHtml(row.id)}"><span class="request-symbol ${tone}">${icon(iconName)}</span><span class="request-main"><strong>${escapeHtml(row.subject)}</strong><span class="request-meta"><span>${escapeHtml(row.code)}</span><span>·</span><span>${escapeHtml(row.category_name || categoryName(row.category_id))}</span><span>·</span><span>${escapeHtml(relativeDate(row.created_at))}</span></span></span><span class="request-end">${priorityChip(row.priority)}${statusChip(row.status)}</span></button>`;
}

function quotaRing(usage, large = false) {
  const cap = Number(usage?.limit || 5000);
  const used = Number(usage?.used || 0) + Number(usage?.reserved || 0);
  const pct = Math.min(100, Math.round(used / Math.max(1, cap) * 100));
  const circumference = large ? 314 : 182;
  const radius = large ? 50 : 29;
  return `<div class="${large ? "big-ring" : "quota-content"}">${!large ? `<div class="quota-ring"><svg viewBox="0 0 72 72"><circle class="track" cx="36" cy="36" r="29"/><circle class="progress" cx="36" cy="36" r="29" style="stroke-dasharray:${circumference};stroke-dashoffset:${circumference * (1-pct/100)}"/></svg><div class="ring-center">${pct}%</div></div><div class="quota-info"><strong>${number(used)} <small>neurônios</small></strong><span>de ${number(cap)} disponíveis no limite deste app</span><small>${number(Math.max(0,cap-used))} restantes · bloqueio automático ativo</small></div>` : `<svg viewBox="0 0 116 116"><circle class="track" cx="58" cy="58" r="50"/><circle class="progress" cx="58" cy="58" r="50" style="stroke-dasharray:${circumference};stroke-dashoffset:${circumference * (1-pct/100)}"/></svg><div class="ring-center"><strong>${pct}%</strong><small>do limite</small></div>`}</div>`;
}

function resetTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "às 21h";
  return `às ${new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(date)}`;
}

function renderRequests() {
  const filters = ["all", "new", "in_progress", "waiting", "resolved"];
  const rows = (state.data.requests || []).filter(row => state.requestFilter === "all" || row.status === state.requestFilter);
  const actions = `<button class="button primary" data-action="new-request">${icon("plus","button-icon")} Nova solicitação</button>`;
  return `${heading("Central de atendimento", "Solicitações", "Classifique, acompanhe e prepare respostas com fontes revisáveis.", actions)}
    <div class="requests-toolbar"><label class="inline-search">${icon("search")}<input id="requestSearch" type="search" value="${escapeHtml(state.search)}" placeholder="Buscar por assunto ou código" aria-label="Buscar solicitações" /></label><button class="button secondary" data-action="clear-search">${icon("closeCircle","button-icon")} Limpar busca</button></div>
    <div class="filter-row">${filters.map(filter => `<button class="filter-chip ${state.requestFilter === filter ? "active" : ""}" data-filter-request="${filter}">${escapeHtml(filter === "all" ? "Todas" : statusLabel(filter))}<span class="count">${filter === "all" ? number(state.data.requests.length) : number(state.data.requests.filter(r => r.status === filter).length)}</span></button>`).join("")}</div>
    ${rows.length ? `<div class="request-grid">${rows.map(requestCard).join("")}</div>` : `<div class="panel no-results">Nenhuma solicitação encontrada neste filtro.</div>`}`;
}

function requestCard(row) {
  return `<article class="request-card" role="button" tabindex="0" data-open-ticket="${escapeHtml(row.id)}"><div class="request-card-top"><span class="ticket-code">${escapeHtml(row.code)}</span>${statusChip(row.status)}</div><h3>${escapeHtml(row.subject)}</h3><p>${escapeHtml(row.description)}</p><div class="suggestion-badges"><span class="suggestion-hint">${icon("sparkle")}Sugestão: ${escapeHtml(row.suggested_category_name || categoryName(row.suggested_category_id))}</span><span class="suggestion-hint">${icon("flag")}Prioridade ${escapeHtml(priorityLabel(row.suggested_priority))}</span></div><div class="request-card-bottom">${categoryChip(row)}${priorityChip(row.priority)}<span class="small-muted">${escapeHtml(relativeDate(row.created_at))}</span></div></article>`;
}

function renderKnowledge() {
  const articles = state.data.articles.filter(article => state.articleFilter === "all" || article.status === state.articleFilter).filter(article => {
    if (!state.search) return true;
    const text = `${article.title} ${article.summary} ${article.keywords} ${article.category_name}`.toLocaleLowerCase("pt-BR");
    return text.includes(state.search.toLocaleLowerCase("pt-BR"));
  });
  const addButton = state.role === "admin" ? `<button class="button primary" data-action="new-article">${icon("plus","button-icon")} Novo artigo</button>` : `<span class="date-pill">${icon("shield")} edição restrita ao perfil administrador</span>`;
  return `${heading("Base de conhecimento", "Artigos que sustentam respostas.", "A IA busca somente artigos publicados e mostra cada fonte usada.", addButton)}
    ${state.role === "admin" ? `<div class="admin-callout"><p><strong>Modo administrador.</strong> Publique, edite ou arquive os artigos que alimentam a busca.</p><span class="status-pill published"><span></span>${state.data.articles.filter(a=>a.status==="published").length} publicados</span></div>` : ""}
    <section class="knowledge-hero"><div><div class="hero-kicker"><span></span> CONHECIMENTO COM RASTREABILIDADE</div><h2>Uma resposta começa por uma boa fonte.</h2><p>Artigos com categoria, palavras-chave e status. Rascunhos e itens arquivados não entram na recuperação.</p></div><div class="knowledge-hero-art"><img data-fallback src="https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=420&q=78" alt="Laptop em uma estação de trabalho"/><img data-fallback src="https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=420&q=78" alt="Equipe analisando trabalho em computadores"/><img data-fallback src="https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=420&q=78" alt="Colaboradores em uma conversa de trabalho"/></div></section>
    <div class="requests-toolbar"><label class="inline-search">${icon("search")}<input id="knowledgeSearch" type="search" value="${escapeHtml(state.search)}" placeholder="Buscar título, categoria ou palavra-chave" aria-label="Buscar artigos" /></label><div class="filter-row" style="margin:0">${["all","published","draft","archived"].map(filter => `<button class="filter-chip ${state.articleFilter === filter ? "active" : ""}" data-filter-article="${filter}">${escapeHtml(filter === "all" ? "Todos" : statusLabel(filter))}</button>`).join("")}</div></div>
    ${articles.length ? `<div class="knowledge-grid">${articles.map(articleCard).join("")}</div>` : `<div class="panel no-results">Nenhum artigo corresponde a essa busca.</div>`}`;
}

function articleCard(article, index) {
  const tags = (article.keywords || "").split(",").map(x => x.trim()).filter(Boolean).slice(0,3);
  const date = localDate(article.updated_at);
  return `<article class="article-card"><div class="article-cover" style="background:${escapeHtml(article.category_color || categoryColor(article.category_id))}"><img data-fallback src="${escapeHtml(article.image_url || "https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=800&q=80")}" alt="Imagem editorial para ${escapeHtml(article.title)}" loading="lazy"/><span class="status-pill ${escapeHtml(article.status)}"><span></span>${escapeHtml(statusLabel(article.status))}</span><span class="article-ref">${String(index + 1).padStart(2,"0")} / KB</span></div><div class="article-content"><span class="category-pill">${escapeHtml(article.category_name)}</span><h3>${escapeHtml(article.title)}</h3><p>${escapeHtml(article.summary)}</p><div class="article-tags">${tags.map(tag => `<span>${escapeHtml(tag)}</span>`).join("")}</div><div class="article-footer"><span>Atualizado ${escapeHtml(date)}</span>${state.role === "admin" ? `<span class="article-tools"><button class="mini-action" title="Editar artigo" aria-label="Editar artigo" data-action="edit-article" data-id="${escapeHtml(article.id)}">${icon("edit")}</button><button class="mini-action" title="Alterar publicação" aria-label="Alterar publicação" data-action="toggle-article" data-id="${escapeHtml(article.id)}">${icon(article.status === "published" ? "closeCircle" : "checkCircle")}</button></span>` : ""}</div></div></article>`;
}

function renderHistory() {
  const search = state.search.toLocaleLowerCase("pt-BR");
  const events = (state.data.history || []).filter(event => !search || `${event.actor} ${event.action} ${event.request_code || ""} ${event.request_subject || ""} ${event.detail || ""}`.toLocaleLowerCase("pt-BR").includes(search));
  const actions = `<label class="inline-search">${icon("search")}<input id="historySearch" type="search" value="${escapeHtml(state.search)}" placeholder="Buscar no histórico" aria-label="Buscar no histórico" /></label>`;
  return `${heading("Rastro de decisões", "Histórico da equipe.", "Sugestões, mudanças e decisões ficam registradas junto à solicitação.", actions)}
    ${events.length ? `<section class="panel"><div class="panel-head"><div><h3>Atividade recente</h3><p>Ordenada do evento mais novo para o mais antigo.</p></div><span class="date-pill">${icon("clock")} ${number(events.length)} registros</span></div><div class="history-timeline">${events.map(historyItem).join("")}</div></section>` : `<div class="panel no-results">Ainda não há eventos que correspondam à busca.</div>`}`;
}

function historyItem(event) {
  const detail = typeof event.detail === "string" ? safeJson(event.detail) : event.detail || {};
  const request = event.request_code ? `${event.request_code} · ${event.request_subject}` : /usuario_|senha_|administrador_inicial/.test(event.action) ? "Acesso e contas da equipe" : detail.title || detail.articleId || "Base de conhecimento";
  let summary = request;
  if (detail.status) summary += ` · ${statusLabel(detail.status)}`;
  if (detail.neurons) summary += ` · ${number(detail.neurons)} neurônios usados`;
  if (detail.sources?.length) summary += ` · ${detail.sources.length} fonte(s) registrada(s)`;
  return `<div class="history-item"><span class="history-icon">${icon(historyIcon(event.action))}</span><div class="history-body"><strong>${escapeHtml(actionLabel(event.action))}</strong><p>${escapeHtml(summary)}</p><small>${escapeHtml(event.actor || "Equipe")} ${detail.edited ? "· resposta editada" : ""}</small></div><span class="history-date">${escapeHtml(localDate(event.created_at,{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}))}</span></div>`;
}

function safeJson(value) { try { return JSON.parse(value); } catch { return {}; } }
function historyIcon(action) { return /aprovado|resolvida/.test(action) ? "checkCircle" : /enviada/.test(action) ? "send" : /rejeitado|falha|abstida/.test(action) ? "alert" : /criado/.test(action) ? "plus" : /busca/.test(action) ? "search" : "edit"; }

function renderUsage() {
  const usage = state.data.usage;
  const list = usage.history || [];
  const max = Math.max(1, ...list.map(day => Number(day.used)));
  return `${heading("Controle de consumo", "A IA tem um limite claro.", "O indicador usa a reserva do app e bloqueia chamadas antes de alcançar o teto configurado.", `<span class="date-pill">${icon("shield")} sem upgrade automático</span>`)}
    <section class="usage-layout"><div class="usage-hero"><div class="eyebrow"><span class="pulse"></span> CONTROLE ATIVO</div><h2>${usage.blocked ? "Geração pausada por hoje." : "Consumo medido antes e depois de cada chamada."}</h2><p>Limite seguro deste app: ${number(usage.limit)} neurônios por dia. O Worker preserva uma margem de 200 neurônios dentro do parâmetro de 5.000. A reserva é feita no servidor antes da inferência; quando o saldo acaba, novas chamadas ficam bloqueadas até a renovação.</p>
      <div class="usage-meter">${quotaRing(usage,true)}<div class="usage-stat-list"><div class="usage-stat"><span>Usado hoje</span><strong>${number(usage.used)} neurônios</strong></div><div class="usage-stat"><span>Reservado agora</span><strong>${number(usage.reserved)} neurônios</strong></div><div class="usage-stat"><span>Chamadas concluídas</span><strong>${number(usage.calls)}</strong></div><div class="usage-stat"><span>Próxima renovação</span><strong>${escapeHtml(resetTime(usage.resetAt))} · Brasília</strong></div><div class="usage-pill"><span class="status-dot"></span>${usage.blocked ? "Trava ativada" : "Trava pronta"}</div></div></div>
      <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100,Math.round((Number(usage.used)+Number(usage.reserved))/Math.max(1,Number(usage.limit))*100))}%"></div></div>
    </div><aside class="usage-insight"><div class="panel-head"><div><h3>Últimos 7 dias</h3><p>Uso e chamadas registrados no banco D1.</p></div>${icon("chart","stat-icon")}</div><div class="usage-history-bars">${Array.from({length:7},(_,i)=>{const d=list[i];return `<div class="day-bar"><span style="height:${Math.max(d?.used?5:3,Math.round(Number(d?.used||0)/max*78))}%;opacity:${d?.used?1:.48}"></span><small>${d?escapeHtml(d.day.slice(5).replace("-","/")):"—"}</small></div>`}).join("")}</div><div class="usage-footnote"><strong>Limite do aplicativo:</strong> 5.000 neurônios/dia, com uma margem interna de segurança. A cota gratuita oficial de Workers AI é compartilhada no nível da conta; este app não altera seu plano e bloqueia as próprias chamadas antes do teto configurado.</div></aside></section>
    <section class="bottom-grid"><div class="panel"><div class="panel-head"><div><h3>Como a trava funciona</h3><p>O controle ocorre no servidor, junto ao registro de uso.</p></div>${icon("shield","stat-icon")}</div><div class="history-timeline"><div class="history-item"><span class="history-icon">${icon("search")}</span><div class="history-body"><strong>Busca primeiro, IA depois</strong><p>Solicitações sem fonte adequada geram aviso sem chamar o modelo.</p></div></div><div class="history-item"><span class="history-icon">${icon("chart")}</span><div class="history-body"><strong>Reserva concorrente no D1</strong><p>O Worker reserva neurônios antes da chamada e contabiliza o consumo reportado pelo modelo.</p></div></div><div class="history-item"><span class="history-icon">${icon("closeCircle")}</span><div class="history-body"><strong>Bloqueio até a renovação UTC</strong><p>Nenhuma chamada nova é iniciada quando o teto seguro é atingido.</p></div></div></div></div><div class="panel"><div class="panel-head"><div><h3>Modelo em uso</h3><p>Executado exclusivamente no Worker Cloudflare.</p></div>${icon("spark","stat-icon")}</div><div class="review-card"><div class="review-icon">${icon("spark")}</div><div class="review-text"><strong>Workers AI · GLM-4.7-Flash</strong><p>Chamada protegida no servidor; nenhuma chave de IA é enviada ao navegador.</p></div></div></div></section>`;
}

function teamCard(user) {
  const initials = user.display_name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toLocaleUpperCase("pt-BR").slice(0, 2);
  const isSelf = user.id === state.user.id;
  return `<article class="team-card ${Number(user.is_active) ? "" : "inactive"}"><div class="team-card-head"><span class="avatar team-avatar ${user.role === "admin" ? "admin" : ""}">${escapeHtml(initials)}</span><span class="team-status ${Number(user.is_active) ? "active" : "disabled"}"><i></i>${Number(user.is_active) ? "Acesso ativo" : "Acesso suspenso"}</span></div><h3>${escapeHtml(user.display_name)}</h3><p>${escapeHtml(user.email)}</p><div class="team-card-meta"><span>${user.role === "admin" ? "Administrador" : "Atendente"}</span><span>Último acesso ${escapeHtml(localDate(user.last_login_at,{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}))}</span></div><div class="team-card-actions"><button class="button small secondary" data-action="reset-user-password" data-id="${escapeHtml(user.id)}">Redefinir senha</button><button class="button small ${Number(user.is_active) ? "danger" : "jade"}" data-action="toggle-user" data-id="${escapeHtml(user.id)}" ${isSelf ? "disabled title=\"Sua conta não pode ser suspensa por você\"" : ""}>${Number(user.is_active) ? "Suspender" : "Reativar"}</button></div></article>`;
}

function renderTeam() {
  const users = state.team || [];
  const active = users.filter(user => Number(user.is_active)).length;
  const admins = users.filter(user => user.role === "admin" && Number(user.is_active)).length;
  return `${heading("Acesso e responsabilidades", "Equipe conectada.", "Contas individuais com permissões separadas para atendentes e administradores.", `<button class="button primary" data-action="new-user">${icon("plus","button-icon")} Adicionar pessoa</button>`)}
    <section class="team-summary"><div class="team-summary-copy"><span class="eyebrow"><span class="pulse"></span> CONTROLE DE ACESSO</span><h2>Uma conta por pessoa.</h2><p>As decisões aparecem no histórico com o nome de quem as registrou. A suspensão encerra as sessões ativas da conta.</p></div><div class="team-summary-stats"><div><strong>${number(active)}</strong><span>contas ativas</span></div><div><strong>${number(admins)}</strong><span>administradores</span></div></div></section>
    ${users.length ? `<section class="team-grid">${users.map(teamCard).join("")}</section>` : `<div class="panel no-results">Nenhuma conta cadastrada.</div>`}`;
}

async function goView(view) {
  if (!viewLabels[view]) return;
  state.view = view;
  state.search = "";
  if (view === "team" && state.user?.role === "admin") {
    try { state.team = (await api("/api/users")).users; }
    catch (error) { toast(error.message, "error"); state.view = "overview"; }
  }
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openNewRequest() {
  const categories = state.data.categories.map(category => `<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`).join("");
  document.getElementById("modalRoot").innerHTML = `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="requestModalTitle"><div class="modal-head"><div><div class="eyebrow"><span class="pulse"></span> NOVA SOLICITAÇÃO</div><h2 id="requestModalTitle">Registrar um pedido.</h2><p>A categoria e a prioridade são sugeridas a partir do relato.</p></div><button class="detail-close" data-action="close-modal" aria-label="Fechar">${icon("close")}</button></div><form id="requestForm"><div class="form-grid"><div class="field full"><label for="newSubject">Assunto</label><input id="newSubject" name="subject" maxlength="140" required minlength="6" placeholder="Ex.: Acesso à pasta do projeto" /></div><div class="field full"><label for="newDescription">Descrição</label><textarea id="newDescription" name="description" maxlength="1600" required minlength="15" placeholder="Descreva o que aconteceu e o impacto, sem incluir dados pessoais reais."></textarea><span class="field-help">Não inclua nomes, e-mails, telefones ou outros dados reais.</span></div><div class="field"><label for="newCategory">Categoria atual</label><select id="newCategory" name="category_id"><option value="auto">Sugerir automaticamente</option>${categories}</select></div><div class="field"><label for="newPriority">Prioridade atual</label><select id="newPriority" name="priority"><option value="auto">Sugerir automaticamente</option><option value="low">Baixa</option><option value="normal">Normal</option><option value="high">Alta</option><option value="urgent">Urgente</option></select></div><div class="field"><label for="newStatus">Status inicial</label><select id="newStatus" name="status"><option value="new">Nova</option><option value="in_progress">Em andamento</option><option value="waiting">Aguardando</option></select></div><div class="field"><label>Registrada por</label><input value="${escapeHtml(state.user.display_name)} · ${state.role === "admin" ? "Administrador" : "Atendente"}" disabled /></div></div><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" type="submit">Salvar e classificar ${icon("check","button-icon")}</button></div></form></section></div>`;
  document.getElementById("newSubject").focus();
}

function openArticleEditor(article = null) {
  if (state.role !== "admin") return toast("Somente o perfil administrador pode editar artigos.", "error");
  const categories = state.data.categories.map(category => `<option value="${escapeHtml(category.id)}" ${article?.category_id === category.id ? "selected" : ""}>${escapeHtml(category.name)}</option>`).join("");
  document.getElementById("modalRoot").innerHTML = `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="articleModalTitle"><div class="modal-head"><div><div class="eyebrow"><span class="pulse"></span> ADMINISTRAÇÃO DA BASE</div><h2 id="articleModalTitle">${article ? "Editar artigo." : "Novo artigo."}</h2><p>Somente artigos publicados entram na busca da IA.</p></div><button class="detail-close" data-action="close-modal" aria-label="Fechar">${icon("close")}</button></div><form id="articleForm" data-id="${escapeHtml(article?.id || "")}"><div class="form-grid"><div class="field full"><label for="articleTitle">Título</label><input id="articleTitle" name="title" minlength="8" maxlength="140" required value="${escapeHtml(article?.title || "")}" placeholder="Ex.: Configurar acesso à VPN" /></div><div class="field full"><label for="articleSummary">Resumo</label><input id="articleSummary" name="summary" minlength="12" maxlength="260" required value="${escapeHtml(article?.summary || "")}" placeholder="Explique o que o artigo orienta." /></div><div class="field full"><label for="articleBody">Conteúdo</label><textarea id="articleBody" name="body" minlength="40" maxlength="5000" required>${escapeHtml(article?.body || "")}</textarea></div><div class="field"><label for="articleCategory">Categoria</label><select id="articleCategory" name="category_id">${categories}</select></div><div class="field"><label for="articleStatus">Status</label><select id="articleStatus" name="status"><option value="draft" ${article?.status === "draft" ? "selected" : ""}>Rascunho</option><option value="published" ${!article || article.status === "published" ? "selected" : ""}>Publicado</option><option value="archived" ${article?.status === "archived" ? "selected" : ""}>Arquivado</option></select></div><div class="field full"><label for="articleKeywords">Palavras-chave (separadas por vírgula)</label><input id="articleKeywords" name="keywords" maxlength="300" value="${escapeHtml(article?.keywords || "")}" placeholder="acesso, login, senha" /></div><div class="field full"><label for="articleImage">Imagem editorial (URL Unsplash opcional)</label><input id="articleImage" name="image_url" value="${escapeHtml(article?.image_url || "")}" placeholder="https://images.unsplash.com/..." /></div></div><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" type="submit">${article ? "Salvar alterações" : "Criar artigo"}</button></div></form></section></div>`;
  document.getElementById("articleTitle").focus();
}

function renderAuth(setupRequired = false, setupAvailable = true, message = "") {
  const root = document.getElementById("authRoot");
  const app = document.getElementById("appRoot");
  document.getElementById("landingRoot").hidden = true;
  app.hidden = true;
  root.hidden = false;
  document.body.classList.remove("landing-mode");
  document.body.classList.add("auth-mode");
  const setupForm = setupRequired && setupAvailable;
  const error = message ? `<div class="auth-alert" role="alert">${icon("alert")}<span>${escapeHtml(message)}</span></div>` : "";
  root.innerHTML = `<div class="auth-layout"><section class="auth-story"><img class="auth-logo" src="/assets/brand/Logotipo%20Contracampo%20Copiloto%20com%20emblema%20de%20cita%C3%A7%C3%A3o.png" alt="Contracampo Copiloto"/><div class="auth-story-copy"><span class="eyebrow"><span class="pulse"></span> SUPORTE COM CONTEXTO</span><h1>Uma boa resposta começa com uma boa fonte.</h1><p>Organize solicitações, encontre orientação na base e deixe a decisão final com a equipe.</p></div><div class="auth-story-image"><img data-fallback loading="lazy" decoding="async" src="https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=900&q=78" alt="Equipe colaborando em uma análise de suporte"/></div><div class="auth-story-caption"><span></span> Conhecimento verificável. Decisão humana.</div></section><section class="auth-form-wrap"><div class="auth-form-card"><div class="auth-mark">${icon(setupForm ? "users" : "key")}</div><span class="auth-overline">${setupForm ? "PRIMEIRO ACESSO" : setupRequired ? "CONFIGURAÇÃO NECESSÁRIA" : "ÁREA DE TRABALHO"}</span><h2>${setupForm ? "Criar conta administradora." : setupRequired ? "Acesso inicial pendente." : "Entre na sua conta."}</h2><p class="auth-intro">${setupForm ? "Registre a primeira pessoa administradora. Essa chave só é usada nesta etapa." : setupRequired ? "A chave de configuração inicial ainda não está habilitada. Solicite a configuração ao responsável pelo sistema." : "Use seu e-mail corporativo e a senha individual fornecida pela administração."}</p>${error}${setupForm ? `<form id="setupForm" class="auth-fields"><label class="field"><span>Nome completo</span><input name="display_name" autocomplete="name" minlength="2" maxlength="80" required placeholder="Seu nome"/></label><label class="field"><span>E-mail</span><input name="email" type="email" autocomplete="email" required placeholder="voce@empresa.com.br"/></label><label class="field"><span>Senha pessoal</span><input name="password" type="password" autocomplete="new-password" minlength="10" maxlength="128" required placeholder="Pelo menos 10 caracteres"/><small>Combine letras maiúsculas, minúsculas, números e símbolos.</small></label><label class="field"><span>Chave de configuração</span><input name="setup_token" type="password" autocomplete="off" required placeholder="Chave de uso único"/></label><button class="button primary auth-submit" type="submit">Criar conta e entrar ${icon("key","button-icon")}</button></form>` : setupRequired ? `<button class="button secondary auth-submit" data-action="retry-auth">Verificar novamente ${icon("refresh","button-icon")}</button>` : `<form id="loginForm" class="auth-fields"><label class="field"><span>E-mail</span><input name="email" type="email" autocomplete="username" required value="" placeholder="voce@empresa.com.br"/></label><label class="field"><span>Senha</span><input name="password" type="password" autocomplete="current-password" required placeholder="Sua senha"/></label><button class="button primary auth-submit" type="submit">Entrar no Contracampo ${icon("key","button-icon")}</button></form>`}<div class="auth-security">${icon("shield")}<span>Conexão protegida · sessões individuais · acesso registrado</span></div></div><div class="auth-foot">Desenvolvido por <strong>LMX Soluções Digitais/Segundo Almeida</strong></div></section></div>`;
  hydrateStaticIcons();
  imageFallbacks(root);
}

function landingPreviewContent(step) {
  if (step === "sources") return `<div class="landing-preview-kicker">${icon("bookOpen")} FONTE ENCONTRADA</div><h3>Resolver falha de conexão na VPN</h3><p class="landing-preview-copy">O artigo publicado orienta as primeiras verificações e indica o que registrar antes de escalar.</p><div class="landing-source-mini"><span class="landing-source-mark">A1</span><span><strong>Artigo consultado</strong><small>Conectividade · atualizado pela equipe</small></span><span class="landing-source-check">${icon("checkCircle")}</span></div><div class="landing-preview-foot">A resposta fica ligada ao conteúdo que a sustenta.</div>`;
  if (step === "review") return `<div class="landing-preview-kicker">${icon("shield")} DECISÃO DA EQUIPE</div><h3>Resposta pronta para revisão</h3><p class="landing-preview-copy">“Confirme a conexão com a internet e reinicie o cliente VPN. Se persistir, registre o horário e a mensagem exibida.”</p><div class="landing-review-state"><span>${icon("checkCircle")} Aprovada</span><strong>Envio manual</strong></div><div class="landing-preview-foot">A equipe edita, aprova e registra quando enviar por outro canal.</div>`;
  return `<div class="landing-preview-kicker">${icon("sparkle")} TRIAGEM SUGERIDA</div><h3>VPN desconecta ao iniciar o trabalho remoto</h3><p class="landing-preview-copy">A solicitação recebe uma sugestão de classificação para a pessoa atendente revisar.</p><div class="landing-classification"><span class="landing-category-label">${icon("wifi")} Conectividade</span><span class="landing-priority-label">Prioridade alta</span></div><div class="landing-preview-foot">Categoria e prioridade podem ser alteradas antes de salvar.</div>`;
}

function renderLanding() {
  const logo = "/assets/brand/Logotipo%20Contracampo%20Copiloto%20com%20emblema%20de%20cita%C3%A7%C3%A3o.png";
  const steps = [
    { id: "triage", icon: "tag", title: "Triagem", text: "Categoria e prioridade sugeridas para revisão." },
    { id: "sources", icon: "bookOpen", title: "Fontes", text: "Artigos usados aparecem junto à resposta." },
    { id: "review", icon: "shield", title: "Decisão humana", tabTitle: "Equipe", text: "A equipe revisa, aprova e registra o envio." }
  ];
  const tabs = steps.map(step => `<button class="landing-preview-tab ${state.landingStep === step.id ? "active" : ""}" data-action="landing-step" data-step="${step.id}" aria-pressed="${state.landingStep === step.id}">${step.tabTitle || step.title}</button>`).join("");
  return `<div class="landing-page">
    <header class="landing-header"><a class="landing-brand" href="#topo" aria-label="Contracampo Copiloto, início"><img src="${logo}" alt="Contracampo Copiloto"/><span>SUPORTE INTERNO</span></a><nav class="landing-nav" aria-label="Apresentação"><a href="#como-funciona">O fluxo</a><a href="#principios">Compromissos</a></nav><a class="button landing-header-cta" href="#painel" data-action="enter-app">Acessar painel</a></header>
    <main id="topo">
      <section class="landing-hero"><div class="landing-copy"><span class="landing-eyebrow"><i></i> CONTRACAMPO COPILOTO · SUPORTE COM CONTEXTO</span><h1>Sua base orienta.<br/><em>Sua equipe decide.</em></h1><p>O copiloto cruza solicitações com artigos publicados, sugere categoria e prioridade e prepara rascunhos com fontes visíveis — para a equipe revisar antes de usar.</p><div class="landing-hero-actions"><a class="button landing-primary" href="#painel" data-action="enter-app">Entrar no painel</a><a class="landing-text-link" href="#como-funciona">Ver o fluxo <span>↓</span></a></div><div class="landing-assurance"><span class="landing-assurance-icon">${icon("shield")}</span><span><strong>Sem envio automático</strong><small>A decisão permanece com quem atende.</small></span></div></div>
        <div class="landing-showcase"><div class="landing-photo"><img src="/assets/landing/support-team-wide.webp" alt="Duas profissionais de suporte colaboram em um escritório, com detalhes ameixa, coral e verde" loading="eager" fetchpriority="high"/><div class="landing-photo-caption"><span class="landing-photo-dot"></span> CONHECIMENTO EM AÇÃO</div><div class="landing-photo-tag">BASE DA EQUIPE <span>·</span> RESPOSTA</div></div><section class="landing-preview-card" aria-label="Prévia interativa do fluxo de suporte"><div class="landing-preview-head"><div><span class="landing-preview-label">ASSISTÊNCIA RASTREÁVEL</span><strong>Do pedido à decisão</strong></div><span class="landing-live-mark"><i></i> EM 3 ETAPAS</span></div><div class="landing-preview-tabs" role="group" aria-label="Etapas do fluxo">${tabs}</div><div class="landing-preview-content" id="landingPreviewContent" aria-live="polite">${landingPreviewContent(state.landingStep)}</div><div class="landing-preview-progress"><span class="${state.landingStep === "triage" ? "current" : "complete"}"></span><span class="${state.landingStep === "sources" ? "current" : state.landingStep === "review" ? "complete" : ""}"></span><span class="${state.landingStep === "review" ? "current" : ""}"></span></div></section></div>
      </section>
      <section class="landing-method" id="como-funciona"><div class="landing-method-heading"><span class="landing-eyebrow"><i></i> UM FLUXO CURTO, COM A EQUIPE NO CENTRO</span><h2>Do pedido à resposta.<br/><em>Com a fonte sempre à vista.</em></h2><p>Toque em uma etapa para ver a assistência em ação.</p></div><div class="landing-step-grid">${steps.map((step,index) => `<button class="landing-step-card ${state.landingStep === step.id ? "active" : ""}" data-action="landing-step" data-step="${step.id}" aria-pressed="${state.landingStep === step.id}"><span class="landing-step-number">0${index + 1}</span><span class="landing-step-icon">${icon(step.icon)}</span><strong>${step.title}</strong><span class="landing-step-copy">${step.text}</span><span class="landing-step-state">${state.landingStep === step.id ? "Selecionado" : "Ver etapa"}</span></button>`).join("")}</div></section>
      <section class="landing-principles" id="principios"><div class="landing-principle-intro"><span class="landing-eyebrow"><i></i> UMA REGRA QUE NÃO MUDA</span><h2>A IA sugere.<br/>A equipe responde.</h2></div><div class="landing-principle-list"><article><span>${icon("bookOpen")}</span><div><strong>Fontes visíveis</strong><p>Cada rascunho mostra os artigos que o sustentam.</p></div></article><article><span>${icon("alert")}</span><div><strong>Sem base, sem invenção</strong><p>Quando falta evidência, o sistema avisa com clareza.</p></div></article><article><span>${icon("send")}</span><div><strong>Envio sempre manual</strong><p>A equipe decide, aprova e registra o envio por outro canal.</p></div></article></div></section>
    </main>
    <footer class="landing-footer"><span>Contracampo Copiloto <i>·</i> ambiente de demonstração · dados fictícios; a IA apenas sugere e a equipe decide</span><span>Desenvolvido por <strong>LMX Soluções Digitais/Segundo Almeida</strong></span></footer>
  </div>`;
}

function showLanding() {
  const landing = document.getElementById("landingRoot");
  document.getElementById("authRoot").hidden = true;
  document.getElementById("appRoot").hidden = true;
  landing.hidden = false;
  document.body.classList.remove("auth-mode");
  document.body.classList.add("landing-mode");
  landing.innerHTML = renderLanding();
  imageFallbacks(landing);
}

function updateLandingStep(step) {
  if (!["triage", "sources", "review"].includes(step)) return;
  state.landingStep = step;
  document.querySelectorAll("[data-action='landing-step']").forEach(button => {
    const active = button.dataset.step === step;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
    const stateLabel = button.querySelector(".landing-step-state");
    if (stateLabel) stateLabel.textContent = active ? "Selecionado" : "Ver etapa";
  });
  const content = document.getElementById("landingPreviewContent");
  if (content) content.innerHTML = landingPreviewContent(step);
  document.querySelectorAll(".landing-preview-progress span").forEach((bar, index) => {
    bar.className = index < ["triage", "sources", "review"].indexOf(step) ? "complete" : index === ["triage", "sources", "review"].indexOf(step) ? "current" : "";
  });
}

async function enterWorkspace() {
  if (window.location.hash !== "#painel") history.pushState({ app: true }, "", "#painel");
  document.getElementById("landingRoot").hidden = true;
  await checkAuth();
}

function showLogin(message = "") {
  state.user = null;
  state.role = null;
  state.data = null;
  state.team = null;
  state.detail = null;
  renderAuth(false, true, message);
}

async function beginSession(user) {
  state.user = user;
  state.role = user.role;
  state.view = "overview";
  state.team = null;
  state.search = "";
  document.getElementById("authRoot").hidden = true;
  document.getElementById("landingRoot").hidden = true;
  document.getElementById("appRoot").hidden = false;
  document.body.classList.remove("auth-mode");
  document.body.classList.remove("landing-mode");
  hydrateStaticIcons();
  updateRoleUI();
  try { await refreshData(); }
  catch (error) { toast(error.message, "error"); }
}

async function checkAuth() {
  const root = document.getElementById("authRoot");
  document.getElementById("landingRoot").hidden = true;
  root.innerHTML = `<div class="auth-loading"><span class="spinner"></span><span>Conectando ao espaço de trabalho</span></div>`;
  try {
    const result = await api("/api/auth/session");
    if (result.user) return beginSession(result.user);
    renderAuth(Boolean(result.setupRequired), Boolean(result.setupAvailable));
  } catch (error) {
    renderAuth(false, true, `Não foi possível conectar ao serviço de acesso. ${error.message}`);
  }
}

async function submitAuth(form, setup = false) {
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    const result = await api(setup ? "/api/auth/setup" : "/api/auth/login", { method: "POST", body: JSON.stringify(data) });
    await beginSession(result.user);
  } catch (error) {
    const setupRequired = form.id === "setupForm";
    renderAuth(setupRequired, true, error.message);
    document.querySelector(`#${form.id} input[name="email"]`)?.focus();
  }
}

function openAccountSettings() {
  document.getElementById("modalRoot").innerHTML = `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal account-modal" role="dialog" aria-modal="true" aria-labelledby="accountModalTitle"><div class="modal-head"><div><div class="eyebrow"><span class="pulse"></span> CONTA INDIVIDUAL</div><h2 id="accountModalTitle">${escapeHtml(state.user.display_name)}.</h2><p>${escapeHtml(state.user.email)} · ${state.role === "admin" ? "Administrador" : "Atendente"}</p></div><button class="detail-close" data-action="close-modal" aria-label="Fechar">${icon("close")}</button></div><form id="accountForm"><div class="form-grid"><div class="field full"><label for="currentPassword">Senha atual</label><input id="currentPassword" type="password" name="current_password" autocomplete="current-password" required/></div><div class="field full"><label for="newPassword">Nova senha</label><input id="newPassword" type="password" name="new_password" autocomplete="new-password" minlength="10" maxlength="128" required/><span class="field-help">Pelo menos 10 caracteres e três tipos de caracteres. A alteração encerra outras sessões.</span></div><div class="field full"><label for="confirmNewPassword">Confirmar nova senha</label><input id="confirmNewPassword" type="password" autocomplete="new-password" minlength="10" maxlength="128" required/></div></div><div class="modal-actions"><button class="button danger" type="button" data-action="logout">Sair da conta</button><button class="button primary" type="submit">Alterar senha</button></div></form></section></div>`;
}

function openNewUser() {
  if (state.role !== "admin") return;
  document.getElementById("modalRoot").innerHTML = `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="newUserTitle"><div class="modal-head"><div><div class="eyebrow"><span class="pulse"></span> ACESSO DA EQUIPE</div><h2 id="newUserTitle">Adicionar pessoa.</h2><p>Crie uma conta individual e entregue a senha inicial por um canal separado.</p></div><button class="detail-close" data-action="close-modal" aria-label="Fechar">${icon("close")}</button></div><form id="newUserForm"><div class="form-grid"><div class="field full"><label for="userName">Nome</label><input id="userName" name="display_name" required minlength="2" maxlength="80" autocomplete="name"/></div><div class="field full"><label for="userEmail">E-mail</label><input id="userEmail" name="email" type="email" required autocomplete="email"/></div><div class="field"><label for="userRole">Perfil</label><select id="userRole" name="role"><option value="attendant">Atendente</option><option value="admin">Administrador</option></select></div><div class="field"><label for="userPassword">Senha inicial</label><input id="userPassword" name="password" type="password" minlength="10" maxlength="128" required autocomplete="new-password"/><span class="field-help">10 caracteres ou mais.</span></div></div><div class="modal-actions"><button class="button secondary" type="button" data-action="close-modal">Cancelar</button><button class="button primary" type="submit">Criar conta</button></div></form></section></div>`;
}

function openResetPassword(userId) {
  const user = state.team?.find(item => item.id === userId);
  if (!user) return;
  document.getElementById("modalRoot").innerHTML = `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="resetPasswordTitle"><div class="modal-head"><div><div class="eyebrow"><span class="pulse"></span> ACESSO DA EQUIPE</div><h2 id="resetPasswordTitle">Redefinir senha.</h2><p>Conta de ${escapeHtml(user.display_name)}. A senha inicial deve ser entregue em canal separado.</p></div><button class="detail-close" data-action="close-modal" aria-label="Fechar">${icon("close")}</button></div><form id="resetPasswordForm" data-id="${escapeHtml(userId)}"><div class="field"><label for="resetPassword">Nova senha inicial</label><input id="resetPassword" name="password" type="password" minlength="10" maxlength="128" required autocomplete="new-password"/></div><div class="modal-actions"><button class="button secondary" type="button" data-action="close-modal">Cancelar</button><button class="button primary" type="submit">Redefinir senha</button></div></form></section></div>`;
}

async function signOut() {
  try { await api("/api/auth/logout", { method: "POST", body: "{}" }); } catch {}
  closeModal();
  state.user = null;
  state.role = null;
  state.data = null;
  state.team = null;
  document.getElementById("mobileNav").innerHTML = "";
  history.replaceState({}, "", `${window.location.pathname}${window.location.search}`);
  showLanding();
}

async function openRequest(id) {
  document.getElementById("modalRoot").innerHTML = `<div class="detail-backdrop" data-action="backdrop-close"><section class="detail-panel" role="dialog" aria-modal="true" aria-label="Detalhe da solicitação"><div class="loading-state"><span class="spinner"></span></div></section></div>`;
  try {
    const detail = await api(`/api/requests/${encodeURIComponent(id)}`);
    state.detail = detail;
    renderDetail();
  } catch (error) { closeModal(); toast(error.message, "error"); }
}

function renderDetail() {
  const { request, suggestion, history } = state.detail;
  const categories = state.data.categories.map(category => `<option value="${escapeHtml(category.id)}" ${request.category_id === category.id ? "selected" : ""}>${escapeHtml(category.name)}</option>`).join("");
  const priorities = ["urgent","high","normal","low"].map(value => `<option value="${value}" ${request.priority === value ? "selected" : ""}>${priorityLabel(value)}</option>`).join("");
  const statuses = ["new","in_progress","waiting","resolved"].map(value => `<option value="${value}" ${request.status === value ? "selected" : ""}>${statusLabel(value)}</option>`).join("");
  let aiPanel = `<div class="detail-card"><div class="panel-head"><div><h3>Resposta sugerida</h3><p>Geração sob demanda, sempre com revisão humana.</p></div><button class="button small primary" data-action="generate" ${state.busy || state.data.usage.blocked ? "disabled" : ""}>${state.busy ? `<span class="spinner"></span> Gerando` : `${icon("sparkle","button-icon")} Gerar rascunho`}</button></div>${state.data.usage.blocked ? `<div class="evidence-warning">${icon("alert")}<span>O limite diário foi atingido. A IA ficará pausada até ${escapeHtml(resetTime(state.data.usage.resetAt))} (horário de Brasília).</span></div>` : ""}`;
  if (!suggestion) aiPanel += `<div class="empty-state">Gere uma sugestão para buscar artigos publicados relacionados a esta solicitação.</div>`;
  else if (suggestion.status === "insufficient_evidence") aiPanel += `<div class="evidence-warning">${icon("alert")}<span>Não encontrei base suficiente nos artigos publicados. A IA não inventou uma solução. Revise o caso e, se necessário, amplie a base de conhecimento.</span></div>${suggestion.sources?.length ? renderSources(suggestion.sources) : ""}`;
  else {
    const value = suggestion.edited_answer || suggestion.answer || "";
    const sent = Boolean(suggestion.sent_at);
    const displayStatus = sent ? "sent" : suggestion.status;
    const notice = sent ? "O envio foi registrado manualmente; nenhuma mensagem saiu pelo sistema." : suggestion.status === "approved" ? "A resposta está aprovada. Depois de enviá-la por outro canal, registre o envio aqui." : suggestion.status === "rejected" ? "Esta sugestão foi rejeitada e não pode ser marcada como enviada." : "Esta sugestão não foi enviada. A equipe decide se aprova, edita ou rejeita.";
    const reviewTitle = sent ? "Envio registrado pela equipe" : suggestion.status === "approved" ? "Aprovada · aguardando envio" : "Sugestão rejeitada";
    const reviewerLine = `${escapeHtml(suggestion.reviewer || "Equipe")} · revisão em ${escapeHtml(localDate(suggestion.reviewed_at,{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}))}`;
    const sentLine = sent ? `${escapeHtml(suggestion.sent_by || "Equipe")} · envio registrado em ${escapeHtml(localDate(suggestion.sent_at,{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}))}` : reviewerLine;
    aiPanel += `<div class="suggestion-badges">${statusChip(displayStatus)}<span class="category-pill">${number(suggestion.neurons)} neurônios</span></div><div class="field"><label for="draftAnswer">Rascunho editável da equipe</label><textarea id="draftAnswer" ${suggestion.status === "pending_review" ? "" : "readonly"}>${escapeHtml(value)}</textarea></div>${renderSources(suggestion.sources || [])}<div class="review-notice">${icon("shield")} ${notice}</div>${suggestion.status === "pending_review" ? `<div class="detail-actions"><button class="button jade" data-action="approve">${icon("check","button-icon")} Aprovar revisão</button><button class="button danger" data-action="reject">${icon("close","button-icon")} Rejeitar</button></div>` : `<div class="review-card ${sent ? "sent" : ""}"><div class="review-icon">${icon(sent || suggestion.status === "approved" ? "checkCircle" : "closeCircle")}</div><div class="review-text"><strong>${reviewTitle}</strong><p>${sentLine}</p>${sent ? `<small>${reviewerLine}</small>` : ""}</div></div>${suggestion.status === "approved" && !sent ? `<div class="detail-actions sent-action-row"><button class="button sent-action" data-action="mark-sent">${icon("send","button-icon")} Registrar envio</button></div>` : ""}`}`;
  }
  aiPanel += `</div>`;
  document.getElementById("modalRoot").innerHTML = `<div class="detail-backdrop" data-action="backdrop-close"><section class="detail-panel" role="dialog" aria-modal="true" aria-labelledby="detailTitle"><div class="detail-top"><div><div class="eyebrow"><span class="pulse"></span>${escapeHtml(request.code)} · ${escapeHtml(relativeDate(request.created_at))}</div><h2 id="detailTitle">${escapeHtml(request.subject)}</h2><div class="suggestion-badges">${categoryChip(request)}${priorityChip(request.priority)}${statusChip(request.status)}</div></div><button class="detail-close" data-action="close-modal" aria-label="Fechar detalhe">${icon("close")}</button></div><div class="detail-layout"><div class="detail-card"><div class="panel-head"><div><h3>Contexto da solicitação</h3><p>Descrição registrada pela equipe.</p></div><span class="ticket-code">${escapeHtml(request.code)}</span></div><div class="detail-description">${escapeHtml(request.description)}</div><div class="detail-meta-grid"><div class="field"><label for="ticketCategory">Categoria atual</label><select id="ticketCategory">${categories}</select><span class="field-help">Sugestão: ${escapeHtml(request.suggested_category_name || categoryName(request.suggested_category_id))}</span></div><div class="field"><label for="ticketPriority">Prioridade atual</label><select id="ticketPriority">${priorities}</select><span class="field-help">Sugestão: ${escapeHtml(priorityLabel(request.suggested_priority))}</span></div><div class="field"><label for="ticketStatus">Status</label><select id="ticketStatus">${statuses}</select></div><div class="field"><label>Tempo em aberto</label><input value="${escapeHtml(formatDuration(Math.floor((Date.now()-Date.parse(request.created_at))/60000)))}" disabled /></div></div><div class="detail-actions"><button class="button small secondary" data-action="apply-classification">${icon("sparkle","button-icon")} Aplicar sugestões</button><button class="button small primary" data-action="save-classification">Salvar alterações</button></div></div>${aiPanel}<div class="detail-card"><div class="panel-head"><div><h3>Histórico deste caso</h3><p>Decisões registradas no Cloudflare D1.</p></div></div><div class="detail-history">${history.length ? history.slice(0,6).map(item => `<div class="detail-history-item"><span><strong>${escapeHtml(actionLabel(item.action))}</strong><br/>${escapeHtml(item.actor)}</span><span>${escapeHtml(localDate(item.created_at,{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}))}</span></div>`).join("") : `<div class="empty-state">Sem eventos registrados ainda.</div>`}</div></div></div></section></div>`;
  imageFallbacks(document.getElementById("modalRoot"));
}

function renderSources(sources) {
  if (!sources.length) return "";
  return `<div class="panel-head" style="margin:12px 0 7px"><div><h3 style="font-family:var(--body);font-size:10px;letter-spacing:0">Fontes consultadas</h3><p>Artigos publicados recuperados para este rascunho.</p></div><span class="small-muted">${sources.length} fonte(s)</span></div><div class="source-list">${sources.map(source => `<div class="source-card"><div class="source-thumb"><img data-fallback src="${escapeHtml(state.data.articles.find(a=>a.id===source.id)?.image_url || "https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=240&q=70")}" alt=""/></div><div class="source-copy"><strong><span>${escapeHtml(source.ref)}</span>${escapeHtml(source.title)}</strong><small>${escapeHtml(source.summary || source.snippet || "Artigo publicado na base interna.")}</small></div></div>`).join("")}</div>`;
}

function closeModal() {
  document.getElementById("modalRoot").innerHTML = "";
  state.detail = null;
}

async function submitAccountPassword(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  const confirm = document.getElementById("confirmNewPassword").value;
  if (data.new_password !== confirm) return toast("A confirmação da senha não confere.", "error");
  try {
    const result = await api("/api/auth/password", { method: "PATCH", body: JSON.stringify(data) });
    closeModal();
    toast(result.message);
  } catch (error) { toast(error.message, "error"); }
}

async function submitNewUser(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    await api("/api/users", { method: "POST", body: JSON.stringify(data) });
    state.team = (await api("/api/users")).users;
    closeModal();
    render();
    toast("Conta criada. Compartilhe a senha inicial por um canal separado.");
  } catch (error) { toast(error.message, "error"); }
}

async function toggleUserAccess(id) {
  const account = state.team?.find(user => user.id === id);
  if (!account) return;
  const active = !Number(account.is_active);
  try {
    await api(`/api/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ is_active: active }) });
    state.team = (await api("/api/users")).users;
    render();
    toast(active ? "Acesso reativado." : "Acesso suspenso e sessões encerradas.");
  } catch (error) { toast(error.message, "error"); }
}

async function submitUserPasswordReset(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    const result = await api(`/api/users/${encodeURIComponent(form.dataset.id)}/reset-password`, { method: "POST", body: JSON.stringify(data) });
    closeModal();
    state.team = (await api("/api/users")).users;
    render();
    toast(result.message);
  } catch (error) { toast(error.message, "error"); }
}

async function submitRequest(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  if (data.category_id === "auto") delete data.category_id;
  if (data.priority === "auto") delete data.priority;
  try {
    const result = await api("/api/requests", { method: "POST", body: JSON.stringify(data) });
    closeModal();
    await refreshData();
    toast(`${result.request.code} criada · sugestões de triagem calculadas.`);
    openRequest(result.request.id);
  } catch (error) { toast(error.message, "error"); }
}

async function saveClassification() {
  const request = state.detail?.request;
  if (!request) return;
  const body = { category_id: document.getElementById("ticketCategory").value, priority: document.getElementById("ticketPriority").value, status: document.getElementById("ticketStatus").value };
  try {
    state.detail = await api(`/api/requests/${encodeURIComponent(request.id)}`, { method: "PATCH", body: JSON.stringify(body) });
    await refreshData();
    renderDetail();
    toast("Classificação e status atualizados no histórico.");
  } catch (error) { toast(error.message, "error"); }
}

async function generateDraft(button) {
  if (!state.detail?.request || state.busy) return;
  state.busy = true;
  button.disabled = true;
  button.innerHTML = `<span class="spinner"></span> Buscando fontes`;
  let result;
  try {
    result = await api(`/api/requests/${encodeURIComponent(state.detail.request.id)}/suggest`, { method: "POST", body: "{}" });
  } catch (error) {
    if (error.usage) state.data.usage = error.usage;
    try {
      const [fresh, history] = await Promise.all([
        api("/api/bootstrap"),
        api("/api/history")
      ]);
      state.data = { ...fresh, history: history.events || [] };
      if (error.usage) state.data.usage = error.usage;
      if (state.detail) state.detail.history = state.data.history.filter(item => item.request_code === state.detail.request.code);
    } catch {}
    state.busy = false;
    render();
    if (state.detail) renderDetail();
    toast(error.message, "error");
    return;
  } finally { state.busy = false; }

  state.detail.suggestion = result.suggestion;
  try {
    const [fresh, history] = await Promise.all([
      api("/api/bootstrap"),
      api("/api/history")
    ]);
    state.data = { ...fresh, history: history.events || [] };
    state.detail.history = state.data.history.filter(item => item.request_code === state.detail.request.code);
  } catch {}
  state.busy = false;
  render();
  if (state.detail) renderDetail();
  toast(result.message, result.suggestion.status === "insufficient_evidence" ? "error" : "success");
}

async function reviewDraft(action) {
  const suggestion = state.detail?.suggestion;
  if (!suggestion) return;
  const answer = document.getElementById("draftAnswer")?.value || "";
  const note = action === "reject" ? "Rejeitada pela equipe após revisão." : "Revisada pela equipe.";
  try {
    const result = await api(`/api/suggestions/${encodeURIComponent(suggestion.id)}`, { method: "PATCH", body: JSON.stringify({ action, answer, note }) });
    state.detail.suggestion = result.suggestion;
    const fresh = await api("/api/bootstrap");
    const history = await api("/api/history");
    state.data = { ...fresh, history: history.events };
    state.detail = await api(`/api/requests/${encodeURIComponent(state.detail.request.id)}`);
    renderDetail();
    toast(result.message, action === "approve" ? "success" : "error");
  } catch (error) { toast(error.message, "error"); }
}

async function markSuggestionSent() {
  const suggestion = state.detail?.suggestion;
  if (!suggestion || suggestion.status !== "approved" || suggestion.sent_at) return;
  const confirmed = window.confirm("Confirma que a resposta aprovada já foi enviada por outro canal? O sistema apenas registrará quem marcou e quando.");
  if (!confirmed) return;
  try {
    const result = await api(`/api/suggestions/${encodeURIComponent(suggestion.id)}`, { method: "PATCH", body: JSON.stringify({ action: "mark_sent" }) });
    state.detail = await api(`/api/requests/${encodeURIComponent(state.detail.request.id)}`);
    const [fresh, history] = await Promise.all([api("/api/bootstrap"), api("/api/history")]);
    state.data = { ...fresh, history: history.events || [] };
    state.detail.history = state.data.history.filter(item => item.request_code === state.detail.request.code);
    renderDetail();
    toast(result.message);
  } catch (error) { toast(error.message, "error"); }
}

async function saveArticle(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  const id = form.dataset.id;
  try {
    await api(id ? `/api/articles/${encodeURIComponent(id)}` : "/api/articles", { method: id ? "PATCH" : "POST", body: JSON.stringify(data) });
    closeModal();
    await refreshData();
    toast(id ? "Artigo atualizado." : "Artigo criado.");
  } catch (error) { toast(error.message, "error"); }
}

async function toggleArticle(id) {
  if (state.role !== "admin") return toast("Somente o administrador pode alterar a publicação.", "error");
  const article = state.data.articles.find(item => item.id === id);
  if (!article) return;
  const status = article.status === "published" ? "archived" : "published";
  try {
    await api(`/api/articles/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ status }) });
    await refreshData();
    toast(status === "published" ? "Artigo publicado e disponível para recuperação." : "Artigo arquivado; não será usado pela busca.");
  } catch (error) { toast(error.message, "error"); }
}

function debounce(fn, delay = 230) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}

const queryRequests = debounce(async value => {
  state.search = value;
  state.view = "requests";
  try {
    const result = await api(`/api/requests?q=${encodeURIComponent(value)}`);
    state.data.requests = result.requests;
    render();
  } catch (error) { toast(error.message, "error"); }
}, 250);

document.addEventListener("click", async event => {
  const button = event.target.closest("button, a[data-action], [data-open-ticket], .global-search, .request-card, [data-action='backdrop-close']");
  if (!button) return;
  if (button.matches(".global-search")) {
    if (window.innerWidth <= 700) {
      button.classList.toggle("search-expanded");
      const input = button.querySelector("input");
      if (button.classList.contains("search-expanded")) input?.focus();
    }
    return;
  }
  const view = button.dataset.view;
  if (view) { goView(view); return; }
  const action = button.dataset.action;
  if (action === "enter-app") { event.preventDefault(); await enterWorkspace(); return; }
  if (action === "landing-step") { event.preventDefault(); updateLandingStep(button.dataset.step); return; }
  if (action === "new-request") { openNewRequest(); return; }
  if (action === "new-article") { openArticleEditor(); return; }
  if (action === "new-user") { openNewUser(); return; }
  if (action === "toggle-user") { await toggleUserAccess(button.dataset.id); return; }
  if (action === "reset-user-password") { openResetPassword(button.dataset.id); return; }
  if (action === "account") { openAccountSettings(); return; }
  if (action === "logout") { await signOut(); return; }
  if (action === "retry-auth") { await checkAuth(); return; }
  if (action === "edit-article") { openArticleEditor(state.data.articles.find(item => item.id === button.dataset.id)); return; }
  if (action === "toggle-article") { await toggleArticle(button.dataset.id); return; }
  if (action === "close-modal") { closeModal(); return; }
  if (action === "backdrop-close" && event.target === button) { closeModal(); return; }
  if (action === "apply-classification") {
    const req = state.detail?.request;
    if (req) {
      document.getElementById("ticketCategory").value = req.suggested_category_id;
      document.getElementById("ticketPriority").value = req.suggested_priority;
      toast("Sugestões aplicadas. Salve para registrar a decisão.");
    }
    return;
  }
  if (action === "save-classification") { await saveClassification(); return; }
  if (action === "generate") { await generateDraft(button); return; }
  if (action === "approve") { await reviewDraft("approve"); return; }
  if (action === "reject") { await reviewDraft("reject"); return; }
  if (action === "mark-sent") { await markSuggestionSent(); return; }
  if (action === "clear-search") { state.search = ""; document.getElementById("globalSearch").value = ""; queryRequests(""); return; }
  if (button.dataset.filterRequest) { state.requestFilter = button.dataset.filterRequest; render(); return; }
  if (button.dataset.filterArticle) { state.articleFilter = button.dataset.filterArticle; render(); return; }
  if (button.dataset.openTicket) { await openRequest(button.dataset.openTicket); return; }
  if (button.id === "sideAccountButton" || button.id === "topAccountButton") { openAccountSettings(); return; }
});

document.addEventListener("submit", async event => {
  if (event.target.id === "loginForm") { event.preventDefault(); await submitAuth(event.target); }
  if (event.target.id === "setupForm") { event.preventDefault(); await submitAuth(event.target, true); }
  if (event.target.id === "accountForm") { event.preventDefault(); await submitAccountPassword(event.target); }
  if (event.target.id === "newUserForm") { event.preventDefault(); await submitNewUser(event.target); }
  if (event.target.id === "resetPasswordForm") { event.preventDefault(); await submitUserPasswordReset(event.target); }
  if (event.target.id === "requestForm") { event.preventDefault(); await submitRequest(event.target); }
  if (event.target.id === "articleForm") { event.preventDefault(); await saveArticle(event.target); }
});

document.addEventListener("input", event => {
  if (event.target.id === "globalSearch") {
    if (event.target.value.trim()) queryRequests(event.target.value.trim());
    else if (state.search) queryRequests("");
  }
  if (event.target.id === "requestSearch") queryRequests(event.target.value.trim());
  if (event.target.id === "knowledgeSearch") { state.search = event.target.value.trim(); render(); document.getElementById("knowledgeSearch")?.focus(); }
  if (event.target.id === "historySearch") { state.search = event.target.value.trim(); render(); document.getElementById("historySearch")?.focus(); }
});

document.addEventListener("keydown", async event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    const search = document.getElementById("globalSearch");
    search?.focus();
  }
  if (event.key === "Escape") closeModal();
  if ((event.key === "Enter" || event.key === " ") && event.target.matches(".request-card[role=button]")) {
    event.preventDefault();
    await openRequest(event.target.dataset.openTicket);
  }
});

async function start() {
  hydrateStaticIcons();
  if (window.location.hash === "#painel") await checkAuth();
  else showLanding();
}

window.addEventListener("hashchange", () => {
  if (window.location.hash === "#painel") checkAuth();
  else if (document.getElementById("landingRoot").hidden) showLanding();
});

start();
