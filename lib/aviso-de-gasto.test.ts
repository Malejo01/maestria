import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { avisoDeGasto, cabeceraDelAviso, ventanaDelAviso } from '@/lib/aviso-de-gasto'

/** L66-3 (N10): si un anuncio gasta sin traer registros. */
const ventana = { desde: '2027-01-12', hasta: '2027-01-12' }
const reg = (utmContent: string | null, registro = '2027-01-12T15:00:00Z', canal: string | null = 'meta') => ({ registro, utmContent, canal })
const aviso = (gasto: Record<string, number>, docentes: ReturnType<typeof reg>[] | null = []) => avisoDeGasto({ ventana, gasto, docentes })
const texto = (a: { lineas: string[] }) => a.lineas.join('\n')

describe('avisoDeGasto', () => {
  it('con gasto y sin registros avisa, por ángulo', () => {
    const r = aviso({ a1: 1000, a2: 1000, a3: 1000 }, [reg('a2-feed')])
    expect(r.estado).toBe('avisar')
    expect(texto(r)).toContain('AVISO a1: gastó $1000 y no trajo ningún docente registrado.')
    expect(texto(r)).toContain('a2: gastó $1000 y trajo 1.')
    expect(texto(r)).toContain('AVISO a3')
  })

  it('con gasto solo donde hubo registros no avisa', () => {
    expect(aviso({ a1: 1000, a2: 0, a3: 1000 }, [reg('a1-x'), reg('a3-y')]).estado).toBe('sin-aviso')
  })

  it('sin el gasto de un ángulo no dice que está todo bien', () => {
    const r = aviso({ a1: 1000 }, [reg('a1-x')])
    expect(r.estado).toBe('no-se-sabe')
    expect(texto(r)).toContain('a2: no sé cuánto gastó')
    expect(aviso({}).estado).toBe('no-se-sabe')
  })

  it('un aviso pesa más que un dato que falta', () => {
    expect(aviso({ a1: 1000 }).estado).toBe('avisar')
  })

  it('sin la tabla de hitos no se sabe', () => {
    const r = aviso({ a1: 1000, a2: 1000, a3: 1000 }, null)
    expect(r.estado).toBe('no-se-sabe')
    expect(texto(r)).toContain('064')
    expect(texto(r)).not.toContain('AVISO')
  })

  it('cuenta por día de Argentina y dentro de la ventana', () => {
    // La 01:00 UTC del 13 es todavía el 12 en Argentina; las 02:00 UTC del 12 son el 11.
    const gasto = { a1: 1000, a2: 0, a3: 0 }
    expect(aviso(gasto, [reg('a1-x', '2027-01-13T01:00:00Z')]).estado).toBe('sin-aviso')
    expect(aviso(gasto, [reg('a1-x', '2027-01-12T02:00:00Z')]).estado).toBe('avisar')
  })

  it('dice si hubo registros del anuncio sin ángulo (utm_content roto)', () => {
    const r = aviso({ a1: 1000, a2: 0, a3: 0 }, [reg(null), reg('cualquiera'), reg(null, undefined, 'ig')])
    expect(texto(r)).toContain('Hubo 2 registros del anuncio sin ángulo')
  })

  it('el script solo lee y usa la función', () => {
    const script = readFileSync('scripts/qa/aviso-de-gasto.ts', 'utf8')
    expect(script).toContain('prenderSoloLectura()')
    expect(script).toContain('avisoDeGasto(')
  })
})

describe('ventanaDelAviso', () => {
  it('sin fechas son los 3 días anteriores a hoy, en Argentina', () => {
    // A la 01:00 UTC del 13 en Argentina todavía es 12.
    expect(ventanaDelAviso(new Date('2027-01-13T01:00:00Z'))).toEqual({ desde: '2027-01-09', hasta: '2027-01-11' })
    expect(ventanaDelAviso(new Date('2027-01-13T12:00:00Z'))).toEqual({ desde: '2027-01-10', hasta: '2027-01-12' })
  })
  it('la cabecera dice cuántos días mira y que el gasto es el de esos días', () => {
    expect(cabeceraDelAviso({ desde: '2027-01-10', hasta: '2027-01-12' })).toBe('Del 2027-01-10 al 2027-01-12 (3 días). El --gasto tiene que ser el de esos 3 días.')
    expect(cabeceraDelAviso({ desde: '2027-01-12', hasta: '2027-01-12' })).toBe('Del 2027-01-12 al 2027-01-12 (1 día). El --gasto tiene que ser el de ese día.')
  })
  it('acepta --desde y --hasta, y rechaza lo mal escrito', () => {
    const ahora = new Date('2027-01-15T12:00:00Z')
    expect(ventanaDelAviso(ahora, '2027-01-11')).toEqual({ desde: '2027-01-11', hasta: '2027-01-14' })
    expect(() => ventanaDelAviso(ahora, 'ayer')).toThrow()
  })
})
