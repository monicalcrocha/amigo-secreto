import { draw, type Pair } from "./draw";
import { sendMail, type MailKind } from "./email";
import { handleAuth, personFromSession, cleanupAuth } from "./auth";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SITE_URL: string;
  MAIL_FROM: string;
  ADMIN_EMAILS: string;
  ORGANIZER_PT: string; // ex.: "a Ana" (usado em "fala com a Ana")
  ORGANIZER_EN: string; // ex.: "Ana"
  RESEND_API_KEY?: string;
  DEV_MODE?: string; // "1" apenas em desenvolvimento local (.dev.vars)
}

type Person = {
  id: number; name: string; email: string | null; lang: string; photo: string | null;
  size_top: string | null; size_bottom: string | null; size_shoes: string | null;
  likes: string | null; dislikes: string | null; allergies: string | null;
  active: number; updated_at: string;
};
type Edition = {
  year: number; event_date: string; budget: number; reveal_at: string;
  revealed_manual: number; drawn_at: string | null;
};
type Ctx = { env: Env; me: Person; isAdmin: boolean; ed: Edition | null };

class HttpError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

// ---------- Autenticação (login próprio, ver auth.ts) ----------

async function identify(req: Request, env: Env): Promise<Person | null> {
  if (env.DEV_MODE === "1") {
    const id = (req.headers.get("Cookie") || "").match(/(?:^|;\s*)dev_as=(\d+)/)?.[1];
    if (id) return env.DB.prepare("SELECT * FROM people WHERE id = ?").bind(Number(id)).first<Person>();
  }
  return personFromSession(req, env);
}

// ---------- Utilitários ----------

const currentEdition = (env: Env) =>
  env.DB.prepare("SELECT * FROM editions ORDER BY year DESC LIMIT 1").first<Edition>();

const isRevealed = (ed: Edition) => !!ed.revealed_manual || Date.now() >= Date.parse(ed.reveal_at);

const daysUntil = (date: string) =>
  Math.max(0, Math.ceil((Date.parse(date + "T00:00:00Z") - Date.now()) / 86400_000));

const photoUrl = (p: Pick<Person, "id" | "photo" | "updated_at">) =>
  p.photo ? `/api/photo/${p.id}?v=${encodeURIComponent(p.updated_at)}` : null;

const PUBLIC_COLS = "id, name, CASE WHEN photo IS NULL THEN NULL ELSE 1 END AS photo, updated_at";
const pub = (p: any) => ({ id: p.id, name: p.name, photo: photoUrl(p) });

const profile = (p: Person) => ({
  sizeTop: p.size_top, sizeBottom: p.size_bottom, sizeShoes: p.size_shoes,
  likes: p.likes, dislikes: p.dislikes, allergies: p.allergies,
});

const clean = (v: unknown, max = 500) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

function editionOut(ed: Edition | null) {
  if (!ed) return null;
  return {
    year: ed.year, eventDate: ed.event_date, budget: ed.budget, revealAt: ed.reveal_at,
    drawn: !!ed.drawn_at, revealed: isRevealed(ed), daysLeft: daysUntil(ed.event_date),
  };
}

function need(ed: Edition | null): Edition {
  if (!ed) throw new HttpError(400, "no_edition");
  return ed;
}

async function myAssignment(c: Ctx) {
  const ed = need(c.ed);
  return c.env.DB.prepare("SELECT * FROM assignments WHERE year = ? AND giver_id = ?")
    .bind(ed.year, c.me.id).first<{ receiver_id: number; seen_at: string | null }>();
}

async function notify(env: Env, personId: number, kind: MailKind, vars: Record<string, string | number>, path?: string) {
  const p = await env.DB.prepare("SELECT * FROM people WHERE id = ?").bind(personId).first<Person>();
  if (p) await sendMail(env, p, kind, vars, path);
}

// ---------- Rotas ----------

