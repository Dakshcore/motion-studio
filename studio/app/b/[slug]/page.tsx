import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Demo } from "@/demos";
import { blocks, getBlock } from "@/registry";

export function generateStaticParams() {
  return blocks.map((b) => ({ slug: b.slug }));
}

export async function generateMetadata({ params }: PageProps<"/b/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: getBlock(slug)?.name ?? "Block" };
}

export default async function BlockPage({ params }: PageProps<"/b/[slug]">) {
  const { slug } = await params;
  const block = getBlock(slug);
  if (!block) notFound();

  const i = blocks.indexOf(block);
  const next = blocks[(i + 1) % blocks.length];

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 flex h-[var(--bar)] items-center justify-between border-b border-line bg-ground/90 px-5 font-mono text-[12px] backdrop-blur md:px-10">
        <div className="flex items-center gap-5">
          <Link href="/" className="text-muted hover:text-ink">
            Studio
          </Link>
          <span className="text-ink">{block.name}</span>
          <span className="hidden text-muted sm:inline">{block.group}</span>
        </div>
        <div className="flex items-center gap-5">
          <a href="#use" className="text-muted hover:text-ink">
            Use it
          </a>
          <Link href={`/b/${next.slug}`} className="text-muted hover:text-ink">
            Next: {next.name}
          </Link>
        </div>
      </header>

      <main className="pt-[var(--bar)]">
        <Demo slug={block.slug} />

        <section id="use" className="grid gap-x-10 gap-y-12 border-t border-line px-5 py-20 md:grid-cols-12 md:px-10">
          <div className="md:col-span-4">
            <p className="label">Use it</p>
            <h2 className="wide mt-4 text-[clamp(2rem,4vw,3.5rem)] leading-none">{block.name}</h2>
            <p className="mt-6 max-w-[36ch] text-[18px] leading-[1.45]">{block.summary}</p>
            <p className="mt-4 max-w-[36ch] leading-[1.5] text-muted">{block.useFor}</p>
          </div>
          <div className="min-w-0 md:col-span-8">
            <pre className="overflow-x-auto border border-line p-5 font-mono text-[13px] leading-[1.6]" data-lenis-prevent>
              <code>{block.usage}</code>
            </pre>
            <table className="mt-10 w-full border-t border-line text-left font-mono text-[13px]">
              <thead>
                <tr className="text-muted">
                  <th className="border-b border-line py-3 pr-6 font-normal">prop</th>
                  <th className="border-b border-line py-3 pr-6 font-normal">default</th>
                  <th className="border-b border-line py-3 font-normal">what it does</th>
                </tr>
              </thead>
              <tbody>
                {block.props.map(([name, def, note]) => (
                  <tr key={name}>
                    <td className="border-b border-line py-3 pr-6 align-top">{name}</td>
                    <td className="border-b border-line py-3 pr-6 align-top text-muted">{def}</td>
                    <td className="border-b border-line py-3 align-top font-sans text-[15px]">{note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}
