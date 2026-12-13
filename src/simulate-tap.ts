// Stands in for the human's finger: calls the same handleTap the Telegram bot calls, as the configured approver.
//   npm run simulate-tap -- <approval_id> approve|reject
import { env, main } from "./lib.ts";
import { handleTap } from "./tap.ts";

export async function run([id, decision = "approve"]: string[], log: (s: string) => void = console.log): Promise<number> {
  if (decision !== "approve" && decision !== "reject") throw new Error("decision must be approve or reject");
  log(`(simulated tap on "${decision === "approve" ? "Approve" : "Reject"}" by the approver)`);
  log(await handleTap({ from: { id: Number(env("TELEGRAM_APPROVER_ID")) }, data: `${decision}:${id}` }));
  return 0;
}

main(import.meta.url, run);
