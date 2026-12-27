import { useLayoutEffect, useState } from 'react'

// Keep filters attached to the history entry. Separate visits still open on the default view.
export function useChoice<T>(key: string, initial: T) {
  const [current, set] = useState(initial)
  useLayoutEffect(() => {
    const saved = window.history.state?.choices?.[key]
    if (saved !== undefined) set(saved)
  }, [key])
  function choose(next: T) {
    set(next)
    const state = window.history.state
    window.history.replaceState({ ...state, choices: { ...state?.choices, [key]: next } }, '')
  }
  return [current, choose] as const
}
