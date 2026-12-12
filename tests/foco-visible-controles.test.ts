/**
 * LS419 · Foco visible en los controles propios. `app/globals.css` dibuja el contorno de foco (`var(--foco)`, 2 px) en
 * `@layer base`, y una utilidad `outline-none` le gana: la guardia exige un reemplazo. Ver `tests/lib/foco-visible.ts`.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contraste, TOKENS } from './lib/contraste'
import { leerFuente } from './lib/fuente'
import { analizarFoco } from './lib/foco-visible'

const RAIZ = join(__dirname, '..')

function archivosDe(ruta: string): string[] {
  const abs = join(RAIZ, ruta)
  if (statSync(abs).isFile()) return [ruta]
  return readdirSync(abs).flatMap((n) => archivosDe(join(ruta, n)))
}

const motivos = (c: string) => analizarFoco(c).map((h) => h.motivo)

describe('el estilo global de foco', () => {
  it('globals.css dibuja un contorno de 2 px con el token de foco en :focus-visible, y ese token contrasta 3:1 con las superficies', () => {
    const css = readFileSync(join(RAIZ, 'app', 'globals.css'), 'utf8')
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--foco\)/)
    for (const tema of ['claro', 'oscuro'] as const) {
      for (const fondo of ['superficie-base', 'superficie-tarjeta', 'superficie-suave', 'accion-tenue']) {
        expect(contraste(TOKENS[tema].foco, TOKENS[tema][fondo]), `${tema} foco/${fondo}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
})

describe('analizador de foco visible', () => {
  it('un control con outline-none y sin reemplazo falla', () => {
    expect(motivos('<button className="px-3 outline-none">x</button>')).toEqual(['foco-sin-indicador'])
    expect(motivos('<a href="/" className="focus:outline-none">x</a>')).toEqual(['foco-sin-indicador'])
    expect(motivos('<input className="outline-none" />')).toEqual(['foco-sin-indicador'])
    expect(motivos('<div role="button" tabIndex={0} className="outline-none">x</div>')).toEqual(['foco-sin-indicador'])
    expect(motivos('<Boton className="outline-hidden">x</Boton>')).toEqual(['foco-sin-indicador'])
  })

  it('con focus-visible:ring o outline que lo reemplace, pasa', () => {
    expect(motivos('<button className="outline-none focus-visible:ring-2 focus-visible:ring-ring">x</button>')).toEqual([])
    expect(motivos('<input className="outline-none focus-visible:outline-2 focus-visible:outline-accion" />')).toEqual([])
    expect(motivos('<button className="outline-none focus-visible:ring">x</button>')).toEqual([])
    expect(motivos('<button className="px-3">x</button>')).toEqual([])
  })

  it('un título con tabIndex -1 (foco programático) o un elemento que no es control no cuenta', () => {
    expect(motivos('<h2 tabIndex={-1} className="outline-none">x</h2>')).toEqual([])
    expect(motivos('<main tabIndex={-1} className="focus:outline-none">x</main>')).toEqual([])
    expect(motivos('<div tabIndex={-1} role="dialog" className="outline-none">x</div>')).toEqual([])
    expect(motivos('<p className="outline-none">x</p>')).toEqual([])
  })

  it('resuelve las clases de una constante del mismo archivo', () => {
    expect(motivos("const CAMPO = 'h-11 outline-none'\nconst a = <input className={CAMPO} />")).toEqual(['foco-sin-indicador'])
    expect(motivos("const CAMPO = 'h-11 outline-none'\nconst a = <input className={`${CAMPO} w-full`} />")).toEqual(['foco-sin-indicador'])
    expect(motivos("const CAMPO = 'h-11 outline-none focus-visible:ring-2'\nconst a = <input className={CAMPO} />")).toEqual([])
  })

  it('el foco dibujado por un ancestro con has-[.X:focus-visible] pasa', () => {
    expect(motivos('<div className="has-[.enlace:focus-visible]:outline"><a className="enlace outline-none" /></div>')).toEqual([])
    expect(motivos('<div><a className="enlace outline-none" /></div>')).toEqual(['foco-sin-indicador'])
  })

  it('un input invisible necesita que el foco se dibuje en otro elemento', () => {
    expect(motivos('<input type="checkbox" className="peer opacity-0" />')).toEqual(['foco-oculto'])
    expect(motivos('<input className="sr-only" />')).toEqual(['foco-oculto'])
    expect(motivos('<label><input className="peer opacity-0" /><span className="peer-focus-visible:ring-2" /></label>')).toEqual([])
    expect(motivos('<label className="focus-within:outline-2 focus-within:outline-accion"><input type="file" className="sr-only" /></label>')).toEqual([])
  })

  it('el color del anillo de foco tiene que dar 3:1 contra tarjeta y página en los dos temas', () => {
    expect(motivos('<button className="focus-visible:ring-2 focus-visible:ring-ring">x</button>')).toEqual([])
    expect(motivos('<button className="focus-visible:ring-flojo">x</button>')).toEqual([])
    expect(motivos('<button className="focus-visible:ring-2 focus-visible:ring-borde">x</button>').every((m) => m === 'foco-sin-contraste')).toBe(true)
    expect(motivos('<button className="focus-visible:ring-borde">x</button>')).toContain('foco-sin-contraste')
    expect(motivos('<button className="focus-visible:ring-offset-2">x</button>')).toEqual([])
  })
})

describe('el código de la app', () => {
  it('todo control propio tiene un indicador de foco visible y con contraste', () => {
    const fuera: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!/\.tsx$/.test(ruta) || ruta.includes('.test.') || ruta.startsWith('components/ui/')) continue
      for (const h of analizarFoco(leerFuente(join(RAIZ, archivo), 'utf8'))) fuera.push(`${ruta}:${h.linea} <${h.tag}> ${h.motivo} ${h.detalle ?? ''}`.trim())
    }
    expect(fuera, 'outline-none le gana al foco global: sumá focus-visible:ring-2 focus-visible:ring-ring (o outline-*) o quitá outline-none').toEqual([])
  })
})
