import { z } from 'zod'
import { readFile, writeFile } from 'node:fs/promises'

type DialogApi = {
  BrowserWindow: { getFocusedWindow: () => Electron.BrowserWindow | null }
  dialog: {
    showSaveDialog: {
      (win: Electron.BrowserWindow, options: Electron.SaveDialogOptions): Promise<Electron.SaveDialogReturnValue>
      (options: Electron.SaveDialogOptions): Promise<Electron.SaveDialogReturnValue>
    }
    showOpenDialog: {
      (win: Electron.BrowserWindow, options: Electron.OpenDialogOptions): Promise<Electron.OpenDialogReturnValue>
      (options: Electron.OpenDialogOptions): Promise<Electron.OpenDialogReturnValue>
    }
  }
}

async function getElectronDialog(): Promise<DialogApi> {
  return (await import('electron')) as unknown as DialogApi
}
import {
  projectExportSchema,
  type ProjectCreateInput,
  type ProjectUpdateInput
} from '@shared/schemas/project'
import {
  projectTypeCreateSchema,
  projectTypeDefinitionSchema,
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
import { AppError } from '../core/errors'
import { log } from '../core/logger'
import type { NexusDatabase } from '../db/database'
import type { DeviceRepository } from '../repositories/device-repository'
import type { ProjectRepository } from '../repositories/project-repository'
import type { ProjectTypeRepository } from '../repositories/project-type-repository'
import type { DeviceService } from './device-service'

function slugify(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'projet'
  )
}

function uniqueTypeId(base: string, exists: (id: string) => boolean): string {
  const clean = slugify(base).slice(0, 45) || 'type-personnalise'
  let candidate = clean
  let n = 2
  while (exists(candidate)) {
    candidate = `${clean}-${n++}`.slice(0, 49)
  }
  return candidate
}

export class ProjectService {
  constructor(
    private readonly db: NexusDatabase,
    private readonly projects: ProjectRepository,
    private readonly devices: DeviceRepository,
    private readonly types: ProjectTypeRepository,
    private readonly deviceService: DeviceService
  ) {}

  listTypes(): ProjectTypeDefinition[] {
    return this.types.list()
  }

  createType(input: ProjectTypeDefinition): ProjectTypeDefinition {
    const parsed = projectTypeCreateSchema.parse(input)
    if (this.types.exists(parsed.id)) {
      throw new AppError('CONFLICT', 'Un type avec cet identifiant existe dÃƒÂ©jÃƒÂ .')
    }
    return this.types.create(parsed)
  }

  updateType(id: string, input: ProjectTypeDefinition): ProjectTypeDefinition {
    const parsed = projectTypeCreateSchema.parse(input)
    if (parsed.id !== id) {
      throw new AppError('VALIDATION_ERROR', "L'identifiant du type ne peut pas ÃƒÂªtre modifiÃƒÂ©.")
    }
    if (this.types.isBuiltin(id)) {
      throw new AppError('FORBIDDEN', 'Les types intÃƒÂ©grÃƒÂ©s ne sont pas modifiables. Dupliquez-les pour crÃƒÂ©er une variante.')
    }
    const updated = this.types.update(id, parsed)
    if (!updated) {
      throw new AppError('NOT_FOUND', 'Type de projet introuvable.')
    }
    return updated
  }

  deleteType(id: string): { deleted: boolean } {
    if (this.types.isBuiltin(id)) {
      throw new AppError('FORBIDDEN', 'Les types intÃƒÂ©grÃƒÂ©s ne peuvent pas ÃƒÂªtre supprimÃƒÂ©s.')
    }
    const used = this.projects.countByType(id)
    if (used > 0) {
      throw new AppError('CONFLICT', `Ce type est utilisÃƒÂ© par ${used} projet(s). Supprimez ou modifiez ces projets d'abord.`)
    }
    const deleted = this.types.delete(id)
    if (!deleted) {
      throw new AppError('NOT_FOUND', 'Type de projet introuvable.')
    }
    return { deleted: true }
  }

