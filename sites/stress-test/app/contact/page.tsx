import type { Metadata } from "next";
import { LineReveal } from "@/motion";
import { ContactForm } from "./ContactForm";
import { NextPage } from "@/components/NextPage";

export const metadata: Metadata = { title: "Contact" };

/* The template's contact form. No mail key is set on this test site. */

export default function Contact() {
  return (
    <main>
      <section className="grid gap-12 px-5 pt-[calc(var(--nav)+6rem)] pb-28 md:grid-cols-2 md:px-10">
        <div>
          <p className="label">The contact form</p>
          <LineReveal
            as="h1"
            trigger="load"
            className="display mt-4 max-w-[10ch] text-[clamp(2.3rem,6.5vw,6rem)] leading-[0.95] uppercase"
          >
            Checked, then refused.
          </LineReveal>
          <p className="mt-8 max-w-[44ch] text-[17px] leading-[1.55] text-muted">
            This form posts to the site&apos;s own server code. No mail key is set on this test site, so a correct
            message is checked and then refused with a plain notice. Try an empty name or a broken address to see the
            errors.
          </p>
        </div>
        <ContactForm />
      </section>

      <NextPage after="/contact" />
    </main>
  );
}
