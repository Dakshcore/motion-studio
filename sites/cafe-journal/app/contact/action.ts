"use server";

import { headers } from "next/headers";
import { limited, visitorKey } from "./limit";
import { LIMITS, type ContactState } from "./state";

/* The contact form's server side. It runs only on the server and only when a page renders
   <ContactForm />. Nothing here reaches the browser: the key is read from the environment.

   Set these three in the host's environment settings (Vercel: Project, Settings, Environment
   Variables). Never write them into a file that is committed, and never prefix them NEXT_PUBLIC_.
     RESEND_API_KEY   the key from resend.com
     CONTACT_TO       the address that receives the enquiries
     CONTACT_FROM     a sender on a domain verified in Resend, for example "Site <hello@example.com>"
*/

/** Text only: drops control characters, trims, and cuts to a fixed length. */
const clean = (value: FormDataEntryValue | null, max: number) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, max)
    : "";

/** For anything that lands in a mail header: no line breaks. */
const oneLine = (text: string) => text.replace(/[\r\n]+/g, " ");

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

export async function sendContact(_previous: ContactState, form: FormData): Promise<ContactState> {
  // A field people cannot see. Only a script fills it in. Answer as if it worked.
  if (clean(form.get("topic_ref"), 200)) return { status: "sent" };

  const values = {
    name: oneLine(clean(form.get("name"), LIMITS.name)),
    email: oneLine(clean(form.get("email"), LIMITS.email)),
    message: clean(form.get("message"), LIMITS.message),
  };

  const errors: ContactState["errors"] = {};
  if (!values.name) errors.name = "Please give your name.";
  if (!EMAIL.test(values.email)) errors.email = "Please give a working email address.";
  if (values.message.length < 10) errors.message = "Please write a few words about what you need.";
  if (Object.keys(errors).length) return { status: "error", message: "Please check the marked fields.", errors, values };

  const key = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO;
  const from = process.env.CONTACT_FROM;
  if (!key || !to || !from) {
    console.error("Contact form: RESEND_API_KEY, CONTACT_TO or CONTACT_FROM is not set.");
    return { status: "error", message: "This form is not connected yet. Please get in touch another way.", values };
  }

  // Counted only once a send is really about to happen. See limit.ts for the two limits.
  const incoming = await headers();
  if (limited(visitorKey((name) => incoming.get(name)))) {
    return { status: "error", message: "Too many messages in a short time. Please try again in ten minutes.", values };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      // Plain text only, so nothing the visitor typed is ever read as HTML.
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: values.email,
        subject: `Website enquiry from ${values.name}`,
        text: `Name: ${values.name}\nEmail: ${values.email}\n\n${values.message}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(`Contact form: the mail service answered ${res.status}.`);
      return { status: "error", message: "The message could not be sent. Please try again later.", values };
    }
  } catch {
    console.error("Contact form: the mail service could not be reached.");
    return { status: "error", message: "The message could not be sent. Please try again later.", values };
  }

  return { status: "sent" };
}