type Handler = (c: Ctx, req: Request, params: string[]) => Promise<Response>;
const routes: [string, RegExp, Handler, boolean?][] = [];
const on = (method: string, path: string, h: Handler, admin = false) =>
  routes.push([method, new RegExp("^" + path.replace(/:\w+/g, "(\\d+)") + "$"), h, admin]);

const body = async (req: Request): Promise<any> => {
  try { return await req.json(); } catch { return {}; }
};

on("GET", "/api/me", async (c) =>
  json({
    me: { id: c.me.id, name: c.me.name, email: c.me.email, lang: c.me.lang, photo: photoUrl(c.me), ...profile(c.me) },
    isAdmin: c.isAdmin,
    devMode: c.env.DEV_MODE === "1",
    edition: editionOut(c.ed),
  })
);

on("PUT", "/api/me", async (c, req) => {
  const b = await body(req);
  const lang = b.lang === "en" ? "en" : b.lang === "pt" ? "pt" : c.me.lang;
  const f = (k: string, cur: string | null) => (k in b ? clean(b[k], 300) : cur);
  const next = [f("sizeTop", c.me.size_top), f("sizeBottom", c.me.size_bottom), f("sizeShoes", c.me.size_shoes),
    f("likes", c.me.likes), f("dislikes", c.me.dislikes), f("allergies", c.me.allergies)];
  const prev = [c.me.size_top, c.me.size_bottom, c.me.size_shoes, c.me.likes, c.me.dislikes, c.me.allergies];
  const profileChanged = next.some((v, i) => (v ?? null) !== (prev[i] ?? null));
  await c.env.DB.prepare(
    `UPDATE people SET lang=?, size_top=?, size_bottom=?, size_shoes=?, likes=?, dislikes=?, allergies=?,
       profile_updated_at = CASE WHEN ? THEN CURRENT_TIMESTAMP ELSE profile_updated_at END WHERE id=?`
  ).bind(lang, ...next, profileChanged ? 1 : 0, c.me.id).run();
  return json({ ok: true });
});

on("PUT", "/api/me/photo", async (c, req) => {
  await savePhoto(c.env, c.me.id, (await body(req)).photo);
  return json({ ok: true });
});

// O meu amigo secreto
on("GET", "/api/giving", async (c) => {
  const ed = c.ed;
  if (!ed || !ed.drawn_at) return json({ drawn: false });
  const a = await myAssignment(c);
  if (!a) return json({ drawn: true, playing: false });
  const r = await c.env.DB.prepare("SELECT * FROM people WHERE id = ?").bind(a.receiver_id).first<Person>();
  const wishes = await c.env.DB.prepare("SELECT id, title, url, price, notes FROM wishes WHERE year=? AND person_id=? ORDER BY price")
    .bind(ed.year, a.receiver_id).all();
  const qs = await c.env.DB.prepare("SELECT id, question, answer, asked_at, answered_at FROM questions WHERE year=? AND giver_id=? ORDER BY id")
    .bind(ed.year, c.me.id).all();
  return json({
    drawn: true, playing: true, seen: !!a.seen_at,
    receiver: { ...pub(r!), ...profile(r!) },
    wishes: wishes.results, questions: qs.results,
  });
});

on("POST", "/api/giving/seen", async (c) => {
  const ed = need(c.ed);
  await c.env.DB.prepare("UPDATE assignments SET seen_at = COALESCE(seen_at, CURRENT_TIMESTAMP) WHERE year=? AND giver_id=?")
    .bind(ed.year, c.me.id).run();
  return json({ ok: true });
});

on("POST", "/api/questions", async (c, req) => {
  const ed = need(c.ed);
  const a = await myAssignment(c);
  if (!a) throw new HttpError(400, "not_drawn");
  const q = clean((await body(req)).question, 400);
  if (!q) throw new HttpError(400, "empty");
  await c.env.DB.prepare("INSERT INTO questions (year, giver_id, receiver_id, question) VALUES (?,?,?,?)")
    .bind(ed.year, c.me.id, a.receiver_id, q).run();
  await notify(c.env, a.receiver_id, "question", {}, "/#/eu");
  return json({ ok: true });
});

