import type { Metadata } from "next";
import { LineReveal } from "@/motion";

export const metadata: Metadata = { title: "Visit" };

/* Where the door is and when it is open. No form: the brief does not ask for one. */
export default function Visit() {
  return (
    <main id="content" className="px-5 pt-16 pb-24 md:px-10 md:pt-24 md:pb-40">
      <LineReveal as="h1" trigger="load" className="display text-[clamp(3rem,11vw,10rem)] leading-[0.9]">
        Visit
      </LineReveal>

      <div className="mt-16 grid gap-16 md:mt-24 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section>
          <h2 className="label">Address</h2>
          <p className="display mt-4 max-w-[18ch] text-[clamp(1.8rem,4.4vw,4rem)] leading-[1.02]">[CLIENT: street address]</p>
          <p className="mt-6">[CLIENT: map link]</p>
        </section>

        <section>
          <h2 className="label">Open</h2>
          <p className="mt-4 border-t border-ink pt-4 font-mono text-[15px] leading-[1.9]">[CLIENT: opening hours for each day]</p>
        </section>
      </div>

      <div className="mt-20 grid gap-12 border-t border-line pt-12 md:grid-cols-3">
        <section>
          <h2 className="label">Getting here</h2>
          <p className="mt-4 max-w-[40ch]">[CLIENT: nearest stop, parking and step-free access]</p>
        </section>
        <section>
          <h2 className="label">Contact</h2>
          <p className="mt-4 max-w-[40ch]">[CLIENT: phone number and email address]</p>
        </section>
        <section>
          <h2 className="label">Good to know</h2>
          <p className="mt-4 max-w-[40ch]">[CLIENT: seating, laptops, dogs, bookings]</p>
        </section>
      </div>
    </main>
  );
}
