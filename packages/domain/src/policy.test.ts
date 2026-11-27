import { describe, expect, it } from "vitest"
import { fixturePolicy, project, sentence } from "./policy.ts"

describe("Story projection", () => {
  it("projects five statements from the fixture", () => {
    const fragments = project(fixturePolicy)
    expect(new Set(fragments.map((fragment) => fragment.statement)).size).toBe(5)
    expect(sentence(fixturePolicy)).toBe(
      "Subagents can use local and remote models. Main agents can use remote models only. The minimum local speed is 50 tps before falling back to remote. Main model is DeepSeek 4.1 Flash. An advisory agent is available running on GPT 6.1 Sol."
    )
  })

  it("marks only the requested chip editable", () => {
    const chips = project(fixturePolicy, { editableKeys: ["subagentScope"] }).filter(
      (fragment) => fragment.kind === "chip"
    )
    expect(chips).toHaveLength(5)
    expect(chips.filter((fragment) => fragment.editable).map((fragment) => fragment.key)).toEqual([
      "subagentScope"
    ])
  })

  it("omits the advisory statement when no advisory model is configured", () => {
    const policy = { ...fixturePolicy, advisoryModel: null }
    expect(sentence(policy)).not.toContain("advisory")
    expect(new Set(project(policy).map((fragment) => fragment.statement)).size).toBe(4)
  })
})
