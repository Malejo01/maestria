import { describe, expect, it } from 'vitest'
import { botonesDelGrupo } from './botones-del-grupo'

describe('botonesDelGrupo (AS6)', () => {
  it('sin diagnósticos: «Armar diagnóstico» es el principal y va primero', () => {
    expect(botonesDelGrupo({ abierto: true, cargado: true, puedeArmarDiagnostico: true, cantidadDeDiagnosticos: 0, cantidadDeTareas: 0 })).toEqual([
      { accion: 'armar', principal: true },
      { accion: 'mandar', principal: false },
    ])
  })

  it('con al menos un diagnóstico: «Mandar tarea» pasa a principal', () => {
    expect(botonesDelGrupo({ abierto: true, cargado: true, puedeArmarDiagnostico: true, cantidadDeDiagnosticos: 2, cantidadDeTareas: 0 })).toEqual([
      { accion: 'mandar', principal: true },
      { accion: 'armar', principal: false },
    ])
  })

  it('si no se puede armar diagnóstico, solo «Mandar tarea», como principal', () => {
    expect(botonesDelGrupo({ abierto: true, cargado: true, puedeArmarDiagnostico: false, cantidadDeDiagnosticos: 0, cantidadDeTareas: 0 })).toEqual([
      { accion: 'mandar', principal: true },
    ])
  })

  it('mientras no se leyeron los diagnósticos, ninguno (el lugar queda reservado)', () => {
    expect(botonesDelGrupo({ abierto: true, cargado: false, puedeArmarDiagnostico: false, cantidadDeDiagnosticos: 0, cantidadDeTareas: 0 })).toEqual([])
  })

  it('grupo cerrado: ninguno de los dos', () => {
    expect(botonesDelGrupo({ abierto: false, cargado: true, puedeArmarDiagnostico: true, cantidadDeDiagnosticos: 1, cantidadDeTareas: 0 })).toEqual([])
  })

  it('C561 · con tareas ya mandadas, «Mandar tarea» es el principal aunque no haya diagnósticos', () => {
    expect(botonesDelGrupo({ abierto: true, cargado: true, puedeArmarDiagnostico: true, cantidadDeDiagnosticos: 0, cantidadDeTareas: 1 })).toEqual([
      { accion: 'mandar', principal: true },
      { accion: 'armar', principal: false },
    ])
  })
})
