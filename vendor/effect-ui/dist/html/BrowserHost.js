/**
 * The browser host for `@effect/ui`: mounts a component tree into an element of a
 * real document.
 *
 * Events are delegated: the host keeps one listener per event name on the
 * document, and each element stores its handlers as data, so re-rendering
 * never touches listeners. An event goes to the innermost element with a
 * handler for it, and its handler gets a plain payload built from the DOM
 * event, never the event itself. A form the app renders submits natively
 * only when it has no `submit` handler and uses POST or GET targeting another
 * window. Handled, `dialog` and same-window GET submissions are cancelled;
 * the Router can still follow an unhandled same-window GET.
 *
 * A `dialog` set with `modal(true)` is shown with `showModal()` at the commit
 * after it's in the document, and closed with `close()`. Dialogs shown in
 * the same commit open in document order, so one nested in another is on
 * top; one shown later is on top of those already open. The host cancels a
 * modal's `cancel` and sends it to the `cancel` handler, so the Model decides. When
 * the browser closes it anyway, as Chromium does after repeated cancelled
 * requests, the host shows it again on the next frame while the Model still
 * wants it, which moves focus to its first focusable element. Browsers
 * report each close a task later, so the host keeps one record per time it
 * showed the dialog, and each `close` event ends the oldest: it reaches
 * the `close` handler only for the latest showing, and not for a close the host made
 * itself. Before removing a dialog it showed that is still open, or an
 * element containing one, the host closes it, the latest shown first, so
 * focus goes back to where it was before each one opened, as it does when
 * the Model closes them. That close isn't the app's either.
 *
 * A popover's `popoverOpen` is shown with `showPopover()` at the commit,
 * after the modal dialogs, since a modal opening closes the auto popovers
 * already showing, and hidden with `hidePopover()`. A `"manual"` popover is
 * applied at every commit, including when its component didn't render, since
 * a move in the document closes it without a `toggle`, and put back on the
 * frame after any other change;
 * an `"auto"` one is applied only when the Model's value or the mode
 * changes, and the browser's changes are left for the Model to follow.
 * Every `toggle` is sent, including a coalesced one whose states are equal,
 * since it may be the only report of a change.
 *
 * Showing a modal dialog or a popover doesn't scroll the page. A browser
 * focuses something inside a `<dialog>` as it shows it and scrolls to it,
 * so the host puts the page's scroll position back after a `showModal()`
 * or a `showPopover()` that moved focus, which also stops a smooth scroll
 * the focus started.
 *
 * A handler set with `{ preventDefault: true }` cancels its event's default
 * when it produces a message, before the message is sent, and leaves the
 * event alone when it returns `undefined`. Nothing else is cancelled, and the
 * host never stops an event's propagation: the delegated listeners run on the
 * document in the capture phase, so stopping it there would hide the event
 * from the target and from every other listener. A cancelled click on a
 * routed link isn't followed by `BrowserRouter`. `wheel`, `touchstart` and
 * `touchmove` aren't in the vocabulary, since browsers make document listeners
 * for them passive.
 *
 * The host does the drag and drop work a handler can't. On `dragstart` it puts
 * the innermost drag source's `draggable` data on the drag. While a drag is
 * over the app it works out the active drop target, the innermost element
 * whose `dropTarget` accepts the drag's types, on every `dragenter` and
 * `dragover`, cancels those events there so the browser allows the drop, and
 * sends the target's enter and leave when it changes, never for its
 * children. A drag that leaves the window, or is cancelled, leaves the
 * target: a `dragleave` from the latest `dragenter`'s element with no enter
 * by the next task means the pointer left, whichever order the browser fires
 * them in. `dragover` is sent at most once per animation frame. A drop on a
 * target is always cancelled, and its strings and files are read then.
 *
 * `value`, `checked`, `selected` and `open` are controlled. The host sets them
 * after the element's children exist, skips a no-op so the caret doesn't jump,
 * and puts the Model's value back after the user changes it and the Model
 * didn't follow, whether `update` rejected the change or nothing handled it.
 * A focused `input` or `textarea` keeps its selection when the host writes
 * its `value`. A rejected edit, typed or composed, puts back the selection
 * from before it. A value `update` changed, such as uppercased text or
 * grouped digits, or one the Model set, keeps each end of the selection with
 * the unchanged text before it, else after it, and a caret at the end stays at
 * the end. When the text changed on both sides of the caret, as when a
 * character typed next to a separator moves it, the caret keeps its offset.
 * A field's `value` isn't written while an input method composes text in it,
 * from `compositionstart`, or an `input` that says it's composing, to
 * `compositionend`, so a patch or a rejected `input` can't replace the text
 * being composed; it's put back after `compositionend` instead.
 *
 * Under `HtmlHydrate.hydrate`, a server-rendered control the user changed
 * before its instance adopted keeps what it shows, and the host sends its state to the element's
 * `input` and `change` handlers as if the events had just fired, then puts the
 * Model's value back as above if `update` didn't take it. A control counts as
 * changed when it differs from both the server's HTML and the Model's value,
 * so a field the browser filled in, by autofill or by restoring a form, is
 * reported too, and so is one showing what the browser made of a value it
 * can't show, such as a range input clamped to its `max`. A focused text
 * field gets no `change`, as the browser sends it when focus leaves.
 *
 * **Example** (Mounting an app)
 *
 * ```ts
 * import { BrowserHost, Html } from "@effect/ui/html"
 * import { Layer, Schema } from "effect"
 * import { UiSchema } from "@effect/ui"
 *
 * const Message = UiSchema.TaggedEnum({ ClickedIncrement: {} })
 *
 * const Counter = Html.component({
 *   name: "Counter",
 *   model: Schema.Number,
 *   message: Message
 * }).make({
 *   init: () => 0,
 *   update: ($) => $.model + 1,
 *   view: (h, count) => h.button.on("click", Message.ClickedIncrement()).children(String(count))
 * })
 *
 * // The tree is mounted for as long as the Layer is built.
 * const main = Layer.launch(BrowserHost.mount(Counter, {}, document.getElementById("app")!))
 * ```
 *
 * @stability experimental
 * @since 0.1.0
 */
