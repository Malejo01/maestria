/**
 * Prohibición de las clases de shadcn fuera de `components/ui/` (LS100, LS100b): `text-foreground`,
 * `text-muted-foreground`, `text-destructive`, `bg-foreground`, `border-foreground`, `text-primary-foreground`, `bg-muted`, `bg-destructive` y `border-destructive` son
 * roles del primitivo, no del sistema de diseño. En la app van `text-texto`, `text-texto-suave`, `text-flojo`,
 * `bg-texto`, `border-texto`, `text-texto-sobre-accion`, `bg-superficie-base` y `bg-flojo`/`border-flojo` (`--muted` vale `--superficie-base` y `--destructive` vale `--flojo`; tokens de app/tokens.css; en el sistema no hay rojo).
 *
 * Falla si aparecen en un archivo que no esté en `TODAVIA_CON_CLASES_VIEJAS` (vacía hoy: es una prohibición lisa) y
 * falla si un archivo de esa lista ya no tiene ninguna, así la lista solo puede achicarse.
 *
 * Las que tienen demasiados usos para migrarlas de una vez no se prohíben: van en `PENDIENTES` con el tope de archivos que las
 * usan hoy, y el test falla si ese número crece. Cuando migres una, bajá el tope; cuando llegue a 0, pasala a la prohibición.
 * Hoy está vacía.
 * Mismo enfoque léxico que tests/sistema-de-diseno.test.ts (los comentarios no cuentan).
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const CLASES_VIEJAS = /(?<![-\w])(?:text-foreground|text-muted-foreground|text-destructive|bg-foreground|border-foreground|text-primary-foreground|bg-muted|bg-destructive|border-destructive)(?![-\w])/
const PREFIJO = '(?<![-\\w])'
const FIN = '(?![-\\w])'

const TODAVIA_CON_CLASES_VIEJAS: string[] = [
  // Vacía desde LS96c: ningún archivo de la app usa ya las clases de shadcn.
]

/** Clases con muchos usos: no se prohíben todavía; tope de archivos que las usan hoy (medido en LS100b). */
const PENDIENTES: Record<string, number> = {
  // Vacía desde LS100d: `bg-destructive` y `border-destructive` pasaron a `bg-flojo` y `border-flojo`.
}

/** Los primitivos de shadcn son vendored: no se revisan. */
function archivosDe(ruta: string): string[] {
  const absoluta = join(RAIZ, ruta)
  if (statSync(absoluta).isFile()) return [ruta]
  return readdirSync(absoluta).flatMap((nombre) => archivosDe(join(ruta, nombre)))
}

const ARCHIVOS = ['app', 'components']
  .flatMap(archivosDe)
  // En Windows `join` devuelve barras invertidas.
  .map((ruta) => ruta.split('\\').join('/'))
  .filter((ruta) => /\.tsx?$/.test(ruta) && !/\.test\.tsx?$/.test(ruta) && !ruta.startsWith('components/ui/'))
  .sort()

function sinComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

const usaClasesViejas = (codigo: string) => CLASES_VIEJAS.test(sinComentarios(codigo))
const textos = new Map(ARCHIVOS.map((ruta) => [ruta, sinComentarios(leerFuente(join(RAIZ, ruta), 'utf8'))]))

describe('clases de shadcn fuera de components/ui/', () => {
  const con = ARCHIVOS.filter((ruta) => usaClasesViejas(textos.get(ruta) as string))

  it('el detector ve las clases (con variantes y opacidad) y no mira comentarios ni otros tokens', () => {
    for (const clase of ['text-foreground', 'text-muted-foreground', 'text-destructive', 'bg-foreground', 'border-foreground', 'text-primary-foreground', 'bg-muted', 'bg-destructive', 'border-destructive']) {
      expect(usaClasesViejas(`<p className="${clase}">`), clase).toBe(true)
      expect(usaClasesViejas(`<p className="hover:${clase}/80">`), `hover:${clase}`).toBe(true)
    }
    expect(usaClasesViejas('// antes: text-foreground\n<p className="text-texto">')).toBe(false)
    expect(usaClasesViejas('<p className="text-texto-suave text-foreground-x bg-foregroundx">')).toBe(false)
  })

  it('hay archivos que revisar (si esto da 0, el test no está mirando nada)', () => {
    expect(ARCHIVOS.length).toBeGreaterThan(100)
  })

  it('ningún archivo nuevo usa las clases viejas', () => {
    const nuevos = con.filter((ruta) => !TODAVIA_CON_CLASES_VIEJAS.includes(ruta))
    expect(nuevos, 'Usá los tokens del sistema; no agregues archivos a TODAVIA_CON_CLASES_VIEJAS').toEqual([])
  })

  it('todo archivo de la lista todavía las usa (si ya no, sacalo: la lista solo se achica)', () => {
    const migrados = TODAVIA_CON_CLASES_VIEJAS.filter((ruta) => !con.includes(ruta))
    expect(migrados, 'Ya no usan clases viejas: sacalos de TODAVIA_CON_CLASES_VIEJAS').toEqual([])
  })

  it.each(Object.entries(PENDIENTES))('%s: los archivos que la usan no crecen (tope %i)', (clase, tope) => {
    const patron = new RegExp(`${PREFIJO}${clase}${FIN}`)
    const usan = ARCHIVOS.filter((ruta) => patron.test(textos.get(ruta) as string))
    expect(usan.length, `Hoy la usan: ${usan.join(', ')}. Si migraste, bajá el tope de PENDIENTES.`).toBeLessThanOrEqual(tope)
  })
})
