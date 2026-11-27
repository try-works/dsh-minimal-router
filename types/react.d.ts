declare module "react" {
  export function createElement(type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]): unknown
  export function useRef<T>(initial: T | null): { current: T | null }
  export function useEffect(effect: () => void | (() => void), deps?: ReadonlyArray<unknown>): void
}
