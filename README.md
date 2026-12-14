# tx-approve-bot

An AI agent may spend testnet ETH, but anything over 0.0001 ETH waits for a human. **[1Claw](https://1claw.co) holds the transaction** (HTTP 202) until you tap **Approve** or **Reject** on a Telegram inline button. The bot's Telegram token also lives in 1Claw, not in the code or `.env`.

![demo](docs/demo.gif)

## Why I built this

_Build log #07._

- **Goal:** Let an agent pay testnet ETH on its own, but hold anything over 0.0001 ETH until I tap Approve in Telegram.
- **Snag:** The approval setting on the agent needs a password step-up, and sign-only calls skip the gate.
- **Fix:** A consensus policy on the __agent-keys vault. A payment over the threshold comes back 202 and waits; my tap approves and executes it. Over the 0.001 ETH cap, 1Claw answers 403. The bot only submits, never sign-only.
- **What I learned:** Find out which calls your approval gate actually covers before you trust it.

## How 1Claw is used

| Feature | File | Endpoint |
|---|---|---|
| Agent with Intents on, base-sepolia only, 0.001 ETH hard cap per tx, deny by default | `scripts/setup.ts` | `POST /v1/agents` (`skip_default_policy`, `tx_allowed_chains`, `tx_max_value`, `tx_daily_limit`) |
| HSM signing key: the agent never sees a private key | `scripts/setup.ts` | `POST /v1/agents/:id/signing-keys` |
| **`consensus_trigger`**: submits above 0.0001 ETH need 1 human approval | `scripts/setup.ts` | `POST /v1/vaults/:agent-keys-vault/policies` on `agents/<id>/chains/**` |
| The agent pays; over the threshold 1Claw answers **202** `pending_approval` | `src/pay.ts` | `POST /v1/agents/:id/transactions` |
| Over the hard cap 1Claw answers **403** | `src/pay.ts` | same |
| The button handler re-reads the held tx and decides, bound to its `payload_hash` | `src/tap.ts` | `GET /v1/pending-approvals/:id`, `POST /v1/pending-approvals/:id/approve`, `POST /v1/pending-approvals/:id/execute` |
| The agent resubmits with the approval id, and 1Claw signs it (single use) | `src/pay.ts --approval` | `POST /v1/agents/:id/transactions` with `approval_id` |
| Just-in-time read of the Telegram bot token (read policy on that one path) | `src/bot.ts` | `GET /v1/vaults/:id/secrets/telegram/bot-token` |
| 402 stops at once, never retried | `src/lib.ts` | |

## How it flows

```
agent: npm run pay -- 0xdead... 0.0005
  -> 1Claw: 202 pending_approval <id>          (nothing is signed)
  -> bot posts "Agent wants to send 0.0005 ETH..."  [Approve] [Reject]
human taps Approve
  -> handleTap(): only TELEGRAM_APPROVER_ID counts; reads the stored tx; refuses
     anything off-chain or over the cap; approve(payload_hash) + execute
agent: npm run pay -- 0xdead... 0.0005 --approval <id>
  -> 1Claw: 201 signed                          (the approval is spent)
```

### About the tap in the demo

A tap needs a person with Telegram open, which nobody had while this was built and recorded. So the
inline button's callback handler is one function, `handleTap` in `src/tap.ts`. The running bot
(`npm run bot`) calls it for real taps. `npm run simulate-tap -- <id> approve` calls **the same
function** with a real approval id, acting as the configured approver. The demo and the smoke test use
`simulate-tap`; the 1Claw calls behind it are real. With no `TELEGRAM_CHAT_ID` set, `pay` does not send a
Telegram message. It prints the `simulate-tap` command to run.

Why `consensus_trigger` and not the agent field `tx_approval_policy`: on a Pro account,
`tx_approval_policy` was dropped at agent create, and editing it later needs a password step-up. A
`consensus_trigger` policy on the org's `__agent-keys` vault needs neither.
Note that `consensus_trigger` gates **submit**, not sign-only (`/transactions/sign`).

## Setup

Needs Node 22+ and a 1Claw account on a plan with Intents (tested on Pro).

1. Put the Telegram bot token in a vault at `telegram/bot-token` (see
   [vaulted-telegram-bot](https://github.com/Batran-Dumitru/vaulted-telegram-bot) for how).
2. `npm install && cp .env.example .env`. Fill in `ONECLAW_API_KEY` (your human `1ck_` key),
   `ONECLAW_VAULT_ID` and `TELEGRAM_APPROVER_ID` (your numeric Telegram id). Add `TELEGRAM_CHAT_ID` if you want the buttons posted.
3. `npm run setup`. It creates the agent, the signing key, the bot-token read policy and the consensus
   policy, and writes the agent id and key into `.env` without printing them. It prints the wallet address.
4. Run `npm run bot` in one terminal. Then in another:
   ```bash
   npm run pay -- 0x000000000000000000000000000000000000dEaD 0.0005   # held: tap Approve in Telegram
   npm run simulate-tap -- <approval-id> approve                      # or tap from the terminal
   npm run pay -- 0x000000000000000000000000000000000000dEaD 0.0005 --approval <approval-id>
   ```
   Fund the wallet with base-sepolia ETH if you want the transaction to land on chain. Simulation before
   signing is off for that reason (`src/pay.ts`); turn it on once the wallet is funded.

## Tests

```bash
npm test        # mocked, no network
npm run smoke   # live, ONECLAW_SMOKE=1: holds two payments, approves one, rejects one, hits the 403 cap. No signatures.
```

## License

MIT
