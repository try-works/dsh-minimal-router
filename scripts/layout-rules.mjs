// Layout judgement rules (Run 32). Kept separate from the browser harness so the
// RED path is unit-testable: a gate that has never been seen to fail is not a gate.
//
// Tolerance policy (DEC-32-13): one number for everything - an element may not
// overflow by more than 2px and a table may not need more than 2px of horizontal
// scroll at >=1024. Calibrated at deviceScaleFactor 1; at 2x, fractional layout
// can move a pixel, so a DPR-2 pass would need its own tolerance.
export const MOBILE_MAX = 760

// Every breakpoint the Router CSS creates, sampled on BOTH sides (b-1 and b), so a
// future @media width cannot silently escape the harness.
export const WIDTHS = [1440, 1361, 1360, 1280, 1181, 1180, 1101, 1100, 1024, 1000, 929, 901, 900, 761, 760, 621, 620, 561, 560, 390]
export const TOLERANCE_PX = 2
export const MIN_REQUEST_PX = 140
export const MAX_ROW_PX = 48

export const evaluateProbes = (probes) => {
  const failures = []
  for (const probe of probes) {
    const at = probe.width + "px " + probe.tab
    if (probe.activeTab !== String(probe.tab).toLowerCase()) {
      failures.push(at + ": the clicked tab is not the single visible wrapper (measured " + JSON.stringify(probe.activeTab) + ", visible: " + JSON.stringify(probe.visibleTabs) + ")")
    }
    if (Array.isArray(probe.visibleTabs) && probe.visibleTabs.length !== 1) {
      failures.push(at + ": " + probe.visibleTabs.length + " tab wrappers visible (" + probe.visibleTabs.join(", ") + ")")
    }
    if (probe.hasRoot !== true) {
      failures.push(at + ": no " + probe.expectedRoot + " in the active wrapper" + (probe.stateText === null || probe.stateText === undefined ? "" : " (state: " + probe.stateText + ")"))
    }
    if (probe.overflowCount > 0) {
      failures.push(at + ": " + probe.overflowCount + " element(s) overflow (" + (probe.overflowing ?? []).join(", ") + ")")
    }
    if (probe.width >= 1024 && typeof probe.tableScroll === "number" && probe.tableScroll > TOLERANCE_PX) {
      failures.push(at + ": table needs " + probe.tableScroll + "px of horizontal scroll (>" + TOLERANCE_PX + "px)")
    }
    if (probe.width > MOBILE_MAX && typeof probe.maxRow === "number" && probe.maxRow > MAX_ROW_PX) {
      failures.push(at + ": a row is " + probe.maxRow + "px tall")
    }
    if (probe.tab === "Activity" && probe.width > MOBILE_MAX && typeof probe.requestWidth === "number" && probe.requestWidth < MIN_REQUEST_PX) {
      failures.push(at + ": request column only " + probe.requestWidth + "px")
    }
  }
  return failures
}
