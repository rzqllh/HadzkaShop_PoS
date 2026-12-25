import { safeValidateUIMessages, type UIMessage } from "ai";
import { z } from "zod";
const chatSchema = z.object({ messages: z.array(z.unknown()).min(1) });
export async function parseCopilotMessages(body: unknown) {
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) return null;
  const validated = await safeValidateUIMessages<UIMessage>({ messages: parsed.data.messages });
  return validated.success ? validated.data : null;
}
