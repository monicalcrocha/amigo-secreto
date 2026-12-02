import { STRINGS } from "./i18n.js";
import { elfSvg, giftSvg, confetti } from "./elf.js";

// ---------- Estado e utilitários ----------
const S = { me: null, edition: null, isAdmin: false, devMode: false, lang: "pt", replay: false };
let t = STRINGS.pt;
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const avatar = (p, size = "md") =>
  `<span class="avatar ${size}">${p.photo ? `<img src="${esc(p.photo)}" alt="">` : esc(initials(p.name))}</span>`;
const money = (v) => (Number.isInteger(v) ? v : v.toFixed(2).replace(".", S.lang === "pt" ? "," : ".")) + " €";
const fmtDate = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString(S.lang === "pt" ? "pt-PT" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
const isGold = () => S.edition && S.edition.daysLeft === 0;

class ApiError extends Error { constructor(code) { super(code); this.code = code; } }
async function api(method, path, body, retry = method === "GET") {
  const res = await fetch(path, {
    method, credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status >= 500 && retry) { await new Promise((r) => setTimeout(r, 600)); return api(method, path, body, false); }
  if (!res.ok) throw new ApiError(data.error || "generic");
  return data;
}
const errMsg = (e) => t.errors[e?.code] || t.errors.generic;

let toastTimer;
function toast(msg, isErr = false) {
  const el = $("#toast");
  el.className = isErr ? "err" : "";
  el.innerHTML = `${isErr ? "" : elfSvg({ pose: "thumbs", gold: isGold() })}<span>${esc(msg)}</span>`;
  if (isErr) el.style.paddingLeft = "16px"; else el.style.paddingLeft = "";
  requestAnimationFrame(() => el.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}

function snow() {
  const box = $("#snow");
  for (let i = 0; i < 26; i++) {
    const f = document.createElement("div");
    f.className = "flake";
    f.style.left = Math.random() * 100 + "vw";
    const s = 3 + Math.random() * 5;
    f.style.width = f.style.height = s + "px";
    f.style.animationDuration = 9 + Math.random() * 12 + "s";
    f.style.animationDelay = -Math.random() * 20 + "s";
    f.style.opacity = 0.4 + Math.random() * 0.5;
    box.appendChild(f);
  }
}

async function resizeImage(file, size = 480) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d").drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL("image/jpeg", 0.85);
}

// ---------- Moldura ----------
const ICONS = {
  gift: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>`,
  list: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>`,
  family: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 20c0-2.5 1-4.5 3-5 2 .5 3 2.5 3 5"/></svg>`,
  admin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>`,
};

function route() {
  const h = location.hash.replace(/^#\/?/, "");
  const [page, arg] = h.split("/");
  return { page: page || "", arg };
}

function frame(content) {
  const { page } = route();
  const links = [
    ["", t.navGiving, t.navGivingShort, ICONS.gift],
    ["eu", t.navMine, t.navMineShort, ICONS.list],
    ["familia", t.navFamily, t.navFamilyShort, ICONS.family],
    ...(S.isAdmin ? [["admin", t.navAdmin, t.navAdmin, ICONS.admin]] : []),
  ];
  const on = (p) => (p === page || (p === "familia" && page === "revelacao") ? "on" : "");
  const ed = S.edition;
  return `
  <header class="top"><div class="top-in">
    <a class="brand" href="#/">${t.appName} <span>${ed ? ed.year : ""}</span></a>
    <nav class="desk">${links.map(([p, l]) => `<a href="#/${p}" class="${on(p)}">${l}</a>`).join("")}</nav>
    <div class="top-right">
      ${ed ? `<span class="countdown-pill">${t.daysLeft(ed.daysLeft)} · ${fmtDate(ed.eventDate)}</span>` : ""}
      <button class="help-btn" id="help-btn" aria-label="${t.help}" title="${t.help}">?</button>
      <button class="help-btn" id="logout-btn" aria-label="${t.logout}" title="${t.logout}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h4v16h-4M10 17l5-5-5-5M15 12H3"/></svg></button>
      <div class="lang" role="group" aria-label="Language">
        <button data-lang="pt" class="${S.lang === "pt" ? "on" : ""}">PT</button><button data-lang="en" class="${S.lang === "en" ? "on" : ""}">EN</button>
      </div>
    </div>
  </div></header>
  <main>${content}</main>
  <nav class="tabs">${links.map(([p, , s, i]) => `<a href="#/${p}" class="${on(p)}">${i}<span>${s}</span></a>`).join("")}</nav>
  ${S.devMode ? `<div class="dev">${t.devAs}: <select id="dev-as"></select></div>` : ""}`;
}

async function render() {
  const app = $("#app");
  const { page, arg } = route();
  document.documentElement.lang = S.lang;
  document.title = `${t.appName}${S.edition ? " " + S.edition.year : ""}`;
  try {
    let html;
    if (page === "eu") html = await pageMine();
    else if (page === "familia") html = await pageFamily();
    else if (page === "revelacao") html = await pageReveal(arg);
    else if (page === "admin" && S.isAdmin) html = await pageAdmin();
    else html = await pageGiving();
    app.innerHTML = frame(html);
    bindFrame();
    const key = page === "eu" ? "eu" : page === "admin" && S.isAdmin ? "admin" : ["familia", "revelacao"].includes(page) ? null : "giving";
    if (key) pageBinders[key]();
  } catch (e) {
    console.error(e);
    app.innerHTML = frame(`<div class="card"><p>${errMsg(e)}</p></div>`);
    bindFrame();
  }
}

const WICONS = {
  gift: ICONS.gift, list: ICONS.list,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg>`,
  coin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M15 9.5a3.5 3.5 0 1 0 0 5M7.5 11h5M7.5 13.5h5"/></svg>`,
  chat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>`,
};
const welcomeKey = () => `welcome_seen_${S.me.id}_${S.edition?.year}`;
function setLang(lang) {
  S.lang = lang; t = STRINGS[S.lang];
  try { localStorage.setItem("lang", S.lang); } catch {}
  api("PUT", "/api/me", { lang: S.lang }).catch(() => {});
}

function showWelcome() {
  const ed = S.edition;
  if (!ed) return;
  const old = $(".modal-bg");
  if (old) old.parentNode.removeChild(old);
  const box = document.createElement("div");
  box.className = "modal-bg";
  const close = () => {
    try { localStorage.setItem(welcomeKey(), "1"); } catch {}
    if (box.parentNode) box.parentNode.removeChild(box);
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  const paint = () => {
    box.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="w-title">
    <div class="lang modal-lang" role="group" aria-label="Language">
      <button data-wl="pt" class="${S.lang === "pt" ? "on" : ""}">PT</button><button data-wl="en" class="${S.lang === "en" ? "on" : ""}">EN</button></div>
    <div class="modal-head">${elfSvg({ pose: "wave", gold: isGold() })}<div>
      <h2 id="w-title">${t.welcomeTitle(esc(S.me.name))}</h2><p class="muted" style="margin:4px 0 0">${t.welcomeIntro(ed.year)}</p></div></div>
    <ul class="w-points">${t.welcomePoints(ed.budget, fmtDate(ed.eventDate)).map(([i, txt]) => `<li><span class="w-ic">${WICONS[i]}</span><span>${txt}</span></li>`).join("")}</ul>
    <div class="row" style="flex-wrap:wrap;gap:8px;justify-content:flex-end">
      <button class="btn ghost" data-w="later" style="flex:0 0 auto">${t.welcomeLater}</button>
      <button class="btn" data-w="go" style="flex:0 0 auto">${t.welcomeCta}</button></div></div>`;
    $$("[data-wl]", box).forEach((b) => (b.onclick = () => { setLang(b.dataset.wl); paint(); render(); }));
    $('[data-w="later"]', box).onclick = close;
    $('[data-w="go"]', box).onclick = () => { close(); location.hash = "#/eu"; };
  };
  paint();
  $(".modal", box).classList.add("pop-in");
  document.body.appendChild(box);
  box.onclick = (e) => { if (e.target === box) close(); };
  document.addEventListener("keydown", onKey);
  $('[data-w="go"]', box).focus();
}

function bindFrame() {
  const hb = $("#help-btn");
  if (hb) hb.onclick = showWelcome;
  const lb = $("#logout-btn");
  if (lb) lb.onclick = logout;
  $$("[data-lang]").forEach((b) => (b.onclick = () => { setLang(b.dataset.lang); render(); }));
  if (S.devMode) {
    const sel = $("#dev-as");
    api("GET", "/api/dev/people").then((ps) => {
      sel.innerHTML = ps.map((p) => `<option value="${p.id}" ${p.id === S.me.id ? "selected" : ""}>${esc(p.name)}</option>`).join("");
      sel.onchange = () => (location.href = `/api/dev/as?id=${sel.value}`);
    });
  }
}

const pageBinders = {};

// ---------- O meu amigo secreto ----------
let givingData = null;

async function pageGiving() {
  const ed = S.edition;
  const d = (givingData = await api("GET", "/api/giving"));
  const revealBanner = ed?.revealed
    ? `<div class="card fade-up" style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap">
         <h3>${t.revealTitle(ed.year)}</h3><a class="btn berry" href="#/revelacao/${ed.year}">${t.revealCta}</a></div>` : "";

  if (!d.drawn) {
    return `<div class="card hero fade-up">${elfSvg({ pose: "wave", gold: isGold() })}
      <div><h1>${t.notDrawnTitle}</h1><p class="muted">${t.notDrawnBody}</p>
      <a class="btn" href="#/eu">${t.goToMine}</a></div></div>`;
  }
  if (!d.playing) return `<div class="card hero">${elfSvg({ pose: "stand" })}<p>${t.notPlaying}</p></div>`;

  if (!d.seen || S.replay) {
    return `<div class="stage" id="stage">
      <div class="prompt" id="prompt"><h2>${t.deliveryFor(esc(S.me.name))}</h2>
        <button class="btn" id="open-gift">${t.openDelivery}</button></div>
      <div class="ground"></div>
      ${elfSvg({ pose: "stand", gold: isGold() })}${giftSvg()}
    </div>`;
  }
  return revealBanner + givingView(d);
}

function givingView(d) {
  const r = d.receiver, ed = S.edition;
  const facts = [["sizeTop", r.sizeTop], ["sizeBottom", r.sizeBottom], ["sizeShoes", r.sizeShoes], ["likes", r.likes], ["dislikes", r.dislikes], ["allergies", r.allergies]].filter(([, v]) => v);
  return `<div class="grid-2">
    <div class="stack">
      <div class="card recipient pop-in">
        <p class="eyebrow">${t.youGiveTo}</p>
        ${avatar(r, "xl")}
        <div class="name">${esc(r.name)}</div>
        <span class="budget-tag">${t.budget(ed.budget)}</span>
        <div style="margin-top:14px"><button class="link-btn" id="replay">${t.replay}</button></div>
      </div>
      ${facts.length ? `<div class="card fade-up"><h3 style="margin-bottom:12px">${t.aboutThem(esc(r.name))}</h3>
        <div class="facts">${facts.map(([k, v]) => `<div class="fact"><div class="k">${t[k]}</div><div class="v">${esc(v)}</div></div>`).join("")}</div></div>` : ""}
    </div>
    <div class="stack">
      <div class="card fade-up"><div class="section-title"><h2>${t.ideasOf(esc(r.name))}</h2></div>
        ${d.wishes.length ? d.wishes.map((w) => wishRow(w, false)).join("") : `<p class="empty">${t.noIdeasYet(esc(r.name))}</p>`}
      </div>
      <div class="card fade-up"><h3>${t.askTitle}</h3><p class="muted small" style="margin:2px 0 8px">${t.askHint(esc(r.name))}</p>
        ${d.questions.map((q) => `<div class="q"><div class="q-text">${esc(q.question)}</div>
          ${q.answer ? `<div class="q-ans">${esc(q.answer)}</div>` : `<div class="q-wait">${t.waiting}</div>`}</div>`).join("")}
        <form class="ask" id="ask-form"><input type="text" name="q" maxlength="400" placeholder="${t.askPlaceholder}" aria-label="${t.askTitle}">
          <button class="btn">${t.send}</button></form><p class="err" id="ask-err"></p>
      </div>
    </div>
  </div>`;
}

function wishRow(w, editable) {
  return `<div class="wish" data-id="${w.id}">
    <div class="w-main"><div class="w-title">${esc(w.title)}</div>
      ${w.notes ? `<div class="w-notes">${esc(w.notes)}</div>` : ""}
      ${w.url ? `<a class="w-link" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 50))}</a>` : ""}
      ${editable ? `<div class="w-actions"><button class="link-btn" data-edit="${w.id}">${t.edit}</button><button class="link-btn danger" data-del="${w.id}">${t.remove}</button></div>` : ""}
    </div>
    <div class="w-price">${money(w.price)}${w.price > S.edition.budget ? `<div class="over-tag">${t.overBudgetTag}</div>` : ""}</div></div>`;
}

