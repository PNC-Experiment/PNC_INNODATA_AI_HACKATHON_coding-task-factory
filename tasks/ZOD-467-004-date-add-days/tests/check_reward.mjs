import fs from "node:fs";

function readJson(path) {
  try {
    return JSON.parse(fs.readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function collect(raw) {
  const results = new Map();
  for (const file of raw?.testResults ?? []) {
    for (const assertion of file.assertionResults ?? []) {
      const name = assertion.fullName ?? assertion.title;
      if (name) results.set(name, assertion.status);
    }
  }
  return results;
}

const [f2pPath, p2pPath, f2pExpectedPath, p2pExpectedPath, metricsPath] =
  process.argv.slice(2);
const f2p = collect(readJson(f2pPath));
const p2p = collect(readJson(p2pPath));
const f2pExpected = readJson(f2pExpectedPath) ?? [];
const p2pExpected = readJson(p2pExpectedPath) ?? [];

const f2pResults = f2pExpected.map((name) => ({
  name,
  status: f2p.get(name) ?? "missing",
}));
const p2pResults = p2pExpected.map((name) => ({
  name,
  status: p2p.get(name) ?? "missing",
}));
const f2pPassed = f2pResults.filter((item) => item.status === "passed").length;
const p2pPassed = p2pResults.filter((item) => item.status === "passed").length;
const f2pFailures = f2pResults.filter((item) => item.status !== "passed");
const p2pFailures = p2pResults.filter((item) => item.status !== "passed");

let reward = 0;
if (p2pExpected.length > 0 && f2pExpected.length > 0 && p2pFailures.length === 0) {
  reward = f2pPassed / f2pExpected.length;
  if (reward > 0.999999) reward = 1;
}

const metrics = {
  reward,
  f2p_passed: f2pPassed,
  f2p_total: f2pExpected.length,
  p2p_passed: p2pPassed,
  p2p_total: p2pExpected.length,
  f2p: f2pResults,
  p2p: p2pResults,
};
if (metricsPath) fs.writeFileSync(metricsPath, JSON.stringify(metrics, null, 2) + "\n");

for (const failure of [...p2pFailures, ...f2pFailures]) {
  console.error(`${failure.name}: ${failure.status}`);
}
console.log(reward.toFixed(4));
