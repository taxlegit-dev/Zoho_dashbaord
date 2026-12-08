"use client";
// Ask FlowIQ: a chat panel over the dashboard. It sends the figures on screen (KPIs, open and approved findings)
// to /api/chat, which asks Claude on the server. Finding ids in the answer open their case file.
import { useEffect, useRef, useState } from "react";
import { UC, inr, seedFull, seedMeta } from "@/lib/engine";
import { Ic } from "./ui";

export const MAX_CHATS = 40;
const SUGGEST = ["What needs my attention today?", "Which customers owe the most?", "What is the payment run?", "Explain the duplicate bill"];

function context(state, now, list) {
  const K = now.kpi, P = seedFull.position || {};
  return {
    company: seedMeta.company, asOf: seedMeta.asOf, source: "Zoho Books + Zoho Inventory",
    kpis: { atStake: K.atStake, cash: K.cash, receivables: K.receivables, overdue: K.overdue, dso: Math.round(K.dso * 10) / 10, savedAndRiskStopped: K.value, approved: `${K.done}/${K.total}` },
    position: P, ageing: state.ageing, monthly: seedFull.monthly,
    findings: list.map((f) => ({ id: f.id, uc: f.uc, check: UC[f.uc]?.name, party: f.party, title: f.title, severity: f.severity, amount: Number(f.amount) || 0, kind: f.kind,
      status: state.approved[f.id] ? "approved" : "open", action: f.action, owner: f.owner, why: String(f.why || "").slice(0, 300), next: f.after })),
    notCounted: (seedFull.dropped || []).map((d) => ({ uc: d.uc, title: d.title, amount: d.amount, reason: d.reason })),
    notApplicable: (seedFull.ucs || []).filter((u) => u.na).map((u) => `${u.uc} ${u.name}: ${u.na}`),
  };
}

// Plain text with **bold**, bullets and [finding-id] links.
function Rich({ text, ids, onRef }) {
  return String(text).split("\n").map((line, i) => {
    const bullet = /^\s*[-*•]\s+/.test(line);
    const parts = line.replace(/^\s*[-*•]\s+/, "").split(/(\*\*[^*]+\*\*|\[[A-Z]-[A-Za-z0-9-]+\])/g).map((p, k) => {
      if (/^\*\*.+\*\*$/.test(p)) return <b key={k}>{p.slice(2, -2)}</b>;
      const m = p.match(/^\[([A-Z]-[A-Za-z0-9-]+)\]$/);
      if (m && ids.has(m[1])) return <button key={k} className="fx-chat-ref" onClick={() => onRef(m[1])}>{m[1]}</button>;
      return p;
    });
    return line.trim() ? <p key={i} className={bullet ? "li" : ""}>{parts}</p> : null;
  });
}

export default function Chat({ user, state, now, list, onOpen, co }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [used, setUsed] = useState(0);
  const end = useRef(null);
  const key = `flowiq:chats:${user.id}`;
  useEffect(() => { try { setUsed(Number(localStorage.getItem(key)) || 0); } catch {} }, [key]);
  useEffect(() => { setMsgs([]); }, [co]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, busy, open]);
  const ids = new Set(list.map((f) => f.id));

  async function ask(text) {
    const t = String(text || q).trim();
    if (!t || busy) return;
    if (used >= MAX_CHATS) { setMsgs((m) => [...m, { role: "assistant", content: `You have used all ${MAX_CHATS} questions for this session.` }]); return; }
    const next = [...msgs, { role: "user", content: t }];
    setMsgs(next); setQ(""); setBusy(true);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: user.token, messages: next.filter((m) => !m.err), context: context(state, now, list) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Request failed");
      setMsgs((m) => [...m, { role: "assistant", content: j.text }]);
      const n = used + 1; setUsed(n); try { localStorage.setItem(key, String(n)); } catch {}
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", content: e.message, err: true }]);
    } finally { setBusy(false); }
  }

  return (
    <>
      {!open && <button className="fx-chat-fab" onClick={() => setOpen(true)} aria-label="Ask FlowIQ"><Ic n="chat" s={18} /><span>Ask FlowIQ</span></button>}
      {open && (
        <section className="fx-chat" role="dialog" aria-label="Ask FlowIQ">
          <header><span className="ic"><Ic n="chat" s={15} /></span><div><b>Ask FlowIQ</b><small>{seedMeta.company} · answers from this dashboard</small></div>
            <button className="fx-icon" onClick={() => setOpen(false)} aria-label="Close"><Ic n="x" /></button></header>
          <div className="fx-chat-body">
            {!msgs.length && (
              <div className="fx-chat-hi">
                <p>Ask about cash, receivables, payables, any party or finding. {inr(now.kpi.atStake)} is at stake across {now.kpi.total - now.kpi.done} open items.</p>
                <div className="sg">{SUGGEST.map((s) => <button key={s} onClick={() => ask(s)}>{s}</button>)}</div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`fx-chat-m ${m.role === "user" ? "u" : "a"} ${m.err ? "err" : ""}`}>
                {m.role === "user" ? <p>{m.content}</p> : <Rich text={m.content} ids={ids} onRef={(id) => { const f = list.find((x) => x.id === id); if (f) onOpen(f); }} />}
              </div>
            ))}
            {busy && <div className="fx-chat-m a"><p className="dots"><i /><i /><i /></p></div>}
            <div ref={end} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question…" maxLength={2000} aria-label="Question" autoFocus />
            <button className="fx-btn pri sm" disabled={busy || !q.trim()} aria-label="Send"><Ic n="right" s={15} /></button>
          </form>
          <small className="fx-chat-ft">{used}/{MAX_CHATS} questions used · read-only, nothing is sent to parties</small>
        </section>
      )}
    </>
  );
}