pageBinders.giving = () => {
  const btn = $("#open-gift");
  if (btn) btn.onclick = playReveal;
  const rp = $("#replay");
  if (rp) rp.onclick = () => { S.replay = true; render(); };
  const f = $("#ask-form");
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    const q = f.q.value.trim();
    if (!q) { $("#ask-err").textContent = t.errors.empty; return; }
    try { await api("POST", "/api/questions", { question: q }); toast(t.sent); render(); }
    catch (err) { $("#ask-err").textContent = errMsg(err); }
  };
  if (f) f.q.oninput = () => ($("#ask-err").textContent = "");
};

function playReveal() {
  const stage = $("#stage"), elf = $(".elf", stage), gift = $(".gift", stage), prompt = $("#prompt");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  (async () => {
    prompt.style.opacity = 0;
    if (!reduce) {
      elf.classList.add("walking"); elf.classList.add("in");
      await wait(1600);
      elf.classList.remove("walking"); gift.classList.add("show");
      await wait(600);
      elf.classList.add("excited");
      await wait(500);
      gift.classList.add("open");
      const r = gift.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      confetti(stage, r.left - sr.left + r.width / 2, r.top - sr.top + 20);
      await wait(700);
    }
    if (!givingData.seen) await api("POST", "/api/giving/seen").catch(() => {});
    givingData.seen = true;
    S.replay = false;
    $("main").innerHTML = givingView(givingData);
    pageBinders.giving();
    if (!reduce) confetti($("main"), $("main").clientWidth * 0.25, 160, 24);
  })();
}

