import { convertToModelMessages } from 'ai';
import { parseCopilotMessages } from '@/server/modules/copilot/copilot.schema';
import { prisma } from '@/server/db';
import { streamCopilot } from '@/server/modules/copilot/copilot.service';
import { auth } from '@/auth';

export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await auth();
  
  if (!session || !session.user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const shopId = session.user.shopId;
  const userId = session.user.id;

  const body = await req.json().catch(() => null);
  const messages = await parseCopilotMessages(body);
  if (!messages) return new Response('Invalid messages', { status: 400 });
  const coreMessages = await convertToModelMessages(messages);

  const result = streamCopilot(prisma, { shopId, userId, role: session.user.role }, coreMessages);

  return result.toUIMessageStreamResponse();
}
