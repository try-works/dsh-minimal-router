import * as Domain from "@alchemy.run/domain"
import { Schema } from "effect"
import { MainModelSchema, PolicySchema, mainScopes, scopes, validFloor, type MainModel, type Policy as PolicyState } from "./policy.ts"

export { validFloor }

export const PolicyId = Schema.String.pipe(Schema.brand("PolicyId"))
export type PolicyId = typeof PolicyId.Type

export const ScopeSchema = Schema.Literals(scopes)
export const MainScopeSchema = Schema.Literals(mainScopes)

const initialPolicy: PolicyState = {
  subagentScope: "localAndRemote",
  mainScope: "remoteOnly",
  floorTps: 50,
  mainModel: { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" },
  advisoryModel: "GPT 6.1 Sol",
  rev: 1
}

export class SubagentScopeChanged extends Domain.Event("SubagentScopeChanged", {
  scope: ScopeSchema
}) {}

export class MainScopeChanged extends Domain.Event("MainScopeChanged", {
  mainScope: MainScopeSchema
}) {}

export class FloorChanged extends Domain.Event("FloorChanged", {
  floorTps: Schema.Number
}) {}

export class ModelsChanged extends Domain.Event("ModelsChanged", {
  mainModel: Schema.NullOr(MainModelSchema),
  advisoryModel: Schema.NullOr(Schema.String)
}) {}

export class FloorOutOfRange extends Domain.Rejection("FloorOutOfRange", {
  floorTps: Schema.Number
}) {}

export class SetSubagentScope extends Domain.Command("SetSubagentScope", {
  target: PolicyId,
  input: { scope: ScopeSchema },
  events: [SubagentScopeChanged],
  rejects: []
}) {}

export class SetMainScope extends Domain.Command("SetMainScope", {
  target: PolicyId,
  input: { mainScope: MainScopeSchema },
  events: [MainScopeChanged],
  rejects: []
}) {}

export class SetFloorTps extends Domain.Command("SetFloorTps", {
  target: PolicyId,
  input: { floorTps: Schema.Number },
  events: [FloorChanged],
  rejects: [FloorOutOfRange]
}) {}

export class SetModels extends Domain.Command("SetModels", {
  target: PolicyId,
  input: {
    mainModel: Schema.NullOr(MainModelSchema),
    advisoryModel: Schema.NullOr(Schema.String)
  },
  events: [ModelsChanged],
  rejects: []
}) {}

const sameMainModel = (a: MainModel | null, b: MainModel | null): boolean =>
  a === null || b === null
    ? a === b
    : a.provider === b.provider && a.model === b.model && a.label === b.label

type PolicyEvent = SubagentScopeChanged | MainScopeChanged | FloorChanged | ModelsChanged

const apply = (policy: PolicyState, event: PolicyEvent): PolicyState => {
  switch (event._tag) {
    case "SubagentScopeChanged":
      return { ...policy, subagentScope: event.scope, rev: policy.rev + 1 }
    case "MainScopeChanged":
      return { ...policy, mainScope: event.mainScope, rev: policy.rev + 1 }
    case "FloorChanged":
      return { ...policy, floorTps: event.floorTps, rev: policy.rev + 1 }
    case "ModelsChanged":
      return {
        ...policy,
        mainModel: event.mainModel,
        advisoryModel: event.advisoryModel,
        rev: policy.rev + 1
      }
  }
}

export class Policy extends Domain.Aggregate("Policy", {
  id: PolicyId,
  state: PolicySchema,
  initial: initialPolicy,
  commands: [SetSubagentScope, SetMainScope, SetFloorTps, SetModels],
  decide: {
    SetSubagentScope: (policy, cmd) =>
      policy.subagentScope === cmd.scope ? [] : [new SubagentScopeChanged({ scope: cmd.scope })],
    SetMainScope: (policy, cmd) =>
      policy.mainScope === cmd.mainScope ? [] : [new MainScopeChanged({ mainScope: cmd.mainScope })],
    SetFloorTps: (policy, cmd) =>
      !validFloor(cmd.floorTps)
        ? new FloorOutOfRange({ floorTps: cmd.floorTps })
        : policy.floorTps === cmd.floorTps
          ? []
          : [new FloorChanged({ floorTps: cmd.floorTps })],
    SetModels: (policy, cmd) =>
      sameMainModel(policy.mainModel, cmd.mainModel) && policy.advisoryModel === cmd.advisoryModel
        ? []
        : [new ModelsChanged({ mainModel: cmd.mainModel, advisoryModel: cmd.advisoryModel })]
  },
  evolve: {
    SubagentScopeChanged: apply,
    MainScopeChanged: apply,
    FloorChanged: apply,
    ModelsChanged: apply
  }
}) {}

export class PolicyView extends Domain.View("PolicyView", {
  from: [Policy],
  key: Policy,
  state: PolicySchema,
  initial: initialPolicy,
  evolve: {
    SubagentScopeChanged: apply,
    MainScopeChanged: apply,
    FloorChanged: apply,
    ModelsChanged: apply
  }
}) {}

export class RouterModel extends Domain.Model("RouterModel", {
  aggregates: [Policy],
  views: [PolicyView]
}) {}
