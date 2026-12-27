import { convertToModelMessages } from 'ai';
import { parseCopilotMessages, readCopilotBody } from '@/server/modules/copilot/copilot.schema';
import { prisma } from '@/server/db';
import { streamCopilot } from '@/server/modules/copilot/copilot.service';
import { auth } from '@/auth';

export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await auth();
  
  if (!session || !session.user) {
    return new Response('Unauthorized', { status: 401 });
  }

  if (session.user.role === "DEVELOPER") return new Response("Forbidden", { status: 403 });

  const shopId = session.user.shopId;
  const userId = session.user.id;

  const body = await readCopilotBody(req);
  if (!body.ok) return new Response(body.status === 413 ? "Percakapan terlalu panjang. Mulai percakapan baru." : "Pesan tidak valid.", { status: body.status });
  const messages = await parseCopilotMessages(body.body);
  if (!messages) return new Response('Invalid messages', { status: 400 });
  const coreMessages = await convertToModelMessages(messages);

  const result = streamCopilot(prisma, { shopId, userId, role: session.user.role }, coreMessages);

  return result.toUIMessageStreamResponse();
}