  duplicateType(id: string): ProjectTypeDefinition {
    const source = this.types.get(id)
    if (!source) {
      throw new AppError('NOT_FOUND', 'Type de projet introuvable.')
    }
    const copyId = uniqueTypeId(`${source.id}-copie`, (candidate) => this.types.exists(candidate))
    const copy: ProjectTypeDefinition = {
      ...source,
      id: copyId,
      name: `${source.name} (copie)`.slice(0, 60),
      page: 'generic',
      version: 1
    }
    return this.types.create(projectTypeCreateSchema.parse(copy))
  }

  async exportType(id: string): Promise<ProjectTypeExportResult> {
    const definition = this.types.get(id)
    if (!definition) {
      throw new AppError('NOT_FOUND', 'Type de projet introuvable.')
    }
    const { BrowserWindow, dialog } = await getElectronDialog()
    const window = BrowserWindow.getFocusedWindow()
    const options: Electron.SaveDialogOptions = {
      title: 'Exporter le type de projet',
      defaultPath: `${slugify(definition.name)}.nexus-type.json`,
      filters: [{ name: 'Type NEXUS', extensions: ['json'] }]
    }
    const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) {
      return { exported: false, path: null }
    }
    const bundle = {
      format: 'nexus-project-type' as const,
      version: 1 as const,
      exportedAt: Date.now(),
      type: definition
    }
    await writeFile(result.filePath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8')
    log.info('Project type exported', { id })
    return { exported: true, path: result.filePath }
  }

  async importType(): Promise<ProjectTypeImportResult> {
    const { BrowserWindow, dialog } = await getElectronDialog()
    const window = BrowserWindow.getFocusedWindow()
    const options: Electron.OpenDialogOptions = {
      title: 'Importer un type de projet',
      properties: ['openFile'],
      filters: [{ name: 'Type NEXUS', extensions: ['json'] }]
    }
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) {
      return { imported: false, type: null }
    }
    const filePath = result.filePaths[0]
    if (!filePath) return { imported: false, type: null }

    let raw: string
    try {
      raw = await readFile(filePath, 'utf8')
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Le fichier sÃƒÂ©lectionnÃƒÂ© est illisible.')
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(raw)
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Le fichier ne contient pas un JSON valide.')
    }

    const bundleSchema = z.object({
      format: z.literal('nexus-project-type'),
      version: z.literal(1),
      exportedAt: z.number().int().nonnegative(),
      type: projectTypeDefinitionSchema
    }).strict()

