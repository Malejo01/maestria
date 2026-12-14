import { describe, expect, it } from 'vitest'
import type { CodigoDeDescuento } from '@/lib/codigos-descuento'
import {
  ALFABETO_DEL_SLUG,
  estadoDelCodigoDelLink,
  generarSlug,
  idNumericoValido,
  linkDelPrograma,
  mensajeParaWhatsApp,
  moverElemento,
  puedePasarA,
  slugValido,
  validarDatosDelPrograma,
  validarTemario,
} from './programas-compartidos'

describe('BR1 · slug', () => {
  it('es corto, empieza con letra y usa solo el alfabeto sin ambiguos', () => {
    for (let i = 0; i < 200; i++) {
      const slug = generarSlug()
      expect(slug).toHaveLength(7)
      expect(slugValido(slug)).toBe(true)
      expect(/^[a-z]/.test(slug)).toBe(true)
      expect([...slug].every((c) => ALFABETO_DEL_SLUG.includes(c))).toBe(true)
    }
  })
  it('con un azar fijo da siempre lo mismo', () => {
    expect(generarSlug(() => 0)).toBe(generarSlug(() => 0))
  })
  it('rechaza lo que no es un slug', () => {
    for (const malo of ['', 'ab', '1abcdef', 'ABCDEFG', 'abc def', 'abc/def', 'a'.repeat(30)]) expect(slugValido(malo)).toBe(false)
  })
})

describe('BR1 · estados', () => {
  it('borrador → publicado → archivado, y se puede volver a publicar', () => {
    expect(puedePasarA('borrador', 'publicado')).toBe(true)
    expect(puedePasarA('publicado', 'archivado')).toBe(true)
    expect(puedePasarA('archivado', 'publicado')).toBe(true)
    expect(puedePasarA('borrador', 'archivado')).toBe(true)
  })
  it('no vuelve a borrador ni se queda en el mismo', () => {
    expect(puedePasarA('publicado', 'borrador')).toBe(false)
    expect(puedePasarA('archivado', 'borrador')).toBe(false)
    expect(puedePasarA('publicado', 'publicado')).toBe(false)
  })
})

describe('BR1 · temario editado', () => {
  it('recorta, descarta temas vacíos y vuelve a numerar los ids', () => {
    const r = validarTemario([
      { id: 'x', name: '  Unidad A ', topics: [{ id: 'q', name: ' Tema 1 ' }, { id: 'w', name: '   ' }] },
      { id: 'y', name: 'Unidad B', caracter: 'conceptual', topics: [{ id: 'z', name: 'Tema 2' }] },
    ])
    expect(r).toEqual({
      ok: true,
      unidades: [
        { id: 'u-1', name: 'Unidad A', topics: [{ id: 'u-1-t-1', name: 'Tema 1' }] },
        { id: 'u-2', name: 'Unidad B', caracter: 'conceptual', topics: [{ id: 'u-2-t-1', name: 'Tema 2' }] },
      ],
    })
  })
  it('una unidad sin temas es un error con su nombre', () => {
    const r = validarTemario([{ id: 'a', name: 'Vacía', topics: [{ id: 'b', name: ' ' }] }])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/Vacía/)
  })
  it('una unidad sin nombre es un error', () => {
    expect(validarTemario([{ id: 'a', name: ' ', topics: [{ id: 'b', name: 'T' }] }]).ok).toBe(false)
  })
  it('sin unidades no es un temario', () => {
    expect(validarTemario([]).ok).toBe(false)
    expect(validarTemario('hola').ok).toBe(false)
    expect(validarTemario(null).ok).toBe(false)
  })
  it('pone tope a unidades, temas y largo de nombres', () => {
    const muchas = Array.from({ length: 61 }, (_, i) => ({ id: String(i), name: `U${i}`, topics: [{ id: 't', name: 'T' }] }))
    expect(validarTemario(muchas).ok).toBe(false)
    const largo = [{ id: 'a', name: 'U', topics: [{ id: 'b', name: 'x'.repeat(400) }] }]
    expect(validarTemario(largo).ok).toBe(false)
    const muchosTemas = [{ id: 'a', name: 'U', topics: Array.from({ length: 101 }, (_, i) => ({ id: String(i), name: `T${i}` })) }]
    expect(validarTemario(muchosTemas).ok).toBe(false)
  })
  it('ignora el carácter si no es de los conocidos', () => {
    const r = validarTemario([{ id: 'a', name: 'U', caracter: 'raro', topics: [{ id: 'b', name: 'T' }] }])
    expect(r.ok && 'caracter' in r.unidades[0]).toBe(false)
  })
})

