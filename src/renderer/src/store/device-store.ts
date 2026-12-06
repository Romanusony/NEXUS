import { create } from 'zustand'
import type { DeviceCreateInput, DeviceUpdateInput } from '@shared/schemas/project'
import type { DeviceRecord } from '@shared/types/project'
import { errorMessage, unwrap } from '../lib/api'

interface DeviceState {
  devices: DeviceRecord[]
  loading: boolean
  ready: boolean
  error: string | null
  load: (force?: boolean) => Promise<void>
  applyMqttUpdate: (device: DeviceRecord) => void
  create: (input: DeviceCreateInput) => Promise<DeviceRecord>
  update: (id: string, patch: DeviceUpdateInput) => Promise<DeviceRecord>
  remove: (id: string) => Promise<void>
}

function sortDevices(devices: DeviceRecord[]): DeviceRecord[] {
  return [...devices].sort((a, b) => b.updatedAt - a.updatedAt)
}

export const useDeviceStore = create<DeviceState>((set, get) => ({
  devices: [],
  loading: true,
  ready: false,
  error: null,

  applyMqttUpdate: (device) =>
    set((state) => {
      const exists = state.devices.some((item) => item.id === device.id)
      return {
        devices: sortDevices(
          exists
            ? state.devices.map((item) => (item.id === device.id ? device : item))
            : [device, ...state.devices]
        )
      }
    }),

  load: async (force = false) => {
    if (get().ready && !force) {
      return
    }

    set({ loading: true, error: null })
    try {
      const devices = await unwrap(window.nexus.devices.list())
      set({ devices: sortDevices(devices), loading: false, ready: true })
    } catch (error) {
      set({ loading: false, error: errorMessage(error) })
    }
  },

  create: async (input) => {
    set({ error: null })
    try {
      const device = await unwrap(window.nexus.devices.create(input))
      set((state) => ({ devices: sortDevices([device, ...state.devices]) }))
      return device
    } catch (error) {
      set({ error: errorMessage(error) })
      throw error
    }
  },

  update: async (id, patch) => {
    set({ error: null })
    try {
      const device = await unwrap(window.nexus.devices.update(id, patch))
      set((state) => ({
        devices: sortDevices(state.devices.map((item) => (item.id === id ? device : item)))
      }))
      return device
    } catch (error) {
      set({ error: errorMessage(error) })
      throw error
    }
  },

  remove: async (id) => {
    set({ error: null })
    try {
      await unwrap(window.nexus.devices.remove(id))
      set((state) => ({ devices: state.devices.filter((device) => device.id !== id) }))
    } catch (error) {
      set({ error: errorMessage(error) })
      throw error
    }
  }
}))
