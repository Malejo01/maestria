import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * LS449 · Guardia: el título o la descripción de un `toast({ … })` no se escriben con un literal en el componente; vienen de
 * `lib/textos.ts`. La lista de abajo son los avisos de ERROR que todavía tienen literales: cada archivo tiene un tope que solo
 * puede bajar (si se arregla uno, el test pide bajar el tope), y ningún archivo nuevo entra.
 */
const RAIZ = process.cwd()
const CARPETAS = ['app', 'components', 'hooks']

const CON_LITERALES_DE_ERROR: Record<string, { tope: number; motivo: string }> = {
  'components/alumno/mis-aulas.tsx': { tope: 1, motivo: 'error de abrir: pendiente de pasar a textos (el de unirse ya salió, LS487)' },
  'components/results-screen.tsx': { tope: 4, motivo: 'error al armar el cuestionario nuevo' },
  'components/subject-content.tsx': { tope: 6, motivo: 'errores de cantidad, generación y exportación' },
  'components/docente/use-panel-docente.ts': { tope: 1, motivo: 'error al exportar a Moodle' },
  'components/explanation-modal.tsx': { tope: 1, motivo: 'error al armar la revancha' },
  'components/teacher-quiz-review.tsx': { tope: 4, motivo: 'errores de regenerar y guardar' },
}

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) return nombre === 'node_modules' ? [] : archivos(ruta)
    return /\.(ts|tsx)$/.test(nombre) && !/\.test\.tsx?$/.test(nombre) ? [ruta] : []
  })
}

/** Cuenta (de forma aproximada: un literal directo o tras un `?`) los `title:` y `description:` con literal (comilla o acento grave) dentro de un `toast({ … })`. */
function literalesEnToasts(codigo: string): number {
  let n = 0
  for (const m of codigo.matchAll(/toast\(\{/g)) {
    let prof = 1
    let i = (m.index ?? 0) + m[0].length
    const inicio = i
    while (i < codigo.length && prof > 0) {
      const c = codigo[i]
      if (c === '{') prof++
      else if (c === '}') prof--
      i++
    }
    const cuerpo = codigo.slice(inicio, i - 1)
    n += [...cuerpo.matchAll(/\b(?:title|description):\s*(?:['"`]|[^,\n]*\?\s*['"`])/g)].length
  }
  return n
}

describe('LS449 · los avisos (toast) salen de lib/textos.ts', () => {
  const cuentas = CARPETAS.flatMap((c) => archivos(join(RAIZ, c))).map((ruta) => ({
    archivo: relative(RAIZ, ruta).replace(/\\/g, '/'),
    n: literalesEnToasts(readFileSync(ruta, 'utf8')),
  }))

  it('ningún archivo fuera de la lista tiene títulos o descripciones literales en un toast', () => {
    const sobran = cuentas.filter((c) => c.n > 0 && !CON_LITERALES_DE_ERROR[c.archivo]).map((c) => `${c.archivo}: ${c.n}`)
    expect(sobran).toEqual([])
  })

  it('los de la lista no suben, y si bajan hay que bajar el tope', () => {
    for (const [archivo, { tope }] of Object.entries(CON_LITERALES_DE_ERROR)) {
      const n = cuentas.find((c) => c.archivo === archivo)?.n ?? 0
      expect({ archivo, n }).toEqual({ archivo, n: tope })
    }
  })

  it('la lista dice el motivo de cada archivo', () => {
    for (const { motivo } of Object.values(CON_LITERALES_DE_ERROR)) expect(motivo.length).toBeGreaterThan(10)
  })
})
