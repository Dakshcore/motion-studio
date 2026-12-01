export type ContactField = "name" | "email" | "message";

export type ContactState = {
  status: "idle" | "sent" | "error";
  /** A line for the visitor. Never holds technical detail. */
  message?: string;
  /** One message per field that failed. */
  errors?: Partial<Record<ContactField, string>>;
  /** What the visitor typed, handed back so a failed send does not empty the form. */
  values?: Partial<Record<ContactField, string>>;
};

export const LIMITS = { name: 100, email: 254, message: 4000 } as const;
