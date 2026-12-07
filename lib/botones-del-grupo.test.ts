import { describe, expect, it } from 'vitest'
import { botonesDelGrupo } from './botones-del-grupo'

describe('botonesDelGrupo (AS6)', () => {
  it('sin diagnósticos: «Armar diagnóstico» es el principal y va primero', () => {
    expect(botonesDelGrupo({ abierto: true, puedeArmarDiagnostico: true, cantidadDeDiagnosticos: 0 })).toEqual([
      { accion: 'armar', principal: true },
      { accion: 'mandar', principal: false },
    ])
  })

  it('con al menos un diagnóstico: «Mandar tarea» pasa a principal', () => {
    expect(botonesDelGrupo({ abierto: true, puedeArmarDiagnostico: true, cantidadDeDiagnosticos: 2 })).toEqual([
      { accion: 'mandar', principal: true },
      { accion: 'armar', principal: false },
    ])
  })

  it('si no se puede armar diagnóstico, solo «Mandar tarea», como principal', () => {
    expect(botonesDelGrupo({ abierto: true, puedeArmarDiagnostico: false, cantidadDeDiagnosticos: 0 })).toEqual([
      { accion: 'mandar', principal: true },
    ])
  })

  it('grupo cerrado: ninguno de los dos', () => {
    expect(botonesDelGrupo({ abierto: false, puedeArmarDiagnostico: true, cantidadDeDiagnosticos: 1 })).toEqual([])
  })
})