    const bundle = bundleSchema.parse(parsedJson)
    let definition = projectTypeCreateSchema.parse(bundle.type)
    if (this.types.isBuiltin(definition.id) || this.types.exists(definition.id)) {
      definition = { ...definition, id: uniqueTypeId(definition.id, (id) => this.types.exists(id) || this.types.isBuiltin(id)), page: 'generic' }
    }
    const created = this.types.create(definition)
    log.info('Project type imported', { id: created.id })
    return { imported: true, type: created }
  }

  list(): ProjectRecord[] {
    return this.projects.list()
  }

  getDetail(id: string): ProjectDetail {
    const project = this.projects.get(id)
    if (!project) {
      throw new AppError('NOT_FOUND', 'Projet introuvable.')
    }

    return { project, devices: this.devices.listByProject(id) }
  }

  create(input: ProjectCreateInput): ProjectRecord {
    if (!this.types.exists(input.typeId)) {
      throw new AppError('VALIDATION_ERROR', 'Type de projet inconnu.')
    }

    return this.projects.create({
      typeId: input.typeId,
      name: input.name,
      description: input.description,
      icon: input.icon,
      config: {}
    })
  }

  update(id: string, patch: ProjectUpdateInput): ProjectRecord {
    const updated = this.projects.update(id, patch)
    if (!updated) {
      throw new AppError('NOT_FOUND', 'Projet introuvable.')
    }
    return updated
  }

  delete(id: string): { deleted: boolean } {
    const deleted = this.projects.delete(id)
    if (!deleted) {
      throw new AppError('NOT_FOUND', 'Projet introuvable.')
    }
    return { deleted }
  }

  async exportProject(id: string): Promise<ProjectExportResult> {
    const detail = this.getDetail(id)
    const { BrowserWindow, dialog } = await getElectronDialog()
    const window = BrowserWindow.getFocusedWindow()
    const options: Electron.SaveDialogOptions = {
      title: 'Exporter le projet',
      defaultPath: `${slugify(detail.project.name)}.nexus.json`,
      filters: [{ name: 'Projet NEXUS', extensions: ['json'] }]
    }

    const result = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options)

    if (result.canceled || !result.filePath) {
      return { exported: false, path: null }
    }

    const bundle = projectExportSchema.parse({
      format: 'nexus-project',
      version: 1,
      exportedAt: Date.now(),
      project: {
        name: detail.project.name,
        typeId: detail.project.typeId,
        description: detail.project.description,
        icon: detail.project.icon,
        config: detail.project.config
      },
      devices: detail.devices.map((device) => ({
        name: device.name,
        mqttClientId: device.mqttClientId,
        ip: device.ip ?? '',
        mac: device.mac ?? '',
        model: device.model ?? '',
        firmware: device.firmware ?? ''
      }))
    })

    await writeFile(result.filePath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8')
    log.info('Project exported', { id, devices: detail.devices.length })

    return { exported: true, path: result.filePath }
  }

  async importProject(): Promise<ProjectImportResult> {
    const { BrowserWindow, dialog } = await getElectronDialog()
    const window = BrowserWindow.getFocusedWindow()
    const options: Electron.OpenDialogOptions = {
      title: 'Importer un projet',
      properties: ['openFile'],
      filters: [{ name: 'Projet NEXUS', extensions: ['json'] }]
    }

    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)

    if (result.canceled || result.filePaths.length === 0) {
      return { imported: false, project: null }
    }

    const filePath = result.filePaths[0]
    if (!filePath) {
      return { imported: false, project: null }
    }

    let raw: string
    try {
      raw = await readFile(filePath, 'utf8')
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Le fichier sÃƒÂ©lectionnÃƒÂ© est illisible.')
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(raw)
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Le fichier ne contient pas un JSON valide.')
    }

    const bundle = projectExportSchema.parse(parsedJson)

    // Un type inconnu (version plus rÃƒÂ©cente ou type personnalisÃƒÂ© absent de ce
    // poste) ne doit pas bloquer l'import : on retombe sur le type gÃƒÂ©nÃƒÂ©rique.
    let typeId = bundle.project.typeId
    if (!this.types.exists(typeId)) {
      typeId = 'generic-sensor'
      if (!this.types.exists(typeId)) {
        throw new AppError('VALIDATION_ERROR', "Aucun type de projet compatible n'est installÃƒÂ©.")
      }
      log.warn('Imported project type fallback to generic-sensor', {
        requested: bundle.project.typeId
      })
    }

    const created = this.db.transaction(() => {
      const project = this.projects.create({
        typeId,
        name: bundle.project.name,
        description: bundle.project.description,
        icon: bundle.project.icon,
        config: bundle.project.config
      })

      for (const device of bundle.devices) {
        this.deviceService.create(
          {
            name: device.name,
            projectId: project.id,
            transport: 'mqtt',
            mqttClientId: device.mqttClientId,
            serialPort: '',
            serialBaud: 115200,
            ip: device.ip,
            mac: device.mac,
            model: device.model,
            firmware: device.firmware
          },
          { allowDuplicateClientId: true }
        )
      }

      return project
    })

    log.info('Project imported', { id: created.id, devices: bundle.devices.length })

    return { imported: true, project: this.projects.get(created.id) ?? created }
  }
}
