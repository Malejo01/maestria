// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { CargaFallida } from './carga-fallida'
import { CARGA_FALLIDA, ELEGIR_NIVEL_Y_MATERIA, ERRORES, ERRORES_QUE_SE_REPITEN, EXPLICACION_Y_REVANCHA, MI_PROGRESO, PANTALLA_DE_RESULTADOS } from '@/lib/textos'

/** EQD3.3 · Lo que lee el alumno, sin tecnicismos. */
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('EQD3.3 · las palabras del alumno', () => {
  it('dicen lo nuevo', () => {
    expect([
      ELEGIR_NIVEL_Y_MATERIA.queNivelDetalle,
      MI_PROGRESO.detalle,
      MI_PROGRESO.pestanas.tips,
      MI_PROGRESO.tips.resumenTitulo,
      MI_PROGRESO.tips.queCargamos,
      MI_PROGRESO.tips.tocarParaVer,
      MI_PROGRESO.esperaATuDocente,
      EXPLICACION_Y_REVANCHA.cercaDetalle,
      PANTALLA_DE_RESULTADOS.aSeguirPracticando.subtitulo(false),
      PANTALLA_DE_RESULTADOS.excelente.subtitulo(false),
      ERRORES_QUE_SE_REPITEN.dialogoDetalle,
    ]).toEqual([
      'Elegí en qué nivel estás.',
      'Lo que hiciste, qué repasar y consejos.',
      'Mis consejos',
      'Mis consejos',
      'tus consejos',
      'Tocá para ver el consejo',
      'Falta que la corrija tu docente',
      'Guardamos este tema en tus consejos, dentro de Mi progreso, para que lo repases cuando quieras.',
      'Repasá los temas que te salieron mal.',
      '¡Te salió muy bien!',
      'Elegí un tema para practicar un ratito.',
    ])
    expect(Object.values(MI_PROGRESO.tips.vacio).join(' ')).not.toMatch(/\btips?\b/i)
  })
})

describe('EQD3.3 · una carga que falló, para el alumno', () => {
  const falla = 'relation "quiz_attempts" does not exist'
  const dibujar = (detalle?: string, delAlumno = true) => render(<CargaFallida que="tus tareas" detalle={detalle} delAlumno={delAlumno} onReintentar={() => {}} />)

  it('no muestra el detalle: queda en el registro', () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {})
    dibujar(falla)
    expect(screen.getByText(CARGA_FALLIDA.delAlumno)).toBeTruthy()
    expect(screen.queryByText(falla)).toBeNull()
    expect(document.body.textContent).not.toContain('consulta')
    expect(registro).toHaveBeenCalledWith(expect.any(String), falla)
  })

  it('sin conexión dice eso', () => {
    dibujar(ERRORES.sinConexion)
    expect(screen.getByText(ERRORES.sinConexion)).toBeTruthy()
    expect(screen.queryByText(CARGA_FALLIDA.delAlumno)).toBeNull()
  })

  it('la docente sigue viendo lo de siempre', () => {
    dibujar(falla, false)
    expect(screen.getByText(CARGA_FALLIDA.detalle)).toBeTruthy()
    expect(screen.getByText(falla)).toBeTruthy()
  })
})
