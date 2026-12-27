import { describe, expect, it } from 'vitest'
import { CORTAS_REVISADAS, ENSAYO } from '@/lib/textos'
import { leerFuente as fuente } from './lib/fuente'

describe('EQD5.2 · los textos que ve el docente', () => {
  it('la pestaña dice «Traer preguntas de Moodle», y la ayuda la nombra igual', () => {
    expect(fuente('lib/textos.ts')).toContain("importar: 'Traer preguntas de Moodle'")
    expect(fuente('lib/como-hago.ts')).not.toContain('«Importar preguntas (Moodle)»')
  })
  it('al fallar el guardado se dice que lo escrito sigue ahí', () => {
    expect(ENSAYO.correcciones.noSePudoConfirmar).toBe('No pudimos guardar. Lo que escribiste sigue acá: probá de nuevo.')
  })
  it('las cortas se explican sin hablar de intentos', () => {
    expect(CORTAS_REVISADAS.detalle).toContain('Si no estás de acuerdo, la cambiás y se actualiza la nota.')
    expect(CORTAS_REVISADAS.detalle).not.toContain('intento')
  })
})