import * as hot from "#hot";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Scheduler from "effect/Scheduler";
import * as Scope from "effect/Scope";
import * as domHost from "../internal/domHost.js";
import * as messageLog from "../internal/messageLog.js";
import * as runtime from "../internal/runtime.js";
import * as Renderer from "../Renderer.js";
import * as Html from "./Html.js";
import * as HtmlScheduler from "./HtmlScheduler.js";
import * as documentHead from "./internal/documentHead.js";
import * as documentServices from "./internal/documentServices.js";
import * as dom from "./internal/dom.js";
const open = {
  closed: false
};
const fired = (handlers, dispatch, options) => {
  const out = {};
  for (const name in handlers) {
    const handler = handlers[name];
    out[name] = {
      "~fire": (payload, event, prevent) => dispatch(event, handler, payload, options[event]?.preventDefault === true ? prevent : undefined)
    };
  }
  return out;
};
/**
 * Makes a browser host for `document`, plus `dispose`, which removes its
 * listeners.
 *
 * **Details**
 *
 * Most apps use `layer` or `mount`, which manage this for them. The host shows
 * the `html` vocabulary and host-neutral components. A component of another
 * vocabulary fails as a child when it mounts.
 *
 * The host keeps the document head in sync with the tree's folded head: the
 * `<title>`, and when `HtmlHead` is imported the rest of the `HtmlHead`.
 * It owns only tags marked `data-eui`, plus `<title>` and
 * `lang` / `dir` on `<html>`, and restores the shell's value once no entry
 * sets one. Static titles, `lang`, classes and `data-*` on `<html>` and
 * `<body>` belong in the root component's `head`, not in the shell: HTML
 * keeps the first copy of a duplicated attribute, so the shell's copy would
 * hide the framework's. `warn` reports a shell that conflicts with the head
 * on the first sync, and defaults to `console.warn`. The check runs in every
 * build, as `effect` has no development switch; it looks at the shell once,
 * and `warn: () => {}` silences it. Every host on one document shares one
 * baseline of the shell's values, captured by the first, so a second mount
 * doesn't take the first one's title for the shell's.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const makeHost = (document, options) => build(document, options).host;
const build = (document, options) => {
  // oxlint-disable-next-line no-console
  const warn = options?.warn ?? (message => console.warn(message));
  const mounted = new Map();
  let held = 0;
  let sync;
  let bare;
  const direct = () => bare ??= dom.makeHost(document.documentElement, {
    warn
  });
  const host = {
    createElement: tag => direct().createElement(tag),
    createText: text => document.createTextNode(text),
    createContainer: () => document.createDocumentFragment(),
    setText: (node, text) => direct().setText(node, text),
    normalizeAttrs: (node, attrs) => direct().normalizeAttrs(node, attrs),
    setAttr: (node, name, value, previous) => direct().setAttr(node, name, value, previous),
    setProp: (node, name, value) => direct().setProp(node, name, value),
    insertBefore: (parent, node, ref) => direct().insert(parent, node, ref ?? null),
    remove: node => {
      const parent = node.parentNode;
      if (parent !== null) direct().remove(parent, node);
    },
    parentOf: node => node.parentNode ?? undefined,
    nextOf: node => node.nextSibling ?? undefined,
    setEvents: (node, handlers, dispatch, options) => direct().setEvents(node, {
      v: {
        handlers: fired(handlers, dispatch, options),
        eventOptions: options
      },
      inst: open
    }, true),
    elements: [Html.name],
    controlled: dom.controlled,
    runsMounts: true,
    commit: () => bare?.commit?.(),
    head: head => (sync ??= documentHead.make(document, warn)).sync(head),
    dispose: () => {
      sync?.release();
      sync = undefined;
      bare?.dispose();
      bare = undefined;
    }
  };
  const raw = (container, options) => dom.makeHost(container, {
    ...options,
    warn
  });
  const make = (container, options) => {
    const element = container;
    const made = raw(element, options);
    mounted.set(element, made);
    return {
      ...made,
      dispose: () => {
        if (mounted.get(element) === made) mounted.delete(element);
        made.dispose();
      }
    };
  };
  domHost.doms.set(host, {
    make: (container, options) => container.nodeType === undefined ? undefined : make(container, options)
  });
  return {
    host,
    raw,
    make,
    held: () => held > 0,
    hold: (container, on) => {
      held += on ? 1 : -1;
      mounted.get(container)?.pause(on);
    }
  };
};
/**
 * The element operations behind `HtmlCommand.focus`, `blur`,
 * `scrollIntoView`, `measure`, `select`, `requestSubmit` and `showPicker`,
 * on DOM elements.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const htmlHost = {
  focus: (element, options) => element.focus(options),
  blur: element => element.blur(),
  scrollIntoView: (element, options) => element.scrollIntoView(options),
  measure: element => {
    const box = element.getBoundingClientRect();
    return {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      top: box.top,
      right: box.right,
      bottom: box.bottom,
      left: box.left
    };
  },
  select: element => {
    const field = element;
    // Written first: the host would otherwise put a value `update` rejected back a frame later, which
    // drops the selection.
    const value = dom.written.get(field)?.get("value");
    if (typeof value === "string" && field.value !== value) field.value = value;
    if (typeof field.select === "function") field.select();
  },
  requestSubmit: element => {
    const form = element.localName === "form" ? element : element.form ?? null;
    if (form === null || typeof form.requestSubmit !== "function") return false;
    form.requestSubmit();
    return true;
  },
  showPicker: element => {
    const field = element;
    try {
      if (typeof field.showPicker === "function") field.showPicker();else if (field.type === "file" && !field.matches(":disabled")) {
        field.click();
      } else return false;
      return true;
    } catch {
      return false;
    }
  }
};
/**
 * Provides the browser host as the `Renderer`, `Html.Host`, the document's
 * `Query.Visibility` and `Query.Connectivity`, its events as
 * `HtmlSubscription.GlobalEvents`, its window's frames as
 * `HtmlSubscription.AnimationFrames`, its window's media queries as
 * `HtmlSubscription.MediaQueries`, and an `HtmlImages.Images` and
 * `HtmlFiles.Files` over it, for the life of the Layer.
 *
 * **Details**
 *
 * `document` defaults to the global `document`. Closing the Layer removes the
 * host's listeners. The signals, `HtmlSubscription.GlobalEvents`,
 * `HtmlSubscription.AnimationFrames`, `HtmlSubscription.MediaQueries`,
 * `HtmlImages.Images` and `HtmlFiles.Files` use the document and its
 * `defaultView`, never globals.
 *
 * @stability experimental
 * @category layers
 * @since 0.1.0
 */
