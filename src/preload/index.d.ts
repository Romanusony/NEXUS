import type { NexusApi } from '../shared/types/ipc'

declare global {
  interface Window {
    nexus: NexusApi
  }
}

export {}
