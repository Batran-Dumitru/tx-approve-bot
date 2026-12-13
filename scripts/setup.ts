// Human-run, once. Uses ONECLAW_API_KEY (1ck_) to create the payer agent: Intents on, base-sepolia only,
// hard cap per tx, and a consensus_trigger: any submit above APPROVE_ABOVE waits for a human (202).
// It may read exactly one secret: the Telegram bot token in the existing vault.
import { appendFileSync } from "node:fs";
import { APPROVE_ABOVE_WEI, CHAIN, MAX_VALUE, client, env, must, uuid } from "../src/lib.ts";

if (!env("ONECLAW_API_KEY").startsWith("1ck_")) throw new Error("ONECLAW_API_KEY must be a human 1ck_ key");
if (process.env.ONECLAW_AGENT_ID) throw new Error("ONECLAW_AGENT_ID is already set: setup has run");
const vault = uuid(env("ONECLAW_VAULT_ID"), "ONECLAW_VAULT_ID");
const tokenPath = process.env.BOT_TOKEN_PATH ?? "telegram/bot-token";
const human = client("ONECLAW_API_KEY");

const { agent, api_key } = must(await human.agents.create({
  name: "tx-approve-bot", description: "Testnet payer; payments above the threshold wait for a Telegram tap",
  auth_method: "api_key", skip_default_policy: true, token_ttl_seconds: 300, vault_ids: [vault],
  intents_api_enabled: true, tx_allowed_chains: [CHAIN], tx_max_value: MAX_VALUE, tx_daily_limit: "0.003",
}), "create agent");
if (!api_key) throw new Error("no api_key returned");
appendFileSync(".env", `ONECLAW_AGENT_ID=${agent.id}\nONECLAW_AGENT_API_KEY=${api_key}\n`); // written, never printed

must(await human.access.grantAgent(vault, agent.id, ["read"], { secretPathPattern: tokenPath }), "grant bot-token read");
// The consensus policy must sit on the org's __agent-keys vault, on the agent's own key path; on a normal vault it is ignored.
const { vault_id: keysVault } = must(await human.http.request<{ vault_id: string }>("GET", "/v1/org/agent-keys-vault"), "find __agent-keys vault");
must(await human.access.grantAgent(keysVault, agent.id, ["read"], {
  secretPathPattern: `agents/${agent.id}/chains/**`,
  consensus_trigger: { conditions: [{ type: "value_above", threshold_wei: APPROVE_ABOVE_WEI }], approval: { min_approvals: 1 }, expiry_secs: 3600, self_approval_allowed: false, deep_inspect: false },
}), "create consensus policy");
const key = must(await human.signingKeys.create(agent.id, { chain: "ethereum" }), "create signing key");
const a = must(await human.agents.get(agent.id), "read agent");
console.log(`agent ${agent.id}\nwallet ${key.address}\nvaults=${JSON.stringify(a.vault_ids ?? [])} chains=${a.tx_allowed_chains} max/tx=${a.tx_max_value}`);
console.log(`submits above ${APPROVE_ABOVE_WEI} wei now wait for a human`);
