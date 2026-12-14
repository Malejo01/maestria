/**
 * LS472 · Contraste de los tokens en los dos temas (WCAG 1.4.3 y 1.4.11), calculado a mano con la luminancia relativa
 * (`tests/lib/contraste.ts`) sobre `app/tokens.css`. Complementa las guardias por uso (`contraste-de-estados`,
 * `contraste-fondos-translucidos`, `contraste-sobre-fondos-de-estado`): éstas miran los pares que cada componente usa; ésta,
 * la matriz completa de los tokens.
 *
 *  - Texto: 4,5:1 (3:1 si es grande, y para íconos con significado).
 *  - Componentes de interfaz: 3:1 el borde que identifica un campo (`borde-fuerte`), el foco y los íconos de acento.
 *  - `borde` y `accion-tenue-borde` son separadores decorativos de tarjetas y filas: la tarjeta se entiende por su contenido y su
 *    fondo, no por ese borde, y WCAG no pide 3:1 ahí. Es una decisión de diseño que se deja escrita (no se mide).
 *
 * Lo que hoy no llega va en FALLAS, con el valor medido y el motivo; un cambio de token que lo arregle (o lo empeore) hace
 * fallar el test hasta actualizar la lista. Las propuestas de `docs/calidad/ls472-contraste.md` se comprueban acá: cumplen.
 */
import { describe, expect, it } from 'vitest'
import { contraste, TEMAS, TOKENS, type Tema } from './lib/contraste'

const FONDOS = ['superficie-base', 'superficie-tarjeta', 'superficie-suave', 'accion-tenue', 'logrado-fondo', 'flojo-fondo'] as const
const TEXTOS = ['texto', 'texto-suave', 'accion', 'accion-hover', 'logrado', 'flojo'] as const
const SUPERFICIES_DE_CAMPO = ['superficie-base', 'superficie-tarjeta', 'superficie-suave'] as const

const razon = (tema: Tema, frente: string, fondo: string) => contraste(TOKENS[tema][frente]!, TOKENS[tema][fondo]!)
const r2 = (n: number) => Math.round(n * 100) / 100

interface Falla {
  tema: Tema
  frente: string
  fondo: string
  /** Razón medida (2 decimales): si el token cambia, el test avisa. */
  medido: number
  umbral: 4.5 | 3
  porque: string
}

const PORQUE_SUAVE = 'texto-suave sobre un fondo de estado o suave: ahí va `text-texto` (guardia contraste-sobre-fondos-de-estado, LS6/LS10/LS50); es texto de ayuda grande en pocos lugares'
const PORQUE_ACCION_OSCURO = 'accion sobre un fondo suave o de estado en el tema oscuro: pasa 3:1 (íconos, bordes y texto grande) pero no 4,5:1 para texto chico; los usos están contados en tests/contraste-de-estados.test.ts (LS370)'
const PORQUE_BORDE_CAMPO = 'el borde de los campos (`Campo`, `border-borde-fuerte`) no llega a 3:1 (WCAG 1.4.11); propuesta de valor en docs/calidad/ls472-contraste.md, pendiente de decisión de Mauro'

const FALLAS: Falla[] = [
  { tema: 'claro', frente: 'texto-suave', fondo: 'superficie-suave', medido: 4.45, umbral: 4.5, porque: PORQUE_SUAVE },
  { tema: 'claro', frente: 'texto-suave', fondo: 'logrado-fondo', medido: 4.39, umbral: 4.5, porque: PORQUE_SUAVE },
  { tema: 'claro', frente: 'texto-suave', fondo: 'flojo-fondo', medido: 4.45, umbral: 4.5, porque: PORQUE_SUAVE },
  { tema: 'oscuro', frente: 'accion', fondo: 'superficie-suave', medido: 4.07, umbral: 4.5, porque: PORQUE_ACCION_OSCURO },
  { tema: 'oscuro', frente: 'accion', fondo: 'logrado-fondo', medido: 3.96, umbral: 4.5, porque: PORQUE_ACCION_OSCURO },
  { tema: 'oscuro', frente: 'accion', fondo: 'flojo-fondo', medido: 4.3, umbral: 4.5, porque: PORQUE_ACCION_OSCURO },
  ...(['superficie-base', 'superficie-tarjeta', 'superficie-suave'] as const).map((fondo): Falla => ({ tema: 'claro', frente: 'borde-fuerte', fondo, medido: r2(razon('claro', 'borde-fuerte', fondo)), umbral: 3, porque: PORQUE_BORDE_CAMPO })),
  ...(['superficie-base', 'superficie-tarjeta', 'superficie-suave'] as const).map((fondo): Falla => ({ tema: 'oscuro', frente: 'borde-fuerte', fondo, medido: r2(razon('oscuro', 'borde-fuerte', fondo)), umbral: 3, porque: PORQUE_BORDE_CAMPO })),
]

