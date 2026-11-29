// Verifier harness (Run 28, S6): the built bundle carries the token definitions
// and our CSS rules carry no raw size/radius literal. Vendor CSS inside the
// 2.3 MB bundle is out of scope (it is not one of the four sources); every raw
// occurrence is attributed with 70 chars of context so the claim is auditable.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
const outDir = new URL(".", import.meta.url).pathname
const bundle = readFileSync(join(process.cwd(), "packages/plugin/client/index.js"), "utf8")

const positive = ["--type-display-size: 30px", "--type-title-size: 20px", "--type-sentence-size: 19px", "--type-body-size: 14px", "--type-small-size: 13px", "--type-meta-size: 12px", "--type-kpi-size: 18px", "--type-detail-size: 17px", "--type-table-name-size: 12.5px", "--type-caption-size: 10.5px", "--type-mono-meta-size: 10px", "--type-mono-sub-size: 9.5px", "--type-mono-fine-size: 9px", "--type-ceiling-size: 22px", "--radius-chip: 4px", "--radius-input: 6px", "--radius-card: 8px", "--radius-popover: 10px", "--radius-modal: 12px", "--radius-round: 50%", "--disabled: #D6D6D3", "--row-line: #F0F0F0"]
const forbidden = ["#E3E3E1", "#F0F0EE", "--hairline: #"]
const usedTokens = ["var(--type-small-size)", "var(--type-small-line)", "var(--type-body-size)", "var(--type-body-line)", "var(--type-meta-size)", "var(--type-meta-line)", "var(--type-mono-meta-size)", "var(--type-mono-fine-size)", "var(--radius-chip)", "var(--radius-input)", "var(--radius-card)", "var(--radius-popover)", "var(--radius-round)", "var(--disabled)"]

const contexts = (pattern) => {
  const out = []
  const re = new RegExp(pattern, "g")
  let m
  while ((m = re.exec(bundle)) !== null) out.push(bundle.slice(Math.max(0, m.index - 70), m.index + m[0].length + 30).replace(/\n/g, " "))
  return out
}

// our rules: .router-* blocks in the emitted CSS strings
const ruleBodies = [...bundle.matchAll(/\.router-[a-z0-9-]+[^{}]*\{[^}]*\}/g)].map((m) => m[0])
const rawInOurRules = ruleBodies.filter((body) => /font-size:\s*\d|border-radius:\s*\d|border-radius:\s*50%/.test(body))

const records = {
  bytes: bundle.length,
  positive: Object.fromEntries(positive.map((literal) => [literal, bundle.includes(literal)])),
  forbidden: Object.fromEntries(forbidden.map((literal) => [literal, bundle.includes(literal)])),
  usedTokens: Object.fromEntries(usedTokens.map((literal) => [literal, bundle.includes(literal)])),
  ourRuleCount: ruleBodies.length,
  rawInOurRules,
  rawFontSizeOccurrences: contexts("font-size:\\s*\\d+(?:\\.\\d+)?px"),
  rawRadiusOccurrences: contexts("border-radius:\\s*\\d+(?:\\.\\d+)?px"),
  at: new Date().toISOString()
}
writeFileSync(join(outDir, "bundle-check.json"), JSON.stringify(records, null, 2) + "\n")
const missing = Object.entries(records.positive).filter(([, ok]) => !ok).map(([k]) => k)
console.log(JSON.stringify({ missingPositive: missing, forbidden: records.forbidden, rawInOurRules: rawInOurRules.length, ourRuleCount: records.ourRuleCount, rawFontSize: records.rawFontSizeOccurrences.length, rawRadius: records.rawRadiusOccurrences.length }, null, 1))
