import { readBuild } from "../build";

// Progress of a site's unattended build, polled by the New client page.
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name") ?? "";
  return Response.json(readBuild(name), { headers: { "Cache-Control": "no-store" } });
}
