import { describe, expect, it } from 'vitest'
import { COMPARTIR_PROGRESO, ENCUESTA, OPINIONES_ADMIN, PREGUNTAS_DE_LA_ENCUESTA } from './textos'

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
