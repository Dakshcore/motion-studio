import Link from "next/link";

/* The foot of every page: the name, the door and the three pages. */
export function SiteFooter() {
  return (
    <footer className="border-t border-line px-5 pt-10 pb-16 md:px-10">
      <div className="grid gap-10 md:grid-cols-[2fr_1fr_1fr]">
        <p className="display text-[clamp(1.8rem,4vw,3rem)] leading-none">[CLIENT: cafe name]</p>
        <div>
          <p className="label">Door</p>
          <p className="mt-2">[CLIENT: street address]</p>
        </div>
        <ul>
          <li>
            <Link href="/blog" className="inline-block py-2 underline-offset-4 hover:underline">
              Journal
            </Link>
          </li>
          <li>
            <Link href="/menu" className="inline-block py-2 underline-offset-4 hover:underline">
              Menu
            </Link>
          </li>
          <li>
            <Link href="/visit" className="inline-block py-2 underline-offset-4 hover:underline">
              Visit
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