on("POST", "/api/questions/:id/answer", async (c, req, [id]) => {
  const ans = clean((await body(req)).answer, 600);
  if (!ans) throw new HttpError(400, "empty");
  const q = await c.env.DB.prepare("SELECT * FROM questions WHERE id=? AND receiver_id=?")
    .bind(Number(id), c.me.id).first<{ giver_id: number; answer: string | null }>();
  if (!q) throw new HttpError(404, "not_found");
  await c.env.DB.prepare("UPDATE questions SET answer=?, answered_at=CURRENT_TIMESTAMP WHERE id=?").bind(ans, Number(id)).run();
  if (!q.answer) await notify(c.env, q.giver_id, "answer", {}, "/");
  return json({ ok: true });
});

// A minha lista
on("GET", "/api/mine", async (c) => {
  const ed = need(c.ed);
  const wishes = await c.env.DB.prepare("SELECT id, title, url, price, notes FROM wishes WHERE year=? AND person_id=? ORDER BY id")
    .bind(ed.year, c.me.id).all();
  // Perguntas recebidas: NUNCA incluir giver_id
  const qs = await c.env.DB.prepare("SELECT id, question, answer, asked_at FROM questions WHERE year=? AND receiver_id=? ORDER BY id DESC")
    .bind(ed.year, c.me.id).all();
  return json({ wishes: wishes.results, questions: qs.results });
});