describe('BR1 · datos del programa', () => {
  it('pide nombre; carrera, año y nivel salen limpios', () => {
    expect(validarDatosDelPrograma({ nombre: ' ', carrera: '', anio: null, nivel: 'Superior' }).ok).toBe(false)
    expect(validarDatosDelPrograma({ nombre: ' Didáctica ', carrera: ' Profesorado ', anio: 2, nivel: 'Superior' })).toEqual({
      ok: true,
      datos: { nombre: 'Didáctica', carrera: 'Profesorado', anio: 2, nivel: 'Superior' },
    })
  })
  it('año entre 1 y 10 o vacío; nivel conocido', () => {
    expect(validarDatosDelPrograma({ nombre: 'A', carrera: '', anio: 0, nivel: 'Superior' }).ok).toBe(false)
    expect(validarDatosDelPrograma({ nombre: 'A', carrera: '', anio: 11, nivel: 'Superior' }).ok).toBe(false)
    expect(validarDatosDelPrograma({ nombre: 'A', carrera: '', anio: 1.5, nivel: 'Superior' }).ok).toBe(false)
    expect(validarDatosDelPrograma({ nombre: 'A', carrera: '', anio: null, nivel: 'Universo' }).ok).toBe(false)
  })
})

describe('BR1 · reordenar', () => {
  it('sube y baja sin pasarse de los bordes ni mutar', () => {
    const base = ['a', 'b', 'c']
    expect(moverElemento(base, 1, -1)).toEqual(['b', 'a', 'c'])
    expect(moverElemento(base, 1, 1)).toEqual(['a', 'c', 'b'])
    expect(moverElemento(base, 0, -1)).toEqual(['a', 'b', 'c'])
    expect(moverElemento(base, 2, 1)).toEqual(['a', 'b', 'c'])
    expect(base).toEqual(['a', 'b', 'c'])
  })
})

describe('BR1 · link y mensaje', () => {
  it('el link lleva el slug y, si hay, el código normalizado', () => {
    expect(linkDelPrograma('https://x.test', 'abcdefg', '')).toBe('https://x.test/preparar?programa=abcdefg')
    expect(linkDelPrograma('https://x.test/', 'abcdefg', ' fundadora-1 ')).toBe('https://x.test/preparar?programa=abcdefg&codigo=FUNDADORA-1')
  })
  it('un código inválido no se suma', () => {
    expect(linkDelPrograma('https://x.test', 'abcdefg', 'a b!')).toBe('https://x.test/preparar?programa=abcdefg')
  })
  it('codifica lo que hay que codificar (slug raro, código con símbolos que sí pasan la validación)', () => {
    expect(linkDelPrograma('https://x.test', 'a b&c', '')).toBe('https://x.test/preparar?programa=a%20b%26c')
    expect(linkDelPrograma('https://x.test', 'abcdefg', 'ab-12')).toBe('https://x.test/preparar?programa=abcdefg&codigo=AB-12')
    expect(linkDelPrograma('https://x.test', 'abcdefg', 'AB&codigo=X')).toBe('https://x.test/preparar?programa=abcdefg')
  })
  it('el mensaje de WhatsApp nombra la materia y trae el link', () => {
    const m = mensajeParaWhatsApp({ nombre: 'Didáctica de la Matemática', link: 'https://x.test/preparar?programa=abcdefg' })
    expect(m).toContain('Didáctica de la Matemática')
    expect(m).toContain('https://x.test/preparar?programa=abcdefg')
  })
})

