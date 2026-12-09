import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const bundle = join(process.cwd(), 'vendor', 'mosquitto')

// Le Mosquitto embarque est copie tel quel dans le paquet Electron.
// S'il manque une DLL, Windows echoue au demarrage avec STATUS_DLL_NOT_FOUND
// (0xC0000135) et NEXUS affiche « Mosquitto ne repond pas sur le port local ».
const requiredFiles = [
  'mosquitto.exe',
  'mosquitto_passwd.exe',
  'mosquitto_common.dll',
  'mosquitto_acl_file.dll',
  'mosquitto_password_file.dll',
  'cjson.dll',
  'libssl-3-x64.dll',
  'libcrypto-3-x64.dll',
  'libmicrohttpd-dll.dll',
  'pthreadVC3.dll',
  'sqlite3.dll'
]

describe('bundle Mosquitto', () => {
  it('contient les executables et DLL necessaires au demarrage du broker', () => {
    const missing = requiredFiles.filter((file) => !existsSync(join(bundle, file)))
    expect(missing).toEqual([])
  })
})
