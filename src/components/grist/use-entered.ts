import { useEffect, useState } from "react"

/**
 * Counts the times a person comes back to the widget: the pointer, or a finger, enters its page. What Grist
 * doesn't tell a widget of (a choice added to a column, a row added to another table) is read again then.
 */
export function useEntered(): number {
  const [entered, setEntered] = useState(0)
  useEffect(() => {
    const page = document.documentElement
    const enter = () => setEntered((n) => n + 1)
    page.addEventListener("pointerenter", enter)
    return () => page.removeEventListener("pointerenter", enter)
  }, [])
  return entered
}
