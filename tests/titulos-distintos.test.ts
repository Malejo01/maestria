/**
 * LS469 · WCAG 2.4.2: el título de la pestaña dice dónde estás. LS364 ya exige que toda `page.tsx` tenga uno propio; acá se exige
 * además que (1) dos pantallas distintas no se llamen igual (con «Imprimir» en las cuatro hojas, o «Invitación» para la de un
 * alumno y la de una institución, el lector de pantalla no distingue una de otra), salvo excepción con motivo, y (2) en una
 * pantalla pública (entrada, link de grupo, informe, ayuda…) el título es de texto fijo: ningún nombre de persona o de grupo.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TITULOS } from '@/lib/textos'

const RAIZ = join(__dirname, '..')
const rel = (r: string) => relative(RAIZ, r).split(sep).join('/')

function paginas(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) paginas(ruta, salida)
    else if (n === 'page.tsx') salida.push(rel(ruta))
  }
  return salida
}

/** El título fijo que una página toma de `TITULOS` (`title: TIT.banco`); null si lo arma de otra forma (función, texto propio). */
export function tituloFijoDe(fuente: string): string | null {
  const m = fuente.match(/export const metadata\b[^=]*=\s*\{\s*title:\s*(?:TIT|TITULOS)\.(\w+)/)
  if (!m) return null
  const valor = (TITULOS as Record<string, unknown>)[m[1]]
  return typeof valor === 'string' ? valor : null
}

/** Títulos compartidos a propósito, con el motivo. */
const REPETIDOS: Record<string, string> = {
  Ingresar: '`/sign-in/dev` es el ingreso de desarrollo (solo `next dev` con `DEV_LOGIN`): no existe en producción.',
  'Mis tareas': 'La del alumno (`/aulas`) y la del docente (`/teacher?seccion=tareas`, título armado por `tituloDelPanel`) son la misma palabra para cada rol: nunca se ven juntas.',
}

const todas = paginas(join(RAIZ, 'app')).filter((p) => !p.startsWith('app/api/'))

describe('LS469 · títulos de pestaña distintos', () => {
  it('lee el título fijo de una página', () => {
    expect(tituloFijoDe("export const metadata = { title: TIT.banco }")).toBe(TITULOS.banco)
    expect(tituloFijoDe("export const metadata: Metadata = { title: 'Ayuda' }")).toBeNull()
  })

  it('dos páginas con título fijo no se llaman igual (salvo excepción con motivo)', () => {
    const porTitulo = new Map<string, string[]>()
    for (const p of todas) {
      const t = tituloFijoDe(readFileSync(join(RAIZ, p), 'utf8'))
      if (t) porTitulo.set(t, [...(porTitulo.get(t) ?? []), p])
    }
    const repetidos = [...porTitulo].filter(([t, ps]) => ps.length > 1 && !(t in REPETIDOS))
    expect(repetidos.map(([t, ps]) => `«${t}»: ${ps.join(', ')}`)).toEqual([])
  })

  it('las excepciones siguen siendo ciertas', () => {
    for (const t of Object.keys(REPETIDOS)) expect(TITULOS_VALORES.has(t), `«${t}» ya no es un título`).toBe(true)
  })

  it('las pantallas públicas no arman el título con nombres', () => {
    const publicas = todas.filter((p) => /^app\/(\(entrada\)|\(aula\)|\(publica\))\//.test(p))
    expect(publicas.length).toBeGreaterThan(10)
    for (const p of publicas) {
      const fuente = readFileSync(join(RAIZ, p), 'utf8')
      expect(fuente, `${p} arma su título con un nombre`).not.toMatch(/tituloConNombre|tituloDelGrupo|nombreDelAlumno/)
    }
  })
})

const TITULOS_VALORES = new Set(Object.values(TITULOS) as string[])
