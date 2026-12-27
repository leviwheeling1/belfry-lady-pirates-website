import { useRef, type TouchEvent } from 'react'

export function useSwipe(move: (direction: -1 | 1) => void) {
  const origin = useRef<[number, number] | null>(null)
  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0]
      origin.current = e.touches.length === 1 ? [t.clientX, t.clientY] : null
    },
    onTouchCancel() {
      origin.current = null
    },
    onTouchEnd(e: TouchEvent) {
      const from = origin.current
      origin.current = null
      if (!from || e.touches.length || !e.changedTouches.length) return
      const t = e.changedTouches[0]
      const dx = t.clientX - from[0]
      if (Math.abs(dx) > 60 && Math.abs(t.clientY - from[1]) < 38) move(dx > 0 ? -1 : 1)
    },
  }
}
