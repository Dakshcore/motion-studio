"use client";

// Comments on a preview deploy. Not a block: it is rendered by app/layout.tsx only while
// "comments" is true in site.config.json (npm run preview -- <name>), and a site cannot be
// published while it is on.
//
// The client presses "Comment", clicks a spot on the page and types. Comments are kept in
// this browser only (localStorage). "Save comments" downloads comments-<site>.json, which
// the client sends back and the owner imports with: npm run comments-import -- <name> <file>
// This file makes no network call and sends nothing anywhere. Nothing here animates.
import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { usePathname } from "next/navigation";

type Comment = {
  id: string;
  path: string;
  /** Percent of the page's width and of its full height. */
  x: number;
  y: number;
  block: string;
  viewport: { w: number; h: number };
  text: string;
  ts: string;
};

const EMPTY: Comment[] = [];
const MAX_TEXT = 1000;
const MAX_COMMENTS = 200;

// One small store per site, so every render reads the same list.
const stores = new Map<string, { list: Comment[]; listeners: Set<() => void> }>();
function store(site: string) {
  let s = stores.get(site);
  if (!s) {
    let list = EMPTY;
    try {
      const saved = JSON.parse(window.localStorage.getItem(`preview-comments:${site}`) ?? "[]");
      if (Array.isArray(saved)) list = saved.filter((c) => c && typeof c.text === "string" && typeof c.path === "string");
    } catch {
      // No storage, or not ours: start empty.
    }
    s = { list, listeners: new Set() };
    stores.set(site, s);
  }
  return s;
}
function write(site: string, list: Comment[]) {
  const s = store(site);
  s.list = list;
  try {
    window.localStorage.setItem(`preview-comments:${site}`, JSON.stringify(list));
  } catch {
    // Kept for this visit only.
  }
  for (const l of s.listeners) l();
}

const ui: Record<string, CSSProperties> = {
  bar: { position: "fixed", right: 12, bottom: 12, zIndex: 2147483000, display: "flex", gap: 8, alignItems: "center", padding: 8, background: "#16161a", color: "#fff", font: "500 14px/1.2 system-ui, sans-serif", borderRadius: 10, boxShadow: "0 4px 24px rgba(0,0,0,.35)" },
  button: { minHeight: 44, padding: "0 14px", border: "1px solid #5b5b66", borderRadius: 7, background: "transparent", color: "#fff", font: "inherit", cursor: "pointer" },
  primary: { minHeight: 44, padding: "0 14px", border: "1px solid #fff", borderRadius: 7, background: "#fff", color: "#16161a", font: "inherit", cursor: "pointer" },
  veil: { position: "fixed", inset: 0, zIndex: 2147482000, cursor: "crosshair", background: "rgba(22,22,26,.06)" },
  layer: { position: "absolute", top: 0, left: 0, width: "100%", height: 0, zIndex: 2147482500, pointerEvents: "none" },
  pin: { position: "absolute", width: 28, height: 28, margin: "-14px 0 0 -14px", borderRadius: 14, border: "2px solid #fff", background: "#d6336c", color: "#fff", font: "700 13px/24px system-ui, sans-serif", textAlign: "center", pointerEvents: "auto", cursor: "pointer", padding: 0 },
  card: { position: "fixed", left: 12, right: 12, bottom: 76, zIndex: 2147483000, maxWidth: 420, marginLeft: "auto", padding: 12, background: "#fff", color: "#16161a", font: "400 15px/1.4 system-ui, sans-serif", borderRadius: 10, boxShadow: "0 4px 24px rgba(0,0,0,.35)" },
  area: { boxSizing: "border-box", width: "100%", minHeight: 96, padding: 8, border: "1px solid #8b8981", borderRadius: 6, font: "inherit", color: "#16161a", background: "#fff" },
  row: { display: "flex", gap: 8, marginTop: 8, justifyContent: "flex-end" },
  dark: { minHeight: 44, padding: "0 14px", border: "1px solid #16161a", borderRadius: 7, background: "#16161a", color: "#fff", font: "inherit", cursor: "pointer" },
  light: { minHeight: 44, padding: "0 14px", border: "1px solid #8b8981", borderRadius: 7, background: "#fff", color: "#16161a", font: "inherit", cursor: "pointer" },
};

