import { safeValidateUIMessages, type UIMessage } from "ai";
import { z } from "zod";
const chatSchema = z.object({ messages: z.array(z.unknown()).min(1).max(100) });
export async function parseCopilotMessages(body: unknown) {
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) return null;
  const validated = await safeValidateUIMessages<UIMessage>({ messages: parsed.data.messages });
  return validated.success && validated.data.every(message => message.role === "user" || message.role === "assistant") ? validated.data : null;
}

export async function readCopilotBody(request: Request, maxBytes = 256 * 1024): Promise<{ ok: true; body: unknown } | { ok: false; status: 400 | 413 }> {
  const claimed = Number(request.headers.get("content-length"));
  if (Number.isFinite(claimed) && claimed > maxBytes) return { ok: false, status: 413 };
  if (!request.body) return { ok: false, status: 400 };
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413 };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { ok: true, body: JSON.parse(text) };
  } catch { return { ok: false, status: 400 }; }
  finally { reader.releaseLock(); }
}
