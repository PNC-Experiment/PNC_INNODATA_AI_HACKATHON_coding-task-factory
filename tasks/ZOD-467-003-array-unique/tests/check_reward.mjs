import fs from "node:fs";

function collect(path) {
  const raw = JSON.parse(fs.readFileSync(path, "utf8"));
  const results = new Map();
  for (const file of raw.testResults ?? []) {
    for (const assertion of file.assertionResults ?? []) {
      results.set(assertion.fullName ?? assertion.title, assertion.status);
    }
  }
  return results;
}

const [f2pPath, p2pPath, f2pExpectedPath, p2pExpectedPath] = process.argv.slice(2);
const f2p = collect(f2pPath);
const p2p = collect(p2pPath);
const f2pExpected = JSON.parse(fs.readFileSync(f2pExpectedPath, "utf8"));
const p2pExpected = JSON.parse(fs.readFileSync(p2pExpectedPath, "utf8"));

const failures = [];
for (const name of f2pExpected) if (f2p.get(name) !== "passed") failures.push(`F2P ${name}: ${f2p.get(name) ?? "missing"}`);
for (const name of p2pExpected) if (p2p.get(name) !== "passed") failures.push(`P2P ${name}: ${p2p.get(name) ?? "missing"}`);
if (f2pExpected.length === 0) failures.push("F2P manifest is empty");
if (p2pExpected.length === 0) failures.push("P2P manifest is empty");
for (const failure of failures) console.error(failure);
console.log(failures.length === 0 ? "1.0" : "0.0");
