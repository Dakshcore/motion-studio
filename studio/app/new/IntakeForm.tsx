"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { createSite, retryBuild, type IntakeState } from "./actions";

const initial: IntakeState = { ok: false, message: "" };

const signatures = [
  "A 3D object that breaks apart or builds as you scroll (ShardScene)",
  "A generated film that the scroll plays (VideoScrub)",
  "A live colour background that reacts to the pointer (ShaderHero)",
  "A story told in a held section, one beat per scroll (PinScrub)",
  "A sideways gallery of the work (HorizontalTrack)",
];

const input =
  "w-full border border-line bg-transparent px-3 py-2.5 text-[16px] text-ink placeholder:text-muted/60 focus-visible:outline-2";

function Field({
  label,
  name,
  hint,
  values,
  required,
  long,
  placeholder,
}: {
  label: string;
  name: string;
  hint?: string;
  values?: Record<string, string>;
  required?: boolean;
  long?: boolean;
  placeholder?: string;
}) {
  const shared = { id: name, name, required, placeholder, defaultValue: values?.[name] ?? "", className: input };
  return (
    <div>
      <label htmlFor={name} className="label mb-2 block">
        {label}
        {required ? <span className="text-accent"> *</span> : null}
      </label>
      {long ? <textarea rows={3} {...shared} /> : <input type="text" {...shared} />}
      {hint ? <p className="mt-1.5 text-[14px] leading-[1.4] text-muted">{hint}</p> : null}
    </div>
  );
}

const sectionOptions = [
  ["work", "Work"],
  ["process", "Process"],
  ["pricing", "Pricing"],
  ["faq", "FAQ"],
  ["testimonial", "Testimonial"],
] as const;

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-x-10 border-t border-line py-12 md:grid-cols-12">
      <legend className="sr-only">{title}</legend>
      <p className="label md:col-span-3" aria-hidden="true">
        {title}
      </p>
      <div className="mt-6 grid gap-6 md:col-span-9 md:mt-0 md:max-w-[46rem]">{children}</div>
    </fieldset>
  );
}

function ColorField({ label, name, fallback, values }: { label: string; name: string; fallback: string; values?: Record<string, string> }) {
  const [value, setValue] = useState(values?.[name] || fallback);
  return (
    <label className="flex items-center gap-3 font-mono text-[13px] text-muted">
      <input type="color" name={name} value={value} onChange={(e) => setValue(e.target.value)} className="h-10 w-14 bg-transparent" />
      <span>
        {label}
        <br />
        <span className="text-ink">{value}</span>
      </span>
    </label>
  );
}

type QaPass = { id: string; pass: boolean; failures: string[]; screenshot: string; consoleErrors: number; failedRequests: number };
type Build = {
  state: "none" | "running" | "done" | "failed" | "failed-budget" | "stopped";
  phase: string;
  steps: number;
  turns: number;
  answers: number;
  toolResults: number;
  cost: number;
  costEstimated: number;
  last: string;
  summary: string;
  reason: string;
  started: string | null;
  limits: { maxTurns: number; maxCostUsd: number; maxMinutes: number } | null;
  qa: { pass: boolean; error: string; passes: QaPass[] } | null;
  placeholders: { open: number; total: number };
};

