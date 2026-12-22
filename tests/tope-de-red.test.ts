/**
 * LS442 · Todo pedido del navegador a la propia API tiene tope de tiempo. El tope vive en un solo lugar (el envoltorio de
 * `window.fetch`, `lib/sesion-vencida.ts`, con el reloj de `lib/tope-de-red.ts`), así que la guardia mira que ese lugar esté
 * armado y que la lista de rutas largas no deje a una ruta lenta con el tope corto.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { TOPE_CORTO_MS, TOPE_LARGO_MS, topeDeTiempoParaRuta } from '@/lib/tope-de-red'
import { leerFuente } from './lib/fuente'
import { efectosSinLimpieza } from './lib/efecto-sin-limpieza'

const RAIZ = join(__dirname, '..')

function rutasDeApi(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) rutasDeApi(ruta, salida)
    else if (nombre === 'route.ts') salida.push(ruta)
  }
  return salida
}

/** `/app/api/teacher/quizzes/[id]/regenerate-question/route.ts` → `/api/teacher/quizzes/1/regenerate-question`. */
const urlDe = (archivo: string) =>
  '/' + archivo.slice(RAIZ.length + 1).replace(/\\/g, '/').replace(/^app\//, '').replace(/\/route\.ts$/, '').replace(/\[\[?\.{0,3}[^\]]+\]?\]/g, '1')

describe('LS442 · tope de tiempo de los pedidos', () => {
  const rutas = rutasDeApi(join(RAIZ, 'app/api')).map((f) => ({ url: urlDe(f), src: leerFuente(f) }))

  it('las rutas que usan IA o declaran un maxDuration largo tienen el tope largo', () => {
    const lentas = rutas.filter((r) => {
      const duracion = Number(/export const maxDuration = (\d+)/.exec(r.src)?.[1] ?? 0)
      // Los crons los llama Vercel, no el navegador.
      if (r.url.startsWith('/api/cron/')) return false
      return duracion > 20 || /@\/lib\/ai-guard|\bgenerateObject\b|\bgenerateText\b|\bstreamText\b/.test(r.src)
    })
    expect(lentas.length).toBeGreaterThan(10)
    // COM2g: el lote del banco (300 s) tiene un tope todavía más largo que el largo; lo que nunca puede tener es el corto.
    const cortas = lentas.filter((r) => topeDeTiempoParaRuta(r.url) < TOPE_LARGO_MS).map((r) => r.url)
    expect(cortas, 'ruta lenta con el tope corto: agregarla a RUTAS_LARGAS en lib/tope-de-red.ts').toEqual([])
  })

  it('el tope corto es corto y el largo cubre el maxDuration del servidor', () => {
    expect(TOPE_CORTO_MS).toBeLessThanOrEqual(30_000)
    // Cada ruta, contra su propio tope: el del navegador tiene que cubrir el `maxDuration` de esa ruta.
    const cortas = rutas
      .filter((r) => !r.url.startsWith('/api/cron/'))
      .filter((r) => topeDeTiempoParaRuta(r.url) > TOPE_CORTO_MS) // las comunes no declaran un maxDuration largo
      .filter((r) => topeDeTiempoParaRuta(r.url) <= Number(/export const maxDuration = (\d+)/.exec(r.src)?.[1] ?? 0) * 1000)
      .map((r) => r.url)
    expect(cortas, 'el tope del navegador no cubre el maxDuration de la ruta').toEqual([])
    const mayor = Math.max(...rutas.filter((r) => !r.url.startsWith('/api/cron/') && topeDeTiempoParaRuta(r.url) === TOPE_LARGO_MS).map((r) => Number(/export const maxDuration = (\d+)/.exec(r.src)?.[1] ?? 0)))
    expect(TOPE_LARGO_MS).toBeGreaterThan(mayor * 1000)
  })

  it('el envoltorio de fetch usa el tope, y se instala desde el layout raíz (también en las pantallas públicas)', () => {
    expect(leerFuente(join(RAIZ, 'lib/sesion-vencida.ts'))).toMatch(/conTope\(init, topeDeTiempoParaRuta\(/)
    expect(leerFuente(join(RAIZ, 'components/pwa/registrar-pwa.tsx'))).toContain('instalarAvisoDeSesionVencida()')
    expect(leerFuente(join(RAIZ, 'app/layout.tsx'))).toContain('<RegistrarPwa />')
  })

  it('el cliente no hace pedidos a otro origen (esos no llevan tope): nada de fetch a http(s) en el navegador', () => {
    const malos: string[] = []
    const recorrer = (dir: string) => {
      for (const nombre of readdirSync(dir)) {
        if (nombre === 'node_modules' || nombre === 'api' || nombre.startsWith('.')) continue
        const ruta = join(dir, nombre)
        if (statSync(ruta).isDirectory()) recorrer(ruta)
        else if (/\.tsx$/.test(nombre) && !/\.test\./.test(nombre) && /^\s*['"]use client['"]/.test(leerFuente(ruta))) {
          if (/\bfetch\(\s*[`'"]https?:/.test(leerFuente(ruta))) malos.push(ruta.slice(RAIZ.length + 1))
        }
      }
    }
    recorrer(join(RAIZ, 'app'))
    recorrer(join(RAIZ, 'components'))
    expect(malos).toEqual([])
  })
})

describe('LS442 · los pedidos de un efecto se cancelan al desmontar', () => {
  it('autotest: ve el efecto sin limpieza y deja pasar el que la tiene', () => {
    expect(efectosSinLimpieza('function A() { useEffect(() => { fetch("/api/x").then(() => setX(1)) }, []) }')).toEqual([1])
    expect(efectosSinLimpieza('function A() { useEffect(() => { const c = new AbortController(); fetch("/api/x", { signal: c.signal }).then(() => setX(1)); return () => c.abort() }, []) }')).toEqual([])
  })

  /** Pide y no guarda estado ni pisa nada: `router.refresh()` sobre la ruta donde esté la persona es inocuo. */
  const EXCEPCIONES: Record<string, string> = {
    'components/caparazon/sincroniza-contexto.tsx': 'pide la cookie de contexto y refresca la ruta actual: no guarda estado, y cancelarlo desperdiciaría la sincronización',
  }

  it('ningún efecto de cliente pide y guarda estado sin poder cancelarse (salvo la lista, con motivo)', () => {
    const malos: string[] = []
    const recorrer = (dir: string) => {
      for (const nombre of readdirSync(dir)) {
        if (nombre === 'node_modules' || nombre === 'api' || nombre.startsWith('.')) continue
        const ruta = join(dir, nombre)
        if (statSync(ruta).isDirectory()) recorrer(ruta)
        else if (/\.tsx?$/.test(nombre) && !/\.test\./.test(nombre)) {
          const rel = ruta.slice(RAIZ.length + 1).replace(/\\/g, '/')
          for (const l of efectosSinLimpieza(leerFuente(ruta), rel)) if (!(rel in EXCEPCIONES)) malos.push(rel + ':' + l)
        }
      }
    }
    for (const d of ['app', 'components', 'hooks']) recorrer(join(RAIZ, d))
    expect(malos).toEqual([])
    for (const rel of Object.keys(EXCEPCIONES)) expect(efectosSinLimpieza(leerFuente(join(RAIZ, rel)), rel).length, rel + ' ya no hace falta en la lista').toBeGreaterThan(0)
  })
})
