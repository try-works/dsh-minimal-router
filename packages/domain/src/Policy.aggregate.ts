import * as Domain from "@alchemy.run/domain"
import { Schema } from "effect"
import { MainModelSchema, PolicySchema, validFloor, type MainModel, type Policy as PolicyState } from "./policy.ts"

export { validFloor }

export const PolicyId = Schema.String.pipe(Schema.brand("PolicyId"))
export type PolicyId = typeof PolicyId.Type

const initialPolicy: PolicyState = {
  floorTps: 50,
  mainModel: { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" },
  advisoryModel: "GPT 6.1 Sol",
  rev: 1
}

/**
 * Run 36 (DEC-36-01/09): the policy aggregate has no scope commands and no
 * scope events. A model is chosen by role, so there is nothing to set a
 * local/remote scope on; the floor and the two model identities remain.
 */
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

type PolicyEvent = FloorChanged | ModelsChanged

const apply = (policy: PolicyState, event: PolicyEvent): PolicyState => {
  switch (event._tag) {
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
  commands: [SetFloorTps, SetModels],
  decide: {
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
    FloorChanged: apply,
    ModelsChanged: apply
  }
}) {}

export class RouterModel extends Domain.Model("RouterModel", {
  aggregates: [Policy],
  views: [PolicyView]
}) {}