export const layer = options => Layer.effectContext(Effect.gen(function* () {
  const document = options?.document ?? globalThis.document;
  const {
    host,
    held
  } = build(document);
  yield* Effect.addFinalizer(() => Effect.sync(host.dispose));
  return Context.add(yield* documentServices.make(document, htmlHost, held), Renderer.Renderer, {
    host
  });
}));
/**
 * A Layer that mounts a component tree into `container` for as long as the
 * Layer is built. It provides no service: launch it with `Layer.launch`, or
 * merge it into the app's Layer.
 *
 * **When to use**
 *
 * Use to run an app. Reach for `mountEffect` when the caller needs the root,
 * to send it messages.
 *
 * **Details**
 *
 * The root must render HTML (or be host-neutral): mounting a root of another
 * vocabulary is a type error. Nested components are checked when they mount,
 * and one of another vocabulary fails as a child. The tree's requirements
 * are the root's, minus `Html.Host`, which the host provides. When the root
 * itself fails, `fallback` is shown in its place.
 *
 * `props` may be an Effect, such as `Router.props(AppRoute)`. It runs once,
 * before `init`, and its requirements are added to the mount's, so a routed
 * app needs only this Layer and its Router's. A root's props therefore can't
 * themselves be an Effect.
 *
 * Commands and Subscriptions run on `HtmlScheduler`, unless the caller
 * provides a `Scheduler`, and the render flush on a microtask. A navigation
 * Command runs in the flush its `update` caused, which renders the new route.
 *
 * To adopt the HTML of `HtmlServer.renderToHtml` instead of building it, mount
 * with `HtmlHydrate.hydrate`.
 *
 * **The head.** The mount owns the document head: `<title>` follows the
 * tree's folded head, and when `HtmlHead` is imported so do the marked head
 * tags and the `<html>` and `<body>` attributes. A mount embedded in a page that another mount, or the
 * server, owns passes `head: false`: it still computes its head, and its
 * Router announces the title, but it leaves the document alone. With two
 * mounts on one document, only the one that owns the head writes it.
 *
 * **Example** (Launching an app)
 *
 * ```ts
 * import { BrowserHost, Html } from "@effect/ui/html"
 * import { Effect, Layer, Schema } from "effect"
 *
 * const App = Html.component({
 *   name: "App",
 *   model: Schema.Struct({}),
 *   message: Schema.Never
 * }).make({
 *   init: () => ({}),
 *   update: ($) => $.model,
 *   view: (h) => h.h1("Hello")
 * })
 *
 * // In the browser entry module.
 * Effect.runFork(Layer.launch(BrowserHost.mount(App, {}, document.getElementById("app")!)))
 * ```
 *
 * @stability experimental
 * @category layers
 * @since 0.1.0
 */
