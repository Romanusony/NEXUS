import { app } from 'electron'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { pipeline } from 'node:stream/promises'
import type { AppUpdateInfo, AppUpdateProgress } from '@shared/types/ipc'
import { log } from '../core/logger'

const RELEASE_API = 'https://api.github.com/repos/Romanusony/NEXUS/releases/latest'
const RELEASE_PAGE = 'https://github.com/Romanusony/NEXUS/releases'
const MAX_INSTALLER_BYTES = 700 * 1024 * 1024
const REQUEST_TIMEOUT_MS = 20_000
const VERSION_PATTERN =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

interface GitHubAsset {
  name?: unknown
  size?: unknown
  browser_download_url?: unknown
  digest?: unknown
}

interface GitHubRelease {
  tag_name?: unknown
  draft?: unknown
  prerelease?: unknown
  body?: unknown
  html_url?: unknown
  assets?: unknown
}

interface ValidatedRelease extends AppUpdateInfo {
  downloadUrl: string
  digest: string | null
}

function parseVersion(version: string): { core: number[]; prerelease: string[] } | null {
  const match = VERSION_PATTERN.exec(version)
  if (!match) return null
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] ? match[4].split('.') : []
  }
}

function isNewerVersion(candidate: string, current: string): boolean {
  const next = parseVersion(candidate)
  const installed = parseVersion(current)
  if (!next || !installed) throw new Error('Le numéro de version reçu est invalide.')
  for (let index = 0; index < 3; index += 1) {
    if (next.core[index] !== installed.core[index])
      return next.core[index]! > installed.core[index]!
  }
  if (!next.prerelease.length) return installed.prerelease.length > 0
  if (!installed.prerelease.length) return false
  for (
    let index = 0;
    index < Math.max(next.prerelease.length, installed.prerelease.length);
    index += 1
  ) {
    const a = next.prerelease[index]
    const b = installed.prerelease[index]
    if (a === undefined) return false
    if (b === undefined) return true
    if (a === b) continue
    const aNumber = /^\d+$/.test(a) ? Number(a) : null
    const bNumber = /^\d+$/.test(b) ? Number(b) : null
    if (aNumber !== null && bNumber !== null) return aNumber > bNumber
    if (aNumber !== null) return false
    if (bNumber !== null) return true
    return a.localeCompare(b) > 0
  }
  return false
}

