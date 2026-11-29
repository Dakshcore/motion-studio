"use client";

import { useEffect, useState, useTransition, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { addNote, approve, importAnswers, makeContentRequest, requestFixes, resolveNote, resolvePlaceholder } from "./actions";
import type { BlockBox, ReviewState } from "../review";

const PASS_NAMES: Record<string, string> = {
  "desktop-motion": "Desktop, motion on",
  "desktop-reduce": "Desktop, reduced motion",
  "iphone13-motion": "iPhone 13, motion on",
  "iphone13-reduce": "iPhone 13, reduced motion",
};

const STATUS_STYLE: Record<string, string> = {
  draft: "border-line text-muted",
  "in-review": "border-ink text-ink",
  "fixes-requested": "border-accent text-accent",
  approved: "border-[#7bd88f] text-[#7bd88f]",
  published: "border-[#7bd88f] bg-[#7bd88f] text-ground",
};

const button = "border border-line px-4 py-2 font-mono text-[12px] tracking-[0.06em] uppercase hover:border-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line";
const when = (iso?: string) => (iso ? iso.replace("T", " ").slice(0, 16) : "");
const money = (n: number) => `$${n.toFixed(4)}`;

/* The innermost block under a point of the screenshot, or "". */
function blockAt(boxes: BlockBox[] | undefined, x: number, y: number) {
  const hits = (boxes ?? []).filter((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  hits.sort((a, b) => a.w * a.h - b.w * b.h);
  return hits[0]?.block ?? "";
}

function Tag({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-block border px-2 py-0.5 font-mono text-[11px] tracking-[0.06em] uppercase ${ok ? "border-[#7bd88f] text-[#7bd88f]" : "border-accent text-accent"}`}>
      {children}
    </span>
  );
}

function Section({ title, count, children }: { title: string; count?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-10 border-t border-line py-10 md:grid-cols-12">
      <div className="md:col-span-3">
        <h2 className="label">{title}</h2>
        {count ? <p className="mt-1 font-mono text-[13px] text-muted">{count}</p> : null}
      </div>
      <div className="mt-5 min-w-0 md:col-span-9 md:mt-0">{children}</div>
    </section>
  );
}

export function ReviewBoard({ state }: { state: ReviewState }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const homePasses = state.qa?.passes ?? [];
  const otherPage = state.qa?.pages?.find((g) => g.slug === pageSlug);
  const passes = otherPage ? otherPage.passes : homePasses;
  const [passId, setPassId] = useState(homePasses[0]?.id ?? "");
  const [requestFile, setRequestFile] = useState("");
  const [draft, setDraft] = useState<{ pass: string; x: number; y: number; text: string; block: string; route?: string } | null>(null);
  // "" is the home page. Another value is the slug of one of the other checked pages.
  const [pageSlug, setPageSlug] = useState("");

  const { name, review, gates, readOnly, jobRunning } = state;
  const current = passes.find((p) => p.id === passId) ?? passes[0];
  const stamp = encodeURIComponent(state.qa?.checked ?? "");
  const shot = (file: string) => {
    // A picture of another page is "pages/<slug>/<pass>.png" in the report; the route wants the parts apart.
    const m = /^pages\/([A-Za-z0-9-]+)\/([a-z0-9-]+\.png)$/.exec(file);
    return m ? `/new/shot?name=${name}&page=${m[1]}&file=${m[2]}&v=${stamp}` : `/new/shot?name=${name}&file=${file}&v=${stamp}`;
  };
  const openNotes = review.notes.filter((n) => !n.resolved);
  const canAsk = !readOnly && !jobRunning && (state.problems.length > 0 || gates.openPlaceholders > 0 || openNotes.length > 0);

  // While a build or a fix runs, read the state again every few seconds.
  useEffect(() => {
    if (!jobRunning) return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [jobRunning, router]);

  const act = (run: () => Promise<string>, after?: () => void) =>
    start(async () => {
      const problem = await run();
      setError(problem);
      if (!problem) after?.();
      router.refresh();
    });

  const pin = (event: MouseEvent<HTMLDivElement>) => {
    if (readOnly || !current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.round(((event.clientX - box.left) / box.width) * 10000) / 100;
    const y = Math.round(((event.clientY - box.top) / box.height) * 10000) / 100;
    const guess = blockAt(current.blocks, x, y);
    setDraft({ pass: current.id, x, y, text: "", block: state.blocksUsed.includes(guess) ? guess : "", ...(otherPage ? { route: otherPage.route } : {}) });
  };

  return (
    <div>
      {/* ---------------------------------------------------------- status and the two actions */}
      <section className="grid gap-x-10 border-t border-line py-10 md:grid-cols-12">
        <div className="md:col-span-3">
          <h2 className="label">Status</h2>
          <p className={`mt-3 inline-block border px-3 py-1.5 font-mono text-[13px] tracking-[0.06em] uppercase ${STATUS_STYLE[review.status] ?? ""}`} data-status={review.status}>
            {review.status}
          </p>
          {readOnly ? <p className="mt-3 text-[14px] leading-[1.45] text-muted">Read-only. This site was made before the review system.</p> : null}
        </div>
        <div className="mt-5 md:col-span-9 md:mt-0">
          {jobRunning && state.job ? (
            <p className="mb-5 border border-accent px-4 py-3 text-[15px] leading-[1.45]" data-job="running">
              A {state.job.kind === "fix" ? "fix pass" : "build"} is running ({state.job.phase}). Tool result{" "}
              {state.job.toolResults ?? state.job.turns}
              {state.job.limits ? ` of ${state.job.limits.maxTurns}` : ""}, {state.job.answers ?? 0} model answers, about{" "}
              {money(state.job.costEstimated ?? 0)} so far. {state.job.last}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button type="button" className={`${button} ${gates.canApprove && !jobRunning ? "border-[#7bd88f] text-[#7bd88f]" : ""}`} disabled={!gates.canApprove || jobRunning || busy || review.status === "approved"} onClick={() => act(() => approve(name))} data-action="approve">
              {review.status === "approved" ? "Approved" : "Approve"}
            </button>
            <button type="button" className={button} disabled={!canAsk || busy} onClick={() => act(() => requestFixes(name))} data-action="request-fixes">
              Request fixes
            </button>
          </div>
          {gates.reasons.length ? (
            <ul className="mt-4 text-[15px] leading-[1.5] text-muted" data-approve-reasons>
              {gates.reasons.map((r) => (
                <li key={r}>Approve is off: {r}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-[15px] text-muted">QA passes, no open placeholder, no open note.</p>
          )}
          {error ? (
            <p className="mt-4 border border-accent px-4 py-3 text-[15px] text-accent" role="alert">
              {error}
            </p>
          ) : null}
          {review.approvals.length ? (
            <p className="mt-4 font-mono text-[12px] text-muted">
              {review.approvals
                .slice(-4)
                .map((a) => `${a.action} ${when(a.ts)}`)
                .join("  /  ")}
            </p>
          ) : null}
        </div>
      </section>

      {/* ---------------------------------------------------------- screenshots and notes */}
      <Section title="QA screenshots" count={state.qa ? (state.qa.stale ? "QA is out of date" : state.qa.pass ? "QA passed" : "QA failed") : "No QA report"}>
        {state.qa?.stale ? (
          <p className="mb-4 border border-accent px-4 py-3 text-[15px] leading-[1.45]" data-qa-stale>
            QA is out of date. {state.qa.stale.reason} The screenshots below show the site as it was before. Run{" "}
            <code className="font-mono text-[14px]">npm run qa -- {state.name}</code>.
          </p>
        ) : null}
        {state.qa?.error ? <p className="mb-4 text-[15px] text-accent">{state.qa.error}</p> : null}
        {passes.length === 0 ? (
          <p className="text-[15px] text-muted">There are no screenshots yet. Run npm run qa for this site.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {passes.map((p) => (
                <button key={p.id} type="button" onClick={() => (setPassId(p.id), setDraft(null))} className={`border p-2 text-left ${p.id === current?.id ? "border-ink" : "border-line hover:border-muted"}`} data-pass={p.id}>
                  <span className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-muted">{PASS_NAMES[p.id] ?? p.id}</span>
                    <Tag ok={p.pass}>{p.pass ? "pass" : "fail"}</Tag>
                  </span>
                  <span className="relative block h-40 overflow-hidden bg-black">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={shot(p.screenshot)} alt={`${PASS_NAMES[p.id] ?? p.id} screenshot`} className="w-full" loading="lazy" />
                  </span>
                  <span className="mt-2 block font-mono text-[11px] text-muted">
                    {review.notes.filter((n) => n.pass === p.id && !n.route && !n.resolved).length} open note(s)
                  </span>
                </button>
              ))}
            </div>

            {state.qa?.pages?.length ? (
              <div className="mt-8" data-other-pages>
                <p className="mb-3 text-[15px] text-muted">Other pages. Each had the same four passes. Choose a page to pin notes on its pictures, or open a picture to see the whole page.</p>
                <ul>
                  {state.qa.pages.map((g) => (
                    <li key={g.route} className="flex flex-wrap items-baseline gap-x-5 gap-y-1 border-b border-line py-3">
                      <button type="button" className={`font-mono text-[13px] underline ${g.slug === pageSlug ? "text-ink" : "text-muted"}`} onClick={() => (setPageSlug(g.slug), setPassId(g.passes[0]?.id ?? ""), setDraft(null))} data-page={g.slug}>
                        {g.route}
                      </button>
                      <Tag ok={g.pass}>{g.pass ? "pass" : "fail"}</Tag>
                      {g.passes.map((p) => (
                        <a key={p.id} href={`/new/shot?name=${name}&page=${g.slug}&file=${p.id}.png&v=${stamp}`} target="_blank" rel="noreferrer" className="font-mono text-[12px] text-muted underline hover:text-ink">
                          {PASS_NAMES[p.id] ?? p.id}
                          {p.pass ? "" : " (fail)"}
                        </a>
                      ))}
                    </li>
                  ))}
                </ul>
                {state.qa.routesSkipped?.length ? <p className="mt-3 text-[15px] text-accent">Not checked: {state.qa.routesSkipped.join(", ")}</p> : null}
              </div>
            ) : null}

            {current ? (
              <div className="mt-8">
                <p className="mb-3 text-[15px] text-muted">
                  {PASS_NAMES[current.id] ?? current.id}. {readOnly ? "Notes are off for this site." : "Click the screenshot to pin a note."}
                </p>
                <div className={`relative mx-auto ${current.id.startsWith("iphone") ? "max-w-[390px]" : "max-w-[1100px]"}`}>
                  <div className={readOnly ? "" : "cursor-crosshair"} onClick={pin} data-shot={current.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={shot(current.screenshot)} alt={`${PASS_NAMES[current.id] ?? current.id} full page`} className="block w-full border border-line" />
                  </div>
                  {review.notes
                    .filter((n) => n.pass === current.id && (n.route ?? "") === (otherPage?.route ?? ""))
                    .map((n, i) => (
                      <span
                        key={n.id}
                        title={n.text}
                        data-pin={n.id}
                        className={`pointer-events-none absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-[11px] font-bold ${n.resolved ? "bg-[#7bd88f] text-ground" : "bg-accent text-ground"}`}
                        style={{ left: `${n.x}%`, top: `${n.y}%` }}
                      >
                        {i + 1}
                      </span>
                    ))}
                  {draft && draft.pass === current.id && (draft.route ?? "") === (otherPage?.route ?? "") ? (
                    <>
                      <span className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-accent" style={{ left: `${draft.x}%`, top: `${draft.y}%` }} />
                      <form
                        className="absolute z-10 w-[min(20rem,90%)] border border-ink bg-ground p-3"
                        style={{ left: `${Math.min(draft.x, 60)}%`, top: `calc(${draft.y}% + 18px)` }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          act(() => addNote(name, draft), () => setDraft(null));
                        }}
                        data-note-form
                      >
                        <label className="label mb-1 block" htmlFor="note-text">
                          Note at {draft.x}%, {draft.y}%
                        </label>
                        <textarea id="note-text" required maxLength={500} rows={3} autoFocus value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} className="w-full border border-line bg-transparent px-2 py-1.5 text-[15px]" />
                        <label className="label mt-2 mb-1 block" htmlFor="note-block">
                          Block (optional)
                        </label>
                        <select id="note-block" value={draft.block} onChange={(e) => setDraft({ ...draft, block: e.target.value })} className="w-full border border-line bg-ground px-2 py-1.5 text-[15px]">
                          <option value="">No block</option>
                          {state.blocksUsed.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                        <div className="mt-3 flex gap-2">
                          <button type="submit" className={button} disabled={busy || !draft.text.trim()}>
                            Save note
                          </button>
                          <button type="button" className={button} onClick={() => setDraft(null)}>
                            Cancel
                          </button>
                        </div>
                      </form>
                    </>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        )}
      </Section>

      <Section title="Notes" count={`${openNotes.length} open of ${review.notes.length}`}>
        {review.notes.length === 0 ? (
          <p className="text-[15px] text-muted">No notes.</p>
        ) : (
          <ul data-notes>
            {review.notes.map((n) => (
              <li key={n.id} className="grid items-baseline gap-x-6 gap-y-1 border-b border-line py-3 md:grid-cols-[1fr_auto]">
                <span className={`text-[16px] leading-[1.45] ${n.resolved ? "text-muted line-through" : ""}`}>
                  {n.text}
                  <span className="mt-1 block font-mono text-[12px] text-muted no-underline">
                    {n.route ? `page ${n.route} / ` : ""}
                    {PASS_NAMES[n.pass] ?? n.pass} at {n.x}%, {n.y}% / block: {n.block || "none"}
                    {n.source === "preview-comment" ? " / from the client's preview comments" : ""}
                  </span>
                </span>
                {n.resolved ? (
                  <Tag ok>resolved</Tag>
                ) : (
                  <button type="button" className={button} disabled={busy || readOnly} onClick={() => act(() => resolveNote(name, n.id))}>
                    Mark resolved
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* ---------------------------------------------------------- QA problems */}
      <Section title="QA problems" count={`${state.problems.length}`}>
        {state.problems.length === 0 ? (
          <p className="text-[15px] text-muted">None in the latest report.</p>
        ) : (
          <ul data-problems>
            {state.problems.map((p, i) => (
              <li key={i} className="grid items-baseline gap-x-6 border-b border-line py-3 md:grid-cols-[14rem_1fr]">
                <span className="font-mono text-[12px] text-muted">
                  {PASS_NAMES[p.pass] ?? p.pass}
                  <span className="mt-1 block text-accent" data-problem-block>
                    block: {p.block}
                  </span>
                </span>
                <span className="text-[15px] leading-[1.45] break-words">{p.text}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* ---------------------------------------------------------- placeholders */}
      <Section title="Placeholders" count={`${gates.openPlaceholders} open of ${state.placeholders.length}`}>
        <div className="mb-5 flex flex-wrap items-center gap-3" data-content-actions>
          <button
            type="button"
            className={button}
            disabled={busy || readOnly || gates.openPlaceholders === 0}
            data-action="content-request"
            onClick={() =>
              act(async () => {
                const made = await makeContentRequest(name);
                setRequestFile(made.file);
                return made.error;
              })
            }
          >
            Make content request
          </button>
          <label className={`${button} ${busy || readOnly || gates.openPlaceholders === 0 ? "pointer-events-none opacity-40" : "cursor-pointer"}`}>
            Import answers
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              disabled={busy || readOnly || gates.openPlaceholders === 0}
              data-action="content-import"
              onChange={(event) => {
                const picked = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!picked) return;
                act(async () => importAnswers(name, picked.name, await picked.text()));
              }}
            />
          </label>
        </div>
        {requestFile ? (
          <p className="mb-5 max-w-[70ch] text-[15px] leading-[1.45]" data-content-request-file>
            Written to <span className="font-mono text-[13px] break-all">{requestFile}</span>. Send that one file to the client. It works offline and sends nothing anywhere. Import the answers.json they send back.
          </p>
        ) : null}
        {state.placeholders.length === 0 ? (
          <p className="text-[15px] text-muted">No placeholders listed.</p>
        ) : (
          <ul data-placeholders>
            {state.placeholders.map((e) => {
              const done = e.status === "resolved";
              const marker = e.id.startsWith("copy-");
              return (
                <li key={e.id} className="grid items-baseline gap-x-6 gap-y-1 border-b border-line py-3 md:grid-cols-[1fr_auto]">
                  <span className={`text-[16px] leading-[1.45] ${done ? "text-muted" : ""}`}>
                    {e.need}
                    <span className="mt-1 block font-mono text-[12px] text-muted">
                      {e.id} / block: {e.block}
                      {done && e.resolvedBy ? ` / resolved by ${e.resolvedBy}, ${when(e.resolvedAt)}` : ""}
                      {done && !e.resolvedBy && marker ? " / marker gone from the source" : ""}
                      {e.source ? <span data-content-source>{` / content from ${e.source.file}, imported ${when(e.source.importedAt)}`}</span> : null}
                    </span>
                  </span>
                  {done ? (
                    <Tag ok>resolved</Tag>
                  ) : marker ? (
                    <span className="font-mono text-[12px] text-muted">closes when the marker leaves the page</span>
                  ) : (
                    <button type="button" className={button} disabled={busy || readOnly} onClick={() => act(() => resolvePlaceholder(name, e.id))}>
                      Mark resolved
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {/* ---------------------------------------------------------- scope of the last fix */}
      {state.scope ? (
        <Section title="Last fix: scope" count={state.scope.warning ? `${state.scope.outside.length} outside, ${state.scope.visualWarnings?.length ?? 0} visual` : "inside the flagged blocks"}>
          {state.scope.serverFiles?.length ? (
            <div className="mb-4 border border-accent px-4 py-3 text-[15px] leading-[1.45] text-accent" data-server-files>
              Server files touched: the owner must review these before approving.
              <ul className="mt-2 font-mono text-[13px]">
                {state.scope.serverFiles.map((f) => (
                  <li key={f.file}>{f.file} ({f.why})</li>
                ))}
              </ul>
            </div>
          ) : null}
          {state.scope.warning ? (
            <p className="mb-4 border border-accent px-4 py-3 text-[15px] leading-[1.45] text-accent" data-scope-warning>
              Warning: the fix changed something outside the flagged blocks ({state.scope.flagged.join(", ") || "none"}). Check these before you approve.
            </p>
          ) : (
            <p className="mb-4 text-[15px] text-muted">Every change sits in a flagged block ({state.scope.flagged.join(", ") || "none"}).</p>
          )}
          <ul>
            {state.scope.changes.map((c, i) => (
              <li key={i} className="grid items-baseline gap-x-6 border-b border-line py-2 font-mono text-[13px] md:grid-cols-[1fr_auto]">
                <span className="break-all">
                  {c.file}
                  {c.lines ? `:${c.lines}` : ""} <span className="text-muted">/ {c.block}</span>
                </span>
                <Tag ok={c.inScope}>{c.inScope ? "in scope" : "outside"}</Tag>
              </li>
            ))}
          </ul>
          {state.scope.visual ? (
            <div className="mt-8" data-scope-visual>
              <p className="label mb-3">Before and after, by block</p>
              {!state.scope.visual.ok ? <p className="mb-4 text-[15px] text-muted">{state.scope.visual.error}</p> : null}
              {state.scope.visualWarnings?.length ? (
                <ul className="mb-4 border border-accent px-4 py-3 text-[15px] leading-[1.45] text-accent" data-visual-warning>
                  {state.scope.visualWarnings.map((w, i) => (
                    <li key={i}>
                      {w.block} was not flagged, but in {w.pass} {w.why}.
                    </li>
                  ))}
                </ul>
              ) : state.scope.visual.ok ? (
                <p className="mb-4 text-[15px] text-muted">No unflagged block changed by more than {(state.scope.visual.threshold * 100).toFixed(1)}% of its pixels, and none moved without cause.</p>
              ) : null}
              {state.scope.visual.passes.flatMap((p) =>
                p.blocks
                  .filter((b) => (b.changed || b.kind === "moved") && (b.before || b.after))
                  .map((b) => (
                    <figure key={`${p.id}-${b.key}`} className="mb-6 border-b border-line pb-6" data-visual-pair={b.block} data-visual-kind={b.kind === "moved" ? "moved" : "pixels"}>
                      <figcaption className="mb-2 flex items-baseline gap-4 font-mono text-[13px]">
                        <span>
                          {b.block}{" "}
                          <span className="text-muted">
                            / {p.id} / {b.kind === "moved" && b.moved ? `x ${b.moved.dx}px, y ${b.moved.dy}px, width ${b.moved.dw}px, height ${b.moved.dh}px, shown in the page with the block outlined` : `${(b.share * 100).toFixed(2)}% changed`}
                          </span>
                        </span>
                        <span className="border border-line px-2 py-0.5 text-[12px]" data-visual-label>
                          {b.kind === "moved" ? "moved" : "pixels changed"}
                        </span>
                        <Tag ok={!b.warn}>{b.flagged ? "flagged" : b.warn ? "not flagged" : "explained"}</Tag>
                      </figcaption>
                      <div className="grid grid-cols-2 gap-3">
                        {(["before", "after"] as const).map((side) => (
                          <div key={side}>
                            <p className="mb-1 font-mono text-[12px] text-muted">{side}</p>
                            {b[side] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={`/new/shot?name=${name}&set=scope&file=${b[side]}&v=${encodeURIComponent(state.scope?.job ?? "")}`} alt={`${b.block} ${side} the fix`} className="max-h-[420px] w-full border border-line object-contain object-top" />
                            ) : (
                              <p className="text-[13px] text-muted">Not on the page.</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </figure>
                  )),
              )}
            </div>
          ) : null}
          <p className="mt-4 max-w-[70ch] text-[13px] leading-[1.5] text-muted">{state.scope.limits}</p>
        </Section>
      ) : null}

      {/* ---------------------------------------------------------- history and cost */}
      <Section title="Build history" count={`Reported ${money(state.totalCost)}, estimated for cut-off runs ${money(state.totalEstimated ?? 0)}`}>
        {state.history.length === 0 ? (
          <p className="text-[15px] text-muted">No recorded runs.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] text-left font-mono text-[13px]" data-history>
              <thead className="text-muted">
                <tr>
                  {["Finished", "Kind", "State", "Model answers", "Tool results", "Seconds", "QA", "Cost reported", "Cost estimated"].map((h) => (
                    <th key={h} className="border-b border-line py-2 pr-4 font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {state.history.map((r, i) => (
                  <tr key={i}>
                    <td className="border-b border-line py-2 pr-4">{when(r.finished)}</td>
                    <td className="border-b border-line py-2 pr-4">{r.kind ?? "build"}</td>
                    <td className="border-b border-line py-2 pr-4">{r.state}</td>
                    <td className="border-b border-line py-2 pr-4" data-answers={r.answers ?? ""}>
                      {r.answers ?? "not recorded"}
                    </td>
                    <td className="border-b border-line py-2 pr-4" data-tool-results={r.toolResults ?? ""}>
                      {r.toolResults ?? Math.max(0, r.turns - 1)}
                    </td>
                    <td className="border-b border-line py-2 pr-4">{r.duration}</td>
                    <td className="border-b border-line py-2 pr-4">{r.qaPass === null ? "not run" : r.qaPass ? "pass" : "fail"}</td>
                    <td className="border-b border-line py-2 pr-4" data-cost={r.cost}>
                      {r.costReported === false ? "none" : money(r.cost ?? 0)}
                    </td>
                    <td className="border-b border-line py-2 pr-4" data-cost-estimated={r.costEstimated ?? ""}>
                      {typeof r.costEstimated === "number" ? money(r.costEstimated) : "not recorded"}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={7} className="py-2 pr-4 text-muted">
                    Total. The estimate counts only runs that were cut off and reported no cost.
                  </td>
                  <td className="py-2 pr-4" data-total-cost={state.totalCost}>
                    {money(state.totalCost)}
                  </td>
                  <td className="py-2 pr-4" data-total-estimated={state.totalEstimated ?? 0}>
                    {money(state.totalEstimated ?? 0)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* ---------------------------------------------------------- diff */}
      <Section title="Changes since the pre-build snapshot" count={state.diff.base ? state.diff.base.slice(0, 7) : ""}>
        {state.diff.error ? (
          <p className="text-[15px] text-muted">{state.diff.error}</p>
        ) : state.diff.files.length === 0 ? (
          <p className="text-[15px] text-muted">No file differs from the snapshot.</p>
        ) : (
          <ul className="font-mono text-[13px]" data-diff>
            {state.diff.files.map((f) => (
              <li key={f.file} className="grid gap-x-6 border-b border-line py-1.5 md:grid-cols-[1fr_auto]">
                <span className="break-all">{f.file}</span>
                <span>
                  <span className="text-[#7bd88f]">+{f.added}</span> <span className="text-accent">-{f.removed}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
