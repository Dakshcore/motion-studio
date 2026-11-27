"use client";

import { useActionState, useEffect, useRef } from "react";
import { sendContact } from "./action";
import { LIMITS, type ContactField, type ContactState } from "./state";

/* The contact form. Off by default: a site has no form and no server code for one until a page
   renders this. It works without JavaScript. See action.ts for the three settings it needs.

   import { ContactForm } from "./contact/ContactForm";
   <ContactForm />
*/

const START: ContactState = { status: "idle" };

const FIELDS: Array<{ name: ContactField; label: string; type?: string; autoComplete?: string }> = [
  { name: "name", label: "Name", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
];

const INPUT =
  "w-full border border-line bg-transparent px-4 py-3 text-[16px] outline-none focus-visible:border-accent aria-[invalid=true]:border-accent";

export function ContactForm({ className = "", sentText = "Thank you. Your message has been sent." }: { className?: string; sentText?: string }) {
  const [state, action, pending] = useActionState(sendContact, START);
  const formRef = useRef<HTMLFormElement>(null);
  const sentRef = useRef<HTMLParagraphElement>(null);

  // After an answer, move focus to where the news is: the first field that needs fixing, or
  // the thank-you line. A screen reader then reads the field with its error, or the thanks.
  useEffect(() => {
    if (state.status === "sent") sentRef.current?.focus();
    else if (state.errors) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  if (state.status === "sent") {
    return (
      <p ref={sentRef} tabIndex={-1} role="status" className={`border border-line p-6 text-[17px] outline-none ${className}`}>
        {sentText}
      </p>
    );
  }

  const error = (field: ContactField) =>
    state.errors?.[field] ? (
      <p id={`contact-${field}-error`} className="mt-2 text-[14px] text-accent">
        {state.errors[field]}
      </p>
    ) : null;

  return (
    <form ref={formRef} action={action} noValidate className={`grid gap-6 ${className}`}>
      {FIELDS.map(({ name, label, type = "text", autoComplete }) => (
        <div key={name}>
          <label htmlFor={`contact-${name}`} className="label mb-2 block">
            {label}
          </label>
          <input
            id={`contact-${name}`}
            name={name}
            type={type}
            required
            maxLength={LIMITS[name]}
            autoComplete={autoComplete}
            defaultValue={state.values?.[name] ?? ""}
            aria-invalid={state.errors?.[name] ? true : undefined}
            aria-describedby={state.errors?.[name] ? `contact-${name}-error` : undefined}
            className={INPUT}
          />
          {error(name)}
        </div>
      ))}

      <div>
        <label htmlFor="contact-message" className="label mb-2 block">
          Message
        </label>
        <textarea
          id="contact-message"
          name="message"
          required
          rows={6}
          maxLength={LIMITS.message}
          defaultValue={state.values?.message ?? ""}
          aria-invalid={state.errors?.message ? true : undefined}
          aria-describedby={state.errors?.message ? "contact-message-error" : undefined}
          className={`${INPUT} resize-y`}
        />
        {error("message")}
      </div>

      {/* Hidden from people and from screen readers. A script that fills every field gives itself
          away. The name is one no browser autofill knows, so a real visitor's browser leaves it empty. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="contact-topic-ref">Leave this empty</label>
        <input id="contact-topic-ref" name="topic_ref" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="flex flex-wrap items-center gap-5">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 bg-accent px-8 py-4 font-mono text-[14px] text-ground disabled:opacity-60"
        >
          {pending ? "Sending" : "Send message"}
        </button>
        <p role="status" aria-live="polite" className="text-[15px]">
          {state.status === "error" ? state.message : ""}
        </p>
      </div>
    </form>
  );
}
