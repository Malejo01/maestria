import { describe, expect, it } from 'vitest'
import { detalleDeTarea } from './avisos-alumno'
import { intentoParaElAlumno } from './diagnostico-intento'
import { sinMarcaDeVersion, tituloDelOriginal } from './duplicar-tarea'
import { etiquetasDeTareas } from './etiqueta-de-tarea'
import { mensajeComoLeFue, mensajeRecordatorio, mensajeRecordatorioAlGrupo } from './mensajes-whatsapp'

/**
 * EQD4.1 · La docente corrige una tarea entregada («Guardar como copia»): el original queda «… (versión anterior)». Si
 * después manda ESE a otro grupo, lo que lee el alumno no lleva la marca.
 */
const marcado = tituloDelOriginal('Fracciones', 'Fracciones')!

describe('EQD4.1 · lo que lee el alumno no lleva la marca', () => {
  it('así queda el original que se puede volver a mandar', () => {
    expect(marcado).toBe('Fracciones (versión anterior)')
  })

  it('la campanita', () => {
    expect(detalleDeTarea('3.º B', marcado)).not.toContain('versión anterior')
  })

  it('Mi progreso y el intento abierto (con sesión o de invitado)', () => {
    expect(intentoParaElAlumno({ id: 1, title: `${marcado.slice(0, -1)} 2)` })).toEqual({ id: 1, title: 'Fracciones' })
    expect(intentoParaElAlumno({ id: 1, title: marcado, es_diagnostico: true, score: 3 })).toEqual({ id: 1, title: 'Fracciones', diagnostico: true })
    expect(intentoParaElAlumno({ id: 1, title: null })).toEqual({ id: 1, title: null })
  })

  it('los mensajes que la docente copia para mandarle', () => {
    const mensajes = [
      mensajeRecordatorio({ nombre: 'Lu', tarea: marcado, hasta: null, link: 'https://ejemplo' }),
      mensajeRecordatorioAlGrupo({ nombres: ['Lu'], tarea: marcado, hasta: null, link: 'https://ejemplo' }),
      mensajeComoLeFue({ nombre: 'Lu', tarea: marcado, mejor: 8, reforzar: [] }),
    ]
    for (const m of mensajes) expect(m).not.toContain('versión anterior')
  })

  it('con las dos en Mis tareas se distinguen por la fecha en que se mandaron', () => {
    const [copia, vieja] = etiquetasDeTareas(
      [
        { titulo: 'Fracciones', creada: '2026-11-10T15:00:00Z', preguntas: 5 },
        { titulo: sinMarcaDeVersion(marcado), creada: '2026-12-20T15:00:00Z', preguntas: 5 },
      ],
      { sinPreguntas: true },
    )
    expect(copia).not.toBe(vieja)
  })

  it('lo que la docente escribió distinto de la marca no se toca', () => {
    for (const titulo of ['Comparar con la versión anterior', 'Fracciones (Versión anterior)', 'Fracciones (versión anterior) para repasar', '(versión anterior)']) {
      expect(sinMarcaDeVersion(titulo)).toBe(titulo)
    }
  })
})
