/** El respaldo de GitHub avisa abriendo un issue: sin `issues: write` ese aviso da 403 y la falla pasa en silencio. */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const flujo = readFileSync(path.resolve(__dirname, '..', '.github', 'workflows', 'backup.yml'), 'utf8').replace(/\r\n/g, '\n')

describe('backup.yml · el aviso de que falló', () => {
  it('abre un issue si falla la corrida programada', () => {
    expect(flujo).toMatch(/if: failure\(\) && github\.event_name == 'schedule'/)
    expect(flujo).toContain('github.rest.issues.create(')
  })

  it('tiene permiso para abrirlo y para leer el repo', () => {
    const permisos = /^permissions:\n((?: {2}.+\n)+)/m.exec(flujo)?.[1] ?? ''
    expect(permisos).toContain('  issues: write')
    expect(permisos).toContain('  contents: read')
  })
})