function validWish(b: any, _budget: number) {
  const title = clean(b.title, 120);
  const price = Number(b.price);
  if (!title) throw new HttpError(400, "title_required");
  if (!Number.isFinite(price) || price <= 0) throw new HttpError(400, "price_required");
  if (price > 100000) throw new HttpError(400, "price_required");
  let url = clean(b.url, 600);
  if (url && !/^https?:\/\//i.test(url)) url = "https://" + url;
  return { title, price: Math.round(price * 100) / 100, url, notes: clean(b.notes, 400) };
}

on("POST", "/api/wishes", async (c, req) => {
  const ed = need(c.ed);
  const count = await c.env.DB.prepare("SELECT COUNT(*) n FROM wishes WHERE year=? AND person_id=?").bind(ed.year, c.me.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= 15) throw new HttpError(400, "too_many");
  const w = validWish(await body(req), ed.budget);
  await c.env.DB.prepare("INSERT INTO wishes (year, person_id, title, url, price, notes) VALUES (?,?,?,?,?,?)")
    .bind(ed.year, c.me.id, w.title, w.url, w.price, w.notes).run();
  return json({ ok: true });
});

on("PUT", "/api/wishes/:id", async (c, req, [id]) => {
  const ed = need(c.ed);
  const w = validWish(await body(req), ed.budget);
  await c.env.DB.prepare("UPDATE wishes SET title=?, url=?, price=?, notes=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND person_id=?")
    .bind(w.title, w.url, w.price, w.notes, Number(id), c.me.id).run();
  return json({ ok: true });
});

on("DELETE", "/api/wishes/:id", async (c, _req, [id]) => {
  await c.env.DB.prepare("DELETE FROM wishes WHERE id=? AND person_id=?").bind(Number(id), c.me.id).run();
  return json({ ok: true });
});

// Família: quem falta jogar (nunca revela pares)
async function familyStatus(env: Env, ed: Edition | null) {
  const year = ed?.year ?? 0;
  const rows = await env.DB.prepare(
    `SELECT p.id, p.name, CASE WHEN p.photo IS NULL THEN NULL ELSE 1 END AS photo, p.updated_at,
            (p.email IS NOT NULL) AS has_email,
            (SELECT seen_at IS NOT NULL FROM assignments a WHERE a.year=? AND a.giver_id=p.id) AS seen,
            (SELECT COUNT(*) FROM wishes w WHERE w.year=? AND w.person_id=p.id) AS wish_count
     FROM people p WHERE p.active = 1 ORDER BY p.id`
  ).bind(year, year).all<any>();
  return rows.results.map((r) => ({ ...pub(r), seen: !!r.seen, wishCount: r.wish_count, hasEmail: !!r.has_email }));
}

on("GET", "/api/family", async (c) => {
  const years = await c.env.DB.prepare("SELECT year FROM editions WHERE drawn_at IS NOT NULL ORDER BY year DESC").all<{ year: number }>();
  return json({ people: await familyStatus(c.env, c.ed), archive: years.results.map((y) => y.year) });
});

// Revelação final
on("GET", "/api/reveal/:year", async (c, _req, [year]) => {
  const ed = await c.env.DB.prepare("SELECT * FROM editions WHERE year=?").bind(Number(year)).first<Edition>();
  if (!ed || !ed.drawn_at) throw new HttpError(404, "not_found");
  if (!isRevealed(ed)) throw new HttpError(403, "not_yet");
  const rows = await c.env.DB.prepare(
    `SELECT g.id gid, g.name gname, CASE WHEN g.photo IS NULL THEN NULL ELSE 1 END gphoto, g.updated_at gup,
            r.id rid, r.name rname, CASE WHEN r.photo IS NULL THEN NULL ELSE 1 END rphoto, r.updated_at rup
     FROM assignments a JOIN people g ON g.id=a.giver_id JOIN people r ON r.id=a.receiver_id
     WHERE a.year=?`
  ).bind(ed.year).all<any>();
  // Ordena como uma corrente: A → B → C ...
  const map = new Map(rows.results.map((r) => [r.gid, r]));
  const out: any[] = [];
  const done = new Set<number>();
  for (const start of rows.results) {
    let cur = start;
    while (cur && !done.has(cur.gid)) {
      done.add(cur.gid);
      out.push({
        giver: pub({ id: cur.gid, name: cur.gname, photo: cur.gphoto, updated_at: cur.gup }),
        receiver: pub({ id: cur.rid, name: cur.rname, photo: cur.rphoto, updated_at: cur.rup }),
      });
      cur = map.get(cur.rid);
    }
  }
  return json({ year: ed.year, pairs: out });
});

// Fotos
async function savePhoto(env: Env, id: number, photo: unknown) {
  if (photo === null) {
    await env.DB.prepare("UPDATE people SET photo=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(id).run();
    return;
  }
  if (typeof photo !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(photo) || photo.length > 700_000)
    throw new HttpError(400, "bad_photo");
  await env.DB.prepare("UPDATE people SET photo=?, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(photo, id).run();
}

on("GET", "/api/photo/:id", async (c, _req, [id]) => {
  const p = await c.env.DB.prepare("SELECT photo FROM people WHERE id=?").bind(Number(id)).first<{ photo: string | null }>();
  if (!p?.photo) return new Response("Not found", { status: 404 });
  const [meta, data] = p.photo.split(",");
  const type = meta.match(/data:(.*);base64/)![1];
  return new Response(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), {
    headers: { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable" },
  });
});

// ---------- Admin ----------

on("GET", "/api/admin/state", async (c) => {
  const people = await c.env.DB.prepare(`SELECT id, name, email, lang, active, CASE WHEN photo IS NULL THEN NULL ELSE 1 END photo, updated_at FROM people ORDER BY id`).all<any>();
  const groups = await c.env.DB.prepare("SELECT id, label FROM exclusion_groups ORDER BY id").all<any>();
  const members = await c.env.DB.prepare("SELECT group_id, person_id FROM exclusion_members").all<any>();
  const editions = await c.env.DB.prepare("SELECT year FROM editions ORDER BY year DESC").all<any>();
  return json({
    edition: editionOut(c.ed),
    editions: editions.results.map((e) => e.year),
    people: people.results.map((p) => ({ ...pub(p), email: p.email, lang: p.lang, active: !!p.active })),
    groups: groups.results.map((g) => ({
      ...g, members: members.results.filter((m) => m.group_id === g.id).map((m) => m.person_id),
    })),
    status: await familyStatus(c.env, c.ed),
    emailConfigured: !!c.env.RESEND_API_KEY,
  });
}, true);

on("POST", "/api/admin/people", async (c, req) => {
  const b = await body(req);
  const name = clean(b.name, 60);
  if (!name) throw new HttpError(400, "name_required");
  await c.env.DB.prepare("INSERT INTO people (name, email) VALUES (?, ?)").bind(name, clean(b.email, 200)?.toLowerCase() ?? null).run();
  return json({ ok: true });
}, true);

on("PUT", "/api/admin/people/:id", async (c, req, [id]) => {
  const b = await body(req);
  const name = clean(b.name, 60);
  if (!name) throw new HttpError(400, "name_required");
  const email = clean(b.email, 200)?.toLowerCase() ?? null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "bad_email");
  try {
    await c.env.DB.prepare("UPDATE people SET name=?, email=?, active=? WHERE id=?")
      .bind(name, email, b.active === false ? 0 : 1, Number(id)).run();
  } catch {
    throw new HttpError(400, "email_taken");
  }
  return json({ ok: true });
}, true);

on("PUT", "/api/admin/people/:id/photo", async (c, req, [id]) => {
  await savePhoto(c.env, Number(id), (await body(req)).photo);
  return json({ ok: true });
}, true);

on("POST", "/api/admin/groups", async (c, req) => {
  const b = await body(req);
  const r = await c.env.DB.prepare("INSERT INTO exclusion_groups (label) VALUES (?) RETURNING id").bind(clean(b.label, 120) ?? "Grupo").first<{ id: number }>();
  await setMembers(c.env, r!.id, b.members);
  return json({ ok: true });
}, true);

on("PUT", "/api/admin/groups/:id", async (c, req, [id]) => {
  const b = await body(req);
  await c.env.DB.prepare("UPDATE exclusion_groups SET label=? WHERE id=?").bind(clean(b.label, 120) ?? "Grupo", Number(id)).run();
  await setMembers(c.env, Number(id), b.members);
  return json({ ok: true });
}, true);

on("DELETE", "/api/admin/groups/:id", async (c, _req, [id]) => {
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM exclusion_members WHERE group_id=?").bind(Number(id)),
    c.env.DB.prepare("DELETE FROM exclusion_groups WHERE id=?").bind(Number(id)),
  ]);
  return json({ ok: true });
}, true);

