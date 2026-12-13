// The agent side: ask 1Claw to send testnet ETH. Small payments go straight through; above the threshold
// 1Claw answers 202 and parks the tx until a human taps Approve in Telegram.
//   npm run pay -- <to> <eth>                    -> submit (202 = waiting for a human)
//   npm run pay -- <to> <eth> --approval <id>    -> resubmit once the approval is executed
import { client, env, main, must, parsePayment, uuid } from "./lib.ts";
import { notifyApprover } from "./bot.ts";

type Submit = { status?: string; pending_approval_id?: string; tx_hash?: string; id?: string; message?: string };

export async function run(args: string[], log: (s: string) => void = console.log, notify = notifyApprover): Promise<number> {
  const [to, value, flag, rawId] = args;
  const tx = parsePayment(to, value); // the agent's (or LLM's) input is checked before it reaches 1Claw
  const approval_id = flag === "--approval" ? uuid(rawId, "approval id") : undefined;
  const agentId = uuid(env("ONECLAW_AGENT_ID"), "ONECLAW_AGENT_ID");
  const c = client("ONECLAW_AGENT_API_KEY");

  // shortcut: simulate_first is off because the demo wallet holds no testnet ETH; turn it on once it is funded.
  const res = await c.agents.submitTransaction(agentId, { ...tx, simulate_first: false, ...(approval_id && { approval_id }) });
  const r = must(res, "submit transaction") as Submit;
  if (r.status === "pending_approval" && r.pending_approval_id) {
    log(`HTTP ${res.meta?.status}: ${tx.value} ETH to ${tx.to} is over the threshold. 1Claw is holding it.`);
    log(`pending approval ${r.pending_approval_id}`);
    log(await notify(r.pending_approval_id, tx));
    return 0;
  }
  log(`HTTP ${res.meta?.status}: status=${r.status}${r.tx_hash ? ` tx_hash=${r.tx_hash}` : ""}`);
  return 0;
}

main(import.meta.url, run);
