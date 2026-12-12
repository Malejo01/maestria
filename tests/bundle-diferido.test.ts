/**
 * LS427 · Peso del cliente: lo grande que sólo se usa al abrir algo no viaja con la pantalla.
 * La revisión de cuestionario (`teacher-quiz-review`, ~63 KB de fuente) y la revisión en vivo
 * (que arrastra sus piezas) sólo se importan estático desde su propia ruta o desde el
 * envoltorio perezoso; todo lo demás las pide con `dynamic()`.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const RAIZ = join(__dirname, '..')

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) fuentes(ruta, salida)
    else if (/\.(tsx?|mts)$/.test(nombre) && !/\.test\./.test(nombre)) salida.push(ruta)
  }
  return salida
}

const TODAS = [...fuentes(join(RAIZ, 'components')), ...fuentes(join(RAIZ, 'app'))].map((f) => ({
  ruta: f.slice(RAIZ.length + 1).replace(/\\/g, '/'),
  src: readFileSync(f, 'utf8'),
}))

function importadoresEstaticos(modulo: string): string[] {
  const re = new RegExp(`^\\s*import\\s[^;]*from\\s+['"](@/components/${modulo}|\\.\\.?/${modulo})['"]`, 'm')
  return TODAS.filter((f) => re.test(f.src)).map((f) => f.ruta)
}

describe('LS427 · imports estáticos de lo que se abre a pedido', () => {
  it('teacher-quiz-review: sólo su ruta (revisar-tarea)y revisar-cuestionario (que cuelga de la revisión en vivo)', () => {
    const permitidos = ['components/docente/revisar-cuestionario.tsx', 'components/docente/revisar-tarea.tsx']
    expect(importadoresEstaticos('teacher-quiz-review').sort()).toEqual(permitidos)
  })

  it('revision-en-vivo: nadie la importa estática (el envoltorio la pide con dynamic)', () => {
    expect(importadoresEstaticos('docente/revision-en-vivo')).toEqual([])
  })

  it('revisar-cuestionario: sólo la revisión en vivo la importa estática', () => {
    expect(importadoresEstaticos('docente/revisar-cuestionario')).toEqual(['components/docente/revision-en-vivo.tsx'])
  })

  it('el envoltorio las baja con dynamic() y muestra un estado de carga con rol status', () => {
    const src = TODAS.find((f) => f.ruta === 'components/docente/revision-perezosa.tsx')!.src
    expect(src).toMatch(/dynamic\(\(\) => import\('@\/components\/teacher-quiz-review'\)/)
    expect(src).toMatch(/dynamic\(\(\) => import\('@\/components\/docente\/revision-en-vivo'\)/)
    expect(src.match(/role="status"/g)?.length).toBe(2)
  })
})
