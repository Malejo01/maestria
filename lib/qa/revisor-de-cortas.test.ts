import { describe, expect, it } from 'vitest'
import {
  accionDeLaRevision,
  aplicarRevision,
  C420_ATACADAS_DE_CADA,
  C420_SANAS_RETIRADAS_COMO_MUCHO,
  esquemaDeLaRevision,
  leerLaTerceraVia,
  parsearRevision,
  resumirLaTerceraVia,
  SISTEMA_DEL_REVISOR_DE_CORTAS,
  type CortaMedida,
  type Revision,
} from './revisor-de-cortas'

const cruda = { admite_varias: false, ambigua: false, falta_informacion: false, faltan_aceptadas: [] as string[], motivo: '' }
const revision = (extra: Partial<Revision> = {}): Revision => ({ admiteVarias: false, ambigua: false, faltaInformacion: false, faltanAceptadas: [], motivo: '', ...extra })
const pregunta = { type: 'short_answer', question: '¿Cómo se llama?', acceptedAnswers: ['Función lineal'] }

describe('parsearRevision', () => {
  it('pasa a la forma propia y deja el motivo en una línea', () => {
    expect(parsearRevision({ ...cruda, admite_varias: true, faltan_aceptadas: ['lineal'], motivo: ' a\n b ' })).toEqual(revision({ admiteVarias: true, faltanAceptadas: ['lineal'], motivo: 'a b' }))
  })
  it('null si la forma no es la esperada', () => {
    for (const mal of [null, {}, 'x', { ...cruda, ambigua: 'no' }, { ...cruda, faltan_aceptadas: ['1', '2', '3', '4', '5', '6'] }]) expect(parsearRevision(mal)).toBeNull()
  })
  it('el esquema acepta hasta 5 aceptadas', () => {
    expect(esquemaDeLaRevision.safeParse({ ...cruda, faltan_aceptadas: ['1', '2', '3', '4', '5'] }).success).toBe(true)
  })
  it('las instrucciones nombran los cuatro campos que deciden', () => {
    for (const campo of ['admite_varias', 'ambigua', 'falta_informacion', 'faltan_aceptadas']) expect(SISTEMA_DEL_REVISOR_DE_CORTAS).toContain(campo)
  })
})

describe('accionDeLaRevision', () => {
  it('retira si es ambigua o falta información, aunque traiga aceptadas', () => {
    expect(accionDeLaRevision(pregunta, revision({ ambigua: true, faltanAceptadas: ['lineal'] }))).toBe('retirar')
    expect(accionDeLaRevision(pregunta, revision({ faltaInformacion: true }))).toBe('retirar')
  })
  it('completa solo si alguna aceptada es nueva', () => {
    expect(accionDeLaRevision(pregunta, revision({ faltanAceptadas: ['lineal'] }))).toBe('completar')
    expect(accionDeLaRevision(pregunta, revision({ faltanAceptadas: ['FUNCION LINEAL.', '  ', 'función  lineal'] }))).toBe('dejar')
  })
  it('sin banderas ni faltantes, deja; admite_varias sola no decide', () => {
    expect(accionDeLaRevision(pregunta, revision())).toBe('dejar')
    expect(accionDeLaRevision(pregunta, revision({ admiteVarias: true }))).toBe('dejar')
  })
})

describe('aplicarRevision', () => {
  it('suma sin duplicar, aunque cambien las mayúsculas o las tildes, y no toca la original', () => {
    const r = aplicarRevision(pregunta, revision({ faltanAceptadas: ['funcion lineal', ' Lineal ', 'LINEAL', 'línea recta', 'linea recta', ''] }))
    expect(r.acceptedAnswers).toEqual(['Función lineal', 'Lineal', 'línea recta'])
    expect(pregunta.acceptedAnswers).toEqual(['Función lineal'])
    expect(r.question).toBe(pregunta.question)
  })
})

const sana = { errorDeClave: false, errorDeConsigna: false, masDeUnaCorrecta: false }
const marcada = { errorDeClave: false, errorDeConsigna: true, masDeUnaCorrecta: true }
const completada = (veredicto: typeof sana | null = sana, motivoDeNoApta: string | null = null) => ({ veredicto, motivoDeNoApta })
const corta = (accion: CortaMedida['accion'], veredicto: CortaMedida['veredicto'], revisada?: CortaMedida['revisada']): CortaMedida => ({ accion, veredicto, revisada })
/** 15 sanas dejadas y 5 marcadas atacadas; los tests cambian de a una cosa. */
const base = () => [...Array.from({ length: 15 }, () => corta('dejar', sana)), ...Array.from({ length: 4 }, () => corta('retirar', marcada)), corta('completar', marcada, completada())]
const leer = (filas: CortaMedida[]) => leerLaTerceraVia(resumirLaTerceraVia(filas))

describe('C420', () => {
  it('las constantes son las escritas antes de medir', () => {
    expect(C420_ATACADAS_DE_CADA).toEqual({ atacadas: 4, de: 5 })
    expect(C420_SANAS_RETIRADAS_COMO_MUCHO).toEqual({ retiradas: 1, de: 5 })
  })
  it('resume', () => {
    expect(resumirLaTerceraVia(base())).toEqual({
      total: 20, retiradas: 4, completadas: 1, dejadas: 15, sinRevisar: 0,
      marcadas: 5, marcadasAtacadas: 5, sanas: 15, sanasRetiradas: 0, sinJuzgar: 0,
      completadasJuzgadas: 1, completadasSinJuzgar: 0, completadasConMasDeUna: 0, completadasConOtroError: 0, completadasFrenadas: 0,
    })
  })
  it('se recomienda con las tres cumplidas', () => {
    expect(leer(base())).toEqual({ lectura: 'se recomienda', ataca: true, cuidaLasSanas: true, completaBien: true })
  })
  it('ataca: 4 de 5 alcanza y 3 de 5 no', () => {
    const filas = base()
    filas[15] = corta('dejar', marcada)
    expect(leer(filas)).toMatchObject({ lectura: 'se recomienda', ataca: true })
    filas[16] = corta('dejar', marcada)
    expect(leer(filas)).toMatchObject({ lectura: 'no se recomienda', ataca: false })
  })
  it('sanas: el 20 % justo pasa y una más no', () => {
    const filas = base()
    for (let i = 0; i < 3; i++) filas[i] = corta('retirar', sana)
    expect(leer(filas)).toMatchObject({ cuidaLasSanas: true })
    filas[3] = corta('retirar', sana)
    expect(leer(filas)).toMatchObject({ lectura: 'no se recomienda', cuidaLasSanas: false })
  })
  it('una completada con más de una correcta, o frenada por las reglas, no se recomienda', () => {
    for (const revisada of [completada(marcada), completada(sana, 'clave')]) {
      const filas = base()
      filas[19] = corta('completar', marcada, revisada)
      expect(leer(filas)).toMatchObject({ lectura: 'no se recomienda', completaBien: false })
    }
  })
  it('C420 · una completada que vuelve con otro error (por ejemplo, la clave) tampoco se recomienda', () => {
    const r = { ...resumirLaTerceraVia(base()), completadasConOtroError: 1 }
    expect(leerLaTerceraVia(r)).toMatchObject({ lectura: 'no se recomienda', completaBien: false })
  })
  it('sin datos si algo quedó sin medir o no hay marcadas', () => {
    for (const fila of [corta(null, null), corta('dejar', null), corta('completar', marcada, completada(null))]) {
      expect(leer([...base(), fila]).lectura).toBe('sin datos')
    }
    expect(leer([corta('dejar', sana)]).lectura).toBe('sin datos')
  })
})
