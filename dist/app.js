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
  return `<div class="${large ? "big-ring" : "quota-content"}">${!large ? `<div class="quota-ring"><svg viewBox="0 0 72 72"><circle class="track" cx="36" cy="36" r="29"/><circle class="progress" cx="36" cy="36" r="29" style="stroke-dasharray:${circumference};stroke-dashoffset:${circumference * (1-pct/100)}"/></svg><div class="ring-center">${pct}%</div></div><div class="quota-info"><strong>${number(used)} <small>neurônios</small></strong><span>de ${number(cap)} disponíveis no limite deste app</span><small>${number(Math.max(0,cap-used))} restantes · bloqueio automático ativo</small></div>` : `<svg viewBox="0 0 116 116"><circle class="track"