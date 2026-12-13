// The one callback handler. Telegram's inline button and `npm run simulate-tap` both call handleTap.
import { CHAIN, MAX_VALUE, client, must, uuid } from "./lib.ts";

export type Tap = { from: { id: number }; data?: string };
type Pending = {
  id: string; status: string; action: string; payload_hash: string;
  action_payload: { to?: string; value?: string; chain?: string };
};

export async function handleTap(tap: Tap, approverId = process.env.TELEGRAM_APPROVER_ID): Promise<string> {
  const m = /^(approve|reject):(.+)$/.exec(tap.data ?? "");
  if (!m) return "Unknown button.";
  // Anyone in the chat can press the button; only the configured human may decide.
  if (!approverId || String(tap.from.id) !== approverId) return "You are not the approver for this wallet.";
  const decision = m[1] as "approve" | "reject";
  const id = uuid(m[2], "approval id");
  const c = client("ONECLAW_API_KEY"); // only after the checks, so a stranger's tap costs no API call

  // Re-read what 1Claw stored. The payload_hash binds the decision to exactly this tx, not to the button text.
  const p = must(await c.pendingApprovals.get(id), "load approval") as unknown as Pending;
  if (p.status !== "pending") return `Approval ${id} is already ${p.status}.`;
  if (p.action !== "submit_transaction") return `Refusing: ${id} is a ${p.action}, not a transaction.`;
  const { to, value, chain } = p.action_payload;
  if (decision === "approve" && (chain !== CHAIN || Number(value) > Number(MAX_VALUE))) return `Refusing: ${value} on ${chain} is outside this bot's limits.`;

  must(await c.pendingApprovals.approve(id, { decision, payload_hash: p.payload_hash, reason: "Telegram tap" }), decision);
  if (decision === "reject") return `Rejected: ${value} ETH to ${to} on ${chain}. Nothing was signed.`;
  const done = must(await c.pendingApprovals.execute(id), "execute approval") as unknown as Pending;
  return `Approved: ${value} ETH to ${to} on ${chain}. Approval ${done.status}; the agent may now resubmit once with this approval id.`;
}
