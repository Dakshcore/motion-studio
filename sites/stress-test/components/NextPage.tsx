import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Magnetic, Sound } from "@/motion";
import { PAGES } from "@/components/SiteNav";

/* The closing strip of a lab page: a link to the next page in the list. */
export function NextPage({ after }: { after: string }) {
  const i = PAGES.findIndex((p) => p.href === after);
  const next = PAGES[(i + 1) % PAGES.length];
  return (
    <section className="flex min-h-[60svh] flex-col items-center justify-center gap-5 border-t border-line px-5 text-center">
      <p className="label">Next page</p>
      <Magnetic className="inline-block p-6">
        <Sound click="/sounds/ui/click1.ogg" hover="/sounds/ui/rollover2.ogg">
          <Link
            href={next.href}
            data-cursor="Next"
            className="inline-flex min-h-11 items-center gap-3 bg-accent px-8 py-5 font-mono text-[14px] text-ground"
          >
            {next.name}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </Sound>
      </Magnetic>
      <p className="max-w-[40ch] text-[15px] text-muted">{next.blocks}</p>
    </section>
  );
}