// ---------- A minha lista ----------
async function pageMine() {
  const d = await api("GET", "/api/mine");
  const me = S.me, ed = S.edition;
  return `<div class="grid-2b">
    <div class="stack">
      <div class="card fade-up">
        <div class="section-title"><h2>${t.myList}</h2><span class="budget-tag">${t.budget(ed.budget)}</span></div>
        <p class="muted small" style="margin-top:-6px">${t.myListHint(ed.budget)}</p>
        <div id="wishes">${d.wishes.length ? d.wishes.map((w) => wishRow(w, true)).join("") : `<p class="empty">${t.emptyList}</p>`}</div>
      </div>
      <div class="card fade-up" id="wish-form-card">${wishForm()}</div>
    </div>
    <div class="stack">
      <div class="card fade-up"><h3>${t.questionsForMe}</h3>
        ${d.questions.length ? d.questions.map((q) => `<div class="q"><div class="q-text">${esc(q.question)}</div>
          <form class="ask answer-form" data-id="${q.id}"><input type="text" name="a" maxlength="600" value="${esc(q.answer || "")}" placeholder="${t.answerPh}" aria-label="${t.answerPh}">
          <button class="btn sm">${q.answer ? t.save : t.answer}</button></form></div>`).join("") : `<p class="empty">${t.noQuestions}</p>`}
      </div>
      <form class="card fade-up" id="profile-form">
        <div class="section-title"><h3>${t.myProfile}</h3></div>
        <p class="muted small" style="margin-top:-6px">${t.myProfileHint}</p>
        <div style="display:flex;align-items:center;gap:14px;margin:8px 0 16px">${avatar(me, "lg")}
          <label class="btn ghost sm" style="cursor:pointer">${t.changePhoto}<input type="file" accept="image/*" id="my-photo" hidden></label></div>
        <div class="row">
          <label class="field"><span>${t.sizeTop}</span><input type="text" name="sizeTop" value="${esc(me.sizeTop)}" placeholder="M"></label>
          <label class="field"><span>${t.sizeBottom}</span><input type="text" name="sizeBottom" value="${esc(me.sizeBottom)}" placeholder="38"></label>
          <label class="field"><span>${t.sizeShoes}</span><input type="text" name="sizeShoes" value="${esc(me.sizeShoes)}" placeholder="39"></label>
        </div>
        <label class="field"><span>${t.likes}</span><input type="text" name="likes" value="${esc(me.likes)}" placeholder="${t.likesPh}"></label>
        <label class="field"><span>${t.dislikes}</span><input type="text" name="dislikes" value="${esc(me.dislikes)}" placeholder="${t.dislikesPh}"></label>
        <label class="field"><span>${t.allergies}</span><input type="text" name="allergies" value="${esc(me.allergies)}" placeholder="${t.allergiesPh}"></label>
        <button class="btn">${t.save}</button>
      </form>
    </div>
  </div>`;
}

