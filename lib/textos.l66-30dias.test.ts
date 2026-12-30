import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mensajeTopeCuestionarios } from '@/lib/planes'
import { ALUMNOS_LANDING, PLAN, REPARTO } from '@/lib/textos'

/** El cupo gratis es una ventana de 30 días corridos: nada vuelve el 1.º del mes. */
describe('L66 · el cupo no es del mes calendario', () => {
  it('el reparto no habla de este mes ni del próximo', () => {
    const dichos = [
      REPARTO.cupo.gasta(3, 5),
      REPARTO.cupo.gasta(1, 1),
      REPARTO.cupo.noEntran(3, 1),
      REPARTO.errores.noEntran(3, 2),
    ]
    for (const texto of dichos) expect(texto).not.toMatch(/\bmes\b/)
    expect(REPARTO.cupo.gasta(3, 5)).toBe('3 prácticas = 3 cuestionarios. Te quedan 5.')
  })

  it('a la hora anunciada se libera un lugar, no todos', () => {
    expect(PLAN.limite.vuelveEl('2 de enero', '10:00')).toBe(
      'Desde el 2 de enero a las 10:00, MaestrIA vuelve a armarte una tarea.',
    )
  })

  it('el error del tope nombra a MaestrIA, que es quien arma', () => {
    expect(mensajeTopeCuestionarios(10)).toBe('MaestrIA arma hasta 10 tareas cada 30 días, y ya llegaste.')
  })

  it('el pase dura hasta 7 días después del examen', () => {
    expect(ALUMNOS_LANDING.pase).toBe(
      'Con el pase de la materia, el plan completo y los simulacros hasta 7 días después del examen.',
    )
  })

  it('la ayuda tampoco', () => {
    for (const nombre of ['repartir-la-practica', 'planes-y-pagos']) {
      expect(readFileSync(`content/ayuda/${nombre}.md`, 'utf8')).not.toMatch(/próximo mes|cuestionarios por mes/)
    }
  })
})
