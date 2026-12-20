/**
 * LS408 · Los textos de `error:` que las rutas de la API le devuelven al navegador y llegan a la pantalla: en voseo, sin tecnicismos
 * ni palabras en inglés, y que digan qué hacer. Esta guardia lee `app/api/**\/route.ts` y falla con un `error: '…'` que tenga una
 * palabra técnica de la lista (o sea un «No autorizado» pelado). No toca los códigos de máquina (`sesion_vencida`, `no_disponible`…:
 * una sola palabra en minúsculas, que los clientes comparan), ni `cron/` (lo llama el programador, no una persona), ni `admin/` y
 * `diagnostic-report` (para el equipo; el 404 «No encontrado» imita una ruta que no existe).
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ERRORES_API } from '@/lib/textos'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

const recorridas = new Map<string, string[]>()
/** CK4 · Cada carpeta se recorre una sola vez por archivo de test (los tests de abajo la piden varias veces). */
function rutas(dir: string): string[] {
  const hecha = recorridas.get(dir)
  if (hecha) return hecha
  const lista = readdirSync(join(RAIZ, dir)).flatMap((n) => {
    const r = `${dir}/${n}`
    if (statSync(join(RAIZ, r)).isDirectory()) return rutas(r)
    return n === 'route.ts' ? [r] : []
  })
  recorridas.set(dir, lista)
  return lista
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

/**
 * LS494 · Textos que la regla de arriba rechazaría y que se movieron a `ERRORES_API` con la MISMA redacción (el ítem no cambia textos).
 * Quedan para que Mauro decida la redacción para personas; la lista solo puede achicarse (si el texto cambia o deja de estar, el test avisa).
 */
export const REDACCION_PENDIENTE: Record<string, string> = {
  'No se pudo generar este cuestionario': 'pasivo («No se pudo…»): estaba en un condicional `error: a ? … : …` que el chequeo por regex no veía; propuesta en docs/calidad/ls494-errores-de-api.md',
}

const LITERAL = /error: *(['"])((?:(?!\1).)*)\1/g

/** LS494 · Los textos de error que tiene una ruta: los literales que aún queden y los de `ERRORES_API.clave` (que es donde viven ahora). */
function textosDe(fuente: string): { texto: string; clave?: string }[] {
  const salida: { texto: string; clave?: string }[] = [...fuente.matchAll(LITERAL)].map((m) => ({ texto: m[2] }))
  for (const m of fuente.matchAll(/ERRORES_API\.(\w+)/g)) {
    const t = (ERRORES_API as Record<string, unknown>)[m[1]]
    if (typeof t === 'string') salida.push({ texto: t, clave: m[1] })
  }
  return salida
}

/** Todo el código de la app que no es una ruta de la API exenta ni un test (para saber qué constantes sólo usan las rutas exentas). */
function fuentesFueraDeLasExentas(): string {
  const salida: string[] = []
  const ir = (dir: string) => {
    for (const n of readdirSync(join(RAIZ, dir))) {
      const r = `${dir}/${n}`
      if (n === 'node_modules' || n.startsWith('.')) continue
      if (statSync(join(RAIZ, r)).isDirectory()) ir(r)
      else if (/\.tsx?$/.test(n) && !/\.test\./.test(n) && r !== 'lib/textos.ts' && !(n === 'route.ts' && EXENTAS(r))) salida.push(leerFuente(join(RAIZ, r)))
    }
  }
  for (const d of ['app', 'lib', 'components']) ir(d)
  return salida.join('\n')
}

describe('LS408 · textos de error de la API', () => {
  const todas = rutas('app/api').filter((r) => !EXENTAS(r))

  it('hay rutas que revisar', () => {
    expect(todas.length).toBeGreaterThan(50)
  })

  it('ningún error: con texto técnico, en inglés o pasivo («No se pudo…»): voseo y qué hacer', () => {
    const malos: string[] = []
    for (const ruta of todas) {
      const fuente = leerFuente(join(RAIZ, ruta))
      for (const { texto } of textosDe(fuente)) {
        if (/^[a-z_]+$/.test(texto)) continue // código de máquina
        if (texto in REDACCION_PENDIENTE) continue
        if (TECNICISMOS.some((t) => t.test(texto))) malos.push(`${ruta}: «${texto}»`)
      }
    }
    expect(malos).toEqual([])
  })

  it('los genéricos dicen qué hacer y las rutas los toman de ERRORES_API', () => {
    const fuentes = todas.map((r) => leerFuente(join(RAIZ, r))).join('\n')
    expect(ERRORES_API.pedidoIlegible).toContain('Recargá la pantalla y probá de nuevo.')
    expect(ERRORES_API.soloDocentes).toContain('Entrá con tu cuenta de docente.')
    expect(ERRORES_API.sinPermiso).toBe('No tenés permiso para hacer esto.')
    for (const clave of ['pedidoIlegible', 'soloDocentes', 'sinPermiso']) expect(fuentes).toContain(`ERRORES_API.${clave}`)
  })

  it('LS417 · un literal idéntico a una constante de ERRORES_API en una ruta falla: se usa la constante', () => {
    const textos = new Set<string>(Object.values(ERRORES_API))
    const repetidos: string[] = []
    for (const ruta of todas) {
      const fuente = leerFuente(join(RAIZ, ruta))
      for (const m of fuente.matchAll(LITERAL)) if (textos.has(m[2])) repetidos.push(`${ruta}: «${m[2]}»`)
    }
    expect(repetidos).toEqual([])
  })

  it('LS417 · las constantes cumplen la misma regla de textos (sin tecnicismos) y no se repiten', () => {
    const valores = Object.values(ERRORES_API)
    expect(new Set(valores).size).toBe(valores.length)
    // LS494 · Las que sólo usan las rutas exentas (admin, cron, diagnostic-report: para el equipo) pueden nombrar migraciones o decir «No encontrado».
    const fuera = fuentesFueraDeLasExentas()
    for (const [clave, v] of Object.entries(ERRORES_API)) {
      if (!fuera.includes(`ERRORES_API.${clave}`) && rutas('app/api').some((r) => EXENTAS(r) && leerFuente(join(RAIZ, r)).includes(`ERRORES_API.${clave}`))) continue
      if ((v as string) in REDACCION_PENDIENTE) continue
      expect(TECNICISMOS.some((t) => t.test(v as string)), v as string).toBe(false)
    }
    for (const texto of Object.keys(REDACCION_PENDIENTE)) expect(valores, `ya no está: sacalo de REDACCION_PENDIENTE`).toContain(texto)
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
    const todasLasFuentes = rutas('app/api').map((r) => leerFuente(join(RAIZ, r))).join('\n')
    // Las constantes que ninguna ruta usa se juzgan solas; las que usa una ruta, con las excepciones de esa ruta (abajo).
    const textos = Object.entries(ERRORES_API)
      .filter(([clave]) => !todasLasFuentes.includes(`ERRORES_API.${clave}`))
      .map(([clave, t]) => ({ ruta: `ERRORES_API.${clave}`, texto: t as string }))
    for (const ruta of todas) {
      const fuente = leerFuente(join(RAIZ, ruta))
      for (const { texto } of textosDe(fuente)) textos.push({ ruta, texto })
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
    expect(leerFuente(join(RAIZ, 'lib/decidir-proxy.ts'))).toContain('ERRORES_API.soloDocentesConSesionDeAlumno')
  })
})
