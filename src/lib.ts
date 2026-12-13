import { createClient } from "@1claw/sdk";
import { fileURLToPath } from "node:url";

export const CHAIN = "base-sepolia";
export const MAX_VALUE = "0.001"; // hard guardrail: above this 1Claw answers 403
export const APPROVE_ABOVE_WEI = "100000000000000"; // 0.0001 ETH: consensus_trigger, above this a submit gets 202 and waits for a human
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`missing ${name} (see .env.example)`);
  return v;
}

export function client(keyVar: "ONECLAW_AGENT_API_KEY" | "ONECLAW_API_KEY") {
  return createClient({ baseUrl: process.env.ONECLAW_BASE_URL ?? "https://api.1claw.co", apiKey: env(keyVar) });
}

// IDs go into URL paths, so only accept real UUIDs.
export function uuid(v: string | undefined, what: string): string {
  if (!v || !UUID.test(v)) throw new Error(`${what} must be a UUID, got ${JSON.stringify(v ?? "")}`);
  return v;
}

/** Validate a payment before it reaches 1Claw: EVM address, positive decimal ETH up to the hard cap, one chain. */
export function parsePayment(to: string | undefined, value: string | undefined, chain = CHAIN) {
  if (chain !== CHAIN) throw new Error(`chain must be ${CHAIN}, got ${JSON.stringify(chain)}`);
  if (!to || !/^0x[0-9a-fA-F]{40}$/.test(to)) throw new Error(`to must be a 0x address, got ${JSON.stringify(to ?? "")}`);
  if (!value || !/^\d+(\.\d{1,18})?$/.test(value) || Number(value) <= 0) throw new Error(`value must be a positive ETH amount, got ${JSON.stringify(value ?? "")}`);
  return { to, value, chain };
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Envelope<T> = { data: T | null; error: { message: string; detail?: string } | null; meta?: { status: number } };

/** Unwrap an SDK envelope. A 402 is quota/payment: stop, never retry. */
export function must<T>(res: Envelope<T>, what: string): T {
  if (!res.error) return res.data as T;
  const status = res.meta?.status ?? 0;
  if (status === 402) throw new ApiError(402, `${what}: 402 quota or payment required. Stopping (not retrying).`);
  throw new ApiError(status, `${what}: HTTP ${status} ${res.error.detail ?? res.error.message}`);
}

/** Run `run(argv)` when the file is executed directly; exit with its code. */
export function main(url: string, run: (args: string[]) => Promise<number>) {
  if (process.argv[1] !== fileURLToPath(url)) return;
  run(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err: Error) => {
      console.error(`error: ${err.message}`);
      process.exit(1);
    },
  );
}