describe('BR1b · id numérico de la URL', () => {
  it('solo enteros que entran en int4', () => {
    expect(idNumericoValido('7')).toBe(7)
    expect(idNumericoValido('2147483647')).toBe(2147483647)
    for (const malo of ['0', '2147483648', '12345678901', 'abc', '-3', '1.5', '']) expect(idNumericoValido(malo), malo).toBeNull()
  })
})

describe('BR11 · estado del código de descuento del link', () => {
  const AHORA = new Date('2026-12-11T12:00:00Z')
  const codigo = (extra: Partial<CodigoDeDescuento> = {}): CodigoDeDescuento => ({
    id: 1, codigo: 'NOVALE-27', porcentaje: 27, aplica: 'todos', forma: 'ambos', meses: 3, usosMaximos: 10, usosHechos: 7,
    venceEl: null, fundadora: false, activo: true, nota: null, ...extra,
  })
  const estado = (texto: string, codigos: CodigoDeDescuento[] | null) => estadoDelCodigoDelLink(texto, codigos, AHORA)

  it('sin texto no dice nada, y sin lista de códigos tampoco inventa nada', () => {
    expect(estado('', [codigo()])).toBeNull()
    expect(estado('   ', [codigo()])).toBeNull()
    expect(estado('NOVALE-27', null)).toBeNull()
  })
  it('un formato que no es de los nuestros: el link va sin descuento', () => {
    const e = estado('a b', [codigo()])
    expect(e?.tipo).toBe('aviso')
    expect(e?.texto).toContain('el link va sin descuento')
  })
  it('válido: porcentaje, duración y usos que quedan (sin distinguir mayúsculas)', () => {
    const e = estado('novale-27', [codigo()])
    expect(e).toEqual({ tipo: 'ok', texto: 'Código válido: 27 % por 3 meses. Quedan 3 usos.' })
  })
  it('sin límite de meses y con un solo uso', () => {
    expect(estado('NOVALE-27', [codigo({ meses: null, usosHechos: 9 })])?.texto).toBe('Código válido: 27 % sin límite de tiempo. Queda 1 uso.')
    expect(estado('NOVALE-27', [codigo({ meses: 1 })])?.texto).toContain('por 1 mes.')
  })
  it('no existe, desactivado, vencido y agotado avisan, con la razón', () => {
    expect(estado('OTRO-CODIGO', [codigo()])).toMatchObject({ tipo: 'aviso', texto: expect.stringContaining('no está entre los códigos') })
    expect(estado('NOVALE-27', [codigo({ activo: false })])?.texto).toContain('desactivado')
    expect(estado('NOVALE-27', [codigo({ venceEl: '2026-12-01T00:00:00Z' })])?.texto).toContain('venció')
    expect(estado('NOVALE-27', [codigo({ usosHechos: 10 })])?.texto).toContain('ya se usó todas las veces')
  })
  it('un código que no vale para el pase del alumno lo dice', () => {
    expect(estado('NOVALE-27', [codigo({ aplica: 'aula' })])).toMatchObject({ tipo: 'aviso', texto: expect.stringContaining('pase del alumno') })
  })
  it('el mensaje de WhatsApp no habla en primera persona de quien lo manda y dice que empezar es gratis', () => {
    const m = mensajeParaWhatsApp({ nombre: 'Didáctica', link: 'https://x.test/p' })
    expect(m).toContain('Armé el temario de Didáctica en MaestrIA')
    expect(m).toContain('Empezás gratis')
    expect(m.endsWith('https://x.test/p')).toBe(true)
  })
})