export const mount = (component, props, container, options) => Layer.effectDiscard(mountEffect(component, props, container, options));
let defaultScheduler;
/**
 * Mounts a component tree into `container` for the life of the current
 * Scope, and returns its root.
 *
 * **When to use**
 *
 * Use when the caller needs the root: to read its Model or send it a message.
 * `mount` is the form that runs an app.
 *
 * **Details**
 *
 * It mounts and checks the root exactly as `mount` does.
 *
 * @stability experimental
 * @category constructors
 * @since 0.1.0
 */
export const mountEffect = (component, props, container, options) => mountRoot(component, props, container, options, undefined);
/** @internal */
export const mountRoot = (component, props, container, options, hydrate) => Effect.gen(function* () {
  const {
    host,
    raw,
    make,
    held,
    hold
  } = build(container.ownerDocument);
  yield* Effect.addFinalizer(() => Effect.sync(host.dispose));
  const context = Context.add(yield* documentServices.make(container.ownerDocument, htmlHost, held), Renderer.Renderer, {
    host
  });
  const outer = yield* Effect.context();
  const attached = hot.devTools(container);
  const hotSession = hot.open(component, container);
  const hydrating = hotSession?.hasSnapshot === true ? undefined : hydrate;
  if (hydrating !== hydrate) container.textContent = "";
  const scheduler = Context.getOrUndefined(outer, Scheduler.Scheduler) === undefined ? defaultScheduler ??= HtmlScheduler.makeDefault() : undefined;
  const scheduled = scheduler === undefined ? context : Context.add(context, Scheduler.Scheduler, scheduler);
  // PATCH (dsh-local-router): carry the ambient context into the mount so a
  // provided MessageLog (e.g. @effect/ui-devtools) reaches the app. Upstream
  // mountRoot drops `outer`, leaving every mount with the noop log.
  const mergedOuter = Context.merge(context, outer);
  const mountContext = attached !== undefined && Context.get(outer, messageLog.MessageLog) === messageLog.noop ? Context.add(mergedOuter, messageLog.MessageLog, attached.messageLog) : mergedOuter;
  const root = yield* Effect.provideContext(runtime.mountDom(component, props, container, make, [Html.name], {
    ...options,
    hydrate: hydrating,
    hot: hotSession,
    scheduler
  }), mountContext);
  const controlled = controllable(component, root, container, Context.merge(outer, scheduled), (target, domOptions) => painting(raw(target, domOptions)), () => hold(container, true), () => hold(container, false));
  const currentControllables = Context.get(outer, Controllables);
  const activeControllables = attached !== undefined && currentControllables === defaultControllables ? attached.controllables : currentControllables;
  const unregister = activeControllables.register(controlled);
  yield* Effect.addFinalizer(() => Effect.andThen(Effect.sync(unregister), controlled.resume));
  return root;
});
const unregistered = () => {};
const defaultControllables = {
  register: () => unregistered
};
/**
 * The `Controllables` service, read by `mount`, `mountEffect` and
 * `HtmlHydrate.hydrate`.
 *
 * @stability experimental
 * @category services
 * @since 0.1.0
 */
