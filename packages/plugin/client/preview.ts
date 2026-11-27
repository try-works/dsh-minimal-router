import "@ui-sdk/web/select"
import { mountRouter } from "./mount.ts"

const container = document.getElementById("app")
if (container !== null) {
  mountRouter(container)
}
