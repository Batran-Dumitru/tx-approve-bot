// The Telegram side. The bot token is read from 1Claw just in time and kept in a closure, never logged.
//   npm run bot   -> long-polls Telegram for button taps and hands each one to handleTap
import { client, env, main, must, uuid } from "./lib.ts";
import { handleTap, type Tap } from "./tap.ts";

export async function telegram() {
  const vault = uuid(env("ONECLAW_VAULT_ID"), "ONECLAW_VAULT_ID");
  const path = process.env.BOT_TOKEN_PATH ?? "telegram/bot-token";
  const { value: token } = must(await client("ONECLAW_AGENT_API_KEY").secrets.get(vault, path), `read ${path}`);
  return async (method: string, body: object) => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    const json = (await res.json()) as { ok: boolean; result: any; description?: string };
    if (!json.ok) throw new Error(`Telegram ${method} failed: ${json.description}`);
    return json.result;
  };
}

/** Post the held payment to the approver's chat with Approve / Reject buttons. */
export async function notifyApprover(id: string, tx: { to: string; value: string; chain: string }, tg = telegram): Promise<string> {
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!chatId) return `No TELEGRAM_CHAT_ID set, so no message was sent. Tap locally: npm run simulate-tap -- ${id} approve`;
  await (await tg())("sendMessage", {
    chat_id: chatId,
    text: `Agent wants to send ${tx.value} ETH to ${tx.to} on ${tx.chain}.\n1Claw is holding it until you decide.`,
    reply_markup: { inline_keyboard: [[{ text: "Approve", callback_data: `approve:${id}` }, { text: "Reject", callback_data: `reject:${id}` }]] },
  });
  return "Sent to Telegram with Approve / Reject buttons.";
}

async function run(): Promise<number> {
  const tg = await telegram();
  console.log(`Token loaded from 1Claw. Running as @${(await tg("getMe", {})).username}`);
  for (let offset = 0; ;) {
    try {
      const updates = await tg("getUpdates", { offset, timeout: 30, allowed_updates: ["callback_query"] });
      for (const u of updates) {
        offset = u.update_id + 1;
        const cb = u.callback_query as (Tap & { id: string; message?: { chat: { id: number }; message_id: number } }) | undefined;
        if (!cb) continue;
        const text = await handleTap(cb).catch((e: Error) => `Failed: ${e.message}`);
        await tg("answerCallbackQuery", { callback_query_id: cb.id, text: text.slice(0, 190) });
        if (cb.message) await tg("editMessageText", { chat_id: cb.message.chat.id, message_id: cb.message.message_id, text });
      }
    } catch (err) {
      console.error(`Polling error: ${(err as Error).message}. Retrying in 5 s.`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

main(import.meta.url, run);
