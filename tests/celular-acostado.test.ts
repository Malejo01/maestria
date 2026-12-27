/**
 * EQD3.2 (3) · Con poca altura (celular acostado) el encabezado y la barra del cuestionario se achican, sin esconder
 * nada ni bajar los botones de 44 px. jsdom no mide ni aplica consultas de altura: se fijan las clases.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const leer = (ruta: string) => readFileSync(join(__dirname, '..', ruta), 'utf8')
const motor = leer('components/quiz-engine.tsx')
// Del encabezado a la barra de acción: lo que se ve mientras se responde.
const pantalla = motor.slice(motor.indexOf('{/* Teacher Preview Banner */}'), motor.indexOf('{/* L2: salir del cuestionario'))
const clasesCon = (marca: RegExp) => pantalla.split('\n').filter((l) => marca.test(l))

describe('EQD3.2 · celular acostado', () => {
  it('la variante es por altura, hasta 500 px', () => {
    expect(leer('app/globals.css')).toContain('@custom-variant poca-altura (@media (max-height: 500px));')
  })

  it.each([
    ['el encabezado', /px-4 py-3 .*flex items-center gap-4/],
    ['el tema', /className="px-4 pb-3/],
    ['la pregunta', /<main ref=\{preguntaRef\}/],
    ['la tarjeta del enunciado', /data-enunciado/],
    ['la barra de acción', /fixed bottom-0 left-0 right-0/],
  ])('%s gasta menos alto', (_que, marca) => {
    const lineas = clasesCon(marca)
    expect(lineas).toHaveLength(1)
    expect(lineas[0]).toContain('poca-altura:')
  })

  it('todos los botones de la barra bajan de 56 a 44 px, no menos, y ninguno se esconde', () => {
    const botones = clasesCon(/min-h-14/)
    expect(botones.length).toBeGreaterThan(4)
    for (const l of botones) expect(l).toContain('poca-altura:min-h-11')
    expect(pantalla).not.toMatch(/poca-altura:(hidden|sr-only|invisible|min-h-(\d\b|10))/)
  })
})
