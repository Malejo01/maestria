/**
 * CJ6 · Una prueba no mira «antes de tiempo». Después de `await waitFor(() => expect(<x>).toHaveBeenCalled…)`, la línea
 * siguiente no puede ser un `expect(screen.queryBy…)`, un `expect(container.innerHTML|textContent)` ni un
 * `expect(screen.getByRole('status'|'alert')…)` sin `await`: lo que se espera es la llamada, no que la pantalla ya la haya
 * recibido, y una negativa así pasa siempre sin probar nada. Lo correcto: `await vaciarPromesas()` antes de la negativa, o
 * `waitFor` / `findBy` en la positiva.
 *
 * Guardia angosta a propósito: no intenta adivinar nada más.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const SALTAR = new Set(['node_modules', '.next', '.git', '.claude', 'design-reference', 'qa-fixtures'])

function pruebas(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (SALTAR.has(nombre)) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) pruebas(ruta, salida)
    else if (/\.test\.tsx?$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

const ESPERA = /await\s+waitFor\(\s*\(\)\s*=>\s*expect\([^\n]*\)\s*\.(?:not\.)?toHaveBeenCalled/
const MIRA_ANTES =
  /^\s*expect\(\s*(?:screen\.queryBy|container\.(?:innerHTML|textContent)|screen\.getByRole\(\s*['"](?:status|alert)['"])/

/** Excepciones: «archivo:línea» → motivo. Solo con motivo. */
const EXCEPCIONES: Record<string, string> = {
  'components/autodidacta/compartir-con-el-docente.test.tsx:29': 'CI8 lo toca; se arregla al integrarlo',
  'components/autodidacta/compartir-con-el-docente.test.tsx:34': 'CI8 lo toca; se arregla al integrarlo',
}

export function hallazgos(texto: string): number[] {
  const lineas = texto.split('\n')
  const salida: number[] = []
  for (let i = 0; i < lineas.length - 1; i++) {
    if (!ESPERA.test(lineas[i])) continue
    let j = i + 1
    while (j < lineas.length && lineas[j].trim() === '') j++
    if (j < lineas.length && MIRA_ANTES.test(lineas[j])) salida.push(j + 1)
  }
  return salida
}

describe('CJ6 · las pruebas no miran antes de tiempo', () => {
  it('la guardia reconoce lo prohibido y deja pasar lo bueno', () => {
    const mal = "await waitFor(() => expect(f).toHaveBeenCalled())\nexpect(screen.queryByText('x')).toBeNull()"
    const bien = "await waitFor(() => expect(f).toHaveBeenCalled())\nawait vaciarPromesas()\nexpect(screen.queryByText('x')).toBeNull()"
    const estado = "await waitFor(() => expect(f).toHaveBeenCalled())\nexpect(screen.getByRole('status').textContent).toBe('x')"
    expect(hallazgos(mal)).toEqual([2])
    expect(hallazgos(estado)).toEqual([2])
    expect(hallazgos(bien)).toEqual([])
  })

  it('ninguna prueba afirma una pantalla justo después de esperar a un mock', () => {
    const malas: string[] = []
    for (const ruta of pruebas(RAIZ)) {
      const rel = relative(RAIZ, ruta).split(sep).join('/')
      if (rel === 'tests/esperas-en-tests.test.ts') continue
      for (const linea of hallazgos(readFileSync(ruta, 'utf8'))) {
        if (!EXCEPCIONES[`${rel}:${linea}`]) malas.push(`${rel}:${linea}`)
      }
    }
    expect(malas).toEqual([])
  })
})
