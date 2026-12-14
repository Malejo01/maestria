import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { leerFuente } from './lib/fuente'

/**
 * LS446 · Los formularios con cambios sin guardar usan `useCambiosSinGuardar` (hooks/use-cambios-sin-guardar.ts): el aviso al
 * cerrar la pestaña y el de los links de la app salen de un solo lugar. Dos cosas:
 *  1. los formularios que no se autoguardan lo usan (la lista de abajo);
 *  2. nadie más registra `beforeunload` por su cuenta, salvo lo que está en `PROPIOS` con su motivo.
 */
const RAIZ = join(__dirname, '..')

const USAN_EL_HOOK = [
  'components/docente/correcciones.tsx',
  'components/docente/compartir-informe.tsx',
  'components/docente/ficha-pedagogica.tsx',
  'components/teacher-subject-wizard.tsx',
  'components/teacher-quiz-review.tsx',
]

const PROPIOS: Record<string, string> = {
  'hooks/use-cambios-sin-guardar.ts': 'El hook compartido.',
  'components/docente/revision-en-vivo.tsx':
    'Se autoguarda (borrador con PATCH y keepalive al irse); su aviso es sólo para el tramo de generar sin borrador creado todavía.',
}

function fuentes(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (n === 'node_modules' || n.startsWith('.')) return []
    if (statSync(p).isDirectory()) return fuentes(p)
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : []
  })
}

describe('LS446 · avisos de cambios sin guardar', () => {
  it('los formularios que no se autoguardan usan el hook', () => {
    const sin = USAN_EL_HOOK.filter((rel) => !leerFuente(join(RAIZ, rel)).includes('useCambiosSinGuardar('))
    expect(sin).toEqual([])
  })

  it('nadie más escucha beforeunload por su cuenta', () => {
    const sueltos: string[] = []
    for (const dir of ['components', 'app', 'hooks', 'lib']) {
      for (const abs of fuentes(join(RAIZ, dir))) {
        const rel = abs.slice(RAIZ.length + 1).replace(/\\/g, '/')
        if (leerFuente(abs).includes("'beforeunload'") && !(rel in PROPIOS)) sueltos.push(rel)
      }
    }
    expect(sueltos).toEqual([])
  })

  it('las excepciones siguen escuchando beforeunload', () => {
    for (const rel of Object.keys(PROPIOS)) expect(leerFuente(join(RAIZ, rel)), rel).toContain("'beforeunload'")
  })
})
