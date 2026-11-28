/** Signature of the engine's resident model set (order-insensitive). */
export const residentSignature = (snapshot) =>
  snapshot !== null && typeof snapshot === "object" && Array.isArray(snapshot.residentModels)
    ? snapshot.residentModels.slice().sort().join("|")
    : null

/** Decide whether a telemetry snapshot requires a capability refresh. */
export const capabilitySyncDecision = (previous, snapshot) => {
  const signature = residentSignature(snapshot)
  if (signature === null) return { changed: false, signature: previous }
  return { changed: previous !== null && signature !== previous, signature }
}

/** Wire the sync: snapshotOf -> invalidate + refresh only when the set changed. */
export const createCapabilitySync = ({ snapshotOf, invalidate, refresh }) => {
  let previous = null
  return () => {
    const snapshot = typeof snapshotOf === "function" ? snapshotOf() : null
    const decision = capabilitySyncDecision(previous, snapshot)
    if (decision.signature === null) return
    if (decision.changed) {
      if (typeof invalidate === "function") invalidate()
      if (typeof refresh === "function") refresh()
    }
    previous = decision.signature
  }
}
