import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Layer from "effect/Layer";
import * as Aggregate from "./Aggregate.ts";
import type { Annotations } from "./Annotations.ts";
import type * as Command from "./Command.ts";
import * as Kernel from "./Kernel.ts";
import * as Key from "./Key.ts";
import { type AggregateStore, Platform, type StreamStore, type ViewStore } from "./Platform.ts";
import type * as Policy from "./Policy.ts";
import * as Projection from "./Projection.ts";
import * as Query from "./Query.ts";
import * as Read from "./Read.ts";
import * as Saga from "./Saga.ts";
import type * as DomainStream from "./Stream.ts";
import * as Telemetry from "./Telemetry.ts";
import * as View from "./View.ts";
type Identifier<T> = T extends Context.Key<infer I, unknown> ? I : never;
declare const Internals_base: Context.ServiceClass<Internals, "alchemy/Domain/ModelInternals", {
    readonly kernel: Kernel.Kernel;
    readonly aggregates: ReadonlyMap<string, AggregateStore>;
    readonly views: ReadonlyMap<string, ViewStore>;
    readonly streams: ReadonlyMap<string, StreamStore>;
    /** The client of the aggregate that handles each command, by command tag. */
    readonly commands: ReadonlyMap<string, Aggregate.ClientImpl>;
    /** Each view's read API, by view name. */
    readonly viewHosts: ReadonlyMap<string, View.Host<unknown, Key.Any, unknown>>;
    /** Each stream's API, by stream name. */
    readonly streamHosts: ReadonlyMap<string, DomainStream.Host<Key.Any, unknown>>;
    /** Each query, hosted, by query name. */
    readonly queries: ReadonlyMap<string, Query.Host>;
    /** Each guarded view's and stream's `validate`, from its Layer, by name. */
    readonly validators: ReadonlyMap<string, Read.AnyValidate>;
}>;
/**
 * Low-level access to a built Model's kernel and stores (story runner,
 * diagnostics).
 *
 * @internal
 */
export declare class Internals extends Internals_base {
}
/**
 * The entities that make up a Model.
 */
export interface Members<A extends ReadonlyArray<Aggregate.Any>, V extends ReadonlyArray<View.Any>, P extends ReadonlyArray<Policy.Any>, J extends ReadonlyArray<Projection.Any>, S extends ReadonlyArray<DomainStream.Any>, G extends ReadonlyArray<Saga.Any> = readonly [], Q extends ReadonlyArray<Query.Any> = readonly []> {
    readonly aggregates: A;
    readonly views?: V;
    readonly policies?: P;
    readonly projections?: J;
    readonly streams?: S;
    readonly sagas?: G;
    /** The queries it answers, from the stores its projections write. */
    readonly queries?: Q;
}
/**
 * The class type returned by {@link make}.
 *
 * `Provided` is every aggregate, view, stream and projection-progress service
 * the Model provides; `Policies` is every policy, projection and query whose
 * implementation `layer` requires.
 */
export interface ModelClass<Name extends string, Provided, Policies, Parts extends Servable = Servable> {
    new (_: never): {};
    readonly kind: "Model";
    readonly annotations: Annotations;
    readonly modelName: Name;
    /** The model's aggregates, in order. */
    readonly aggregates: Parts["aggregates"];
    /** Every command of the model's aggregates, each once. */
    readonly commands: Parts["commands"];
    /** The model's views, in order. */
    readonly views: Parts["views"];
    /** The model's streams, in order. */
    readonly streams: Parts["streams"];
    /** The model's queries, in order. */
    readonly queries: Parts["queries"];
    readonly definitions: Kernel.Definitions;
    /**
     * Host every entity on the ambient {@link Platform}. The policy and
     * projection Layers (`handlers`) are built after the aggregates, views and
     * streams exist, so a handler can resolve them while it is constructed.
     * `options` tune how it's hosted, such as what it records in traces.
     */
    layer<E = never, R = never>(handlers: Layer.Layer<Policies, E, R>, options?: LayerOptions<Parts["views"][number]["viewName"]>): Layer.Layer<Provided | Internals, E, Platform | SecureRandom.SecureRandom | Exclude<R, Provided>>;
}
/**
 * Structural constraint satisfied by every Model class.
 */
export interface Any extends Servable {
    readonly kind: "Model";
    readonly annotations: Annotations;
    readonly modelName: string;
    readonly definitions: Kernel.Definitions;
}
/**
 * What an Api over a model may serve, in the order the model lists them:
 * its aggregates, their commands, its views and its streams. An Api names
 * what it serves from these.
 */
