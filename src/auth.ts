// Login próprio: a pessoa recebe um código de 6 dígitos por email e fica com sessão durante 30 dias.
import type { Env } from "./worker";
import { sendMail } from "./email";

const CODE_TTL = 10 * 60_000;           // código válido 10 minutos
const SESSION_TTL = 30 * 86400_000;     // sessão de 30 dias
const MAX_ATTEMPTS = 5;                 // tentativas por código
const MAX_CODES = 4;                    // pedidos de código por email em 15 minutos
export const SESSION_COOKIE = "as_session";

const enc = new TextEncoder();
async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomCode() {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return String(b[0] % 1_000_000).padStart(6, "0");
}
function randomToken() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
const cookie = (env: Env, value: string, maxAgeSec: number) =>
  `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${env.DEV_MODE === "1" ? "" : "; Secure"}`;

export function readSessionToken(req: Request) {
  return (req.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([a-f0-9]{64})`))?.[1] ?? null;
}

export async function personFromSession(req: Request, env: Env) {
  const token = readSessionToken(req);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT p.* FROM sessions s JOIN people p ON p.id = s.person_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND p.active = 1`
  ).bind(await sha256(token), Date.now()).first<any>();
}

async function body(req: Request): Promise<any> {
  try { return await req.json(); } catch { return {}; }
}
const normEmail = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase().slice(0, 200) : "");

// Rotas públicas (não precisam de sessão)
export async function handleAuth(req: Request, env: Env, path: string): Promise<Response | null> {
  if (req.method !== "POST") return null;

  if (path === "/api/auth/request") {
    const email = normEmail((await body(req)).email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "bad_email" }, 400);
    const person = await env.DB.prepare("SELECT * FROM people WHERE email = ? AND active = 1").bind(email).first<any>();
    if (!person) return json({ error: "not_on_list" }, 404);
    {
      const recent = await env.DB.prepare("SELECT COUNT(*) n FROM login_codes WHERE email = ? AND created_at > ?")
        .bind(email, Date.now() - 15 * 60_000).first<{ n: number }>();
      if ((recent?.n ?? 0) >= MAX_CODES) return json({ error: "too_many_requests" }, 429);
      const code = randomCode();
      await env.DB.prepare("INSERT INTO login_codes (email, code_hash, expires_at, created_at) VALUES (?,?,?,?)")
        .bind(email, await sha256(`${email}:${code}`), Date.now() + CODE_TTL, Date.now()).run();
      if (env.DEV_MODE === "1") console.log(`[dev] código de login para ${email}: ${code}`);
      await sendMail(env, person, "login", { code });
    }
    return json({ ok: true });
  }

  if (path === "/api/auth/verify") {
    const b = await body(req);
    const email = normEmail(b.email);
    const code = typeof b.code === "string" ? b.code.replace(/\D/g, "") : "";
    const row = await env.DB.prepare("SELECT * FROM login_codes WHERE email = ? ORDER BY id DESC LIMIT 1")
      .bind(email).first<{ id: number; code_hash: string; attempts: number; expires_at: number }>();
    if (!row) return json({ error: "bad_code" }, 400);
    if (row.expires_at < Date.now()) return json({ error: "code_expired" }, 400);
    if (row.attempts >= MAX_ATTEMPTS) return json({ error: "too_many_attempts" }, 429);
    if (code.length !== 6 || (await sha256(`${email}:${code}`)) !== row.code_hash) {
      await env.DB.prepare("UPDATE login_codes SET attempts = attempts + 1 WHERE id = ?").bind(row.id).run();
      return json({ error: row.attempts + 1 >= MAX_ATTEMPTS ? "too_many_attempts" : "bad_code" }, 400);
    }
    const person = await env.DB.prepare("SELECT id FROM people WHERE email = ? AND active = 1").bind(email).first<{ id: number }>();
    if (!person) return json({ error: "bad_code" }, 400);
    const token = randomToken();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM login_codes WHERE email = ?").bind(email),
      env.DB.prepare("INSERT INTO sessions (token_hash, person_id, expires_at, created_at) VALUES (?,?,?,?)")
        .bind(await sha256(token), person.id, Date.now() + SESSION_TTL, Date.now()),
    ]);
    return json({ ok: true }, 200, { "Set-Cookie": cookie(env, token, SESSION_TTL / 1000) });
  }

  if (path === "/api/auth/logout") {
    const token = readSessionToken(req);
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
    return json({ ok: true }, 200, { "Set-Cookie": cookie(env, "", 0) });
  }
  return null;
}

export async function cleanupAuth(env: Env) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM login_codes WHERE expires_at < ?").bind(now - 86400_000),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
  ]);
}
