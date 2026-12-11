const MODEL = "@cf/zai-org/glm-4.7-flash";
const INPUT_NEURONS_PER_MILLION = 5500;
const OUTPUT_NEURONS_PER_MILLION = 36364;
const MAX_COMPLETION_TOKENS = 400;
const MAX_RESERVATION = 120;
const SAFETY_BUFFER = 200;
const ALLOWED_ORIGINS = new Set([
  "https://contracampo-copiloto.boundlessanchovy32.chatgpt.site",
  "https://contracampocopiloto.netlify.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173"
]);

class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (!ALLOWED_ORIGINS.has(origin)) return json({ error: "ORIGIN_NOT_ALLOWED", message: "Origem não autorizada para este serviço." }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });

    try {
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, "") || "/";
      if (request.method === "GET" && path === "/api/health") return json({ ok: true, service: "Contracampo Copiloto API", storage: "Cloudflare D1", ai: MODEL }, 200, origin);
      if (request.method === "GET" && path === "/api/auth/session") return json(await authSessionState(request, env), 200, origin);
      if (request.method === "POST" && path === "/api/auth/setup") return await setupFirstAdmin(request, env, origin);
      if (request.method === "POST" && path === "/api/auth/login") return await login(request, env, origin);
      if (request.method === "POST" && path === "/api/auth/logout") return await logout(request, env, origin);

      const user = await sessionUser(request, env);
      requireAuth(user);
      if (request.method === "PATCH" && path === "/api/auth/password") return await changeOwnPassword(request, env, user, origin);
      if (request.method === "GET" && path === "/api/users") {
        requireAdmin(user.role);
        return json({ users: await listUsers(env) }, 200, origin);
      }
      if (request.method === "POST" && path === "/api/users") {
        requireAdmin(user.role);
        return json(await createUser(request, env, user), 201, origin);
      }
      const userMatch = path.match(/^\/api\/users\/([a-zA-Z0-9-]+)$/);
      if (request.method === "PATCH" && userMatch) {
        requireAdmin(user.role);
        return json(await updateUser(request, env, user, userMatch[1]), 200, origin);
      }
      const resetPasswordMatch = path.match(/^\/api\/users\/([a-zA-Z0-9-]+)\/reset-password$/);
      if (request.method === "POST" && resetPasswordMatch) {
        requireAdmin(user.role);
        return json(await resetUserPassword(request, env, user, resetPasswordMatch[1]), 200, origin);
      }

      const actor = user;
      if (request.method === "GET" && path === "/api/bootstrap") return json(await bootstrap(env, user.role === "admin"), 200, origin);
      if (request.method === "GET" && path === "/api/requests") return json({ requests: await listRequests(env, url.searchParams.get("q") || "") }, 200, origin);
      if (request.method === "POST" && path === "/api/requests") return json(await createRequest(request, env, actor), 201, origin);
      if (request.method === "GET" && path === "/api/articles") return json({ articles: await listArticles(env, user.role === "admin") }, 200, origin);
      if (request.method === "POST" && path === "/api/articles") {
        requireAdmin(user.role);
        return json(await createArticle(request, env, actor), 201, origin);
      }
      if (request.method === "GET" && path === "/api/history") return json({ events: await listHistory(env, url.searchParams.get("q") || "") }, 200, origin);
      if (request.method === "GET" && path === "/api/usage") return json({ usage: await getUsage(env) }, 200, origin);

      const requestMatch = path.match(/^\/api\/requests\/([a-zA-Z0-9-]+)$/);
      if (request.method === "GET" && requestMatch) return json(await getRequestDetail(env, requestMatch[1]), 200, origin);
      if (request.method === "PATCH" && requestMatch) return json(await updateRequest(request, env, actor, requestMatch[1]), 200, origin);

      const suggestMatch = path.match(/^\/api\/requests\/([a-zA-Z0-9-]+)\/suggest$/);
      if (request.method === "POST" && suggestMatch) return json(await generateSuggestion(request, env, actor, suggestMatch[1]), 201, origin);

      const articleMatch = path.match(/^\/api\/articles\/([a-zA-Z0-9-]+)$/);
      if (request.method === "PATCH" && articleMatch) {
        requireAdmin(user.role);
        return json(await updateArticle(request, env, actor, articleMatch[1]), 200, origin);
      }

      const reviewMatch = path.match(/^\/api\/suggestions\/([a-zA-Z0-9-]+)$/);
      if (request.method === "PATCH" && reviewMatch) return json(await reviewSuggestion(request, env, actor, reviewMatch[1]), 200, origin);

      throw new HttpError(404, "NOT_FOUND", "Esse caminho não existe.");
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      console.error(JSON.stringify({ message: "request failed", path: new URL(request.url).pathname, status, code: error instanceof HttpError ? error.code : "INTERNAL_ERROR" }));
      const payload = error instanceof HttpError
        ? { error: error.code, message: error.message, ...error.extra }
        : { error: "INTERNAL_ERROR", message: "Não foi possível concluir a operação. Tente novamente." };
      return json(payload, status, origin);
    }
  }
};

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(value, status = 200, origin = "", extraHeaders = {}) {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  if (origin) for (const [key, value] of Object.entries(corsHeaders(origin))) headers.set(key, value);
  for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  return new Response(JSON.stringify(value), { status, headers });
}

