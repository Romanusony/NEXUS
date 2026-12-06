import { readFile, writeFile } from 'node:fs/promises'
import { BrowserWindow, dialog } from 'electron'
import {
  projectExportSchema,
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
      throw new AppError('VALIDATION_ERROR', 'Le fichier sélectionné est illisible.')
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(raw)
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Le fichier ne contient pas un JSON valide.')
    }

    const bundle = projectExportSchema.parse(parsedJson)

    // Un type inconnu (version plus récente ou type personnalisé absent de ce
    // poste) ne doit pas bloquer l'import : on retombe sur le type générique.
    let typeId = bundle.project.typeId
    if (!this.types.exists(typeId)) {
      typeId = 'generic-sensor'
      if (!this.types.exists(typeId)) {
        throw new AppError('VALIDATION_ERROR', 'Aucun type de projet compatible n’est installé.')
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