function wishForm(w = {}) {
  return `<form id="wish-form" data-id="${w.id || ""}">
    <h3 style="margin-bottom:12px">${w.id ? t.edit : t.addIdea}</h3>
    <label class="field"><span>${t.wishTitle}</span><input type="text" name="title" maxlength="120" value="${esc(w.title)}" placeholder="${t.wishTitlePh}"></label>
    <div class="row">
      <label class="field"><span>${t.wishPrice}</span><input type="number" name="price" min="1" step="0.01" value="${w.price ?? ""}" placeholder="${Math.round(S.edition.budget / 2)}"></label>
      <label class="field" style="flex:2 1 200px"><span>${t.wishUrl}</span><input type="text" name="url" inputmode="url" value="${esc(w.url)}" placeholder="${t.wishUrlPh}"></label>
    </div>
    <label class="field"><span>${t.wishNotes}</span><input type="text" name="notes" maxlength="400" value="${esc(w.notes)}" placeholder="${t.wishNotesPh}"></label>
    <p class="note budget-warn" id="budget-warn" hidden>${t.overBudgetWarn(S.edition.budget)}</p>
    <p class="err" id="wish-err"></p>
    <div class="row" style="flex-wrap:nowrap;gap:8px"><button class="btn" style="flex:0 0 auto">${w.id ? t.save : t.addIdea}</button>
    ${w.id ? `<button type="button" class="btn ghost" id="wish-cancel" style="flex:0 0 auto">${t.cancel}</button>` : ""}</div>
  </form>`;
}

