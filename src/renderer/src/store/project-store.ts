import { create } from 'zustand'
import type { ProjectCreateInput, ProjectUpdateInput } from '@shared/schemas/project'
import type { ProjectTypeDefinition } from '@shared/schemas/project-type'
import type { ProjectExportResult, ProjectImportResult, ProjectRecord } from '@shared/types/project'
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
  }
}))
