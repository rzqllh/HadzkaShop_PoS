import { getNeonAuth } from "@/lib/neon-auth";
import { allowsAuthRoute } from "@/lib/auth-route-policy";

type Context = { params: Promise<{ path: string[] }> };

async function handle(request: Request, context: Context) {
  const { path } = await context.params;
  if (!allowsAuthRoute(request.method, path)) return Response.json({ error: "Not found" }, { status: 404 });
  const handlers = getNeonAuth().handler();
  return request.method === "GET" ? handlers.GET(request, context) : handlers.POST(request, context);
}
export const GET = handle;
export const POST = handle;