pageBinders.eu = () => {
  const bindWishForm = () => {
    const f = $("#wish-form");
    const warn = () => ($("#budget-warn").hidden = !(Number(f.price.value) > S.edition.budget));
    warn();
    f.oninput = () => { $("#wish-err").textContent = ""; warn(); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const b = { title: f.title.value, price: f.price.value, url: f.url.value, notes: f.notes.value };
      if (!b.title.trim()) return ($("#wish-err").textContent = t.errors.title_required);
      if (!(Number(b.price) > 0)) return ($("#wish-err").textContent = t.errors.price_required);
      try {
        if (f.dataset.id) await api("PUT", `/api/wishes/${f.dataset.id}`, b);
        else await api("POST", "/api/wishes", b);
        toast(t.saved); render();
      } catch (err) { $("#wish-err").textContent = errMsg(err); }
    };
    const c = $("#wish-cancel");
    if (c) c.onclick = () => { $("#wish-form-card").innerHTML = wishForm(); bindWishForm(); };
  };
  bindWishForm();

  $$("[data-edit]").forEach((b) => (b.onclick = () => {
    const row = b.closest(".wish");
    api("GET", "/api/mine").then((d) => {
      const w = d.wishes.find((x) => x.id === Number(b.dataset.edit));
      $("#wish-form-card").innerHTML = wishForm(w);
      bindWishForm();
      $("#wish-form-card").scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }));
  $$("[data-del]").forEach((b) => (b.onclick = async () => {
    await api("DELETE", `/api/wishes/${b.dataset.del}`);
    toast(t.deleted); render();
  }));
  $$(".answer-form").forEach((f) => (f.onsubmit = async (e) => {
    e.preventDefault();
    if (!f.a.value.trim()) return toast(t.errors.empty, true);
    try { await api("POST", `/api/questions/${f.dataset.id}/answer`, { answer: f.a.value }); toast(t.sent); }
    catch (err) { toast(errMsg(err), true); }
  }));
  const pf = $("#profile-form");
  pf.onsubmit = async (e) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(pf));
    await api("PUT", "/api/me", b);
    Object.assign(S.me, b);
    toast(t.saved);
  };
  $("#my-photo").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      await api("PUT", "/api/me/photo", { photo: await resizeImage(file) });
      await loadMe(); toast(t.saved); render();
    } catch (err) { toast(errMsg(err), true); }
  };
};

