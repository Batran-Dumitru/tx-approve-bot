// The one live test (ONECLAW_SMOKE=1, real keys in .env). Zero signatures: the approved item is executed
// (the single-use token is minted) but not resubmitted, and the rejected one never signs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { run as pay } from "../src/pay.ts";
import { run as tap } from "../src/simulate-tap.ts";

const TO = "0x000000000000000000000000000000000000dEaD";
const held = async () => {
  const out: string[] = [];
  assert.equal(await pay([TO, "0.0005"], (s) => out.push(s)), 0);
  console.log(out.join("\n"));
  return out.join("\n").match(/pending approval (\S+)/)![1];
};

test("live: over-threshold tx is held; tap approve executes it, tap reject drops it; over-cap is 403", { skip: process.env.ONECLAW_SMOKE !== "1" }, async () => {
  const a = await held();
  const ta: string[] = [];
  await tap([a, "approve"], (s) => ta.push(s));
  console.log(ta.join("\n"));
  assert.match(ta.join("\n"), /Approved: .*executed/);

  const b = await held();
  const tb: string[] = [];
  await tap([b, "reject"], (s) => tb.push(s));
  console.log(tb.join("\n"));
  assert.match(tb.join("\n"), /Rejected/);

  await assert.rejects(pay([TO, "0.01"], () => {}), /HTTP 403/);
});