const SESSION_COOKIE = "__Host-cc_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12;
// Cloudflare Workers Web Crypto rejects PBKDF2 iteration counts above 100,000.
// Keep every generated and dummy hash within the runtime's supported ceiling.
const PASSWORD_ITERATIONS = 100000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_LIMIT = 20;
const LOGIN_ACCOUNT_LIMIT = 8;
const DUMMY_PASSWORD_HASH = "pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

function requireAuth(user) {
  if (!user) throw new HttpError(401, "AUTH_REQUIRED", "Entre com seu e-mail e senha para continuar.");
}

function requireAdmin(role) {
  if (role !== "admin") throw new HttpError(403, "ADMIN_REQUIRED", "Esta ação está disponível apenas no perfil administrador.");
}

function publicUser(user) {
  return { id: user.id, email: user.email, display_name: user.display_name, role: user.role };
}

function sessionCookie(token, maxAge = SESSION_TTL_SECONDS) {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=None; Partitioned`;
}

function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  for (const item of cookie.split(";")) {
    const [key, ...parts] = item.trim().split("=");
    if (key === name) return parts.join("=");
  }
  return "";
}

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function digestHex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left, right) {
  const a = new TextEncoder().encode(String(left));
  const b = new TextEncoder().encode(String(right));
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) diff |= (a[i % (a.length || 1)] || 0) ^ (b[i % (b.length || 1)] || 0);
  return diff === 0;
}

async function passwordHash(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" }, key, 256));
  return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${base64url(salt)}$${base64url(bits)}`;
}

async function verifyPassword(password, encoded) {
  const [algorithm, iterationsText, saltText, hashText] = (encoded || DUMMY_PASSWORD_HASH).split("$");
  const iterations = Number(iterationsText);
  if (algorithm !== "pbkdf2-sha256" || iterations !== PASSWORD_ITERATIONS || !saltText || !hashText) {
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    return false;
  }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: fromBase64url(saltText), iterations, hash: "SHA-256" }, key, 256));
  return constantTimeEqual(base64url(bits), hashText);
}

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 10 || password.length > 128) throw new HttpError(422, "WEAK_PASSWORD", "Use uma senha com pelo menos 10 caracteres e até 128.");
  const variety = [/\p{Ll}/u, /\p{Lu}/u, /\d/u, /[^\p{L}\d]/u].filter(pattern => pattern.test(password)).length;
  if (variety < 3 || /^(password|senha|qwerty|123456|12345678)$/i.test(password)) throw new HttpError(422, "WEAK_PASSWORD", "A senha precisa combinar ao menos três tipos de caracteres e não pode ser uma senha comum.");
}

function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function sessionUser(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || token.length < 32 || token.length > 100) return null;
  const tokenHash = await digestHex(token);
  const now = new Date().toISOString();
  const row = await first(env, `SELECT s.token_hash,s.last_seen_at,u.id,u.email,u.display_name,u.role,u.is_active
    FROM auth_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`, tokenHash, now);
  if (!row || Number(row.is_active) !== 1) return null;
  if (Date.now() - Date.parse(row.last_seen_at) > 5 * 60 * 1000) await run(env, "UPDATE auth_sessions SET last_seen_at=? WHERE token_hash=?", now, tokenHash);
  return { id: row.id, email: row.email, display_name: row.display_name, role: row.role, token_hash: tokenHash };
}

async function authSessionState(request, env) {
  const user = await sessionUser(request, env);
  const count = await first(env, "SELECT COUNT(*) AS n FROM app_users");
  return { user: user ? publicUser(user) : null, setupRequired: Number(count?.n || 0) === 0, setupAvailable: Boolean(env.AUTH_SETUP_TOKEN) };
}

async function openSession(env, user) {
  const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await digestHex(token);
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  await run(env, "DELETE FROM auth_sessions WHERE expires_at<?", createdAt);
  await run(env, "INSERT INTO auth_sessions (token_hash,user_id,created_at,expires_at,last_seen_at) VALUES (?,?,?,?,?)", tokenHash, user.id, createdAt, expiresAt, createdAt);
  return { token, expiresAt };
}

