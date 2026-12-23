import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
if (process.platform === 'win32') {
  const root = process.env.SystemRoot
  const framework = join(root, 'Microsoft.NET', 'Framework64', 'v4.0.30319')
  const metadata = join(root, 'System32', 'WinMetadata')
  execFileSync(
    join(framework, 'csc.exe'),
    [
      '/nologo',
      '/optimize+',
      '/out:build/NexusBle.exe',
      ...['Devices', 'Foundation', 'Storage'].map(
        (n) => '/reference:' + join(metadata, 'Windows.' + n + '.winmd')
      ),
      ...[
        'System.Runtime',
        'System.Runtime.WindowsRuntime',
        'System.Runtime.InteropServices.WindowsRuntime'
      ].map((n) => '/reference:' + join(framework, n + '.dll')),
      join('scripts', 'NexusBle.cs')
    ],
    { stdio: 'inherit' }
  )
}