function releaseNotes(body: unknown): string[] {
  if (typeof body !== 'string') return []
  return body
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*(?:[-*+]\s+|\d+\.\s+)/, '')
        .replace(/[`*_>#]/g, '')
        .trim()
    )
    .filter((line) => line.length > 0 && line.length <= 280)
    .slice(0, 8)
}

export class UpdateService {
  private release: ValidatedRelease | null = null
  private downloading: Promise<void> | null = null

  async check(): Promise<AppUpdateInfo | null> {
    if (!app.isPackaged || process.platform !== 'win32')
      return null
    const response = await fetch(RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NEXUS-Updater' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      redirect: 'error'
    })
    if (!response.ok) throw new Error(`GitHub a répondu HTTP ${response.status}.`)
    const release = (await response.json()) as GitHubRelease
    if (release.draft === true || release.prerelease === true) return null
    if (typeof release.tag_name !== 'string')
      throw new Error('La release ne contient pas de version.')
    const version = release.tag_name.replace(/^v/i, '')
    if (!parseVersion(version))
      throw new Error('La release contient un numéro de version invalide.')
    if (!isNewerVersion(version, app.getVersion())) return null
    const assets = Array.isArray(release.assets) ? (release.assets as GitHubAsset[]) : []
    const expectedName = `nexus-${version}-setup.exe`
    const asset = assets.find((item) => item.name === expectedName)
    if (
      !asset ||
      typeof asset.browser_download_url !== 'string' ||
      typeof asset.size !== 'number'
    ) {
      throw new Error('L’installateur Windows de cette version est introuvable.')
    }
    const url = new URL(asset.browser_download_url)
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'github.com' ||
      url.pathname !== `/Romanusony/NEXUS/releases/download/${release.tag_name}/${expectedName}` ||
      asset.size <= 0 ||
      asset.size > MAX_INSTALLER_BYTES
    ) {
      throw new Error('Les informations de téléchargement de la release sont invalides.')
    }
    const digest =
      typeof asset.digest === 'string' && /^sha256:[a-f0-9]{64}$/i.test(asset.digest)
        ? asset.digest.slice('sha256:'.length).toLowerCase()
        : null
    let releaseUrl = `${RELEASE_PAGE}/latest`
    if (typeof release.html_url === 'string') {
      try {
        const parsedReleaseUrl = new URL(release.html_url)
        if (
          parsedReleaseUrl.protocol === 'https:' &&
          parsedReleaseUrl.hostname === 'github.com' &&
          parsedReleaseUrl.pathname.startsWith('/Romanusony/NEXUS/releases/tag/')
        ) {
          releaseUrl = parsedReleaseUrl.toString()
        }
      } catch {
        // Keep the known official releases page when metadata is malformed.
      }
    }
    const validated: ValidatedRelease = {
      version,
      currentVersion: app.getVersion(),
      notes: releaseNotes(release.body),
      releaseUrl,
      assetSize: asset.size,
      downloadUrl: url.toString(),
      digest
    }
    this.release = validated
    return {
      version: validated.version,
      currentVersion: validated.currentVersion,
      notes: validated.notes,
      releaseUrl: validated.releaseUrl,
      assetSize: validated.assetSize
    }
  }

  async downloadAndInstall(onProgress: (progress: AppUpdateProgress) => void): Promise<void> {
    if (this.downloading) return this.downloading
    if (!this.release) throw new Error('Vérifiez d’abord la disponibilité de la mise à jour.')
    if (!app.isPackaged || process.platform !== 'win32') {
      throw new Error(
        'La mise à jour automatique est disponible dans la version Windows installée.'
      )
    }
    const release = this.release
    this.downloading = this.downloadAndLaunch(release, onProgress).finally(() => {
      this.downloading = null
    })
    return this.downloading
  }

  private async downloadAndLaunch(
    release: ValidatedRelease,
    onProgress: (progress: AppUpdateProgress) => void
  ): Promise<void> {
    const directory = await mkdtemp(join(tmpdir(), 'nexus-update-'))
    const installerPath = join(directory, `nexus-${release.version}-setup.exe`)
    try {
      const response = await fetch(release.downloadUrl, {
        headers: { 'User-Agent': 'NEXUS-Updater' },
        signal: AbortSignal.timeout(10 * 60 * 1000),
        redirect: 'follow'
      })
      if (!response.ok || !response.body)
        throw new Error(`Téléchargement impossible (HTTP ${response.status}).`)
      const finalUrl = new URL(response.url)
      if (
        finalUrl.protocol !== 'https:' ||
        finalUrl.hostname !== 'release-assets.githubusercontent.com'
      ) {
        throw new Error('Le serveur de téléchargement n’est pas approuvé.')
      }
      const headerSize = Number(response.headers.get('content-length'))
      const total = Number.isFinite(headerSize) && headerSize > 0 ? headerSize : release.assetSize
      if (total > MAX_INSTALLER_BYTES)
        throw new Error('La taille de l’installateur dépasse la limite autorisée.')
      let transferred = 0
      const hash = createHash('sha256')
      const meter = new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          transferred += chunk.byteLength
          if (transferred > MAX_INSTALLER_BYTES || transferred > release.assetSize) {
            throw new Error('Le téléchargement dépasse la taille annoncée par GitHub.')
          }
          hash.update(chunk)
          onProgress({
            percent: Math.min(100, Math.round((transferred / total) * 100)),
            transferred,
            total
          })
          controller.enqueue(chunk)
        }
      })
      await pipeline(
        response.body.pipeThrough(meter),
        createWriteStream(installerPath, { flags: 'wx' })
      )
      if (transferred !== release.assetSize)
        throw new Error('La taille du fichier téléchargé ne correspond pas à la release.')
      if (release.digest && hash.digest('hex') !== release.digest) {
        throw new Error('La vérification SHA-256 de l’installateur a échoué.')
      }
      onProgress({ percent: 100, transferred, total })
      await new Promise<void>((resolve, reject) => {
        const installer = spawn(installerPath, ['/S', '--updated'], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true
        })
        installer.once('error', reject)
        installer.once('spawn', () => {
          installer.unref()
          log.info('Launching NEXUS update installer', { version: release.version })
          setTimeout(() => app.quit(), 300)
          resolve()
        })
      })
    } catch (error) {
      await rm(directory, { recursive: true, force: true }).catch(() => undefined)
      log.warn('NEXUS update failed', { version: release.version, error })
      throw error
    }
  }
}