async function rateLimitLogin(request, env, email) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const pepper = env.AUTH_SETUP_TOKEN || "contracampo-auth-rate-scope-v1";
  const [ipHash, emailHash] = await Promise.all([digestHex(`${pepper}:ip:${ip}`), digestHex(`${pepper}:email:${email}`)]);
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / LOGIN_WINDOW_MS) * LOGIN_WINDOW_MS).toISOString();
  const updatedAt = new Date(now).toISOString();
  const statement = (scope) => env.DB.prepare(`INSERT INTO auth_attempts (scope_key,window_start,attempts,updated_at) VALUES (?,?,1,?)
    ON CONFLICT(scope_key,window_start) DO UPDATE SET attempts=attempts+1,updated_at=excluded.updated_at RETURNING attempts`).bind(scope, windowStart, updatedAt);
  const [ipResult, emailResult] = await env.DB.batch([
    statement(`ip:${ipHash}`),
    statement(`email:${emailHash}`),
    env.DB.prepare("DELETE FROM auth_attempts WHERE window_start < date('now','-1 day')")
  ]);
  if (Number(ipResult.results?.[0]?.attempts || 0) > LOGIN_IP_LIMIT || Number(emailResult.results?.[0]?.attempts || 0) > LOGIN_ACCOUNT_LIMIT) {
    const retryAfter = Math.max(1, Math.ceil((Date.parse(windowStart) + LOGIN_WINDOW_MS - now) / 1000));
    throw new HttpError(429, "LOGIN_RATE_LIMIT", "Muitas tentativas de acesso. Aguarde alguns minutos antes de tentar novamente.", { retryAfter });
  }
  return { ipScope: `ip:${ipHash}`, emailScope: `email:${emailHash}`, windowStart };
}

async function login(request, env, origin) {
  const body = await readBody(request);
  const email = cleanText(body.email, 254).toLocaleLowerCase("en-US");
  const password = typeof body.password === "string" ? body.password.slice(0, 128) : "";
  const scopes = await rateLimitLogin(request, env, email || "invalid");
  const user = validEmail(email) ? await first(env, "SELECT * FROM app_users WHERE email=? COLLATE NOCASE", email) : null;
  const passwordValid = await verifyPassword(password || "invalid-password", user?.password_hash || DUMMY_PASSWORD_HASH);
  if (!user || Number(user.is_active) !== 1 || !passwordValid) throw new HttpError(401, "INVALID_CREDENTIALS", "E-mail ou senha incorretos.");
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE app_users SET last_login_at=?,updated_at=? WHERE id=?").bind(now, now, user.id),
    env.DB.prepare("DELETE FROM auth_attempts WHERE scope_key IN (?,?) AND window_start=?").bind(scopes.ipScope, scopes.emailScope, scopes.windowStart)
  ]);
  const session = await openSession(env, user);
  return json({ user: publicUser(user), expiresAt: session.expiresAt }, 200, origin, { "Set-Cookie": sessionCookie(session.token) });
}

async function logout(request, env, origin) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (token) await run(env, "DELETE FROM auth_sessions WHERE token_hash=?", await digestHex(token));
  return json({ ok: true }, 200, origin, { "Set-Cookie": sessionCookie("", 0) });
}

async function setupFirstAdmin(request, env, origin) {
  if (!env.AUTH_SETUP_TOKEN) throw new HttpError(503, "SETUP_DISABLED", "A configuração inicial ainda não foi habilitada pelo administrador do sistema.");
  const existing = await first(env, "SELECT COUNT(*) AS n FROM app_users");
  if (Number(existing?.n || 0) > 0) throw new HttpError(409, "SETUP_ALREADY_COMPLETED", "A conta administradora inicial já foi criada.");
  const scopes = await rateLimitLogin(request, env, "initial-setup");
  const body = await readBody(request);
  if (!validEmail(body.email)) throw new HttpError(422, "INVALID_EMAIL", "Informe um e-mail válido.");
  const name = cleanText(body.display_name, 80);
  if (name.length < 2) throw new HttpError(422, "INVALID_NAME", "Informe o nome da pessoa administradora.");
  const password = body.password;
  validatePassword(password);
  const supplied = typeof body.setup_token === "string" ? body.setup_token : "";
  if (!constantTimeEqual(await digestHex(supplied), await digestHex(env.AUTH_SETUP_TOKEN))) throw new HttpError(403, "INVALID_SETUP_