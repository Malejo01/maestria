import { describe, expect, it } from 'vitest'
import { CLAVE_DEL_CODIGO, codigoDelLink, codigoGuardado, destinoDelPrograma, guardarCodigo, linkDeEntrada } from './codigo-del-link'

const almacenFalso = () => {
  const datos = new Map<string, string>()
  return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v), datos }
}

describe('BI4 · el código del link', () => {
  it('lo normaliza como cualquier código', () => {
    expect(codigoDelLink('  instituto-2027 ')).toBe('INSTITUTO-2027')
    expect(codigoDelLink(['abc-1', 'otro'])).toBe('ABC-1')
  })
  it('descarta lo que no tiene forma de código', () => {
    for (const malo of [undefined, null, '', 'ab', '<script>', 'a b/../c', 42]) expect(codigoDelLink(malo)).toBeNull()
  })
  it('lo guarda en la pestaña y lo lee normalizado', () => {
    const a = almacenFalso()
    expect(guardarCodigo(a, 'inst-27')).toBe('INST-27')
    expect(a.datos.get(CLAVE_DEL_CODIGO)).toBe('INST-27')
    expect(codigoGuardado(a)).toBe('INST-27')
  })
  it('un valor inválido no pisa lo guardado y sin almacén no falla', () => {
    const a = almacenFalso()
    guardarCodigo(a, 'INST-27')
    expect(guardarCodigo(a, '<x>')).toBeNull()
    expect(codigoGuardado(a)).toBe('INST-27')
    expect(guardarCodigo(null, 'INST-27')).toBeNull()
    expect(codigoGuardado(null)).toBeNull()
  })
  it('lo guardado a mano con basura se ignora al leer', () => {
    const a = almacenFalso()
    a.setItem(CLAVE_DEL_CODIGO, '<script>')
    expect(codigoGuardado(a)).toBeNull()
  })
  it('el ingreso vuelve a /preparar con el código, y sin código también', () => {
    expect(linkDeEntrada('INST-27')).toBe('/sign-in?rol=alumno&callbackUrl=%2Fpreparar%3Fcodigo%3DINST-27')
    expect(linkDeEntrada(null)).toBe('/sign-in?rol=alumno&callbackUrl=%2Fpreparar')
  })
  it('después de entrar va directo al programa', () => {
    expect(destinoDelPrograma('INST-27')).toBe('/autodidacta?codigo=INST-27')
    expect(destinoDelPrograma(null)).toBe('/autodidacta')
  })
})
