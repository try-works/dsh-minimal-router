import { createElement as h, useEffect, useRef } from "react"
import { mountRouter } from "./mount.ts"

export const RouterPage = () => {
  const host = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const element = host.current
    if (element === null) return
    const mounted = mountRouter(element)
    return () => {
      mounted.dispose()
      element.replaceChildren()
    }
  }, [])
  return h("div", { ref: host, "data-router-root": "" })
}
