import { IPC_CHANNELS } from '@shared/constants/channels'
import {
  projectCreateSchema,
  projectIdSchema,
  projectUpdateEnvelopeSchema,
  type ProjectCreateInput,
  type ProjectUpdateInput
} from '@shared/schemas/project'
import type { ProjectTypeDefinition } from '@shared/schemas/project-type'
import type {
  ProjectDetail,
  ProjectExportResult,
  ProjectImportResult,
  ProjectRecord
} from '@shared/types/project'
import { handle } from '../handle'
import type { ProjectService } from '../../services/project-service'

export function registerProjectHandlers(projects: ProjectService): void {
  handle<undefined, ProjectTypeDefinition[]>(IPC_CHANNELS.PROJECT_TYPES_LIST, null, () =>
    projects.listTypes()
  )

  handle<undefined, ProjectRecord[]>(IPC_CHANNELS.PROJECTS_LIST, null, () => projects.list())

  handle<{ id: string }, ProjectDetail>(IPC_CHANNELS.PROJECTS_GET, projectIdSchema, ({ id }) =>
    projects.getDetail(id)
  )

  handle<ProjectCreateInput, ProjectRecord>(
    IPC_CHANNELS.PROJECTS_CREATE,
    projectCreateSchema,
    (input) => projects.create(input)
  )

  handle<{ id: string; patch: ProjectUpdateInput }, ProjectRecord>(
    IPC_CHANNELS.PROJECTS_UPDATE,
    projectUpdateEnvelopeSchema,
    ({ id, patch }) => projects.update(id, patch)
  )

  handle<{ id: string }, { deleted: boolean }>(
    IPC_CHANNELS.PROJECTS_DELETE,
    projectIdSchema,
    ({ id }) => projects.delete(id)
  )

  handle<{ id: string }, ProjectExportResult>(
    IPC_CHANNELS.PROJECTS_EXPORT,
    projectIdSchema,
    ({ id }) => projects.exportProject(id)
  )

  handle<undefined, ProjectImportResult>(IPC_CHANNELS.PROJECTS_IMPORT, null, () =>
    projects.importProject()
  )
}
