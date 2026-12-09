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
      if (settings.customAccent) {
        const hex = settings.customAccent
        const red = Number.parseInt(hex.slice(1, 3), 16)
        const green = Number.parseInt(hex.slice(3, 5), 16)
        const blue = Number.parseInt(hex.slice(5, 7), 16)
        document.documentElement.style.setProperty('--nexus-accent', hex)
        document.documentElement.style.setProperty('--nexus-accent-soft', `rgba(${red}, ${green}, ${blue}, .14)`)
      } else {
        document.documentElement.style.removeProperty('--nexus-accent')
        document.documentElement.style.removeProperty('--nexus-accent-soft')
      }
      window.nexus.window.setTheme(resolved)
    }

    apply()
    query.addEventListener('change', apply)

    return () => query.removeEventListener('change', apply)
  }, [settings])
}