async function setMembers(env: Env, gid: number, members: unknown) {
  const ids = Array.isArray(members) ? members.map(Number).filter(Number.isInteger) : [];
  await env.DB.batch([
    env.DB.prepare("DELETE FROM exclusion_members WHERE group_id=?").bind(gid),
    ...ids.map((pid) => env.DB.prepare("INSERT OR IGNORE INTO exclusion_members (group_id, person_id) VALUES (?,?)").bind(gid, pid)),
  ]);
}

on("PUT", "/api/admin/edition", async (c, req) => {
  const ed = need(c.ed);
  const b = await body(req);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.eventDate) ? b.eventDate : ed.event_date;
  const budget = Number.isFinite(Number(b.budget)) && Number(b.budget) > 0 ? Math.round(Number(b.budget)) : ed.budget;
  const revealAt = typeof b.revealAt === "string" && !isNaN(Date.parse(b.revealAt)) ? new Date(b.revealAt).toISOString() : ed.reveal_at;
  await c.env.DB.prepare("UPDATE editions SET event_date=?, budget=?, reveal_at=? WHERE year=?").bind(date, budget, revealAt, ed.year).run();
  return json({ ok: true });
}, true);

on("POST", "/api/admin/edition/new", async (c, req) => {
  const b = await body(req);
  const year = Number(b.year);
  if (!Number.isInteger(year) || year < 2026) throw new HttpError(400, "bad_year");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.eventDate) ? b.eventDate : `${year}-12-24`;
  const budget = Number(b.budget) > 0 ? Math.round(Number(b.budget)) : c.ed?.budget ?? 30;
  try {
    await c.env.DB.prepare("INSERT INTO editions (year, event_date, budget, reveal_at) VALUES (?,?,?,?)")
      .bind(year, date, budget, `${date}T23:59:00Z`).run();
  } catch {
    throw new HttpError(400, "year_exists");
  }
  return json({ ok: true });
}, true);