// ---------- Família ----------
async function pageFamily() {
  const d = await api("GET", "/api/family");
  const ed = S.edition;
  const total = d.people.length, seen = d.people.filter((p) => p.seen).length;
  const pending = d.people.filter((p) => !p.seen), done = d.people.filter((p) => p.seen);
  const card = (p) => `<div class="fam ${p.seen ? "done" : "pending"} fade-up">${avatar(p, "lg")}<div class="fn">${esc(p.name)}</div>
      <span class="badge ${p.seen ? "ok" : "no"}">${p.seen ? t.seen : t.notSeen}</span>
      <span class="badge ${p.wishCount ? "ok" : "no"}">${p.wishCount ? t.ideas(p.wishCount) : t.noIdeas}</span></div>`;
  return `
  ${ed?.revealed ? `<div class="card fade-up" style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap"><h3>${t.revealTitle(ed.year)}</h3><a class="btn berry" href="#/revelacao/${ed.year}">${t.revealCta}</a></div>` : ""}
  <div class="grid-2" style="margin-bottom:24px">
    <div class="card hero fade-up">${elfSvg({ pose: "list", gold: isGold(), cls: ed && ed.daysLeft <= 3 ? "excited" : "" })}
      <div><h1>${t.familyTitle}</h1>
      ${ed?.drawn ? `<div class="progress"><div style="width:${total ? (seen / total) * 100 : 0}%"></div></div><p class="muted small">${t.familyCount(seen, total)}</p>` : `<p class="muted">${t.notDrawnTitle}</p>`}
      </div></div>
    <div class="card fade-up" style="text-align:center"><p class="eyebrow">${t.countdownTitle}</p>
      <div class="big-count">${ed ? ed.daysLeft : "–"}</div>
      <p style="margin:6px 0 0">${ed ? t.daysLeft(ed.daysLeft) : ""}</p>
      <p class="muted small" style="margin:2px 0 0">${ed ? t.eventOn(fmtDate(ed.eventDate)) : ""}</p></div>
  </div>
  <div class="fam-grid">${pending.map(card).join("")}${done.map(card).join("")}</div>
  ${d.archive.filter((y) => y !== ed?.year).length ? `<div class="card" style="margin-top:24px"><h3>${t.archive}</h3>
    <div class="chips" style="margin-top:10px">${d.archive.filter((y) => y !== ed?.year).map((y) => `<a class="chip" href="#/revelacao/${y}" style="padding-left:10px;text-decoration:none;color:inherit">${y}</a>`).join("")}</div></div>` : ""}`;
}

// ---------- Revelação ----------
async function pageReveal(year) {
  const d = await api("GET", `/api/reveal/${Number(year) || S.edition.year}`);
  return `<div class="card hero fade-up" style="margin-bottom:16px">${elfSvg({ pose: "wave", gold: true })}
      <div><p class="eyebrow">${t.revealIntro}</p><h1>${t.revealTitle(d.year)}</h1></div></div>
    <div class="chain">${d.pairs.map((p, i) => `<div class="pair fade-up" style="animation-delay:${i * 0.12}s">
      <div class="who">${avatar(p.giver, "md")}<span>${esc(p.giver.name)}</span></div>
      <span class="arrow">${t.gives} →</span>
      <div class="who"><span>${esc(p.receiver.name)}</span>${avatar(p.receiver, "md")}</div></div>`).join("")}</div>`;
}

// ---------- Admin ----------
let adminData = null;
async function pageAdmin() {
  const d = (adminData = await api("GET", "/api/admin/state"));
  const ed = d.edition;
  const nameOf = (id) => d.people.find((p) => p.id === id)?.name ?? "?";
  const toLocalInput = (iso) => { const x = new Date(iso); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  const seenCount = d.status.filter((s) => s.seen).length;
  return `
  <div class="card hero fade-up" style="margin-bottom:16px">${elfSvg({ pose: "stand" })}<div><h1>${t.adminTitle}</h1><p class="muted">${t.adminBlind}</p></div></div>
  <div class="grid-2b">
    <div class="stack">
      <form class="card" id="ed-form"><h3 style="margin-bottom:12px">${t.edition} ${ed.year}</h3>
        <div class="row">
          <label class="field"><span>${t.eventDate}</span><input type="date" name="eventDate" value="${ed.eventDate}"></label>
          <label class="field"><span>${t.budgetLabel}</span><input type="number" name="budget" min="1" value="${ed.budget}"></label>
        </div>
        <label class="field"><span>${t.revealAt}</span><input type="datetime-local" name="revealAt" value="${toLocalInput(ed.revealAt)}"></label>
        <button class="btn">${t.save}</button>
      </form>

      <div class="card"><h3>${t.draw}</h3>
        <p class="muted small" style="margin-top:2px">${t.drawTestHint}</p>
        <p class="note" id="draw-test-out" hidden></p>
        <p class="muted small">${ed.drawn ? t.drawDone(d.status.length) + ` · ${seenCount}/${d.status.length} ${t.seen.toLowerCase()}` : t.notDrawnYet}</p>
        <div class="row" style="flex-wrap:wrap;gap:8px">
          <button class="btn ghost" id="draw-test" style="flex:0 0 auto">${t.drawTest}</button>
          <button class="btn ${ed.drawn ? "ghost" : ""}" id="draw" style="flex:0 0 auto">${ed.drawn ? t.redraw : t.drawNow}</button>
          ${ed.drawn ? `<button class="btn ghost" id="reveal-toggle" style="flex:0 0 auto">${ed.revealed ? t.unreveal : t.revealNow}</button>` : ""}
        </div>
      </div>

      <div class="card"><h3>${t.emails}</h3>
        ${d.emailConfigured ? "" : `<p class="note" style="margin-top:8px">${t.emailOff}</p>`}
        <div class="row" style="flex-wrap:wrap;gap:8px;margin-top:10px">
          <button class="btn ghost" id="notify-draw" style="flex:0 0 auto" ${ed.drawn ? "" : "disabled"}>${t.notifyDraw}</button>
          <button class="btn ghost" id="remind" style="flex:0 0 auto" ${ed.drawn ? "" : "disabled"}>${t.remindNow}</button>
          <button class="btn ghost" id="test-email" style="flex:0 0 auto">${t.testEmail}</button>
        </div>
      </div>

      <div class="card"><h3>${t.groups}</h3>
        <div id="groups">${d.groups.map((g) => groupEditor(g, d.people)).join("")}</div>
        <button class="btn ghost sm" id="add-group" style="margin-top:12px">${t.addGroup}</button>
      </div>

      <form class="card" id="new-ed"><h3>${t.newEdition}</h3><p class="muted small">${t.newEditionHint}</p>
        <div class="row">
          <label class="field"><span>${t.edition}</span><input type="number" name="year" value="${ed.year + 1}"></label>
          <label class="field"><span>${t.eventDate}</span><input type="date" name="eventDate" value="${ed.year + 1}-12-24"></label>
          <label class="field"><span>${t.budgetLabel}</span><input type="number" name="budget" value="${ed.budget}"></label>
        </div>
        <button class="btn ghost">${t.createEdition}</button>
      </form>
    </div>

    <div class="card"><h3 style="margin-bottom:8px">${t.people}</h3>
      <div class="table-wrap"><table class="admin-table">
        <tr><th>${t.photo}</th><th>${t.name} / ${t.email}</th><th>${t.active}</th><th></th></tr>
        ${d.people.map((p) => `<tr data-pid="${p.id}">
          <td><label style="cursor:pointer" title="${t.upload}">${avatar(p, "md")}<input type="file" accept="image/*" class="p-photo" hidden></label></td>
          <td><input type="text" class="p-name" value="${esc(p.name)}" aria-label="${t.name}" style="margin-bottom:4px">
              <input type="email" class="p-email" value="${esc(p.email)}" placeholder="${t.missingEmail}" aria-label="${t.email}"></td>
          <td><input type="checkbox" class="p-active" ${p.active ? "checked" : ""} aria-label="${t.active}"></td>
          <td><button type="button" class="btn ghost sm p-resend" title="${t.resendDraw}" aria-label="${t.resendDraw}" ${ed.drawn && p.email ? "" : "disabled"}>✉️</button></td>
        </tr>`).join("")}
      </table></div>
      <form id="add-person" class="ask"><input type="text" name="name" placeholder="${t.name}"><button class="btn sm">${t.addPerson}</button></form>
    </div>
  </div>`;
}

function groupEditor(g, people) {
  return `<div class="group" data-gid="${g.id || ""}">
    <div class="ask" style="margin:0 0 8px"><input type="text" class="g-label" value="${esc(g.label || "")}" placeholder="${t.groupLabel}">
      <button class="btn sm g-save">${t.save}</button>${g.id ? `<button class="link-btn danger g-del">${t.remove}</button>` : ""}</div>
    <div class="chips">${people.filter((p) => p.active).map((p) => `<label class="chip ${g.members?.includes(p.id) ? "on" : ""}">
      <input type="checkbox" value="${p.id}" ${g.members?.includes(p.id) ? "checked" : ""}>${avatar(p, "sm")}${esc(p.name)}</label>`).join("")}</div>
  </div>`;
}

pageBinders.admin = () => {
  const run = async (fn, ok) => { try { const r = await fn(); toast(typeof ok === "function" ? ok(r) : ok); render(); } catch (e) { toast(errMsg(e), true); } };
  $("#ed-form").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    run(async () => { await api("PUT", "/api/admin/edition", { eventDate: f.eventDate.value, budget: f.budget.value, revealAt: new Date(f.revealAt.value).toISOString() }); await loadMe(); }, t.saved);
  };
  $("#draw-test").onclick = async () => {
    const out = $("#draw-test-out");
    try { const r = await api("POST", "/api/admin/draw-test"); out.textContent = r.ok ? t.drawTestOk(r.people, r.runs) : t.errors.impossible; }
    catch (e) { out.textContent = errMsg(e); }
    out.hidden = false;
  };
  $("#draw").onclick = async () => {
    try { const r = await api("POST", "/api/admin/draw", {}); toast(t.drawnOk); await loadMe(); render(); }
    catch (e) {
      if (e.code === "already_seen" && confirm(t.confirmRedraw)) run(async () => { await api("POST", "/api/admin/draw", { force: true }); }, t.drawnOk);
      else toast(errMsg(e), true);
    }
  };
  const rt = $("#reveal-toggle");
  if (rt) rt.onclick = () => run(async () => { await api("POST", "/api/admin/reveal", { revealed: !adminData.edition.revealed }); await loadMe(); }, t.saved);
  $("#notify-draw").onclick = () => run(() => api("POST", "/api/admin/notify-draw"), (r) => t.emailsSent(r.sent));
  $("#test-email").onclick = async () => {
    try { const r = await api("POST", "/api/admin/test-email"); toast(r.ok ? t.testEmailOk : t.errors.generic, !r.ok); }
    catch (e) { toast(errMsg(e), true); }
  };
  $("#remind").onclick = () => run(() => api("POST", "/api/admin/remind"), (r) => t.emailsSent(r.sent));

  $$("tr[data-pid]").forEach((row) => {
    const id = row.dataset.pid;
    const save = () => run(() => api("PUT", `/api/admin/people/${id}`, {
      name: $(".p-name", row).value, email: $(".p-email", row).value, active: $(".p-active", row).checked,
    }), t.saved);
    $(".p-resend", row).onclick = () => run(() => api("POST", "/api/admin/notify-draw", { personId: Number(id) }), (r) => t.emailsSent(r.sent));
    $(".p-name", row).onchange = save; $(".p-email", row).onchange = save; $(".p-active", row).onchange = save;
    $(".p-photo", row).onchange = async (e) => {
      const file = e.target.files[0];
      if (file) run(async () => { await api("PUT", `/api/admin/people/${id}/photo`, { photo: await resizeImage(file) }); await loadMe(); }, t.saved);
    };
  });
  $("#add-person").onsubmit = (e) => {
    e.preventDefault();
    const name = e.target.name.value.trim();
    if (!name) return toast(t.errors.empty, true);
    run(() => api("POST", "/api/admin/people", { name }), t.saved);
  };

  const bindGroups = () => $$(".group").forEach((g) => {
    $$(".chip input", g).forEach((c) => (c.onchange = () => c.parentElement.classList.toggle("on", c.checked)));
    $(".g-save", g).onclick = () => {
      const body = { label: $(".g-label", g).value, members: $$(".chip input:checked", g).map((c) => Number(c.value)) };
      run(() => g.dataset.gid ? api("PUT", `/api/admin/groups/${g.dataset.gid}`, body) : api("POST", "/api/admin/groups", body), t.saved);
    };
    const del = $(".g-del", g);
    if (del) del.onclick = () => run(() => api("DELETE", `/api/admin/groups/${g.dataset.gid}`), t.deleted);
  });
  bindGroups();
  $("#add-group").onclick = () => { $("#groups").insertAdjacentHTML("beforeend", groupEditor({}, adminData.people)); bindGroups(); };

  $("#new-ed").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    run(async () => { await api("POST", "/api/admin/edition/new", { year: f.year.value, eventDate: f.eventDate.value, budget: f.budget.value }); await loadMe(); }, t.saved);
  };
};

// ---------- Login ----------
function renderLogin(step = "email", email = "") {
  document.documentElement.lang = S.lang;
  document.title = t.appName;
  $("#app").innerHTML = `<main class="login-wrap">
    <div class="login-top"><div class="lang" role="group" aria-label="Language">
      <button data-ll="pt" class="${S.lang === "pt" ? "on" : ""}">PT</button><button data-ll="en" class="${S.lang === "en" ? "on" : ""}">EN</button></div></div>
    <div class="card login-card pop-in">
      ${elfSvg({ pose: "wave" })}
      <p class="eyebrow">${new Date().getFullYear()}</p>
      <h1>${t.loginTitle}</h1>
      ${step === "email" ? `
        <p class="muted">${t.loginIntro}</p>
        <form id="login-email" novalidate>
          <label class="field"><span>${t.loginEmail}</span>
            <input type="email" name="email" autocomplete="email" inputmode="email" placeholder="${t.loginEmailPh}" value="${esc(email)}" required></label>
          <p class="err" id="login-err"></p>
          <button class="btn" style="width:100%">${t.sendCode}</button>
        </form>` : `
        <p class="muted">${t.codeSentTo(`<strong>${esc(email)}</strong>`)}</p>
        <form id="login-code" novalidate>
          <label class="field"><span>${t.loginCode}</span>
            <input type="text" name="code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" placeholder="••••••" required></label>
          <p class="err" id="login-err"></p>
          <button class="btn" style="width:100%">${t.enter}</button>
        </form>
        <div class="login-links"><button class="link-btn" id="other-email">${t.otherEmail}</button><button class="link-btn" id="resend">${t.resend}</button></div>`}
    </div></main>`;
  $$("[data-ll]").forEach((b) => (b.onclick = () => {
    S.lang = b.dataset.ll; t = STRINGS[S.lang];
    try { localStorage.setItem("lang", S.lang); } catch {}
    renderLogin(step, email);
  }));
  const err = (m) => ($("#login-err").textContent = m);
  if (step === "email") {
    const f = $("#login-email");
    f.email.focus();
    f.email.oninput = () => err("");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = f.email.value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return err(t.errors.bad_email);
      f.querySelector("button").disabled = true;
      try { await api("POST", "/api/auth/request", { email: v }); renderLogin("code", v); }
      catch (e2) { err(errMsg(e2)); f.querySelector("button").disabled = false; }
    };
  } else {
    const f = $("#login-code");
    f.code.focus();
    f.code.oninput = () => { f.code.value = f.code.value.replace(/\D/g, "").slice(0, 6); err(""); if (f.code.value.length === 6) f.requestSubmit(); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (f.code.value.length !== 6) return err(t.errors.bad_code);
      f.querySelector("button").disabled = true;
      try { await api("POST", "/api/auth/verify", { email, code: f.code.value }); location.hash = "#/"; location.reload(); }
      catch (e2) { err(errMsg(e2)); f.querySelector("button").disabled = false; f.code.select(); }
    };
    $("#other-email").onclick = () => renderLogin("email", email);
    $("#resend").onclick = async () => {
      try { await api("POST", "/api/auth/request", { email }); toast(t.resent); } catch (e2) { err(errMsg(e2)); }
    };
  }
}

async function logout() {
  await api("POST", "/api/auth/logout").catch(() => {});
  location.hash = "#/";
  location.reload();
}

// ---------- Arranque ----------
async function loadMe() {
  const d = await api("GET", "/api/me");
  S.me = d.me; S.edition = d.edition; S.isAdmin = d.isAdmin; S.devMode = d.devMode;
  return d;
}

function applyOrg(obj, cfg) {
  for (const k of Object.keys(obj)) {
    if (typeof obj[k] === "string") obj[k] = obj[k].replace("{orgPt}", cfg.organizerPt).replace("{orgEn}", cfg.organizerEn);
    else if (obj[k] && typeof obj[k] === "object") applyOrg(obj[k], cfg);
  }
}

async function boot() {
  snow();
  try {
    const cfg = await fetch("/api/config").then((r) => r.json());
    applyOrg(STRINGS, cfg);
  } catch {}
  let stored = null;
  try { stored = localStorage.getItem("lang"); } catch {}
  try {
    const d = await loadMe();
    S.lang = stored || d.me.lang || (navigator.language.startsWith("pt") ? "pt" : "en");
    t = STRINGS[S.lang];
  } catch (e) {
    S.lang = stored || (navigator.language.startsWith("pt") ? "pt" : "en");
    t = STRINGS[S.lang];
    if (e?.code === "login_required") return renderLogin();
    const invited = e?.code !== "not_invited";
    $("#app").innerHTML = `<main><div class="card hero" style="max-width:560px;margin:10vh auto">${elfSvg({ pose: "stand" })}
      <div><h2>${invited ? t.errors.generic : t.notInvited}</h2>${invited ? "" : `<p class="muted">${t.notInvitedHint}</p>`}</div></div></main>`;
    return;
  }
  window.addEventListener("hashchange", () => { S.replay = false; render(); window.scrollTo(0, 0); });
  await render();
  let seen = null;
  try { seen = localStorage.getItem(welcomeKey()); } catch {}
  if (!seen) showWelcome();
}
boot();
