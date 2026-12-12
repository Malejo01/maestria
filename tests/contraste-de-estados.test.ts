/**
 * LS370 · Contraste de los estados (deshabilitado, error, éxito, alerta, enlace sobre fondo de estado, placeholder) en los dos temas.
 * AA: 4,5:1 en texto normal, 3:1 en texto grande y en bordes de foco/campo. Se calcula con los valores de `app/tokens.css`; si un par
 * baja, se cambia qué token usa el componente, nunca el valor del token. Complementa `tests/contraste-sobre-fondos-de-estado.test.ts`
 * (que cubre el texto suave sobre `bg-*-fondo`): acá van los pares de color de texto y los fondos translúcidos.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contraste, contrasteDeClases, mezclar, TEMAS, TOKENS, tokensDe } from './lib/contraste'
import { leerFuente } from './lib/fuente'
import { textoSobreFondo } from './lib/texto-sobre-fondo'

const RAIZ = join(__dirname, '..')

/** Pares en uso: [descripción, color de frente, color de fondo, mínimo]. */
const PARES: Array<[string, string, string, number]> = [
  ['botón principal deshabilitado (texto)', 'texto-suave', 'superficie-base', 4.5],
  ['botón principal «parece habilitado» (texto)', 'texto-sobre-accion', 'accion', 4.5],
  ['botón secundario deshabilitado (texto)', 'texto-suave', 'superficie-base', 4.5],
  ['placeholder de campo', 'texto-suave', 'superficie-tarjeta', 4.5],
  ['placeholder de campo sobre la página', 'texto-suave', 'superficie-base', 4.5],
  ['texto de error sobre campo', 'flojo', 'superficie-tarjeta', 4.5],
  ['texto de error sobre la página', 'flojo', 'superficie-base', 4.5],
  ['borde del campo con error', 'flojo', 'superficie-tarjeta', 3],
  ['borde del campo', 'borde-fuerte', 'superficie-tarjeta', 1.4],
  ['aviso de éxito (texto)', 'logrado', 'logrado-fondo', 4.5],
  ['aviso de alerta (texto)', 'flojo', 'flojo-fondo', 4.5],
  ['aviso de éxito (texto principal)', 'texto', 'logrado-fondo', 4.5],
  ['aviso de alerta (texto principal)', 'texto', 'flojo-fondo', 4.5],
  ['anillo de foco sobre tarjeta', 'foco', 'superficie-tarjeta', 3],
  ['anillo de foco sobre la página', 'foco', 'superficie-base', 3],
  ['anillo de foco sobre superficie suave', 'foco', 'superficie-suave', 3],
  ['anillo de foco sobre aviso de éxito', 'foco', 'logrado-fondo', 3],
  ['anillo de foco sobre aviso de alerta', 'foco', 'flojo-fondo', 3],
  ['enlace sobre tarjeta', 'accion', 'superficie-tarjeta', 4.5],
  ['enlace sobre la página', 'accion', 'superficie-base', 4.5],
  ['enlace sobre fondo acción tenue', 'accion', 'accion-tenue', 4.5],
  ['enlace sobre fondo de estado (éxito/alerta/suave): usa accion-hover', 'accion-hover', 'logrado-fondo', 4.5],
  ['enlace sobre fondo alerta: usa accion-hover', 'accion-hover', 'flojo-fondo', 4.5],
  ['enlace sobre superficie suave: usa accion-hover', 'accion-hover', 'superficie-suave', 4.5],
]