const esFalla = (tema: Tema, frente: string, fondo: string) => FALLAS.find((f) => f.tema === tema && f.frente === frente && f.fondo === fondo)

describe('LS472 · tokens de texto: 4,5:1 sobre todas las superficies (salvo FALLAS)', () => {
  for (const tema of TEMAS) {
    it(`${tema}: cada texto sobre cada fondo`, () => {
      const malos: string[] = []
      for (const t of TEXTOS) for (const f of FONDOS) if (razon(tema, t, f) < 4.5 && !esFalla(tema, t, f)) malos.push(`${t} sobre ${f}: ${r2(razon(tema, t, f))}`)
      expect(malos).toEqual([])
    })
    it(`${tema}: y todos llegan a 3:1 (texto grande, íconos y bordes de acento)`, () => {
      const malos: string[] = []
      for (const t of TEXTOS) for (const f of FONDOS) if (razon(tema, t, f) < 3) malos.push(`${t} sobre ${f}: ${r2(razon(tema, t, f))}`)
      expect(malos).toEqual([])
    })
  }
})

describe('LS472 · componentes de interfaz: 3:1', () => {
  for (const tema of TEMAS) {
    it(`${tema}: el foco y el acento sobre cada fondo`, () => {
      for (const frente of ['foco', 'accion']) for (const f of FONDOS) expect(razon(tema, frente, f), `${frente} sobre ${f}`).toBeGreaterThanOrEqual(3)
    })
    it(`${tema}: el borde de los campos (borde-fuerte) sobre las superficies donde cae, salvo FALLAS`, () => {
      const malos: string[] = []
      for (const f of SUPERFICIES_DE_CAMPO) if (razon(tema, 'borde-fuerte', f) < 3 && !esFalla(tema, 'borde-fuerte', f)) malos.push(`borde-fuerte sobre ${f}: ${r2(razon(tema, 'borde-fuerte', f))}`)
      expect(malos).toEqual([])
    })
    it(`${tema}: el texto sobre el botón (texto-sobre-accion) llega a 4,5:1 sobre accion, accion-hover, logrado y flojo`, () => {
      for (const fondo of ['accion', 'accion-hover', 'logrado', 'flojo']) expect(razon(tema, 'texto-sobre-accion', fondo), fondo).toBeGreaterThanOrEqual(4.5)
    })
  }
})

describe('LS472 · la lista de FALLAS dice la verdad', () => {
  it.each(FALLAS)('$tema: $frente sobre $fondo sigue en $medido (por debajo de $umbral)', (f) => {
    const real = r2(razon(f.tema, f.frente, f.fondo))
    expect(real, 'el token cambió: actualizá FALLAS (o sacá la entrada si ya llega)').toBe(f.medido)
    expect(real).toBeLessThan(f.umbral)
  })
})

describe('LS472 · propuestas para Mauro (docs/calidad/ls472-contraste.md): con estos valores cumplen', () => {
  const con = (tema: Tema, cambios: Record<string, string>) => (frente: string, fondo: string) =>
    contraste(cambios[frente] ?? TOKENS[tema][frente]!, cambios[fondo] ?? TOKENS[tema][fondo]!)

  it('claro: texto-suave #646e83 llega a 4,5:1 sobre todos los fondos', () => {
    const c = con('claro', { 'texto-suave': '#646e83' })
    for (const f of FONDOS) expect(c('texto-suave', f), f).toBeGreaterThanOrEqual(4.5)
  })
  it('oscuro: accion #6a8eff llega a 4,5:1 sobre todos los fondos (y el texto sobre el botón sigue pasando)', () => {
    const c = con('oscuro', { accion: '#6a8eff' })
    for (const f of FONDOS) expect(c('accion', f), f).toBeGreaterThanOrEqual(4.5)
    expect(c('texto-sobre-accion', 'accion')).toBeGreaterThanOrEqual(4.5)
  })
  it('claro: borde-fuerte #818da1 llega a 3:1 sobre base, tarjeta y suave', () => {
    const c = con('claro', { 'borde-fuerte': '#818da1' })
    for (const f of SUPERFICIES_DE_CAMPO) expect(c('borde-fuerte', f), f).toBeGreaterThanOrEqual(3)
  })
  it('oscuro: borde-fuerte #66758c llega a 3:1 sobre base, tarjeta y suave', () => {
    const c = con('oscuro', { 'borde-fuerte': '#66758c' })
    for (const f of SUPERFICIES_DE_CAMPO) expect(c('borde-fuerte', f), f).toBeGreaterThanOrEqual(3)
  })
})
