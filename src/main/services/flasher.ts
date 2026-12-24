import { app, dialog } from 'electron'
import { spawn } from 'node:child_process'
import { randomUUID, createHash } from 'node:crypto'
import { basename, join } from 'node:path'
import { readFile, stat, writeFile, mkdtemp, rm } from 'node:fs/promises'
import type { RequestOf, FlashStatus } from '@shared/actions'
import { privateIP } from './remote'
const chips = new Map([
  [0, 'esp32'],
  [2, 'esp32s2'],
  [5, 'esp32c3'],
  [9, 'esp32s3'],
  [13, 'esp32c6']
])
export function inspectImage(buf: Buffer) {
  const chip = buf.length > 300 && chips.get(buf.readUInt16LE(12))
  if (!chip || buf[0] !== 0xe9 || !buf[1] || buf[1] > 16 || buf.readUInt32LE(32) !== 0xabcd5432)
    throw Error('Application ESP-IDF .bin non reconnue.')
  let p = 24,
    checksum = 0xef
  for (let i = 0; i < buf[1]; i++) {
    if (p + 8 > buf.length) throw Error('Segment absent')
    const len = buf.readUInt32LE(p + 4)
    p += 8
    if ((i === 0 && len < 256) || p + len > buf.length) throw Error('Segment tronqué')
    for (const v of buf.subarray(p, p + len)) checksum ^= v
    p += len
  }
  const end = (Math.floor(p / 16) + 1) * 16
  if (buf[end - 1] !== checksum) throw Error('Somme de contrôle incorrecte')
  if (buf[23] > 1 || end + (buf[23] === 1 ? 32 : 0) !== buf.length)
    throw Error('Image non standard ou taille incorrecte')
  if (
    buf[23] === 1 &&
    !createHash('sha256')
      .update(buf.subarray(0, end))
      .digest()
      .equals(buf.subarray(end, end + 32))
  )
    throw Error('Empreinte invalide')
  return chip
}
export function fits(table: Buffer, size: number) {
  for (let i = 0; i + 32 <= table.length && table.readUInt16LE(i) === 0x50aa; i += 32)
    if (
      table[i + 2] === 0 &&
      table[i + 3] === 0 &&
      table.readUInt32LE(i + 4) === 65536 &&
      table.readUInt32LE(i + 8) >= size &&
      !(table[i + 28] & 1)
    )
      return true
  return false
}
export class Flasher {
  private state: FlashStatus = { log: [], progress: 0, busy: false }
  private bin?: Buffer
  private log(text: string) {
    this.state.log.push(text.trim().slice(-800))
    this.state.log = this.state.log.slice(-100)
  }
  private tool(args: string[], dir: string) {
    const lib = join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'vendor/esptool')
    return new Promise<void>((resolve, reject) => {
      const child = spawn('python', ['-P', '-u', '-m', 'esptool', ...args], {
        cwd: dir,
        env: {
          ...process.env,
          PYTHONPATH: lib,
          PYTHONUTF8: '1',
          PYTHONDONTWRITEBYTECODE: '1',
          NO_COLOR: '1'
        },
        windowsHide: true,
        timeout: 180000
      })
      const output = (s: Buffer) => {
        const msg = s.toString()
        this.log(msg)
        if (args.includes('write-flash')) {
          const m = msg.match(/(\d{1,3})(?:\.\d+)?\s*%/)
          if (m) this.state.progress = Math.min(99, +m[1])
        }
      }
      child.stderr.on('data', output)
      child.stdout.on('data', output)
      child.on('error', reject)
      child.on('close', (code) =>
        code === 0
          ? resolve()
          : reject(Error('Échec esptool. Vérifiez Python 3.13, le port, la carte et le journal.'))
      )
    })
  }
  async run(q: RequestOf<'flash'>) {
    if (q.cmd === 'status') return this.state
    if (this.state.busy) throw Error('Opération en cours.')
    this.state.busy = true
    this.state.progress = 0
    try {
      if (q.cmd === 'import') {
        const path = (
          await dialog.showOpenDialog({
            properties: ['openFile'],
            filters: [{ name: 'Application ESP-IDF', extensions: ['bin'] }]
          })
        ).filePaths[0]
        if (!path) return this.state
        this.bin = undefined
        this.state = { log: [], busy: true, progress: 0 }
        if ((await stat(path)).size > 16 * 1024 * 1024) throw Error('Image trop volumineuse.')
        const bytes = await readFile(path)
        this.state.chip = inspectImage(bytes)
        this.bin = bytes
        this.state.ticket = randomUUID()
        this.state.file = basename(path)
        this.log(
          'Image vérifiée · ' +
            bytes.length +
            ' octets · SHA-256 ' +
            createHash('sha256').update(bytes).digest('hex')
        )
        return this.state
      }
      if (q.cmd !== 'probe' && (!this.bin || q.ticket !== this.state.ticket))
        throw Error('Réimportez une image valide.')
      const ota = q.cmd === 'ota'
      if (ota ? !q.ip || !privateIP(q.ip) || !q.token : !q.port)
        throw Error('Destination ou jeton manquant.')
      if (q.cmd !== 'probe') {
        const answer = await dialog.showMessageBox({
          type: 'warning',
          title: 'Écriture du firmware',
          message:
            'Écrire ' +
            this.state.file +
            ' (' +
            this.state.chip +
            ') sur ' +
            (ota ? q.ip : q.port) +
            ' ?',
          detail:
            'Utilisez uniquement une application de confiance adaptée à la carte. Une coupure peut rendre la carte inutilisable. Sauvegardez vos données.',
          buttons: ['Annuler', 'Écrire'],
          defaultId: 0,
          cancelId: 0
        })
        if (answer.response !== 1) return this.state
      }
      if (ota) {
        const url = 'https://' + q.ip + '/nexus/ota'
        const options = {
          headers: { Authorization: 'Bearer ' + q.token },
          redirect: 'error' as const,
          signal: AbortSignal.timeout(120000)
        }
        const check = await fetch(url, options)
        if (!check.ok) throw Error('OTA non disponible')
        const info = (await check.json()) as { chip: string; capacity: number }
        if (
          info.chip !== this.state.chip ||
          !Number.isInteger(info.capacity) ||
          info.capacity < this.bin!.length
        )
          throw Error('Carte ou partition OTA incompatible')
        this.state.progress = 15
        this.log('OTA compatible. Envoi…')
        const r = await fetch(url, {
          ...options,
          method: 'POST',
          headers: { ...options.headers, 'Content-Type': 'application/octet-stream' },
          body: new Uint8Array(this.bin!)
        })
        if (!r.ok || !((await r.json()) as { ok: boolean }).ok) throw Error('OTA non acquittée')
      } else {
        const dir = await mkdtemp(join(app.getPath('temp'), 'nexus-flash-'))
        try {
          if (q.cmd === 'probe') {
            await this.tool(['--port', q.port!, 'flash-id'], dir)
            return this.state
          }
          const args = ['--chip', this.state.chip!, '--port', q.port!]
          await this.tool([...args, 'read-flash', '0x8000', '0x1000', 'table.bin'], dir)
          if (!fits(await readFile(join(dir, 'table.bin')), this.bin!.length))
            throw Error('Partition factory non chiffrée à 0x10000 absente ou trop petite.')
          await writeFile(join(dir, 'app.bin'), this.bin!)
          await this.tool([...args, 'write-flash', '0x10000', 'app.bin'], dir)
        } finally {
          await rm(dir, { recursive: true, force: true })
        }
      }
      this.state.progress = 100
      this.log('Écriture terminée. Vérifiez le redémarrage.')
    } catch (e) {
      this.log(String(e))
    } finally {
      this.state.busy = false
    }
    return this.state
  }
}
