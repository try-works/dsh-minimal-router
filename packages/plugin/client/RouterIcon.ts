import { createElement as h } from "react"

export const RouterIcon = () =>
  h(
    "svg",
    { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true", "data-router-icon": "" },
    h("rect", { x: 1.5, y: 1.5, width: 13, height: 13, rx: 3, stroke: "currentColor", strokeWidth: 1.2 }),
    h("path", { d: "M4.5 5.5h7M4.5 8h7M4.5 10.5h4", stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round" })
  )
