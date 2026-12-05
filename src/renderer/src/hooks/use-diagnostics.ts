import { useCallback, useEffect, useState } from 'react'
import type { DiagnosticsInfo } from '@shared/types/ipc'
import { errorMessage, unwrap } from '../lib/api'

export function useDiagnostics(pollMs = 0): {
  data: DiagnosticsInfo | null
  error: string | null
  loading: boolean
  refresh: () => Promise<void>
} {
  const [data, setData] = useState<DiagnosticsInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const next = await unwrap(window.nexus.diagnostics.get())
      setData(next)
      setError(null)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setInterval> | undefined

    const run = async (): Promise<void> => {
      try {
        const next = await unwrap(window.nexus.diagnostics.get())
        if (active) {
          setData(next)
          setError(null)
        }
      } catch (cause) {
        if (active) setError(errorMessage(cause))
      } finally {
        if (active) setLoading(false)
      }
    }

    void run()

    if (pollMs > 0) {
      timer = setInterval(() => void run(), pollMs)
    }

    return () => {
      active = false
      if (timer) clearInterval(timer)
    }
  }, [pollMs])

  return { data, error, loading, refresh }
}
