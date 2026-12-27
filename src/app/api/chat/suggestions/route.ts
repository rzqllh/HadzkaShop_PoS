import { getCopilotSuggestions } from '@/server/modules/copilot/suggestions.service';
import { prisma } from '@/server/db';
import { auth } from '@/auth';

export const maxDuration = 60;

export async function GET() {
  const session = await auth();
  
  if (!session || !session.user) {
    return new Response('Unauthorized', { status: 401 });
  }

  if (session.user.role === "DEVELOPER") return new Response("Forbidden", { status: 403 });

  const shopId = session.user.shopId;

  const object = await getCopilotSuggestions(prisma, shopId, session.user.role);

  return Response.json(object);
}
