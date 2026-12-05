import { useEffect, useState } from 'react'
import type { AppInfo } from '@shared/types/ipc'
import { errorMessage, unwrap } from '../lib/api'

export function useAppInfo(): {
  info: AppInfo | null
  error: string | null
} {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    unwrap(window.nexus.app.getInfo())
      .then((data) => {
        if (active) setInfo(data)
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause))
      })

    return () => {
      active = false
    }
  }, [])

  return { info, error }
}
