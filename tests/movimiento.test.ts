/**
 * LS410 · Guardia de movimiento reducido (CLAUDE.md: «toda animación es de Framer Motion con `useReducedMotion()`»).
 * Ver `tests/lib/movimiento.ts` y docs/calidad/ls410-movimiento.md. `components/ui/` (vendido) queda fuera: lo cubre la red de
 * `app/globals.css` bajo `@media (prefers-reduced-motion: reduce)`.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'
import { analizarCss, analizarMovimiento } from './lib/movimiento'

const RAIZ = join(__dirname, '..')

function archivosDe(ruta: string): string[] {
  const abs = join(RAIZ, ruta)
  if (statSync(abs).isFile()) return [ruta]
  return readdirSync(abs).flatMap((n) => archivosDe(join(ruta, n)))
}

const motivos = (c: string) => analizarMovimiento(c).map((h) => h.motivo)

describe('analizador de movimiento', () => {
  it('framer-motion sin useReducedMotion falla; con la llamada o con MotionConfig pasa', () => {
    expect(motivos("import { motion } from 'framer-motion'\nexport const A = () => <motion.div />")).toEqual(['framer-sin-reducido'])
    expect(motivos("import { motion, useReducedMotion } from 'framer-motion'\nexport const A = () => { const r = useReducedMotion(); return <motion.div animate={r ? {} : { y: 4 }} /> }")).toEqual([])
    expect(motivos("import { motion, MotionConfig } from 'framer-motion'\nexport const A = () => <MotionConfig reducedMotion=\"user\"><motion.div /></MotionConfig>")).toEqual([])
    expect(motivos("import { useReducedMotion } from 'framer-motion'\nexport const A = () => null")).toEqual(['framer-sin-reducido', 'reducido-sin-llamar'])
    expect(motivos("import { x } from 'otra'\nexport const A = () => null")).toEqual([])
  })

  it('behavior smooth fijo falla; condicionado a la preferencia pasa', () => {
    expect(motivos("el.scrollIntoView({ block: 'start', behavior: 'smooth' })")).toEqual(['scroll-suave-fijo'])
    expect(motivos("el.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth' })")).toEqual([])
    expect(motivos("window.scrollBy({ top: 10, behavior: 'auto' })")).toEqual([])
  })

  it('animate-* y scroll-smooth necesitan motion-reduce', () => {
    expect(motivos('<i className="animate-spin" />')).toEqual(['animate-sin-motion-reduce'])
    expect(motivos('<i className="animate-spin motion-reduce:animate-none" />')).toEqual([])
    expect(motivos('<i className="animate-none" />')).toEqual([])
    expect(motivos('<i className="hover:animate-pulse" />')).toEqual([])
    expect(motivos('<html className="scroll-smooth" />')).toEqual(['scroll-smooth-fijo'])
    expect(motivos('<html className="motion-safe:scroll-smooth" />')).toEqual([])
  })

  it('fade-in / zoom-in / slide-in sin animate-in son restos que no animan', () => {
    expect(motivos('<div className="fade-in-50 slide-in-from-bottom-4" />')).toEqual(['animacion-sin-animate-in'])
    expect(motivos('<div className="animate-in fade-in-50 motion-reduce:animate-none" />')).toEqual([])
    expect(motivos('<div className="fade-in" />')).toEqual(['animacion-sin-animate-in'])
    expect(motivos('<div className="fade-in-out-algo" />')).toEqual([])
  })

  it('un CSS con @keyframes necesita su prefers-reduced-motion', () => {
    expect(analizarCss('@keyframes a { from {} to {} }')).toHaveLength(1)
    expect(analizarCss('@keyframes a { from {} to {} }\n@media (prefers-reduced-motion: reduce) { * { animation: none } }')).toEqual([])
    expect(analizarCss('a { color: red }')).toEqual([])
  })
})

describe('el código de la app', () => {
  it('toda animación respeta el movimiento reducido', () => {
    const fuera: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components'), ...archivosDe('hooks'), ...archivosDe('lib')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (ruta.includes('.test.') || ruta.startsWith('components/ui/')) continue
      const abs = join(RAIZ, archivo)
      if (/\.(tsx|ts)$/.test(ruta)) for (const h of analizarMovimiento(leerFuente(abs, 'utf8'))) fuera.push(`${ruta}:${h.linea} ${h.motivo}`)
      else if (/\.css$/.test(ruta)) for (const h of analizarCss(leerFuente(abs, 'utf8'))) fuera.push(`${ruta}:${h.linea} ${h.motivo}`)
    }
    expect(fuera, 'Con movimiento reducido: sin desplazamientos ni escalas. useReducedMotion() en el archivo, o motion-reduce:, o «reducido ? auto : smooth»').toEqual([])
  })
})