on("POST", "/api/admin/draw", async (c, req) => {
  const ed = need(c.ed);
  const b = await body(req);
  if (ed.drawn_at) {
    const seen = await c.env.DB.prepare("SELECT COUNT(*) n FROM assignments WHERE year=? AND seen_at IS NOT NULL").bind(ed.year).first<{ n: number }>();
    if ((seen?.n ?? 0) > 0 && !b.force) throw new HttpError(409, "already_seen");
  }
  const ids = (await c.env.DB.prepare("SELECT id FROM people WHERE active=1").all<{ id: number }>()).results.map((r) => r.id);
  if (ids.length < 3) throw new HttpError(400, "too_few");
  const mem = (await c.env.DB.prepare("SELECT group_id, person_id FROM exclusion_members").all<any>()).results;
  const groups = [...new Set(mem.map((m) => m.group_id))].map((g) => mem.filter((m) => m.group_id === g).map((m) => m.person_id));
  const prev = (await c.env.DB.prepare("SELECT giver_id giver, receiver_id receiver FROM assignments WHERE year=?").bind(ed.year - 1).all<Pair>()).results;

  const pairs = draw(ids, groups, prev);
  if (!pairs) throw new HttpError(400, "impossible");

  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM assignments WHERE year=?").bind(ed.year),
    c.env.DB.prepare("DELETE FROM questions WHERE year=?").bind(ed.year),
    ...pairs.map((p) => c.env.DB.prepare("INSERT INTO assignments (year, giver_id, receiver_id) VALUES (?,?,?)").bind(ed.year, p.giver, p.receiver)),
    c.env.DB.prepare("UPDATE editions SET drawn_at=CURRENT_TIMESTAMP WHERE year=?").bind(ed.year),
  ]);
  // Devolve só a contagem — nem a admin vê os pares
  return json({ ok: true, count: pairs.length });
}, true);

// Simulação: corre o sorteio várias vezes sem guardar nada
on("POST", "/api/admin/draw-test", async (c) => {
  const ids = (await c.env.DB.prepare("SELECT id FROM people WHERE active=1").all<{ id: number }>()).results.map((r) => r.id);
  const mem = (await c.env.DB.prepare("SELECT group_id, person_id FROM exclusion_members").all<any>()).results;
  const groups = [...new Set(mem.map((m) => m.group_id))].map((g) => mem.filter((m) => m.group_id === g).map((m) => m.person_id));
  const runs = 50;
  for (let i = 0; i < runs; i++) {
    const p = draw(ids, groups);
    if (!p) return json({ ok: false, people: ids.length });
    for (const x of p)
      if (x.giver === x.receiver || groups.some((G) => G.includes(x.giver) && G.includes(x.receiver)))
        return json({ ok: false, people: ids.length });
  }
  return json({ ok: true, people: ids.length, runs });
}, true);

