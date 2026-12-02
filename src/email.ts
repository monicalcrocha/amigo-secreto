// Envio de emails via Resend (https://resend.com). Sem RESEND_API_KEY, apenas regista no log.
import type { Env } from "./worker";

type Lang = "pt" | "en";
export type MailKind = "drawn" | "remind_seen" | "remind_wishes" | "question" | "answer" | "test" | "login" | "updates";

const COPY: Record<MailKind, Record<Lang, { subject: string; body: string; cta: string }>> = {
  drawn: {
    pt: { subject: "🎁 O sorteio do Amigo Secreto {year} está feito!", body: "Olá {name}! O elfo já fez o sorteio. Entra no site para descobrires a quem vais dar uma prenda este ano — e não te esqueças de deixar as tuas ideias.", cta: "Descobrir o meu amigo secreto" },
    en: { subject: "🎁 The {year} Secret Santa draw is done!", body: "Hi {name}! The elf has made the draw. Visit the site to find out who you're giving a gift to this year — and don't forget to add your own ideas.", cta: "Find my Secret Santa" },
  },
  remind_seen: {
    pt: { subject: "O elfo tem uma entrega à tua espera 🧝", body: "Olá {name}! Ainda não descobriste a quem vais dar uma prenda. Faltam {days} dias para {date}.", cta: "Abrir a minha entrega" },
    en: { subject: "The elf has a delivery waiting for you 🧝", body: "Hi {name}! You haven't found out who you're giving to yet. {days} days to go until {date}.", cta: "Open my delivery" },
  },
  remind_wishes: {
    pt: { subject: "Ajuda o teu amigo secreto 🎄", body: "Olá {name}! Ainda não tens ideias na tua lista. Deixa algumas sugestões (até {budget} €) para ajudar quem te vai oferecer uma prenda.", cta: "Adicionar ideias" },
    en: { subject: "Help your Secret Santa 🎄", body: "Hi {name}! Your wish list is still empty. Add a few ideas (up to €{budget}) to help whoever is giving you a gift.", cta: "Add ideas" },
  },
  question: {
    pt: { subject: "O teu amigo secreto fez-te uma pergunta 🤫", body: "Olá {name}! Alguém tem uma pergunta para ti. Responde no site — a pessoa não sabe que sabes quem é... porque não sabes!", cta: "Responder" },
    en: { subject: "Your Secret Santa asked you a question 🤫", body: "Hi {name}! Someone has a question for you. Answer it on the site — they'll stay anonymous.", cta: "Answer" },
  },
  updates: {
    pt: { subject: "🎁 Novidades na lista de {receiver}", body: "Olá {name}! {receiver} {summary}. Vê o que mudou para acertares na prenda.", cta: "Ver as novidades" },
    en: { subject: "🎁 News from {receiver}'s list", body: "Hi {name}! {receiver} {summary}. Take a look so you can pick the perfect gift.", cta: "See what's new" },
  },
  login: {
    pt: { subject: "O teu código do Amigo Secreto: {code}", body: "Olá {name}! Usa este código para entrar no Amigo Secreto. É válido durante 10 minutos.", cta: "Abrir o site" },
    en: { subject: "Your Secret Santa code: {code}", body: "Hi {name}! Use this code to sign in to Secret Santa. It's valid for 10 minutes.", cta: "Open the site" },
  },
  test: {
    pt: { subject: "🎄 Teste do Amigo Secreto ({time})", body: "Olá {name}! Se estás a ler isto, os emails do Amigo Secreto estão a funcionar.", cta: "Abrir o site" },
    en: { subject: "🎄 Secret Santa test ({time})", body: "Hi {name}! If you're reading this, Secret Santa emails are working.", cta: "Open the site" },
  },
  answer: {
    pt: { subject: "Tens uma resposta 💌", body: "Olá {name}! A pessoa a quem vais dar uma prenda respondeu à tua pergunta.", cta: "Ver resposta" },
    en: { subject: "You've got an answer 💌", body: "Hi {name}! The person you're giving to answered your question.", cta: "See answer" },
  },
};

function fill(s: string, vars: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

function html(title: string, body: string, cta: string, url: string, noReply: string, code?: string) {
  return `<!doctype html><html><body style="margin:0;background:#F6F1E7;font-family:Helvetica,Arial,sans-serif;color:#1F3A2E">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" style="max-width:480px;background:#ffffff;border:1px solid #E4DCCB;border-radius:16px" cellpadding="0" cellspacing="0">
<tr><td style="padding:28px 28px 8px;font-family:Georgia,serif;font-size:22px">Amigo Secreto <span style="color:#9B2C2C">🎄</span></td></tr>
<tr><td style="padding:8px 28px;font-family:Georgia,serif;font-size:20px">${title}</td></tr>
<tr><td style="padding:8px 28px 20px;font-size:15px;line-height:1.6">${body}</td></tr>
${code ? `<tr><td style="padding:0 28px 24px"><div style="font-family:Georgia,serif;font-size:38px;letter-spacing:10px;background:#F6F1E7;border:1px solid #E4DCCB;border-radius:12px;padding:14px 0;text-align:center;color:#1F3A2E">${code}</div></td></tr>` : ""}
<tr><td style="padding:0 28px 28px"><a href="${url}" style="display:inline-block;background:#1F3A2E;color:#F6F1E7;text-decoration:none;padding:12px 20px;border-radius:999px;font-size:14px">${cta}</a></td></tr>
</table>
<table width="100%" style="max-width:480px" cellpadding="0" cellspacing="0"><tr><td style="padding:16px 12px 0">
<div style="background:#FBF3DC;border:1px solid #EAD9A6;color:#6B5413;border-radius:12px;padding:10px 14px;font-size:12px;line-height:1.5">⚠️ ${noReply}</div>
</td></tr></table>
</td></tr></table></body></html>`;
}

const noReply = (env: Env, lang: Lang) =>
  lang === "en"
    ? `This email is sent automatically and can't receive replies. If you need anything, please contact ${env.ORGANIZER_EN || "the organiser"} directly.`
    : `Este email é enviado automaticamente e não recebe respostas. Se precisares de alguma coisa, fala diretamente com ${env.ORGANIZER_PT || "quem organiza"}.`;

export async function sendMail(
  env: Env,
  to: { email: string | null; name: string; lang: string },
  kind: MailKind,
  vars: Record<string, string | number>,
  path = "/"
): Promise<boolean> {
  if (!to.email) return false;
  const lang: Lang = to.lang === "en" ? "en" : "pt";
  const c = COPY[kind][lang];
  const v = { name: to.name, ...vars };
  const subject = fill(c.subject, v);
  const body = fill(c.body, v);
  const url = env.SITE_URL + path;

  if (!env.RESEND_API_KEY) {
    console.log(`[email simulado] para ${to.email}: ${subject} | ${body}`);
    return true;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [to.email],
      subject,
      html: html(subject.replace(/^[^\p{L}]+|[^\p{L}!?.]+$/gu, ""), body, c.cta, url, noReply(env, lang), kind === "login" ? String(vars.code) : undefined),
      text: `${body}\n\n${c.cta}: ${url}\n\n${noReply(env, lang)}`,
    }),
  });
  if (!res.ok) console.log("Resend error", res.status, await res.text());
  return res.ok;
}
