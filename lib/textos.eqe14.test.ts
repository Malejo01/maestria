import { expect, it } from 'vitest'
import { DIAGNOSTICO } from '@/lib/textos'

it('EQE1.4 · el motivo del diagnóstico que no cargó termina en un solo punto, lo traiga o no', () => {
  const esperado = 'No pudimos cargar tu reporte del diagnóstico. Sin conexión. Recargá la página para reintentar.'
  expect(DIAGNOSTICO.informeDelAlumno.noSePudoCargar('Sin conexión.')).toBe(esperado)
  expect(DIAGNOSTICO.informeDelAlumno.noSePudoCargar('Sin conexión')).toBe(esperado)
})