on("POST", "/api/admin/notify-draw", async (c, req) => {
  const ed = need(c.ed);
  const only = Number((await body(req).catch(() => ({}))).personId) || 0;
  const people = (await c.env.DB.prepare("SELECT p.* FROM people p JOIN assignments a ON a.giver_id=p.id AND a.year=? WHERE ?=0 OR p.id=?").bind(ed.year, only, only).all<Person>()).results;
  let sent = 0;
  for (const p of people) if (await sendMail(c.env, p, "drawn", { year: ed.year })) sent++;
  return json({ ok: true, sent });
}, true);

on("POST", "/api/admin/test-email", async (c) => {
  const time = new Date().toLocaleTimeString("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit" });
  const ok = await sendMail(c.env, c.me, "test", { time });
  return json({ ok, configured: !!c.env.RESEND_API_KEY });
}, true);

on("POST", "/api/admin/remind", async (c) => json({ ok: true, sent: await runReminders(c.env, true) }), true);

on("POST", "/api/admin/reveal", async (c, req) => {
  const ed = need(c.ed);
  await c.env.DB.prepare("UPDATE editions SET revealed_manual=? WHERE year=?").bind((await body(req)).revealed ? 1 : 0, ed.year).run();
  return json({ ok: true });
}, true);

// ---------- Desenvolvimento local ----------

on("POST", "/api/dev/digest", async (c) => {
  if (c.env.DEV_MODE !== "1") throw new HttpError(404, "not_found");
  return json({ sent: await runDigests(c.env) });
});

on("GET", "/api/dev/people", async (c) => {
  if (c.env.DEV_MODE !== "1") throw new HttpError(404, "not_found");
  return json((await c.env.DB.prepare("SELECT id, name FROM people ORDER BY id").all()).results);
});

// ---------- Lembretes ----------

async function runReminders(env: Env, manual: boolean) {
  const ed = await currentEdition(env);
  if (!ed?.drawn_at) return 0;
  const days = daysUntil(ed.event_date);
  if (days <= 0) return 0;
  const rows = (await env.DB.prepare(
    `SELECT p.*, a.seen_at,
            (SELECT COUNT(*) FROM wishes w WHERE w.year=a.year AND w.person_id=p.id) wish_count,
            (SELECT MAX(sent_at) FROM reminders r WHERE r.year=a.year AND r.person_id=p.id) last_sent
     FROM assignments a JOIN people p ON p.id=a.giver_id WHERE a.year=? AND p.email IS NOT NULL`
  ).bind(ed.year).all<Person & { seen_at: string | null; wish_count: number; last_sent: string | null }>()).results;

  let sent = 0;
  const dateLabel = ed.event_date.split("-").reverse().join("/");
  for (const p of rows) {
    // automático: no máximo a cada 4 dias; manual: no máximo 1 por dia
    const gap = manual ? 1 : 4;
    if (p.last_sent && Date.now() - Date.parse(p.last_sent.replace(" ", "T") + "Z") < gap * 86400_000 - 3600_000) continue;
    const kind: MailKind | null = !p.seen_at ? "remind_seen" : p.wish_count === 0 ? "remind_wishes" : null;
    if (!kind) continue;
    const ok = await sendMail(env, p, kind, { days, date: dateLabel, budget: ed.budget }, kind === "remind_wishes" ? "/#/eu" : "/");
    if (ok) {
      sent++;
      await env.DB.prepare("INSERT INTO reminders (year, person_id, kind) VALUES (?,?,?)").bind(ed.year, p.id, kind).run();
    }
  }
  return sent;
}

