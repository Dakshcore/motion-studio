import { readShot } from "../build";

// One QA screenshot of a site, for the New client page. Local studio only.
export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return new Response("Not found", { status: 404 });
  const params = new URL(request.url).searchParams;
  const shot = readShot(params.get("name") ?? "", params.get("file") ?? "", params.get("set") ?? "qa", params.get("page") ?? "");
  if (!shot) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(shot), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
}