export const Controllables = /*#__PURE__*/Context.Reference("@effect/ui/html/BrowserHost/Controllables", {
  defaultValue: () => defaultControllables
});
// `showModal()` makes everything outside the dialog inert, DevTools included, while the copy's own `inert`
// leaves the dialog unusable, and an auto popover shown in the copy would close the live page's. Both are
// shown as manual popovers: in the top layer, with no effect on the rest of the page.
const painting = host => ({
  ...host,
  runsMounts: false,
  setAttr: (node, name, value, previous) => host.setAttr(node, name, name === "popover" && value !== undefined ? "manual" : value, previous),
  setProp: (node, name, value) => {
    if (name !== "open" || value !== "modal") {
      return host.setProp(node, name, value);
    }
    host.setAttr(node, "popover", "manual");
    host.setProp(node, "popoverOpen", true);
  }
});
const controllable = (component, root, container, context, makePaintDom, hold, release) => {
  const owner = Context.get(context, Scope.Scope);
  const style = container.style;
  let painted;
  let shown;
  const unpaint = was => was === undefined ? Effect.void : Effect.andThen(Scope.close(was.scope, Exit.void), Effect.sync(() => was.copy.remove()));
  const show = (target, [value, priority]) => {
    if (value === "") target.removeProperty("display");else target.setProperty("display", value, priority);
  };
  const hide = () => {
    if (shown !== undefined) return shown;
    shown = [style.getPropertyValue("display"), style.getPropertyPriority("display")];
    hold();
    style.setProperty("display", "none", "important");
    return shown;
  };
  const reveal = Effect.sync(() => {
    if (shown === undefined) return;
    show(style, shown);
    shown = undefined;
    release();
  });
  const resume = Effect.suspend(() => {
    const was = painted;
    painted = undefined;
    return Effect.andThen(unpaint(was), reveal);
  });
  return {
    session: root.session,
    path: root.path,
    pause: state => Effect.uninterruptible(Effect.gen(function* () {
      const scope = yield* Scope.fork(owner, "sequential");
      const copy = container.cloneNode(false);
      show(copy.style, hide());
      copy.setAttribute("inert", "");
      (painted?.copy ?? container).after(copy);
      const result = yield* runtime.paintDom(component, root.instance.props, copy, state, makePaintDom, [Html.name]).pipe(Effect.provideContext(Context.add(context, Scope.Scope, scope)), Effect.onError(() => Effect.andThen(unpaint({
        scope,
        copy
      }), painted === undefined ? reveal : Effect.void)));
      const was = painted;
      painted = {
        scope,
        copy
      };
      yield* unpaint(was);
      return result;
    })),
    resume,
    instance: born => {
      const inst = root.find(born);
      return inst === undefined ? undefined : {
        instance: born,
        path: inst.path,
        component: inst.component.definition.name,
        message: inst.component.definition.message,
        dispatch: message => root.dispatch(inst, message)
      };
    }
  };
};
//# sourceMappingURL=BrowserHost.js.map