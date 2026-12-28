import { useEffect } from "react"

/**
 * Called when the pointer goes out of the widget: what is typed is saved then.
 * Grist takes a widget away as soon as another page of the document is chosen,
 * and what a box sends once it is left is too late. With the pointer out
 * already, it is called a moment after each key: `typed` is what the box holds.
 * Not given for a list, whose arrows pass over its other choices.
 */
export function useLeaving(save: () => void, typed?: unknown): void {
  useEffect(() => {
    const page = document.documentElement
    page.addEventListener("pointerleave", save)
    return () => page.removeEventListener("pointerleave", save)
  })
  useEffect(() => {
    if (typed === undefined || document.documentElement.matches(":hover")) return
    const timer = setTimeout(save, 800)
    return () => clearTimeout(timer)
    // One wait for each change of what is typed.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [typed])
}
