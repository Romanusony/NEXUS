import { create } from 'zustand'
import type { ProjectCreateInput, ProjectUpdateInput } from '@shared/schemas/project'
import type { ProjectTypeDefinition } from '@shared/schemas/project-type'
import type { ProjectExportResult, ProjectImportResult, ProjectRecord, ProjectTypeExportResult, ProjectTypeImportResult } from '@shared/types/project'
import { errorMessage, unwrap } from '../lib/api'

interface ProjectState {
  projects: ProjectRecord[]
  types: ProjectTypeDefinition[]
  loading: boolean
  ready: boolean
  error: string | null
  load: (force?: boolean) => Promise<void>
  create: (input: ProjectCreateInput) => Promise<ProjectRecord>
  update: (id: string, patch: ProjectUpdateInput) => Promise<ProjectRecord>
  remove: (id: string) => Promise<void>
  importProject: () => Promise<ProjectImportResult>
  exportProject: (id: string) => Promise<ProjectExportResult>
  createType: (input: ProjectTypeDefinition) => Promise<ProjectTypeDefinition>
  updateType: (id: string, input: ProjectTypeDefinition) => Promise<ProjectTypeDefinition>
  removeType: (id: string) => Promise<void>
  duplicateType: (id: string) => Promise<ProjectTypeDefinition>
  importType: () => Promise<ProjectTypeImportResult>
  exportType: (id: string) => Promise<ProjectTypeExportResult>
}

function sortProjects(projects: ProjectRecord[]): ProjectRecord[] {
  return [...projects].sort((a, b) => b.updatedAt - a.updatedAt)
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  types: [],
  loading: true,
  ready: false,
  error: null,

  load: async (force = false) => {
    if (get().ready && !force) {
      return
    }

    set({ loading: true, error: null })
    try {
      const [projects, types] = await Promise.all([
        unwrap(window.nexus.projects.list()),
        unwrap(window.nexus.projects.types())
      ])
      set({ projects: sortProjects(projects), types, loading: false, ready: true })
    } catch (error) {
      set({ loading: false, error: errorMessage(error) })
    }
  },

  create: async (input) => {
    set({ error: null })
    try {
      const project = await unwrap(window.nexus.projects.create(input))
      set((state) => ({ projects: sortProjects([project, ...state.projects]) }))
      return project
    } catch (error) {
      set({ error: errorMessage(error) })
      throw error
    }
  },

  update: async (id, patch) => {
    set({ error: null })
    try {
      const project = await unwrap(window.nexus.projects.update(id, patch))
      set((state) => ({
        projects: sortProjects(state.projects.map((item) => (item.id === id ? project : item)))
      }))
      return project
    } catch (error) {
      set({ error: errorMessage(error) })
      throw error
    }
  },

  remove: async (id) => {
    set({ error: null })
    try {
      await unwrap(window.nexus.projects.remove(id))
      set((state) => ({
        projects: state.projects.filter((project) => project.id !== id)
      }))
    } catch (error) {
      set({ error: errorMessage(error) })
      throw error
    }
  },

  importProject: async () => {
    set({ error: null })
    try {
      const result = await unwrap(window.nexus.projects.importProject())
      if (result.imported && result.project) {
        const project = result.project
        set((state) => ({ projects: sortProjects([project, ...state.projects]) }))
      }
      return result
    } catch (error) {
      set({ error: errorMessage(error) })
      throw error
    }
  },

  exportProject: async (id) => {
    set({ error: null })
    try {
      return await unwrap(window.nexus.projects.exportProject(id))
    } catch (error) {
      set({ error: errorMessage(error) })
      throw error
    }
  },

  createType: async (input) => {
    set({ error: null })
    try {
      const type = await unwrap(window.nexus.projects.createType(input))
      set((state) => ({ types: [...state.types, type].sort((a, b) => a.name.localeCompare(b.name, 'fr')) }))
      return type
    } catch (error) {
      set({ error: errorMessage(error) }); throw error
    }
  },

  updateType: async (id, input) => {
    set({ error: null })
    try {
      const type = await unwrap(window.nexus.projects.updateType(id, input))
      set((state) => ({ types: state.types.map((t) => (t.id === id ? type : t)).sort((a, b) => a.name.localeCompare(b.name, 'fr')) }))
      return type
    } catch (error) {
      set({ error: errorMessage(error) }); throw error
    }
  },

  removeType: async (id) => {
    set({ error: null })
    try {
      await unwrap(window.nexus.projects.removeType(id))
      set((state) => ({ types: state.types.filter((t) => t.id !== id) }))
    } catch (error) {
      set({ error: errorMessage(error) }); throw error
    }
  },

  duplicateType: async (id) => {
    set({ error: null })
    try {
      const type = await unwrap(window.nexus.projects.duplicateType(id))
      set((state) => ({ types: [...state.types, type].sort((a, b) => a.name.localeCompare(b.name, 'fr')) }))
      return type
    } catch (error) {
      set({ error: errorMessage(error) }); throw error
    }
  },

  importType: async () => {
    set({ error: null })
    try {
      const result = await unwrap(window.nexus.projects.importType())
      if (result.imported && result.type) {
        const type = result.type
        set((state) => ({
          types: state.types.some((t) => t.id === type.id)
            ? state.types.map((t) => (t.id === type.id ? type : t))
            : [...state.types, type].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        }))
      }
      return result
    } catch (error) {
      set({ error: errorMessage(error) }); throw error
    }
  },

  exportType: async (id) => {
    set({ error: null })
    try {
      return await unwrap(window.nexus.projects.exportType(id))
    } catch (error) {
      set({ error: errorMessage(error) }); throw error
    }
  }
}))
