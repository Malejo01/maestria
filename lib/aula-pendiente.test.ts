import { describe, expect, it } from 'vitest'
import { mensajeSinTareas, vistaDelAulaParaAlumno } from '@/lib/aula-pendiente'
import { PROGRAMA_PENDIENTE } from '@/lib/textos'

describe('vistaDelAulaParaAlumno (AE3)', () => {
  it('sin programa: «espera» («Tu profe está preparando tu material»)', () => {
    expect(vistaDelAulaParaAlumno({ programaPendiente: true })).toBe('espera')
  })

  it('con programa: «material»', () => {
    expect(vistaDelAulaParaAlumno({ programaPendiente: false })).toBe('material')
  })

  it('si el dato no viene (ruta vieja o grupo sin materia), no se muestra la espera', () => {
    expect(vistaDelAulaParaAlumno({} as { programaPendiente: boolean })).toBe('material')
    expect(vistaDelAulaParaAlumno({ programaPendiente: undefined } as unknown as { programaPendiente: boolean })).toBe('material')
  })
})

describe('mensajeSinTareas (AE3)', () => {
  it('con todos los programas pendientes: «esperando», sea invitado o no', () => {
    expect(mensajeSinTareas({ todosPendientes: true, esInvitado: false })).toBe('esperando')
    expect(mensajeSinTareas({ todosPendientes: true, esInvitado: true })).toBe('esperando')
  })

  it('invitado con material: «invitado»', () => {
    expect(mensajeSinTareas({ todosPendientes: false, esInvitado: true })).toBe('invitado')
  })

  it('con cuenta y material: «conPractica» (el texto de hoy)', () => {
    expect(mensajeSinTareas({ todosPendientes: false, esInvitado: false })).toBe('conPractica')
  })

  it('los textos de «esperando» e «invitado» no mandan a practicar; el de hoy sí', () => {
    const t = PROGRAMA_PENDIENTE.sinTareas
    for (const caso of [t.esperando, t.invitado]) {
      expect(`${caso.titulo} ${caso.detalle}`).not.toMatch(/practic/i)
    }
    expect(`${t.esperando.titulo}${t.esperando.detalle}`.length).toBeGreaterThan(0)
  })
})
