import { describe, expect, it } from 'vitest'
import { noLeLlegaNingunMail, PREFERENCIAS_POR_DEFECTO, preferenciaDe, quiereRecibir } from '@/lib/email/tipos'

describe('preferencias de mail', () => {
  it('las tres bienvenidas comparten interruptor', () => {
    expect(['bienvenida_1', 'bienvenida_2', 'bienvenida_3', 'practico', 'semanal'].map((t) => preferenciaDe(t as never))).toEqual(['bienvenida', 'bienvenida', 'bienvenida', 'practico', 'semanal'])
  })

  it('«No te llega ningún mail» con los tres apagados o con la baja total, y con uno prendido no', () => {
    expect(noLeLlegaNingunMail(PREFERENCIAS_POR_DEFECTO)).toBe(false)
    expect(noLeLlegaNingunMail({ ...PREFERENCIAS_POR_DEFECTO, bienvenida: false, semanal: false })).toBe(false)
    expect(noLeLlegaNingunMail({ ...PREFERENCIAS_POR_DEFECTO, bienvenida: false, semanal: false, practico: false })).toBe(true)
    expect(noLeLlegaNingunMail({ ...PREFERENCIAS_POR_DEFECTO, bajaTotalEl: '2026-11-30T00:00:00Z' })).toBe(true)
  })

  it('quiereRecibir respeta la baja total antes que cada interruptor', () => {
    expect(quiereRecibir({ ...PREFERENCIAS_POR_DEFECTO, bajaTotalEl: '2026-11-30T00:00:00Z' }, 'semanal')).toBe('baja_total')
    expect(quiereRecibir({ ...PREFERENCIAS_POR_DEFECTO, semanal: false }, 'semanal')).toBe('preferencia_apagada')
    expect(quiereRecibir(PREFERENCIAS_POR_DEFECTO, 'semanal')).toBe('si')
  })
})
