import { describe, expect, it } from 'vitest'
import { celdaCsvEntreComillas, neutralizarFormula } from './csv-seguro'

describe('LS381 · el CSV que baja el docente no trae fórmulas', () => {
  it.each(['=HYPERLINK("http://malo.example","clic")', '+cmd|calc', '-2+3', '@SUM(A1)', '\t=1+1', '\r=1+1'])('«%s» queda como texto', (valor) => {
    expect(neutralizarFormula(valor).startsWith("'")).toBe(true)
    expect(celdaCsvEntreComillas(valor).startsWith(`"'`)).toBe(true)
  })

  it('un nombre común, una nota o una fecha quedan igual', () => {
    for (const v of ['Ana Gómez', '8,5', '12/12/2026 10:30', 'Fracciones (80 %) | Ecuaciones (50 %)', '']) expect(neutralizarFormula(v)).toBe(v)
  })

  it('las comillas dobles se duplican y todo va entre comillas', () => {
    expect(celdaCsvEntreComillas('Ana "la Mejor"')).toBe('"Ana ""la Mejor"""')
    expect(celdaCsvEntreComillas('=1+1;2')).toBe(`"'=1+1;2"`)
  })
})

import { armarCsv } from './csv-seguro'
describe('LS381 · armarCsv (planilla del grupo y de la tarea)', () => {
  it('el nombre de un invitado con una fórmula baja como texto, y el resto del archivo no cambia', () => {
    const csv = armarCsv([['Alumno', 'Nota'], ['=HYPERLINK("http://malo.example","Ver")', '8,5'], ['Ana', '9']])
    expect(csv.startsWith('\uFEFF"Alumno";"Nota"\r\n')).toBe(true)
    expect(csv).toContain(`"'=HYPERLINK(""http://malo.example"",""Ver"")";"8,5"`)
    expect(csv.endsWith('"Ana";"9"')).toBe(true)
    expect(csv.split('\r\n').some((l) => /^"?[=+@]/.test(l.replace('\uFEFF', '')))).toBe(false)
  })
})
