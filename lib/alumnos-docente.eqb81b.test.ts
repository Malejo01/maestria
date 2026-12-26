import { describe, expect, it } from 'vitest'
import { armarTemas, temasDeIntentos, temasFlojosDeUnaTarea, type IntentoParaTemas } from './alumnos-docente'

/** EQB8.1b · Temas flojos de UNA tarea. */
const tema = (correctas: number, calificadas: number) => armarTemas([{ tema: 'Fracciones', correctas, calificadas }])
const flojos = (c: number, n: number) => temasFlojosDeUnaTarea(tema(c, n))

describe('temasFlojosDeUnaTarea · bordes', () => {
  it('0/1 no se nombra (una sola pregunta es azar)', () => expect(flojos(0, 1)).toEqual([]))
  it('1/2 no (justo la mitad)', () => expect(flojos(1, 2)).toEqual([]))
  it('0/2 sí', () => expect(flojos(0, 2)).toEqual(['Fracciones']))
  it('4/5 no (80 %)', () => expect(flojos(4, 5)).toEqual([]))
  it('3/5 sí (60 %: «Flojo» según estadoDeTema)', () => expect(flojos(3, 5)).toEqual(['Fracciones']))
})

const intento = (extra: Partial<IntentoParaTemas>): IntentoParaTemas => ({ userId: 'ana', assignmentId: 10, dia: '2026-12-10', temas: ['Fracciones'], correctas: 0, calificadas: 0, respuestas: [], ...extra })

describe('temasDeIntentos · sinRespaldo', () => {
  it('un intento viejo con 3 temas y 5/10 (sin respuestas ubicables) no aporta temas', () => {
    const viejo = intento({ temas: ['Fracciones', 'Decimales', 'Potencias'], correctas: 5, calificadas: 10 })
    expect(temasDeIntentos([viejo], { sinRespaldo: true }).get('ana')).toBeUndefined()
    const porTema = temasDeIntentos([viejo]).get('ana') ?? []
    expect(porTema).toHaveLength(3) // la ficha sigue repartiendo el total
    expect(temasFlojosDeUnaTarea(armarTemas(temasDeIntentos([viejo], { sinRespaldo: true }).get('ana') ?? []))).toEqual([])
  })

  it('un intento con respuestas ubicadas sí cuenta', () => {
    const nuevo = intento({ respuestas: [{ topicName: 'Fracciones', correcta: false, veces: 3 }] })
    const t = armarTemas(temasDeIntentos([nuevo], { sinRespaldo: true }).get('ana') ?? [])
    expect(temasFlojosDeUnaTarea(t)).toEqual(['Fracciones'])
  })
})
