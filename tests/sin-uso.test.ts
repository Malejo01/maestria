import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, dirname, relative, resolve } from 'node:path'

/**
 * Guardia de LS437: un archivo de `components/`, `lib/` o `hooks/` que nadie
 * importa es código que se pudre sin que nadie lo note. Este test falla si
 * aparece uno nuevo.
 *
 * «Nadie lo importa» quiere decir: ningún archivo que no sea un test lo
 * importa (ni `app/`, ni `scripts/`, ni `e2e/`, ni la raíz, ni otro archivo de
 * `components/`, `lib/`, `hooks/`). Un test que importa al archivo no lo salva:
 * el test también se borra con él.
 *
 * Los que quedan a propósito están en `CON_MOTIVO`, cada uno con su razón. Si
 * un archivo de la lista deja de ser huérfano, el test también falla: la lista
 * no puede quedar con entradas viejas.
 */
const RAIZ = process.cwd()
const CARPETAS_A_REVISAR = ['components', 'lib', 'hooks']
const CARPETAS_QUE_IMPORTAN = ['app', 'components', 'lib', 'hooks', 'scripts', 'e2e', 'tests']
const EXTENSIONES = ['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx']
const IGNORAR = new Set(['node_modules', '.next', '.git', '.claude', 'docs', 'public', 'content'])

/** Huérfanos que se quedan, con el motivo. */
export const CON_MOTIVO: Record<string, string> = {
  'lib/programas-compartidos-banco-reposicion.ts':
    'L12.4: la parte pura de la reposición del banco, apagada a propósito y sin ejecutor hasta que Mauro decida prenderla (docs/diseno/reposicion-banco-programa.md). Tiene test propio.',
  'lib/question-migration.ts':
    'Compatibilidad con datos anteriores a la migración 013 (CLAUDE.md: «no lo limpies sin mirar»). Tiene test propio.',
  'lib/pregunta-alumno.ejemplos.ts':
    'Conjunto de ejemplos de las respuestas al alumno: lo importan ocho tests. Es un fixture que vive en lib/.',
}

function archivos(dir: string, salida: string[] = []): string[] {
  if (!existsSync(dir)) return salida
  for (const nombre of readdirSync(dir)) {
    if (IGNORAR.has(nombre)) continue
    const completo = join(dir, nombre)
    if (statSync(completo).isDirectory()) archivos(completo, salida)
    else if (EXTENSIONES.some((e) => nombre.endsWith(e)) && !nombre.endsWith('.d.ts')) salida.push(completo)
  }
  return salida
}

const rel = (f: string) => relative(RAIZ, f).replace(/\\/g, '/')
const esTest = (f: string) => /\.test\.(ts|tsx)$/.test(f) || f.startsWith('tests/') || f.startsWith('e2e/')

const PATRONES = [
  /\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\bvi\.(?:mock|doMock|unmock|importActual|importMock)\(\s*['"]([^'"]+)['"]/g,
]

export function especificadores(texto: string): string[] {
  const salida: string[] = []
  for (const patron of PATRONES) {
    for (const m of texto.matchAll(patron)) salida.push(m[1])
  }
  return salida
}

export function resolver(desde: string, especificador: string, existe: (p: string) => boolean): string | null {
  let base: string
  if (especificador.startsWith('@/')) base = resolve(RAIZ, especificador.slice(2))
  else if (especificador.startsWith('.')) base = resolve(dirname(desde), especificador)
  else return null
  const candidatos = [base, ...EXTENSIONES.map((e) => base + e), ...EXTENSIONES.map((e) => join(base, 'index' + e))]
  return candidatos.find((c) => existe(c)) ?? null
}

const esArchivo = (p: string) => existsSync(p) && statSync(p).isFile()

function huerfanos(): string[] {
  const revisar = CARPETAS_A_REVISAR.flatMap((c) => archivos(join(RAIZ, c))).filter((f) => !esTest(rel(f)))
  const quienImporta = [
    ...CARPETAS_QUE_IMPORTAN.flatMap((c) => archivos(join(RAIZ, c))),
    // Archivos sueltos de la raíz (proxy.ts, next.config, instrumentation…).
    ...readdirSync(RAIZ)
      .filter((n) => EXTENSIONES.some((e) => n.endsWith(e)))
      .map((n) => join(RAIZ, n)),
  ].filter((f) => !esTest(rel(f)))
  const importados = new Set<string>()
  for (const f of quienImporta) {
    const texto = readFileSync(f, 'utf8')
    for (const e of especificadores(texto)) {
      const destino = resolver(f, e, esArchivo)
      if (destino && destino !== f) importados.add(rel(destino))
    }
  }
  return revisar.map(rel).filter((f) => !importados.has(f)).sort()
}

describe('LS437 · archivos de components/, lib/ y hooks/ que nadie importa', () => {
  const sinImportador = huerfanos()

  it('no aparece un archivo huérfano nuevo', () => {
    const nuevos = sinImportador.filter((f) => !(f in CON_MOTIVO))
    expect(
      nuevos,
      `Sin importador y sin motivo: ${nuevos.join(', ')}. Importalo, borralo, o anotalo en CON_MOTIVO con la razón.`,
    ).toEqual([])
  })

  it('la lista con motivo no guarda entradas viejas', () => {
    const viejas = Object.keys(CON_MOTIVO).filter((f) => !sinImportador.includes(f))
    expect(viejas, `Ya tienen importador o ya no existen: ${viejas.join(', ')}. Sacalos de CON_MOTIVO.`).toEqual([])
  })

  it('cada entrada de la lista tiene su motivo escrito', () => {
    for (const [archivo, motivo] of Object.entries(CON_MOTIVO)) {
      expect(motivo.length, archivo).toBeGreaterThan(20)
    }
  })

  it('detecta los cuatro modos de importar y resuelve @/ y relativos', () => {
    const texto = [
      "import a from '@/lib/a'",
      "export { b } from './b'",
      "const c = await import('../c')",
      "const d = require('./d')",
      "vi.mock('@/lib/e', () => ({}))",
      "import './efecto'",
    ].join('\n')
    expect(especificadores(texto).sort()).toEqual(['../c', './b', './d', './efecto', '@/lib/a', '@/lib/e'].sort())
    const existe = (p: string) => p.replace(/\\/g, '/').endsWith('/lib/a/index.ts')
    expect(resolver(join(RAIZ, 'app/x.ts'), '@/lib/a', existe)).toContain('index.ts')
    expect(resolver(join(RAIZ, 'app/x.ts'), 'react', existe)).toBeNull()
  })
})
