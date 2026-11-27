import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Base64 from "effect/encoding/Base64";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Command from "../Command.js";
import * as files from "./internal/files.js";
/**
 * A read of a `Blob` failed, such as for a file deleted or changed after the
 * user chose it. `cause` is the browser's error.
 *
 * @stability experimental
 * @category errors
 * @since 0.1.0
 */
export class FileReadError extends /*#__PURE__*/Data.TaggedError("FileReadError") {}
/**
 * Reads all of `blob`'s bytes. Interrupting it cancels the read.
 *
 * **Details**
 *
 * It reads `blob.stream()`, so it runs wherever `Blob` does, Node and
 * workers included. Read part of a large file with `blob.slice`.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const readAsBytes = blob => Stream.mkUint8Array(bytesOf(blob));
const bytesOf = blob => Stream.fromReadableStream({
  evaluate: () => blob.stream(),
  onError: cause => new FileReadError({
    cause
  })
});
/**
 * Reads `blob` as text in `encoding`, UTF-8 by default, as `TextDecoder`
 * decodes it. Interrupting it cancels the read.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const readAsText = (blob, encoding) => bytesOf(blob).pipe(Stream.decodeText({
  encoding
}), Stream.mkString);
/**
 * Reads `blob` as a `data:` URL with its type and base64 content, as
 * `FileReader.readAsDataURL` does. Interrupting it cancels the read.
 *
 * **Details**
 *
 * The URL holds the whole content, so it costs a third more than the file
 * wherever it goes, the Model and the message log included. For a large
 * image, prefer `URL.createObjectURL`, revoked once the image isn't shown.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const readAsDataUrl = blob => Effect.map(readAsBytes(blob), bytes => `data:${blob.type === "" ? "application/octet-stream" : blob.type};base64,${Base64.encode(bytes)}`);
/**
 * The file picker. It defaults to one whose picks never settle.
 *
 * @stability experimental
 * @category references
 * @since 0.1.0
 */
export const Files = files.Files;
files.load((document, htmlHost, options) => Effect.callback(resume => {
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = options.multiple === true;
  if (options.accept !== undefined) input.accept = options.accept.join(",");
  if (options.capture !== undefined) {
    input.setAttribute("capture", options.capture);
  }
  const settle = picked => resume(Effect.succeed({
    opened: true,
    files: picked
  }));
  input.onchange = () => settle(Array.from(input.files ?? []));
  input.oncancel = () => settle([]);
  if (!htmlHost.showPicker(input)) {
    return resume(Effect.succeed({
      opened: false,
      files: []
    }));
  }
  return Effect.sync(() => {
    input.onchange = null;
    input.oncancel = null;
  });
}));
/**
 * The Command behind `pick`, for a story's `.resolve(HtmlFiles.Pick, { opened, files })`.
 *
 * @stability experimental
 * @category commands
 * @since 0.1.0
 */
export const Pick = /*#__PURE__*/Command.make("HtmlFiles.pick", {
  args: {
    accept: /*#__PURE__*/Schema.optional(/*#__PURE__*/Schema.Array(Schema.String)),
    multiple: /*#__PURE__*/Schema.optional(Schema.Boolean),
    capture: /*#__PURE__*/Schema.optional(/*#__PURE__*/Schema.Literals(["user", "environment"]))
  }
}, options => Files.use(files => files.pick(options)));
/**
 * Opens the browser's file picker and sends `f`'s message with the files the
 * user chose, or none when they dismissed it.
 *
 * **When to use**
 *
 * Use to open a picker from something other than a file input, such as a
 * menu item or a keyboard shortcut. A visible "Choose file" control is better
 * as a `label` for a file input, which the browser opens itself.
 *
 * **Details**
 *
 * See `Picked` for when the browser refuses to open it, and `Files` for
 * when it settles.
 *
 * **Example** (Opening a picker from a keyboard shortcut)
 *
 * ```ts
 * import { UiSchema } from "@effect/ui"
 * import { HtmlFiles } from "@effect/ui/html"
 * import { Schema } from "effect"
 *
 * const Message = UiSchema.TaggedEnum({
 *   PressedOpen: {},
 *   PickedImages: { files: Schema.Array(Schema.instanceOf(File)) }
 * })
 *
 * const command = HtmlFiles.pick(
 *   ({ files }) => Message.PickedImages({ files }),
 *   { accept: ["image/*"], multiple: true }
 * )
 * ```
 *
 * @stability experimental
 * @category commands
 * @since 0.1.0
 */
export const pick = (f, options = {}) => Command.map(Pick.make(options), f);
//# sourceMappingURL=HtmlFiles.js.map