/* The QA gate's verdict and its four screenshots. */
function QaReport({ name, qa }: { name: string; qa: NonNullable<Build["qa"]> }) {
  const shot = (file: string) => `/new/shot?name=${encodeURIComponent(name)}&file=${encodeURIComponent(file)}`;
  return (
    <div className="mt-10">
      <p className={qa.pass ? "label" : "label !text-accent"}>QA gate: {qa.pass ? "pass" : "fail"}</p>
      {qa.error ? <p className="mt-3 text-ink">{qa.error}</p> : null}
      <ul className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {qa.passes.map((p) => (
          <li key={p.id}>
            <p className="font-mono text-[13px] text-ink">
              {p.pass ? "pass" : "FAIL"} / {p.id}
            </p>
            <p className="font-mono text-[12px] text-muted">
              {p.consoleErrors} console errors, {p.failedRequests} failed requests
            </p>
            {p.failures.map((failure) => (
              <p key={failure} className="mt-1 text-[14px] leading-[1.4] text-accent">
                {failure}
              </p>
            ))}
            <a href={shot(p.screenshot)} target="_blank" rel="noreferrer">
              {/* A local file served by the studio, new on every build: next/image has nothing to add. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={shot(p.screenshot)}
                alt={`Full-page screenshot, ${p.id}`}
                loading="lazy"
                className="mt-3 max-h-[26rem] w-full border border-line object-cover object-top"
              />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* Polls the build's status every three seconds until it ends. */
function BuildProgress({ name, port }: { name: string; port?: string }) {
  const [build, setBuild] = useState<Build | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [run, setRun] = useState(0);
  const [retryError, setRetryError] = useState("");

  const retry = async () => {
    const error = await retryBuild(name);
    setRetryError(error);
    if (!error) {
      setBuild(null);
      setRun((n) => n + 1);
    }
  };

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch(`/new/status?name=${encodeURIComponent(name)}`, { cache: "no-store" });
        const next: Build = await res.json();
        if (stop) return;
        setBuild(next);
        setNow(Date.now());
        if (next.state !== "running" && next.state !== "none") return;
      } catch {}
      if (!stop) timer = setTimeout(tick, 3000);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [name, run]);

  const state = build?.state ?? "running";
  const minutes = build?.started ? Math.max(0, Math.floor((now - Date.parse(build.started)) / 60000)) : 0;
  const stopped = state === "failed" || state === "failed-budget" || state === "stopped";
  const heading = state === "done" ? `${name} is built.` : stopped ? `The build of ${name} stopped.` : `Building ${name}.`;
  const tag = state === "done" ? "Built" : state === "failed-budget" ? "Over its limit" : stopped ? "Stopped" : "Building";

  return (
    <section className="border-t border-line py-12">
      <p className="label !text-accent">{tag}</p>
      <h2 className="wide mt-3 text-[clamp(2rem,6vw,5rem)] leading-[0.95] uppercase">{heading}</h2>

      <div aria-live="polite" className="mt-10 max-w-[60rem] text-[17px] leading-[1.5] text-muted">
        {state === "running" ? (
          <>
            <p>
              Claude Code is building the site from the brief on this computer. It takes several minutes. You can leave this
              page or close the studio: the build carries on. To stop it, run{" "}
              <code className="font-mono text-[14px] text-ink">npm run build:stop</code> in motion-studio.
            </p>
            <p className="mt-4 font-mono text-[14px] text-ink">
              {build?.answers ?? 0} model answers / {build?.toolResults ?? 0} tool results / about {(build?.costEstimated ?? 0).toFixed(2)} US dollars / {minutes} min / {build?.last || "Starting Claude Code"}
            </p>
            {build?.limits ? (
              <p className="mt-2 font-mono text-[13px]">
                Limits: {build.limits.maxTurns} tool results, {build.limits.maxCostUsd} US dollars, {build.limits.maxMinutes} minutes.
              </p>
            ) : null}
          </>
        ) : null}
        {state === "done" ? (
          <>
            <p>
              <span className="text-ink">Only the automatic check has looked at this site.</span> Read it and check the motion
              before a client sees it. Nothing is public until you publish it, and it is hidden from search engines until then.
            </p>
            <p className="mt-4 font-mono text-[14px] text-ink">
              {build?.answers ?? 0} model answers / {build?.toolResults ?? 0} tool results / {(build?.cost ?? 0).toFixed(2)} US dollars reported,{" "}
              {(build?.costEstimated ?? 0).toFixed(2)} estimated / {build?.placeholders.open ?? 0} of{" "}
              {build?.placeholders.total ?? 0} client answers still open
            </p>
            <p className="mt-4">
              <a href={`/review/${name}`} className="text-ink underline hover:text-accent" data-review-link>
                Open the review page for {name}
              </a>{" "}
              to pin notes on the screenshots below, ask for fixes and approve.
            </p>
            <p className="mt-4">
              Preview: run <code className="font-mono text-[14px] text-ink">npm run dev -w sites/{name}</code> in motion-studio
              {port ? (
                <>
                  , then open{" "}
                  <a href={`http://localhost:${port}`} className="text-ink underline hover:text-accent">
                    localhost:{port}
                  </a>
                </>
              ) : null}
              .
            </p>
          </>
        ) : null}
        {stopped ? (
          <p>
            {build?.reason ? <span className="text-ink">{build.reason} </span> : null}
            The folder and brief are still there at <code className="font-mono text-[14px] text-ink">sites/{name}</code>. You can
            ask Claude Code to build it by hand. The log is in <code className="font-mono text-[14px] text-ink">sites/{name}/.studio-build</code>.
          </p>
        ) : null}
        {build?.qa && state !== "running" ? <QaReport name={name} qa={build.qa} /> : null}
        {build?.summary && state !== "running" ? (
          <pre className="mt-6 border border-line p-4 font-mono text-[13px] leading-[1.5] whitespace-pre-wrap text-ink">{build.summary}</pre>
        ) : null}
        {stopped ? (
          <p className="mt-6 flex flex-wrap items-center gap-4">
            <button type="button" onClick={retry} className="border border-line px-4 py-2.5 font-mono text-[13px] text-ink uppercase hover:border-ink">
              Start the build again
            </button>
            {retryError ? <span className="text-[15px] text-accent">{retryError}</span> : null}
          </p>
        ) : null}
      </div>

      <p className="mt-10 flex gap-6 font-mono text-[13px] uppercase">
        <Link href="/" className="underline hover:text-accent">
          Back to studio
        </Link>
        <a href="/new" className="underline hover:text-accent">
          Add another client
        </a>
      </p>
    </section>
  );
}

export function IntakeForm() {
  const [state, action, pending] = useActionState(createSite, initial);
  const [copied, setCopied] = useState(false);

  if (state.ok && state.name && state.building) return <BuildProgress name={state.name} port={state.port} />;

  if (state.ok && state.name) {
    const prompt = `Build the site in motion-studio/sites/${state.name} from its brief.md. Follow motion-studio/AGENTS.md.`;
    return (
      <section className="border-t border-line py-12" aria-live="polite">
        <p className="label !text-accent">Saved</p>
        {state.buildError ? <p className="mt-3 text-[16px] text-accent">The build could not start: {state.buildError}</p> : null}
        <h2 className="wide mt-3 text-[clamp(2rem,6vw,5rem)] leading-[0.95] uppercase">{state.name} is ready to build.</h2>
        <ol className="mt-10 grid max-w-[60rem] gap-6 text-[17px] leading-[1.5] text-muted">
          <li>
            <span className="text-ink">1. The folder and brief exist.</span> Find them at{" "}
            <code className="font-mono text-[14px] text-ink">motion-studio/sites/{state.name}/brief.md</code>.
          </li>
          <li>
            <span className="text-ink">2. Give Claude Code this line</span> to start the build:
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <code className="border border-line px-3 py-2.5 font-mono text-[14px] text-ink">{prompt}</code>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(prompt).then(() => setCopied(true))}
                className="border border-line px-3 py-2.5 font-mono text-[13px] text-ink uppercase hover:border-ink"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </li>
          <li>
            <span className="text-ink">3. Preview it</span>
            {state.port ? ` on localhost:${state.port} once the build starts.` : " once the build starts."} Nothing goes public
            until you ask for a deploy.
          </li>
        </ol>
        <p className="mt-10 flex gap-6 font-mono text-[13px] uppercase">
          <Link href="/" className="underline hover:text-accent">
            Back to studio
          </Link>
          <a href="/new" className="underline hover:text-accent">
            Add another client
          </a>
        </p>
      </section>
    );
  }

  const v = state.values;
  return (
    <form action={action}>
      <Group title="Client">
        <Field label="Folder name" name="name" required values={v} placeholder="acme-coffee" hint="Lowercase letters and numbers, single hyphens between words, 40 at most. This becomes sites/<name>." />
        <Field label="Client name" name="client" values={v} placeholder="Acme Coffee Roasters" />
        <Field label="The site in one sentence" name="sentence" required long values={v} placeholder="A roastery site that makes you smell the coffee before you buy it." />
        <Field label="Who they are" name="who" long values={v} />
        <Field label="What they sell or do" name="sells" long values={v} />
        <Field label="Who visits, and what should they do next" name="visitor" long values={v} placeholder="Home brewers. They should order a first bag." />
        <Field label="Contact address for the site" name="contact" values={v} placeholder="hello@client.com" hint="Leave empty to use a placeholder until the client confirms one." />
      </Group>

      <Group title="Look">
        <Field label="Three words for the feeling" name="feeling" values={v} placeholder="warm, slow, crafted" />
        <div>
          <p className="label mb-3">Colours</p>
          <div className="flex flex-wrap gap-8">
            <ColorField label="ground" name="ground" fallback="#0f0f0d" values={v} />
            <ColorField label="ink" name="ink" fallback="#eceae2" values={v} />
            <ColorField label="accent" name="accent" fallback="#ff5b24" values={v} />
          </div>
        </div>
        <Field label="Typefaces (display, body)" name="type" values={v} hint="Leave empty and one will be picked to fit the feeling." />
        <Field label="Sites they like, and what they like about each" name="likes" long values={v} />
        <Field label="What they do not want" name="avoid" long values={v} />
      </Group>

      <Group title="Motion">
        <div>
          <label htmlFor="signature" className="label mb-2 block">
            The one signature moment<span className="text-accent"> *</span>
          </label>
          <input id="signature" name="signature" required list="signature-ideas" defaultValue={v?.signature ?? ""} className={input} placeholder="Pick a starting point or describe your own" />
          <datalist id="signature-ideas">
            {signatures.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <p className="mt-1.5 text-[14px] leading-[1.4] text-muted">The thing a visitor will remember. One per site.</p>
        </div>
        <Field label="Supporting motion" name="supporting" long values={v} hint="Leave empty and it will be picked to fit." />
      </Group>

      <Group title="Content">
        <div>
          <label htmlFor="platform" className="label mb-2 block">
            Where the client edits content
          </label>
          <select id="platform" name="platform" defaultValue={v?.platform ?? ""} className={`${input} [&>option]:text-black`}>
            <option value="">In the site itself (no admin)</option>
            <option value="wordpress">WordPress (headless): posts and pages</option>
            <option value="shopify">Shopify (headless): products, checkout on Shopify</option>
          </select>
          <p className="mt-1.5 text-[14px] leading-[1.4] text-muted">
            With WordPress or Shopify the site is still built here with the same blocks. WordPress adds a blog that reads
            the client&apos;s posts. Shopify adds a shop that reads the client&apos;s products, with buy links to
            Shopify&apos;s checkout. Either shows sample content until you connect it with npm run platform.
          </p>
        </div>
        <Field label="Pages" name="pages" values={v} placeholder="One page" />
        <div>
          <p className="label mb-3">Sections</p>
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            {sectionOptions.map(([value, text]) => (
              <label key={value} className="flex items-center gap-3 text-[16px] text-ink">
                <input
                  type="checkbox"
                  name="sections"
                  value={value}
                  defaultChecked={(v?.sections ?? "").split(", ").includes(value)}
                  className="h-5 w-5 accent-[var(--color-accent)]"
                />
                {text}
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-[14px] leading-[1.4] text-muted">Leave all empty and they will be picked to fit.</p>
        </div>
        <Field label="Notes for these sections (what exists already)" name="sectionNotes" long values={v} placeholder="Six past projects with photos. No prices yet." />
        <Field label="Copy: who writes it, when it arrives" name="copy" values={v} />
        <Field label="Photos and video: who supplies them, when" name="media" values={v} hint="Clips from the video generator go here too." />
      </Group>

      <Group title="Handoff">
        <Field label="Domain" name="domain" values={v} />
        <Field label="Who owns the Vercel project after launch" name="owner" values={v} />
        <Field label="Launch date" name="launch" values={v} />
      </Group>

      <div className="border-t border-line pt-10">
        <label className="flex max-w-[46rem] items-start gap-3 text-[16px] leading-[1.45] text-muted">
          <input type="checkbox" name="autobuild" defaultChecked={v ? v.autobuild === "on" : true} className="mt-1 h-5 w-5 accent-[var(--color-accent)]" />
          <span>
            <span className="text-ink">Build the site straight away.</span> Claude Code runs on this computer with nobody
            watching and uses your Claude usage. It can only edit this site&apos;s folder and run its build and lint. It cannot
            deploy or commit. It is stopped if it goes over its limits (studio/build-config.json), and the built site is
            checked in a browser afterwards. Untick to only make the folder and brief.
          </span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-6 py-10">
        <button type="submit" disabled={pending} className="bg-accent px-8 py-4 font-mono text-[14px] tracking-[0.06em] text-ground uppercase disabled:opacity-50">
          {pending ? "Making the site" : "Make the site"}
        </button>
        <p aria-live="polite" className="text-[16px] text-accent">
          {state.message}
        </p>
      </div>
    </form>
  );
}
