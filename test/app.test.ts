import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENT, APPROVAL, capture, mockApi } from "./mock.ts";
import { parsePayment } from "../src/lib.ts";
import { run as pay } from "../src/pay.ts";
import { handleTap } from "../src/tap.ts";
import { notifyApprover } from "../src/bot.ts";

const TO = "0x000000000000000000000000000000000000dEaD";
const pending = (over = {}) => () => [200, {
  id: APPROVAL, status: "pending", action: "submit_transaction", payload_hash: "abc123",
  action_payload: { to: TO, value: "0.0005", chain: "base-sepolia" }, ...over,
}] as [number, unknown];

test("parsePayment rejects bad address, value and chain", () => {
  assert.throws(() => parsePayment("0x123", "0.1"), /0x address/);
  assert.throws(() => parsePayment(TO, "-1"), /positive/);
  assert.throws(() => parsePayment(TO, "0"), /positive/);
  assert.throws(() => parsePayment(TO, "1e3"), /positive/);
  assert.throws(() => parsePayment(TO, "0.1", "ethereum"), /base-sepolia/);
  assert.deepEqual(parsePayment(TO, "0.0005"), { to: TO, value: "0.0005", chain: "base-sepolia" });
});

test("pay: a 202 hold prints the approval id and notifies the approver", async () => {
  const calls = mockApi({ [`POST /v1/agents/${AGENT}/transactions`]: () => [202, { status: "pending_approval", pending_approval_id: APPROVAL }] });
  const out = capture();
  let notified = "";
  assert.equal(await pay([TO, "0.0005"], out.log, async (id) => (notified = id, "sent")), 0);
  assert.equal(notified, APPROVAL);
  assert.match(out.text(), new RegExp(`pending approval ${APPROVAL}`));
  const body = calls.find((c) => c.key.endsWith("/transactions"))!.body;
  assert.equal(body.chain, "base-sepolia");
  assert.equal(body.approval_id, undefined);
});

test("pay: resubmit carries the approval id; a 402 stops without retry", async () => {
  const calls = mockApi({ [`POST /v1/agents/${AGENT}/transactions`]: () => [402, { detail: "quota" }] });
  await assert.rejects(pay([TO, "0.0005", "--approval", APPROVAL], () => {}), /402/);
  const txCalls = calls.filter((c) => c.key.endsWith("/transactions"));
  assert.equal(txCalls.length, 1);
  assert.equal(txCalls[0].body.approval_id, APPROVAL);
});

test("tap: only the approver may decide", async () => {
  const calls = mockApi({});
  assert.match(await handleTap({ from: { id: 7 }, data: `approve:${APPROVAL}` }), /not the approver/);
  assert.match(await handleTap({ from: { id: 42 }, data: "drop table" }), /Unknown button/);
  assert.equal(calls.length, 0);
});

test("tap approve: decides with the stored payload_hash, then executes", async () => {
  const calls = mockApi({
    [`GET /v1/pending-approvals/${APPROVAL}`]: pending(),
    [`POST /v1/pending-approvals/${APPROVAL}/approve`]: () => [200, { status: "approved" }],
    [`POST /v1/pending-approvals/${APPROVAL}/execute`]: () => [200, { status: "executed" }],
  });
  assert.match(await handleTap({ from: { id: 42 }, data: `approve:${APPROVAL}` }), /Approved: 0.0005 ETH.*executed/);
  assert.deepEqual(calls.find((c) => c.key.endsWith("/approve"))!.body, { decision: "approve", payload_hash: "abc123", reason: "Telegram tap" });
});

test("tap reject: no execute; stale or out-of-limit items are refused", async () => {
  let calls = mockApi({
    [`GET /v1/pending-approvals/${APPROVAL}`]: pending(),
    [`POST /v1/pending-approvals/${APPROVAL}/approve`]: () => [200, { status: "rejected" }],
  });
  assert.match(await handleTap({ from: { id: 42 }, data: `reject:${APPROVAL}` }), /Rejected.*Nothing was signed/);
  assert.ok(!calls.some((c) => c.key.endsWith("/execute")));

  mockApi({ [`GET /v1/pending-approvals/${APPROVAL}`]: pending({ status: "expired" }) });
  assert.match(await handleTap({ from: { id: 42 }, data: `approve:${APPROVAL}` }), /already expired/);
  calls = mockApi({ [`GET /v1/pending-approvals/${APPROVAL}`]: pending({ action_payload: { to: TO, value: "5", chain: "base-sepolia" } }) });
  assert.match(await handleTap({ from: { id: 42 }, data: `approve:${APPROVAL}` }), /outside this bot's limits/);
  assert.ok(!calls.some((c) => c.key.endsWith("/approve")));
});

test("notify: without TELEGRAM_CHAT_ID nothing is sent", async () => {
  let opened = false;
  const msg = await notifyApprover(APPROVAL, { to: TO, value: "0.0005", chain: "base-sepolia" }, async () => { opened = true; return async () => ({}); });
  assert.match(msg, /no message was sent/);
  assert.equal(opened, false);
});
