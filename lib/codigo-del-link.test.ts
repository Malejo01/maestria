import { describe, expect, it, vi } from 'vitest'
import { esVueltaDePreparar, bienvenidaDelAlumno, CLAVE_DEL_CODIGO, CLAVE_VIENE_DE_PREPARAR, VIGENCIA_DEL_CODIGO_MS, VIGENCIA_DE_LA_MARCA_MS, almacenLocal, guardarCodigoConVencimiento, leerCodigo, olvidarCodigo, olvidarVieneDePreparar, recordarCodigo, recordarVieneDePreparar, vieneDePreparar, codigoDelLink, codigoGuardado, destinoDelPrograma, guardarCodigo, linkDeEntrada } from './codigo-del-link'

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

function almacen() {
  const datos = new Map<string, string>()
  return {
    datos,
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  }
}

describe('BI7c · el código también dura fuera de la pestaña', () => {
  const t0 = 1_000_000
  it('se lee de la pestaña primero y, si no está, del duradero', () => {
    const s = almacen()
    const d = almacen()
    recordarCodigo(s, d, 'inst-27', t0)
    expect(leerCodigo(s, d, t0)).toBe('INST-27')
    expect(leerCodigo(almacen(), d, t0 + 1000)).toBe('INST-27')
  })
  it('vence a los 7 días', () => {
    const d = almacen()
    guardarCodigoConVencimiento(d, 'INST-27', t0)
    expect(leerCodigo(null, d, t0 + VIGENCIA_DEL_CODIGO_MS - 1)).toBe('INST-27')
    expect(leerCodigo(null, d, t0 + VIGENCIA_DEL_CODIGO_MS)).toBeNull()
  })
  it('un duradero roto o sin forma de código se ignora', () => {
    const d = almacen()
    d.setItem(CLAVE_DEL_CODIGO, 'no-es-json')
    expect(leerCodigo(null, d, t0)).toBeNull()
    d.setItem(CLAVE_DEL_CODIGO, JSON.stringify({ codigo: '<x>', vence: t0 + 10 }))
    expect(leerCodigo(null, d, t0)).toBeNull()
  })
  it('un código sin forma de código no se guarda en ningún lado', () => {
    const s = almacen()
    const d = almacen()
    expect(recordarCodigo(s, d, '<x>', t0)).toBeNull()
    expect(s.datos.size + d.datos.size).toBe(0)
  })
  it('al canjearlo se borra de los dos lugares', () => {
    const s = almacen()
    const d = almacen()
    recordarCodigo(s, d, 'INST-27', t0)
    olvidarCodigo(s, d)
    expect(leerCodigo(s, d, t0)).toBeNull()
  })
})

describe('BI7c · quién viene de /preparar y qué bienvenida le toca', () => {
  it('se recuerda con vencimiento y se olvida', () => {
    const d = almacen()
    expect(vieneDePreparar(d, 5)).toBe(false)
    recordarVieneDePreparar(d, 5)
    expect(vieneDePreparar(d, 6)).toBe(true)
    expect(vieneDePreparar(d, 5 + VIGENCIA_DE_LA_MARCA_MS - 1)).toBe(true)
    expect(vieneDePreparar(d, 5 + VIGENCIA_DE_LA_MARCA_MS)).toBe(false)
    olvidarVieneDePreparar(d)
    expect(d.datos.has(CLAVE_VIENE_DE_PREPARAR)).toBe(false)
  })
  it('elige una sola pantalla para quien viene de /preparar y las tres para el resto', () => {
    expect(bienvenidaDelAlumno(true)).toBe('preparar')
    expect(bienvenidaDelAlumno(false)).toBe('completa')
  })
})

describe('BI7c · almacenamiento que tira SecurityError', () => {
  it('devuelve null en vez de tirar', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('SecurityError')
      },
    })
    expect(almacenLocal()).toBeNull()
    vi.unstubAllGlobals()
  })
})

describe('LS168 · esVueltaDePreparar', () => {
  it('la URL de vuelta de /preparar cuenta; cualquier otra no', () => {
    expect(esVueltaDePreparar('/preparar')).toBe(true)
    expect(esVueltaDePreparar('/preparar/')).toBe(true)
    expect(esVueltaDePreparar('/aulas')).toBe(false)
    expect(esVueltaDePreparar('/preparar-algo')).toBe(false)
    expect(esVueltaDePreparar('/')).toBe(false)
    expect(esVueltaDePreparar(null)).toBe(false)
    expect(esVueltaDePreparar(undefined)).toBe(false)
  })
})