// ---------- Resumo diário de novidades ----------
// Quem dá recebe no máximo 1 email por dia, só se a pessoa a quem vai dar mudou a lista ou a ficha.
// Só para quem já viu o seu amigo secreto (o email revela o nome).
async function runDigests(env: Env) {
  const ed = await currentEdition(env);
  if (!ed?.drawn_at || daysUntil(ed.event_date) <= 0) return 0;
  const rows = (await env.DB.prepare(
    `SELECT a.giver_id, a.receiver_id, MAX(a.seen_at, COALESCE(a.notified_at, '')) AS since, r.name AS receiver_name,
            r.profile_updated_at
     FROM assignments a JOIN people r ON r.id = a.receiver_id
     WHERE a.year = ? AND a.seen_at IS NOT NULL`
  ).bind(ed.year).all<{ giver_id: number; receiver_id: number; since: string; receiver_name: string; profile_updated_at: string | null }>()).results;

  let sent = 0;
  for (const r of rows) {
    const counts = await env.DB.prepare(
      `SELECT SUM(created_at > ?1) AS added,
              SUM(created_at <= ?1 AND updated_at > ?1) AS edited
       FROM wishes WHERE year = ?2 AND person_id = ?3`
    ).bind(r.since, ed.year, r.receiver_id).first<{ added: number | null; edited: number | null }>();
    const added = counts?.added ?? 0, edited = counts?.edited ?? 0;
    const profile = !!r.profile_updated_at && r.profile_updated_at > r.since;
    if (!added && !edited && !profile) continue;

    const giver = await env.DB.prepare("SELECT * FROM people WHERE id = ?").bind(r.giver_id).first<Person>();
    if (!giver?.email) continue;
    const en = giver.lang === "en";
    const parts: string[] = [];
    if (added) parts.push(en ? `added ${added} new idea${added > 1 ? "s" : ""}` : `acrescentou ${added} ideia${added > 1 ? "s" : ""} nova${added > 1 ? "s" : ""}`);
    if (edited) parts.push(en ? `updated ${edited} idea${edited > 1 ? "s" : ""}` : `atualizou ${edited} ideia${edited > 1 ? "s" : ""}`);
    if (profile) parts.push(en ? "updated their profile" : "atualizou a ficha");
    const summary = parts.length > 1 ? parts.slice(0, -1).join(", ") + (en ? " and " : " e ") + parts[parts.length - 1] : parts[0];

    if (await sendMail(env, giver, "updates", { receiver: r.receiver_name, summary }, "/")) {
      sent++;
      await env.DB.prepare("UPDATE assignments SET notified_at = CURRENT_TIMESTAMP WHERE year = ? AND giver_id = ?")
        .bind(ed.year, r.giver_id).run();
    }
  }
  return sent;
}

// ---------- Entrada ----------

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);

    try {
      // Troca de utilizador em desenvolvimento local
      if (env.DEV_MODE === "1" && url.pathname === "/api/dev/as") {
        const id = Number(url.searchParams.get("id"));
        return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": `dev_as=${id}; Path=/; SameSite=Lax` } });
      }
      if (url.pathname === "/api/config")
        return json({ organizerPt: env.ORGANIZER_PT || "quem organiza", organizerEn: env.ORGANIZER_EN || "the organiser" });
      if (url.pathname.startsWith("/api/auth/")) {
        const r = await handleAuth(req, env, url.pathname);
        if (r) return r;
      }
      const me = await identify(req, env);
      if (!me) return json({ error: "login_required" }, 401);
      const admins = env.ADMIN_EMAILS.toLowerCase().split(",").map((s) => s.trim());
      const ctx: Ctx = { env, me, isAdmin: env.DEV_MODE === "1" ? me.id === 1 : admins.includes((me.email || "").toLowerCase()), ed: await currentEdition(env) };

      for (const [method, re, handler, admin] of routes) {
        const m = url.pathname.match(re);
        if (!m || method !== req.method) continue;
        if (admin && !ctx.isAdmin) return json({ error: "forbidden" }, 403);
        return await handler(ctx, req, m.slice(1));
      }
      return json({ error: "not_found" }, 404);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code }, e.status);
      console.error(e);
      return json({ error: "server_error" }, 500);
    }
  },

  async scheduled(_ev: ScheduledController, env: Env) {
    await runReminders(env, false);
    await runDigests(env);
    await cleanupAuth(env);
  },
};
