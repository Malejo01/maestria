/**
 * LS408 · Los textos de `error:` que las rutas de la API le devuelven al navegador y llegan a la pantalla: en voseo, sin tecnicismos
 * ni palabras en inglés, y que digan qué hacer. Esta guardia lee `app/api/**\/route.ts` y falla con un `error: '…'` que tenga una
 * palabra técnica de la lista (o sea un «No autorizado» pelado). No toca los códigos de máquina (`sesion_vencida`, `no_disponible`…:
 * una sola palabra en minúsculas, que los clientes comparan), ni `cron/` (lo llama el programador, no una persona), ni `admin/` y
 * `diagnostic-report` (para el equipo; el 404 «No encontrado» imita una ruta que no existe).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ERRORES_API } from '@/lib/textos'

const RAIZ = join(__dirname, '..')

function rutas(dir: string): string[] {
  return readdirSync(join(RAIZ, dir)).flatMap((n) => {
    const r = `${dir}/${n}`
    if (statSync(join(RAIZ, r)).isDirectory()) return rutas(r)
    return n === 'route.ts' ? [r] : []
  })
}

/** Palabras que una persona no tendría que leer. */
export const TECNICISMOS = [
  /\b(unauthorized|forbidden|not found|bad request|internal|payload|failed|invalid|missing|token|undefined|null|exception|stack)\b/i,
  /\bjson\b/i,
  /migraci[óo]n/i,
  /^No autorizado$/,
  /^No encontrado$/,
  /^Pedido inv[áa]lido\.?$/,
  /\bId\b.*inv[áa]lid/i,
  /^No se pud(o|ieron)\b/,
]

const EXENTAS = (r: string) => r.startsWith('app/api/cron/') || r.startsWith('app/api/admin/') || r.includes('diagnostic-report')

const LITERAL = /error: *(['"])((?:(?!\1).)*)\1/g

describe('LS408 · textos de error de la API', () => {
  const todas = rutas('app/api').filter((r) => !EXENTAS(r))

  it('hay rutas que revisar', () => {
    expect(todas.length).toBeGreaterThan(50)
  })

  it('ningún error: con texto técnico, en inglés o pasivo («No se pudo…»): voseo y qué hacer', () => {
    const malos: string[] = []
    for (const ruta of todas) {
      const fuente = readFileSync(join(RAIZ, ruta), 'utf8')
      for (const m of fuente.matchAll(LITERAL)) {
        const texto = m[2]
        if (/^[a-z_]+$/.test(texto)) continue // código de máquina
        if (TECNICISMOS.some((t) => t.test(texto))) malos.push(`${ruta}: «${texto}»`)
      }
    }
    expect(malos).toEqual([])
  })

  it('los genéricos dicen qué hacer y las rutas los toman de ERRORES_API', () => {
    const fuentes = todas.map((r) => readFileSync(join(RAIZ, r), 'utf8')).join('\n')
    expect(ERRORES_API.pedidoIlegible).toContain('Recargá la pantalla y probá de nuevo.')
    expect(ERRORES_API.soloDocentes).toContain('Entrá con tu cuenta de docente.')
    expect(ERRORES_API.sinPermiso).toBe('No tenés permiso para hacer esto.')
    for (const clave of ['pedidoIlegible', 'soloDocentes', 'sinPermiso']) expect(fuentes).toContain(`ERRORES_API.${clave}`)
  })

  it('LS417 · un literal idéntico a una constante de ERRORES_API en una ruta falla: se usa la constante', () => {
    const textos = new Set<string>(Object.values(ERRORES_API))
    const repetidos: string[] = []
    for (const ruta of todas) {
      const fuente = readFileSync(join(RAIZ, ruta), 'utf8')
      for (const m of fuente.matchAll(LITERAL)) if (textos.has(m[2])) repetidos.push(`${ruta}: «${m[2]}»`)
    }
    expect(repetidos).toEqual([])
  })

  it('LS417 · las constantes cumplen la misma regla de textos (sin tecnicismos) y no se repiten', () => {
    const valores = Object.values(ERRORES_API)
    expect(new Set(valores).size).toBe(valores.length)
    for (const v of valores) expect(TECNICISMOS.some((t) => t.test(v)), v).toBe(false)
  })

  /**
   * LS430 · Vocabulario de la interfaz: «grupo» (no «aula»), «tarea» (no «cuestionario»), «materia» (no «programa»). Excepciones, con motivo:
   *  - `generate-quiz`: «cuestionario» es lo que se genera (el botón dice «Crear cuestionario»);
   *  - `teacher/diagnosticos/`: el diagnóstico arma «cuestionarios» y la pantalla los llama así;
   *  - `teacher/programs/extract` y `autodidacta/`: «programa» es el documento que se sube o el programa compartido, no la materia.
   */
  const PROHIBIDAS: { palabra: RegExp; nombre: string; excepciones: string[] }[] = [
    { palabra: /\baulas?\b/i, nombre: 'aula → grupo', excepciones: [] },
    { palabra: /\bcuestionarios?\b/i, nombre: 'cuestionario → tarea', excepciones: ['generate-quiz/', 'teacher/diagnosticos/'] },
    { palabra: /\bprogramas?\b/i, nombre: 'programa → materia', excepciones: ['teacher/programs/extract/', 'autodidacta/'] },
  ]

  it('LS430 · los textos de error dicen grupo, tarea y materia (no aula, cuestionario ni programa)', () => {
    const malos: string[] = []
    const textos = Object.entries(ERRORES_API).map(([clave, t]) => ({ ruta: `ERRORES_API.${clave}`, texto: t as string }))
    for (const ruta of todas) {
      const fuente = readFileSync(join(RAIZ, ruta), 'utf8')
      for (const m of fuente.matchAll(LITERAL)) textos.push({ ruta, texto: m[2] })
    }
    for (const { ruta, texto } of textos) {
      for (const p of PROHIBIDAS) {
        if (p.excepciones.some((e) => ruta.includes(e))) continue
        if (p.palabra.test(texto)) malos.push(`${ruta}: «${texto}» (${p.nombre})`)
      }
    }
    expect(malos).toEqual([])
  })

  it('LS430 · un alumno con sesión en una ruta de docente recibe un texto que le sirve (lo decide el proxy, que sabe el rol)', () => {
    expect(ERRORES_API.soloDocentesConSesionDeAlumno).toBe('Esta parte es para docentes. Volvé a tu inicio.')
    expect(ERRORES_API.soloDocentesConSesionDeAlumno).not.toMatch(/Entrá/)
    expect(readFileSync(join(RAIZ, 'lib/decidir-proxy.ts'), 'utf8')).toContain('ERRORES_API.soloDocentesConSesionDeAlumno')
  })
})
