import { describe, expect, it } from 'vitest'
import {
  CLAVE_DEL_PROGRAMA, VIGENCIA_DEL_PROGRAMA_MS, destinoDeLaBienvenida, fechaDeRendir, linkDeEntradaAlPrograma, nombreDeLaMateriaDelPrograma,
  olvidarPrograma, programaDelLink, programaRecordado, recordarPrograma, vueltaDelPrograma,
} from './preparar-programa'
import { generarSlug } from './programas-compartidos'

const AHORA = new Date('2026-12-11T15:00:00Z')

describe('BR2 · programaDelLink', () => {
  it('acepta un slug de verdad y rechaza lo demás', () => {
    const slug = generarSlug()
    expect(programaDelLink(slug)).toBe(slug)
    expect(programaDelLink([slug, 'otro'])).toBe(slug)
    for (const malo of [undefined, null, '', 'NO VALE', '<script>', 'a', 12, {}]) expect(programaDelLink(malo)).toBeNull()
  })
})

describe('BR2 · la vuelta del ingreso conserva programa y código', () => {
  it('con y sin código', () => {
    expect(vueltaDelPrograma('abcdefg', null)).toBe('/preparar?programa=abcdefg')
    expect(vueltaDelPrograma('abcdefg', 'INST-2027')).toBe('/preparar?programa=abcdefg&codigo=INST-2027')
  })
  it('el link sin JavaScript lleva la vuelta dentro del callbackUrl', () => {
    expect(linkDeEntradaAlPrograma('abcdefg', 'INST-2027')).toBe(
      '/sign-in?rol=alumno&callbackUrl=' + encodeURIComponent('/preparar?programa=abcdefg&codigo=INST-2027'),
    )
  })
})

describe('BR2 · «¿Cuándo rendís?»', () => {
  it('«todavía no sé» es null (vacío, null o ausente)', () => {
    for (const v of [null, undefined, '']) expect(fechaDeRendir(v, AHORA)).toEqual({ ok: true, fecha: null })
  })
  it('hoy y una fecha futura valen; ayer, una fecha imposible y más de dos años, no', () => {
    expect(fechaDeRendir('2026-12-11', AHORA)).toEqual({ ok: true, fecha: '2026-12-11' })
    expect(fechaDeRendir('2027-03-01', AHORA)).toEqual({ ok: true, fecha: '2027-03-01' })
    expect(fechaDeRendir('2026-12-10', AHORA)).toEqual({ ok: false })
    expect(fechaDeRendir('2027-02-31', AHORA)).toEqual({ ok: false })
    expect(fechaDeRendir('2030-01-01', AHORA)).toEqual({ ok: false })
    expect(fechaDeRendir(20270301, AHORA)).toEqual({ ok: false })
    expect(fechaDeRendir('mañana', AHORA)).toEqual({ ok: false })
  })
})

describe('BR2 · el nombre de la materia', () => {
  it('es el del programa, sin espacios de más y con tope', () => {
    expect(nombreDeLaMateriaDelPrograma('  Didáctica  ')).toBe('Didáctica')
    expect(nombreDeLaMateriaDelPrograma('x'.repeat(300))).toHaveLength(120)
  })
})

describe('BR2 · el programa recordado durante el alta', () => {
  const guardar = () => {
    const datos = new Map<string, string>()
    return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v), removeItem: (k: string) => void datos.delete(k) }
  }
  it('se guarda, se lee y vence a las 2 horas', () => {
    const a = guardar()
    expect(recordarPrograma(a, 'abcdefg', 1000)).toBe('abcdefg')
    expect(programaRecordado(a, 1000 + 60_000)).toBe('abcdefg')
    expect(programaRecordado(a, 1000 + VIGENCIA_DEL_PROGRAMA_MS + 1)).toBeNull()
  })
  it('un slug raro no se guarda y un guardado roto vale null', () => {
    const a = guardar()
    expect(recordarPrograma(a, '<script>')).toBeNull()
    expect(programaRecordado(a)).toBeNull()
    a.setItem(CLAVE_DEL_PROGRAMA, '{no es json')
    expect(programaRecordado(a)).toBeNull()
    a.setItem(CLAVE_DEL_PROGRAMA, JSON.stringify({ slug: 'NO VALE', vence: Date.now() + 1e6 }))
    expect(programaRecordado(a)).toBeNull()
  })
  it('olvidar lo borra', () => {
    const a = guardar()
    recordarPrograma(a, 'abcdefg')
    olvidarPrograma(a)
    expect(programaRecordado(a)).toBeNull()
  })
  it('la bienvenida manda a la página del programa con el código, o al paso de siempre', () => {
    expect(destinoDeLaBienvenida('abcdefg', 'INST-1', '/autodidacta')).toBe('/preparar?programa=abcdefg&codigo=INST-1')
    expect(destinoDeLaBienvenida(null, 'INST-1', '/autodidacta?codigo=INST-1')).toBe('/autodidacta?codigo=INST-1')
  })
})
