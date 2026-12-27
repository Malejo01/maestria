import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * EQC14.1 · El alumno no baja lo que no usa: desde «Mis tareas» y desde el caparazón no se llega, por `import`
 * estático, al armador de varios temas ni a lo que es sólo del docente. Con `import()` sí (se baja al usarlo).
 */
const raiz = path.resolve(__dirname, '..')

function resolver(desde: string, id: string): string | null {
  const base = id.startsWith('@/') ? path.join(raiz, id.slice(2)) : id.startsWith('.') ? path.resolve(path.dirname(desde), id) : null
  if (!base) return null
  return ['.ts', '.tsx', '/index.ts', '/index.tsx', ''].map((e) => base + e).find((p) => /\.tsx?$/.test(p) && existsSync(p)) ?? null
}

/** Los `import` y `export … from` estáticos, sin los que son solo de tipos. Con el analizador y no con una expresión: un comentario adentro la esquivaba. */
function estaticos(archivo: string, fuente: string): string[] {
  return ts.createSourceFile(archivo, fuente, ts.ScriptTarget.Latest).statements.flatMap((s) => {
    if (ts.isImportDeclaration(s) && s.importClause?.isTypeOnly) return []
    if (ts.isExportDeclaration(s) && s.isTypeOnly) return []
    if ((ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) && s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier)) return [s.moduleSpecifier.text]
    return []
  })
}

/** Los módulos (propios y paquetes) a los que se llega desde una entrada. */
function alcanza(entrada: string): Set<string> {
  const vistos = new Set<string>()
  const cola = [path.join(raiz, entrada)]
  while (cola.length) {
    const archivo = cola.pop()!
    const fuente = readFileSync(archivo, 'utf8')
    for (const id of estaticos(archivo, fuente)) {
      const destino = resolver(archivo, id)
      const nombre = destino ? path.relative(raiz, destino).replaceAll('\\', '/') : id
      if (vistos.has(nombre)) continue
      vistos.add(nombre)
      if (destino) cola.push(destino)
    }
  }
  return vistos
}

const SOLO_AL_USARLO = [
  'components/subject-content.tsx',
  'components/docente/banco-de-preguntas.tsx',
  'components/caparazon/buscador-de-la-barra.tsx',
  'components/docente/demo-guiada.tsx',
  'components/docente/materia-de-ejemplo.tsx',
  'lib/materias-de-ejemplo.ts',
  'components/sistema/recorrido.tsx',
  'lib/como-hago.ts',
]

describe.each(['components/alumno/mis-aulas.tsx', 'components/caparazon/caparazon.tsx'])('%s', (entrada) => {
  const modulos = alcanza(entrada)

  it('recorre de verdad sus import', () => {
    expect(modulos.has('lib/textos.ts')).toBe(true)
  })

  it('no arrastra lo que se usa aparte', () => {
    expect(SOLO_AL_USARLO.filter((m) => modulos.has(m))).toEqual([])
  })

  it('no arrastra zod', () => {
    expect(modulos.has('zod')).toBe(false)
  })
})
