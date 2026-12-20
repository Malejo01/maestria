import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { COMPARTIR_NO_VE, COMPARTIR_PROGRESO, COMPARTIR_QUE_VE, ENCUESTA, OPINIONES_ADMIN, PREGUNTAS_DE_LA_ENCUESTA, PREPARAR } from './textos'

describe('BR12 · las preguntas de la encuesta dicen lo mismo en la tarjeta del alumno y en el panel del admin', () => {
  it('«¿Te sirvieron estas prácticas?», «¿Recomendarías MaestrIA a un compañero?» y «¿MaestrIA te ayudó a prepararte?»', () => {
    expect(ENCUESTA.segundaPractica.titulo).toBe(PREGUNTAS_DE_LA_ENCUESTA.sirvio)
    expect(ENCUESTA.segundaPractica.recomendarias).toBe(PREGUNTAS_DE_LA_ENCUESTA.recomendaria)
    expect(ENCUESTA.postExamen.titulo).toBe(PREGUNTAS_DE_LA_ENCUESTA.ayudo)
    expect(OPINIONES_ADMIN.preguntaSirvio.startsWith(PREGUNTAS_DE_LA_ENCUESTA.sirvio)).toBe(true)
    expect(OPINIONES_ADMIN.preguntaAyudo.startsWith(PREGUNTAS_DE_LA_ENCUESTA.ayudo)).toBe(true)
    expect(OPINIONES_ADMIN.recomendaria).toBe(PREGUNTAS_DE_LA_ENCUESTA.recomendaria)
  })
  it('las preguntas nombran de qué hablan (sin «la» suelto)', () => {
    expect(PREGUNTAS_DE_LA_ENCUESTA.recomendaria).toContain('MaestrIA')
    expect(PREGUNTAS_DE_LA_ENCUESTA.sirvio).toContain('prácticas')
  })
  it('la escala se lee en una línea', () => {
    expect(ENCUESTA.puntajeAyuda).toBe('1 = poco · 5 = mucho')
  })
  it('al dejar de compartir se dice «tu progreso», no «tu detalle»', () => {
    expect(COMPARTIR_PROGRESO.avisoNo).toContain('ya no ve tu progreso')
  })
})

describe('BS4 · la casilla y la pantalla de la materia dicen lo mismo de lo que ve el profe', () => {
  it('es una sola redacción, con «si aprobaste» y sin «cómo te fue»', () => {
    expect(COMPARTIR_PROGRESO.queVe).toBe(COMPARTIR_QUE_VE)
    expect(COMPARTIR_PROGRESO.noVe).toBe(COMPARTIR_NO_VE)
    expect(PREPARAR.programa.compartirDetalle).toBe(`${COMPARTIR_QUE_VE} ${COMPARTIR_NO_VE}`)
    expect(COMPARTIR_QUE_VE).toContain('si aprobaste el examen')
    expect(COMPARTIR_QUE_VE).not.toMatch(/cómo te fue/i)
  })
  it('el borrador de /privacidad sigue siendo borrador y dice lo mismo', () => {
    const borrador = readFileSync(join(process.cwd(), 'docs/legal/br3-compartir-progreso-borrador.md'), 'utf8')
    expect(borrador).toContain('BORRADOR')
    expect(borrador).toContain('si aprobaste el examen')
    expect(borrador).toContain('cuándo usaste MaestrIA por última vez')
  })
})
