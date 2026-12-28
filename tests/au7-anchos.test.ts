import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * AU7. Dos desbordes que mostraron los e2e: las columnas de «Quién falta» seguían
 * el ancho de la ventana y no el de la tarjeta, y la lista de «Mis tareas» tenía una
 * columna `auto` que crecía al contenido y empujaba 7 px de scroll a 360.
 */
const leer = (ruta: string) => readFileSync(join(__dirname, '..', ruta), 'utf8')

describe('AU7 · anchos', () => {
  const quienFalta = leer('components/docente/grupo/quien-falta.tsx')
  const misTareas = leer('components/docente/mis-tareas.tsx')

  it('«Quién falta» arma columnas por el ancho de su contenedor, no de la ventana', () => {
    expect(quienFalta).toContain('grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]')
    expect(quienFalta).not.toMatch(/(sm|md|lg|xl):grid-cols-/)
  })

  it('«Quién falta»: el nombre nunca queda en 0 (min-w-0, truncate y title)', () => {
    expect(quienFalta).toContain('min-w-0 flex-1 truncate')
    expect(quienFalta).toContain('title={a.nombre}')
  })

  it('«Mis tareas»: una sola columna fija en celular y min-w-0 en cada tarjeta', () => {
    expect(misTareas).toContain('<ul role="list" className="grid grid-cols-1 gap-3 lg:grid-cols-2">')
    expect(misTareas).toMatch(/<li (?:(?:key|data-tarea-id)=\{quiz\.id\} )?className=(?:"|\{cn\(')[^"']*min-w-0[^"']*break-words/)
  })
})
