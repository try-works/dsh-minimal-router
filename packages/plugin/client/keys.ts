/** True when a key event originates from a text-editing control (P0 guard). */
export const isTypingTarget = (target: EventTarget | null | undefined): boolean => {
  const element = target as { tagName?: string; isContentEditable?: boolean } | null | undefined
  if (element === null || element === undefined || typeof element.tagName !== "string") return false
  const tag = element.tagName.toUpperCase()
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || element.isContentEditable === true
}
