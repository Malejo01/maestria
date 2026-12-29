import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TIPOS_DE_MAIL } from '@/lib/email/tipos'

/**
 * L48 (085): el CHECK de `mails_enviados.tipo` que deja la última migración tiene que aceptar todos los tipos que el código
 * reserva; si no, el INSERT falla con 23514 y ese mail no sale nunca.
 */
const scripts = join(process.cwd(), 'scripts')
const listas = (archivo: string) =>
  [...readFileSync(join(scripts, archivo), 'utf8').replace(/^--.*$/gm, '').matchAll(/tipo IN \(([^)]*)\)/g)].map((m) =>
    [...m[1].matchAll(/'([a-z0-9_]+)'/g)].map((t) => t[1]),
  )

/** Lo que acepta `reservarEnvio`: los tipos al docente y los sueltos de su firma (el compilador no deja pasar otros). */
function tiposDelCodigo(): string[] {
  const firma = /reservarEnvio\(userId: string, tipo: TipoDeMail([^,]*),/.exec(readFileSync(join(process.cwd(), 'lib', 'email', 'registro-server.ts'), 'utf8'))
  expect(firma, 'cambió la firma de reservarEnvio: actualizar este test').not.toBeNull()
  return [...TIPOS_DE_MAIL, ...[...firma![1].matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1])]
}

describe('mails_enviados.tipo', () => {
  const conLista = readdirSync(scripts).filter((f) => /^\d{3}-.*\.sql$/.test(f) && readFileSync(join(scripts, f), 'utf8').includes('mails_enviados') && listas(f).length > 0).sort()

  it('la última migración que define la lista es la 085', () => {
    expect(conLista.at(-1)).toBe('085-materia-en-el-registro-de-ia.sql')
  })

  it('acepta todos los tipos que usa el código', () => {
    const acepta = listas(conLista.at(-1)!).at(-1)!
    expect(tiposDelCodigo().filter((t) => !acepta.includes(t))).toEqual([])
  })

  it('no le saca ninguno a las anteriores', () => {
    const acepta = listas(conLista.at(-1)!).at(-1)!
    for (const anterior of conLista.slice(0, -1)) expect(listas(anterior).flat().filter((t) => !acepta.includes(t)), anterior).toEqual([])
  })
})
