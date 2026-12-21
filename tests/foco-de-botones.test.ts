/**
 * CV1 · El foco de TODOS los botones es el contorno del sistema (`:focus-visible { outline: 2px solid var(--foco) }`, globals.css).
 * El primitivo de shadcn traía `outline-none` (que en la capa utilities le gana al contorno global) y un aro al 50 % que no llega a 3:1.
 * `tests/foco-visible.test.ts` saltea `components/ui/` a propósito: esta guardia mira la base de `buttonVariants` y las clases de `Boton`.
 */
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contraste, mezclar, TOKENS } from './lib/contraste'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

/** Lo que le saca el contorno al foco: outline-none/hidden/0/transparent o cualquier aro con opacidad en focus-visible. */
const MALAS = [
  /(?:^|\s)(?:dark:)?(?:focus(?:-visible)?:)?outline-(?:none|hidden|0|transparent)(?=\s|$)/,
  /(?:^|\s)(?:dark:)?focus(?:-visible)?:ring-[\w[\]-]+\/\d+(?=\s|$)/,
  /(?:^|\s)(?:dark:)?focus(?:-visible)?:ring-\[\d+px\](?=\s|$)/,
]

function clasesMalas(clases: string): string[] {
  return clases.split(/\s+/).filter((c) => MALAS.some((m) => m.test(` ${c}`)))
}

/** La cadena base (primer argumento) de `cva(...)`, y no todo el archivo: las variantes pueden tener su propio foco. */
function baseDeButtonVariants(fuente: string): string {
  const m = fuente.match(/const buttonVariants = cva\(\s*(?:\/\/[^\n]*\n\s*)*(["'`])((?:\\.|(?!\1)[^\\])*)\1/)
  if (!m) throw new Error('No se encontró la base de buttonVariants')
  return m[2]
}

/** Todas las cadenas entre comillas del bloque `variants` (variant y size) de `buttonVariants`. */
function variantesDeButtonVariants(fuente: string): string {
  const i = fuente.indexOf('variants: {')
  if (i < 0) throw new Error('No se encontró el bloque variants de buttonVariants')
  const resto = fuente.slice(i)
  const fin = resto.indexOf('defaultVariants')
  const bloque = fin > 0 ? resto.slice(0, fin) : resto
  return [...bloque.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]).join(' ')
}

describe('el analizador de la guardia (autotest)', () => {
  it('las variantes: lee sus cadenas y la vieja destructive da rojo', () => {
    const f = `cva("a", { variants: { variant: { destructive: 'x focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40' } }, defaultVariants: {} })`
    expect(clasesMalas(variantesDeButtonVariants(f))).toEqual(['focus-visible:ring-destructive/20', 'dark:focus-visible:ring-destructive/40'])
  })

  it('la línea vieja da rojo y la nueva verde', () => {
    expect(clasesMalas('inline-flex outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]')).toEqual([
      'outline-none',
      'focus-visible:ring-ring/50',
      'focus-visible:ring-[3px]',
    ])
    expect(clasesMalas('inline-flex focus-visible:border-ring aria-invalid:ring-destructive/20 aria-invalid:border-destructive')).toEqual([])
    expect(clasesMalas('outline-hidden focus:outline-0 focus-visible:outline-transparent')).toHaveLength(3)
  })

  it('lee solo la base del cva, aunque haya un comentario antes', () => {
    const f = `const buttonVariants = cva(\n  // nota con outline-none\n  "a b c",\n  { variants: { v: 'outline-none' } },\n)`
    expect(baseDeButtonVariants(f)).toBe('a b c')
  })
})

describe('el foco de los botones', () => {
  it('la base de buttonVariants no quita el contorno ni lo reemplaza por un aro con opacidad', () => {
    const base = baseDeButtonVariants(leerFuente(join(RAIZ, 'components', 'ui', 'button.tsx')))
    expect(clasesMalas(base)).toEqual([])
  })

  it('las variantes (variant y size) de buttonVariants tampoco', () => {
    const variantes = variantesDeButtonVariants(leerFuente(join(RAIZ, 'components', 'ui', 'button.tsx')))
    expect(variantes.length).toBeGreaterThan(50)
    expect(clasesMalas(variantes)).toEqual([])
  })

  it('CLASES y COMO_HABILITADO de Boton tampoco lo vuelven a poner', () => {
    const fuente = leerFuente(join(RAIZ, 'components', 'sistema', 'boton.tsx'))
    for (const nombre of ['CLASES', 'COMO_HABILITADO']) {
      const bloque = fuente.match(new RegExp(`const ${nombre}\\b[^=]*=\\s*\\{([\\s\\S]*?)\\n\\}`))
      expect(bloque, `no se encontró ${nombre}`).not.toBeNull()
      const cadenas = [...bloque![1].matchAll(/'([^']*)'/g)].map((m) => m[1])
      expect(clasesMalas(cadenas.join(' ')), nombre).toEqual([])
    }
  })

  it('la pista: el aro al 50 % queda debajo de 3:1 en las cuatro superficies y los dos temas; el contorno con --foco no', () => {
    for (const tema of ['claro', 'oscuro'] as const) {
      for (const fondo of ['superficie-base', 'superficie-tarjeta', 'superficie-suave', 'accion-tenue']) {
        const sup = TOKENS[tema][fondo]
        expect(contraste(mezclar(TOKENS[tema].foco, sup, 0.5), sup), `${tema} aro al 50 % / ${fondo}`).toBeLessThan(3)
      }
    }
  })
})
