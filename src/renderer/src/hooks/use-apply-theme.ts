import { useEffect } from 'react'
import { resolveTheme, type Settings } from '@shared/schemas/settings'

export function useApplyTheme(settings: Settings | null): void {
  useEffect(() => {
    if (!settings) {
      return
    }

    const query = window.matchMedia('(prefers-color-scheme: dark)')

    const apply = (): void => {
      const resolved = resolveTheme(settings.theme, query.matches)
      document.documentElement.dataset.theme = resolved
      document.documentElement.dataset.accent = settings.accent
      window.nexus.window.setTheme(resolved)
    }

    apply()
    query.addEventListener('change', apply)

    return () => query.removeEventListener('change', apply)
  }, [settings])
}