export function PreviewComments({ site }: { site: string }) {
  const path = usePathname() ?? "/";
  const all = useSyncExternalStore(
    (notify) => {
      const s = store(site);
      s.listeners.add(notify);
      return () => s.listeners.delete(notify);
    },
    () => store(site).list,
    () => EMPTY,
  );
  const [on, setOn] = useState(false);
  const [draft, setDraft] = useState<Omit<Comment, "id" | "text" | "ts"> | null>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [author, setAuthor] = useState("");
  const [said, setSaid] = useState("");
  const [height, setHeight] = useState(0);

  // Pins sit at a share of the page's full height, so they are placed again when it changes.
  useEffect(() => {
    const watch = new ResizeObserver(() => setHeight(document.documentElement.scrollHeight));
    watch.observe(document.documentElement);
    watch.observe(document.body);
    return () => watch.disconnect();
  }, []);

  const here = all.filter((c) => c.path === path);
  const shown = here.find((c) => c.id === open) ?? null;

  function place(e: React.MouseEvent) {
    const doc = document.documentElement;
    // What is under the click, below this widget.
    const under = document.elementsFromPoint(e.clientX, e.clientY).find((el) => !el.closest("[data-preview-comments]"));
    setDraft({
      path,
      x: Math.round(((e.clientX + window.scrollX) / Math.max(1, doc.scrollWidth)) * 10000) / 100,
      y: Math.round(((e.clientY + window.scrollY) / Math.max(1, doc.scrollHeight)) * 10000) / 100,
      block: under?.closest("[data-block]")?.getAttribute("data-block") ?? "",
      viewport: { w: window.innerWidth, h: window.innerHeight },
    });
    setText("");
    setOpen(null);
    setSaid("");
  }

  function add() {
    const clean = text.trim().slice(0, MAX_TEXT);
    if (!draft || !clean) return;
    if (all.length >= MAX_COMMENTS) {
      setSaid(`This page holds at most ${MAX_COMMENTS} comments. Save them and send the file.`);
      return;
    }
    write(site, [...all, { ...draft, id: `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: clean, ts: new Date().toISOString() }]);
    setDraft(null);
    setText("");
  }

  function save() {
    const file = { site, kind: "preview-comments", saved: new Date().toISOString(), author: author.trim().slice(0, 80), comments: all };
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `comments-${site}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSaid(`Saved comments-${site}.json. Send that file back to us.`);
  }

  return (
    <div data-preview-comments="">
      {on && !draft ? <div style={ui.veil} onClick={place} role="presentation" /> : null}

      <div style={ui.layer}>
        {here.map((c, i) => (
          <button key={c.id} type="button" style={{ ...ui.pin, left: `${c.x}%`, top: (c.y / 100) * height }} aria-label={`Comment ${i + 1}: ${c.text.slice(0, 60)}`} onClick={() => { setOpen(c.id === open ? null : c.id); setDraft(null); }}>
            {i + 1}
          </button>
        ))}
        {draft ? <span style={{ ...ui.pin, left: `${draft.x}%`, top: (draft.y / 100) * height, background: "#16161a", cursor: "default" }} aria-hidden="true">+</span> : null}
      </div>

      {draft ? (
        <div style={ui.card} role="dialog" aria-label="New comment">
          <label htmlFor="preview-comment-text" style={{ display: "block", fontWeight: 600, marginBottom: 6 }}>
            Your comment{draft.block ? ` on ${draft.block}` : ""}
          </label>
          <textarea id="preview-comment-text" style={ui.area} maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          <div style={ui.row}>
            <button type="button" style={ui.light} onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" style={ui.dark} onClick={add} disabled={!text.trim()}>Add comment</button>
          </div>
        </div>
      ) : shown ? (
        <div style={ui.card} role="dialog" aria-label="Comment">
          <p style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{shown.text}</p>
          <div style={ui.row}>
            <button type="button" style={ui.light} onClick={() => { write(site, all.filter((c) => c.id !== shown.id)); setOpen(null); }}>Delete</button>
            <button type="button" style={ui.dark} onClick={() => setOpen(null)}>Close</button>
          </div>
        </div>
      ) : on ? (
        <div style={ui.card}>
          <p style={{ margin: "0 0 8px" }}>Click anywhere on the page to leave a comment. Comments stay in this browser until you save them.</p>
          <label htmlFor="preview-comment-author" style={{ display: "block", fontWeight: 600, marginBottom: 6 }}>Your name (optional)</label>
          <input id="preview-comment-author" style={{ ...ui.area, minHeight: 44 }} maxLength={80} value={author} onChange={(e) => setAuthor(e.target.value)} />
          {said ? <p style={{ margin: "8px 0 0" }} role="status">{said}</p> : null}
        </div>
      ) : null}

      <div style={ui.bar}>
        <button type="button" style={on ? ui.primary : ui.button} aria-pressed={on} onClick={() => { setOn(!on); setDraft(null); setOpen(null); setSaid(""); }}>
          {on ? "Done" : "Comment"}
        </button>
        <span aria-live="polite">{all.length} {all.length === 1 ? "comment" : "comments"}</span>
        <button type="button" style={ui.button} onClick={save} disabled={!all.length}>Save comments</button>
      </div>
    </div>
  );
}