describe('pares de color de los estados, en los dos temas', () => {
  it('lee los dos temas de tokens.css, completos', () => {
    for (const tema of TEMAS) for (const t of ['texto', 'texto-suave', 'accion', 'flojo', 'logrado', 'foco', 'flojo-fondo', 'logrado-fondo', 'superficie-suave', 'accion-tenue']) expect(TOKENS[tema][t], `${tema} ${t}`).toMatch(/^#[0-9a-f]{6}$/)
  })

  for (const [que, frente, fondo, minimo] of PARES) {
    for (const tema of TEMAS) {
      it(`${que} · ${tema}`, () => {
        expect(contraste(TOKENS[tema][frente], TOKENS[tema][fondo]), `${frente} sobre ${fondo}`).toBeGreaterThanOrEqual(minimo)
      })
    }
  }

  it('el cálculo mide bien (blanco/negro 21, par conocido, mezcla)', () => {
    expect(contraste('#ffffff', '#000000')).toBeCloseTo(21, 1)
    expect(contraste('#777777', '#ffffff')).toBeCloseTo(4.48, 1)
    expect(mezclar('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(tokensDe('[data-theme="claro"] { --a: #ffffff; }\n[data-theme="oscuro"] { --a: #000000; }')).toEqual({ claro: { a: '#ffffff' }, oscuro: { a: '#000000' } })
  })
})

// --- Qué clases de texto caen sobre qué fondos de estado, en el código --------------------------------------------------

const FONDOS = ['logrado-fondo', 'flojo-fondo', 'superficie-suave', 'accion-tenue', 'flojo/5', 'flojo/10', 'flojo/15', 'flojo/20', 'flojo/30', 'logrado/10', 'accion/10']
const TEXTOS = ['texto-suave', 'accion', 'flojo', 'logrado', 'flojo/80']

/** Pares texto/fondo que no llegan a 4,5:1 en algún tema. */
const MALOS = FONDOS.flatMap((f) => TEXTOS.map((t) => [t, f] as const)).filter(([t, f]) => TEMAS.some((tema) => contrasteDeClases(tema, t, f) < 4.5))

const escapar = (s: string) => s.replace(/[/]/g, '\\/')
const reFondo = (f: string) => new RegExp(`(?<![:\\w-])bg-${escapar(f)}(?![\\w/-])`)
const reTexto = (t: string) => new RegExp(`(?<![:\\w-])text-${escapar(t)}(?![\\w/-])`)
/** Un ícono suelto (`<Check className="h-4 w-4 text-flojo" />`) es un componente gráfico: pide 3:1, no 4,5. */
const ES_ICONO = /<[A-Z]\w*\s[^>]*\b(?:size|w|h)-[\d[][^>]*\/>/

function usosMalos(codigo: string): string[] {
  const lineas = codigo.split(/\r?\n/)
  const halladas: string[] = []
  for (const [t, f] of MALOS) {
    for (const n of textoSobreFondo(codigo, reFondo(f), reTexto(t))) {
      if (ES_ICONO.test(lineas[n - 1])) continue
      halladas.push(`${n}: text-${t} sobre bg-${f}`)
    }
  }
  return halladas
}

/**
 * Envoltorios de un ícono suelto (`<span className="… bg-superficie-suave text-accion"><Icono /></span>`): un ícono es un componente
 * gráfico y pide 3:1, no 4,5:1; `accion` sobre `superficie-suave` da 4,07 en el tema oscuro. Cuántos hay por archivo; si un archivo
 * deja de tenerlos, la excepción sobra y el test lo dice. Un texto (iniciales, número) sobre ese fondo usa `accion-hover`.
 */
const SOLO_ICONO: Record<string, number> = {
  'components/alumno/progreso/dominio-por-tema.tsx': 1,
  'components/alumno/progreso/intento-del-historial.tsx': 2,
  'components/curriculum-selector.tsx': 1,
  'components/docente/mis-materias.tsx': 1,
  'components/teacher-onboarding-modal.tsx': 1,
}

function archivosDe(ruta: string): string[] {
  const abs = join(RAIZ, ruta)
  if (statSync(abs).isFile()) return [ruta]
  return readdirSync(abs).flatMap((n) => archivosDe(join(ruta, n)))
}

describe('texto sobre fondos de estado en el código', () => {
  it('el análisis conoce los pares que fallan (si cambia un token, esto avisa)', () => {
    const claves = MALOS.map(([t, f]) => `${t}|${f}`)
    expect(claves).toContain('texto-suave|flojo-fondo')
    expect(claves).toContain('accion|superficie-suave')
    expect(claves).toContain('flojo|flojo/10')
    expect(claves).not.toContain('flojo|flojo-fondo')
  })

  it('el detector ve el texto y el fondo, y deja pasar los íconos', () => {
    expect(usosMalos('<p className="bg-flojo/10 text-flojo">x</p>')).toEqual(['1: text-flojo sobre bg-flojo/10'])
    expect(usosMalos('<div className="bg-superficie-suave">\n  <a className="text-accion">x</a>\n</div>')).toEqual(['2: text-accion sobre bg-superficie-suave'])
    expect(usosMalos('<div className="bg-flojo/10">\n  <AlertTriangle className="w-4 h-4 text-flojo shrink-0" />\n</div>')).toEqual([])
    expect(usosMalos('<p className="bg-flojo/10 text-texto">x</p>')).toEqual([])
    expect(usosMalos('<p className="hover:bg-flojo/10 text-flojo">x</p>')).toEqual([])
    expect(usosMalos('<p className="bg-superficie-suave text-accion-hover">x</p>')).toEqual([])
  })

  it('ningún texto de color cae sobre un fondo con el que no llega a AA', () => {
    const fuera: string[] = []
    const excepciones: Record<string, number> = {}
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!/\.tsx$/.test(ruta) || ruta.includes('.test.') || ruta.startsWith('components/ui/')) continue
      let permitidas = SOLO_ICONO[ruta] ?? 0
      for (const uso of usosMalos(leerFuente(join(RAIZ, archivo), 'utf8'))) {
        if (permitidas > 0 && uso.endsWith('text-accion sobre bg-superficie-suave')) {
          permitidas--
          excepciones[ruta] = (excepciones[ruta] ?? 0) + 1
          continue
        }
        fuera.push(`${ruta}:${uso}`)
      }
    }
    expect(excepciones, 'Una excepción de SOLO_ICONO ya no se usa (o se usa de menos): sacala de la lista').toEqual(SOLO_ICONO)
    expect(fuera, 'Sobre fondos de estado usá text-texto (o accion-hover para enlaces): ese par no llega a 4,5:1 en algún tema').toEqual([])
  })

  it('ningún placeholder se atenúa con opacidad: texto-suave solo ya está al límite', () => {
    const fuera: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!/\.tsx$/.test(ruta) || ruta.includes('.test.')) continue
      leerFuente(join(RAIZ, archivo), 'utf8').split(/\r?\n/).forEach((l, i) => { if (/placeholder:opacity-/.test(l)) fuera.push(`${ruta}:${i + 1}`) })
    }
    expect(fuera, 'placeholder:opacity-70 baja el contraste a 2,8:1 (claro) y 4,0:1 (oscuro)').toEqual([])
  })
})
