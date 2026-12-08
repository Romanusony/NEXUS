import { IPC_CHANNELS } from '@shared/constants/channels'
import {
  projectCreateSchema,
  projectIdSchema,
  projectUpdateEnvelopeSchema,
  type ProjectCreateInput,
  type ProjectUpdateInput
} from '@shared/schemas/project'
import {
  projectTypeCreateSchema,
  type ProjectTypeDefinition
} from '@shared/schemas/project-type'
import type {
  ProjectDetail,
  ProjectExportResult,
  ProjectImportResult,
  ProjectRecord,
  ProjectTypeExportResult,
  ProjectTypeImportResult
} from '@shared/types/project'
import { z } from 'zod'
import { handle } from '../handle'
import type { ProjectService } from '../../services/project-service'

const typeIdSchema = z.object({ id: z.string().trim().min(1).max(60) }).strict()
const typeUpdateSchema = z
  .object({ id: z.string().trim().min(1).max(60), definition: projectTypeCreateSchema })
  .strict()

export function registerProjectHandlers(projects: ProjectService): void {
  handle<undefined, ProjectTypeDefinition[]>(IPC_CHANNELS.PROJECT_TYPES_LIST, null, () =>
    projects.listTypes()
  )

  handle<ProjectTypeDefinition, ProjectTypeDefinition>(
    IPC_CHANNELS.PROJECT_TYPES_CREATE,
    projectTypeCreateSchema,
    (input) => projects.createType(input)
  )

  handle<{ id: string; definition: ProjectTypeDefinition }, ProjectTypeDefinition>(
    IPC_CHANNELS.PROJECT_TYPES_UPDATE,
    typeUpdateSchema,
    ({ id, definition }) => projects.updateType(id, definition)
  )

  handle<{ id: string }, { deleted: boolean }>(
    IPC_CHANNELS.PROJECT_TYPES_DELETE,
    typeIdSchema,
    ({ id }) => projects.deleteType(id)
  )

  handle<{ id: string }, ProjectTypeDefinition>(
    IPC_CHANNELS.PROJECT_TYPES_DUPLICATE,
    typeIdSchema,
    ({ id }) => projects.duplicateType(id)
  )

  handle<{ id: string }, ProjectTypeExportResult>(
    IPC_CHANNELS.PROJECT_TYPES_EXPORT,
    typeIdSchema,
    ({ id }) => projects.exportType(id)
  )

  handle<undefined, ProjectTypeImportResult>(IPC_CHANNELS.PROJECT_TYPES_IMPORT, null, () =>
    projects.importType()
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
