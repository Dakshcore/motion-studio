import { readBuild } from "../build";

// Progress of a site's unattended build, polled by the New client page. Local studio only.
export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return new Response("Not found", { status: 404 });
  const name = new URL(request.url).searchParams.get("name") ?? "";
  return Response.json(readBuild(name), { headers: { "Cache-Control": "no-store" } });
}
