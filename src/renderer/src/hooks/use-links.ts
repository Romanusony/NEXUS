import { useSyncExternalStore } from 'react'
import type { Link, LinkRequest } from '@shared/schemas/links'
import { unwrap } from '../lib/api'
let current: Link[] = []
const listeners = new Set<() => void>()
let stop: (() => void) | undefined
function update(links: Link[]) {
  current = links
  listeners.forEach((fn) => fn())
}
function subscribe(fn: () => void) {
  listeners.add(fn)
  if (!stop) {
    stop = window.nexus.links.listen(update)
    void request({ op: 'list' }).catch(console.error)
  }
  return () => {
    listeners.delete(fn)
    if (!listeners.size) {
      stop?.()
      stop = undefined
    }
  }
}
export const useLinks = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => current
  )
export async function request(r: LinkRequest) {
  const links = await unwrap(window.nexus.links.request(r))
  if (r.op !== 'light' || typeof r.value !== 'number') update(links)
}
export const statusLabel = {
  offline: 'Déconnecté',
  connecting: 'Connexion…',
  ready: 'Connecté',
  error: 'Indisponible'
}
