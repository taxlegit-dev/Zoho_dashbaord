import { verify } from "@/lib/session";

export const runtime = "nodejs";

// Ask FlowIQ: answers questions about the dashboard on screen.
// Body: { token, messages: [{ role, content }], context: { company, asOf, kpis, findings, ... } }.
// The browser sends only what the user already sees; the API key stays on the server (ANTHROPIC_API_KEY).
const MODEL = () => process.env.CHAT_MODEL || "claude-sonnet-5-5";
const clip = (s, n) => String(s ?? "").slice(0, n);

function system(ctx) {
  return `You are FlowIQ, the finance assistant inside the FlowIQ dashboard for ${clip(ctx.company, 80)}.
The books come from Zoho Books and Zoho Inventory (read-only), as of ${clip(ctx.asOf, 20)}. Amounts are in Indian rupees (₹, lakh/crore formatting).

Answer only from the dashboard data below. If something is not in it, say so plainly; do not invent figures, parties or documents.
Be brief and practical: a direct answer first, then at most a few bullets. Use ₹ with Indian digit grouping.
When you mention a finding, cite its id in square brackets exactly as given, e.g. [Z-UC1-2], so the user can open it.
You cannot send messages, approve actions or change Zoho; tell the user to approve from the Action Hub.

DASHBOARD DATA (JSON):
${JSON.stringify(ctx).slice(0, 60000)}`;
}

export async function POST(req) {
  try {
    const b = await req.json();
    const demo = b.token === "demo";
    const u = demo ? { name: "Demo" } : verify(b.token);
    if (!u) return Response.json({ error: "Session expired. Please register again." }, { status: 401 });
    if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "Chat is not configured (ANTHROPIC_API_KEY is missing)." }, { status: 503 });

    const messages = (Array.isArray(b.messages) ? b.messages : []).slice(-12)
      .filter((m) => (m.role === "user" || m.role === "assistant") && m.content)
      .map((m) => ({ role: m.role, content: clip(m.content, 2000) }));
    if (!messages.length || messages[messages.length - 1].role !== "user") return Response.json({ error: "Ask a question." }, { status: 400 });

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL(), max_tokens: 900, system: system(b.context || {}), messages }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error("chat", r.status, j); return Response.json({ error: j?.error?.message || "The assistant is unavailable right now." }, { status: 502 }); }
    const text = (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
    return Response.json({ ok: true, text: text || "I could not find an answer in the dashboard data." });
  } catch (e) {
    console.error(e);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
