import * as Domain from "@alchemy.run/domain"
import { Schema } from "effect"
import { PolicySchema } from "./policy.ts"

export const PolicyId = Schema.String.pipe(Schema.brand("PolicyId"))
export type PolicyId = typeof PolicyId.Type

export const ScopeSchema = Schema.Literals(["localAndRemote", "localOnly", "remoteOnly"])
export const MainScopeSchema = Schema.Literals(["localAndRemote", "remoteOnly"])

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
  mainModel: Schema.String,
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
    mainModel: Schema.String,
    advisoryModel: Schema.NullOr(Schema.String)
  },
  events: [ModelsChanged],
  rejects: []
}) {}

export class Policy extends Domain.Aggregate("Policy", {
  id: PolicyId,
  state: PolicySchema,
  initial: {
    subagentScope: "localAndRemote",
    mainScope: "remoteOnly",
    floorTps: 50,
    mainModel: "DeepSeek 4.1 Flash",
    advisoryModel: "GPT 6.1 Sol",
    rev: 1
  },
  commands: [SetSubagentScope, SetMainScope, SetFloorTps, SetModels],
  decide: {
    SetSubagentScope: (policy, cmd) =>
      policy.subagentScope === cmd.scope ? [] : [new SubagentScopeChanged({ scope: cmd.scope })],
    SetMainScope: (policy, cmd) =>
      policy.mainScope === cmd.mainScope ? [] : [new MainScopeChanged({ mainScope: cmd.mainScope })],
    SetFloorTps: (policy, cmd) =>
      cmd.floorTps < 0 || cmd.floorTps > 100
        ? new FloorOutOfRange({ floorTps: cmd.floorTps })
        : policy.floorTps === cmd.floorTps
          ? []
          : [new FloorChanged({ floorTps: cmd.floorTps })],
    SetModels: (policy, cmd) =>
      policy.mainModel === cmd.mainModel && policy.advisoryModel === cmd.advisoryModel
        ? []
        : [new ModelsChanged({ mainModel: cmd.mainModel, advisoryModel: cmd.advisoryModel })]
  },
  evolve: {
    SubagentScopeChanged: (policy, event) => ({
      ...policy,
      subagentScope: event.scope,
      rev: policy.rev + 1
    }),
    MainScopeChanged: (policy, event) => ({
      ...policy,
      mainScope: event.mainScope,
      rev: policy.rev + 1
    }),
    FloorChanged: (policy, event) => ({
      ...policy,
      floorTps: event.floorTps,
      rev: policy.rev + 1
    }),
    ModelsChanged: (policy, event) => ({
      ...policy,
      mainModel: event.mainModel,
      advisoryModel: event.advisoryModel,
      rev: policy.rev + 1
    })
  }
}) {}

export class PolicyView extends Domain.View("PolicyView", {
  from: [Policy],
  key: Policy,
  state: PolicySchema,
  initial: {
    subagentScope: "localAndRemote",
    mainScope: "remoteOnly",
    floorTps: 50,
    mainModel: "DeepSeek 4.1 Flash",
    advisoryModel: "GPT 6.1 Sol",
    rev: 1
  },
  evolve: {
    SubagentScopeChanged: (policy, event) => ({
      ...policy,
      subagentScope: event.scope,
      rev: policy.rev + 1
    }),
    MainScopeChanged: (policy, event) => ({
      ...policy,
      mainScope: event.mainScope,
      rev: policy.rev + 1
    }),
    FloorChanged: (policy, event) => ({
      ...policy,
      floorTps: event.floorTps,
      rev: policy.rev + 1
    }),
    ModelsChanged: (policy, event) => ({
      ...policy,
      mainModel: event.mainModel,
      advisoryModel: event.advisoryModel,
      rev: policy.rev + 1
    })
  }
}) {}

export class RouterModel extends Domain.Model("RouterModel", {
  aggregates: [Policy],
  views: [PolicyView]
}) {}
