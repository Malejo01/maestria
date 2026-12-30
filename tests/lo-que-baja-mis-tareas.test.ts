import { existsSync, readFileSync, statSync } from 'node:fs'
import { posix } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * EQF2 · «Mis tareas» se abre en celulares lentos: no puede volver a bajar cómo se corrige una respuesta (fracciones, factorizaciones,
 * fórmulas) por importar una constante. Lo que hace falta vive en módulos sueltos: `formato-de-numero`, `cuenta-de-respuestas` y
 * `lista-de-tipos`. Mira los imports estáticos; los de solo tipos y los perezosos no bajan con la página.
 */
function archivo(desde: string, que: string): string | null {
  const base = que.startsWith('@/') ? que.slice(2) : que.startsWith('.') ? posix.join(posix.dirname(desde), que) : null
  if (!base) return null
  return ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((e) => base + e).find((f) => existsSync(f) && statSync(f).isFile()) ?? null
}

const soloTipos = (lista: string) => {
  const llaves = lista.match(/^\s*\{([^}]*)\}\s*$/)
  return !!llaves && llaves[1].split(',').map((x) => x.trim()).filter(Boolean).every((x) => x.startsWith('type '))
}

/** Cada archivo que baja con `entrada` y quién lo trajo. */
function loQueBaja(entrada: string): Map<string, string | null> {
  const trae = new Map<string, string | null>([[entrada, null]])
  for (const f of trae.keys()) {
    if (!/\.tsx?$/.test(f)) continue
    const fuente = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const m of fuente.matchAll(/^(?:import|export)\s+(?!type\b)([^'"]*?)from\s*['"]([^'"]+)['"]|^import\s*['"]([^'"]+)['"]/gm)) {
      if (m[1] && soloTipos(m[1])) continue
      const otro = archivo(f, m[2] ?? m[3])
      if (otro && !trae.has(otro)) trae.set(otro, f)
    }
  }
  return trae
}

const DE_CORREGIR = ['answer-grading', 'fraccion', 'factorizacion', 'numeric-answer', 'numeros', 'tipos-moodle', 'calculada', 'evaluar-formula'].map((m) => `lib/${m}.ts`)

describe('lo que baja «Mis tareas»', () => {
  it.each(['components/alumno/mis-aulas.tsx', 'components/caparazon/caparazon.tsx'])('%s no trae cómo se corrige', (entrada) => {
    const trae = loQueBaja(entrada)
    // Que el recorrido siga andando: el store sí baja.
    expect(trae.has('lib/store.ts')).toBe(true)
    expect(DE_CORREGIR.filter((m) => trae.has(m)).map((m) => `${m}, por ${trae.get(m)}`)).toEqual([])
  })
  it('el recorrido sabe encontrarlos: la tarea sí corrige', () => {
    const trae = loQueBaja('components/quiz-engine.tsx')
    expect(trae.has('lib/answer-grading.ts')).toBe(true)
    expect(trae.has('lib/fraccion.ts')).toBe(true)
  })
})
