import Link from "next/link";

const links = [
  { href: "/blog", text: "Journal" },
  { href: "/menu", text: "Menu" },
  { href: "/visit", text: "Visit" },
];

/* The same links on every page. Not fixed: it scrolls away with the page. */
export function SiteNav() {
  return (
    <header className="border-b border-line px-5 md:px-10">
      <nav aria-label="Main" className="flex flex-wrap items-center justify-between gap-x-8">
        <Link href="/" className="display py-4 text-[20px]">
          [CLIENT: cafe name]
        </Link>
        <ul className="flex gap-x-6 md:gap-x-10">
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="inline-block py-4 font-mono text-[14px] uppercase tracking-[0.06em] underline-offset-4 hover:underline">
                {link.text}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