export interface Servable {
    readonly aggregates: ReadonlyArray<Aggregate.Any>;
    /** Every command of the model's aggregates, each once. */
    readonly commands: ReadonlyArray<Command.Any>;
    readonly views: ReadonlyArray<View.Any>;
    readonly streams: ReadonlyArray<DomainStream.Any>;
    readonly queries: ReadonlyArray<Query.Any>;
}
/** What a model's members serve. */
export interface ServableBy<A extends ReadonlyArray<Aggregate.Any>, V extends ReadonlyArray<View.Any>, S extends ReadonlyArray<DomainStream.Any>, Q extends ReadonlyArray<Query.Any> = readonly []> {
    readonly aggregates: A;
    readonly commands: ReadonlyArray<A[number]["definition"]["commands"][number]>;
    readonly views: V;
    readonly streams: S;
    readonly queries: Q;
}
type ProvidedBy<A extends ReadonlyArray<Aggregate.Any>, V extends ReadonlyArray<View.Any>, J extends ReadonlyArray<Projection.Any>, S extends ReadonlyArray<DomainStream.Any>, G extends ReadonlyArray<Saga.Any>> = Identifier<A[number]> | Identifier<V[number]> | Identifier<S[number]> | Saga.Identifier<G[number]> | Projection.ProgressIdentifier<J[number]>;
/** How a model's `layer` hosts it: tuning that doesn't change what the model means. */
export interface LayerOptions<Views extends string = string> {
    /** What the hosted model records in traces. See {@link Telemetry.Options}. */
    readonly telemetry?: Telemetry.Options;
    /**
     * Before Domain version 0, models in one Worker that listed the same
     * aggregate, view or saga shared its Durable Object class, and so its data.
     * Each model now has classes of its own, and the first deploy renames the
     * shared class to the model's, keeping its data. When two models shared a
     * class, only one can keep it: set `false` on the others, which start
     * empty. The deploy fails while more than one would take it over.
     *
     * @default true
     */
    readonly legacyData?: boolean;
    /**
     * Views that fill lazily when they are added. A deploy that adds one waits
     * for nothing: each key reads its history the first time it is read (or when
     * its source next changes). Only for a view that reads one aggregate and is
     * keyed by it, so each key's history is its own instance's events. (Such a
     * view is always rebuilt this way when its `version` is bumped.)
     */
    readonly lazy?: ReadonlyArray<Views>;
}
/** Every implementation a model's `layer` requires: its policies, projections, sagas and queries. */
/** A guarded view's or stream's Layer, which provides its `validate`. */
type ValidatorOf<X> = X extends {
    readonly Validator: Context.Key<infer I, unknown>;
    readonly definition: infer D;
} ? unknown extends I ? never : Read.Guarded<D> extends true ? I : never : never;
type HandledBy<P extends ReadonlyArray<Policy.Any>, J extends ReadonlyArray<Projection.Any>, G extends ReadonlyArray<Saga.Any>, Q extends ReadonlyArray<Query.Any> = readonly [], V extends ReadonlyArray<View.Any> = readonly [], S extends ReadonlyArray<DomainStream.Any> = readonly []> = Identifier<P[number]> | Identifier<J[number]> | Saga.ImplementationIdentifier<G[number]> | Query.Identifier<Q[number]> | ValidatorOf<V[number]> | ValidatorOf<S[number]>;
/**
 * The aggregates, views and policies you host together. `layer(policies)`
 * builds them all on the Platform you provide, and provides each aggregate
 * and view as a service.
 *
 * ### Declaring and hosting a model
 * **Example:** In memory, with its policies and external systems
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import * as Layer from "effect/Layer";
 * import { Account } from "./Account.ts";
 * import { AccountSummary } from "./AccountSummary.ts";
 * import { Customer } from "./Customer.ts";
 * import { MainAccountProvisioning, MainAccountProvisioningLive } from "./MainAccountProvisioning.ts";
 *
 * export class Bank extends Domain.Model("Bank", {
 *   aggregates: [Account, Customer],
 *   views: [AccountSummary],
 *   policies: [MainAccountProvisioning],
 * }) {}
 *
 * export const BankInMemory = Bank.layer(MainAccountProvisioningLive).pipe(
 *   Layer.provide(Domain.InMemory),
 * );
 * ```
 *
 * ### Annotating models
 * The last argument is its annotations: data for what is built on the
 * model, read back as `X.annotations`. Add your own keys by augmenting
 * `Domain.Annotations`.
 *
 * A model lists its declarations, so tooling can walk them and read each
 * one's annotations.
 *
 * **Example:** A description
 * ```typescript
 * export class Bank extends Domain.Model(
 *   "Bank",
 *   { aggregates: [Account], views: [AccountSummary] },
 *   { description: "Accounts and their balances." },
 * ) {}
 *
 * const glossary = Bank.commands.map((command) => `${command.tag}: ${command.annotations.description}`);
 * ```
 *
 * @primitive
 */
export declare const make: <const Name extends string, const A extends ReadonlyArray<Aggregate.Any>, const V extends ReadonlyArray<View.Any> = readonly [], const P extends ReadonlyArray<Policy.Any> = readonly [], const J extends ReadonlyArray<Projection.Any> = readonly [], const S extends ReadonlyArray<DomainStream.Any> = readonly [], const G extends ReadonlyArray<Saga.Any> = readonly [], const Q extends ReadonlyArray<Query.Any> = readonly []>(name: Name, members: Members<A, V, P, J, S, G, Q>, annotations?: Annotations) => ModelClass<Name, ProvidedBy<A, V, J, S, G>, HandledBy<P, J, G, Q, V, S>, ServableBy<A, V, S, Q>>;
/**
 * Check a Model's definitions without hosting it: every problem that would
 * otherwise fail its Layer's build, such as a view consuming a source keyed
 * by another aggregate without `keyOf`, a view with `state` but no
 * `initial`, a policy listening for an event no source emits, or a stream
 * with two writers. Returns all of them, in definition order; an empty
 * array means the Model is valid. Problems that depend on what a handler
 * returns, such as `decide` returning an event its command does not
 * declare, still surface when the handler runs.
 *
 * **Example:** A unit test for the whole Model
 * ```typescript
 * import * as Domain from "@alchemy.run/domain";
 * import { expect, it } from "vitest";
 * import { Bank } from "./Bank.model.ts";
 *
 * it("the model is well defined", () => {
 *   expect(Domain.verify(Bank)).toEqual([]);
 * });
 * ```
 */
export declare const verify: (model: Any) => ReadonlyArray<Kernel.DefinitionError>;
export {};
//# sourceMappingURL=Model.d.ts.map