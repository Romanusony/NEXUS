import { useEffect, useState } from 'react'
export function useLocal<T>(key: string, initial: T) {
  const [state, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem('nx.' + key) ?? 'null') ?? initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    localStorage.setItem('nx.' + key, JSON.stringify(state))
  }, [key, state])
  return [state, set] as const
}
export function download(name: string, data: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff', data], { type: 'text/plain;charset=utf-8' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export const fmt = (v: unknown, unit = '') =>
  typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(2)) + unit : '—'
