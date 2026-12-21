import { describe, expect, it } from 'vitest'
import { armarMailDelPedido, armarMarca, esArchivoDePedido, fechaCorta, leerMarca, marcaAlPublicar, sinMarcaDelPedido, validarPedido } from '@/lib/pedido-de-materia'

const dos = ['Profesorado de Lengua (ficticio)', 'Profesorado de Historia (ficticio)']

describe('validarPedido', () => {
  it('acepta un pedido completo y limpia el nombre y el email', () => {
    const r = validarPedido({ nombre: '  Lengua   y Literatura ', anio: '2', carrera: dos[1], email: ' Ana@Ejemplo.com ' }, dos)
    expect(r).toEqual({ ok: true, pedido: { nombre: 'Lengua y Literatura', anio: 2, carrera: dos[1], email: 'ana@ejemplo.com' } })
  })
  it('con una sola carrera, esa es la carrera aunque no venga', () => {
    const r = validarPedido({ nombre: 'Gramática', anio: 1 }, [dos[0]])
    expect(r.ok && r.pedido.carrera).toBe(dos[0])
  })
  it('con varias carreras, una que no es del instituto no sirve', () => {
    expect(validarPedido({ nombre: 'Gramática', anio: 1, carrera: 'Otra' }, dos).ok).toBe(false)
  })
  it.each([[''], ['a'], [5], [null]])('nombre inválido %s', (nombre) => {
    expect(validarPedido({ nombre, anio: 1 }, []).ok).toBe(false)
  })
  it.each([['0'], ['9'], ['x'], [''], [2.5], [undefined]])('año inválido %s', (anio) => {
    expect(validarPedido({ nombre: 'Gramática', anio }, []).ok).toBe(false)
  })
  it('email opcional pero, si viene, válido', () => {
    expect(validarPedido({ nombre: 'Gramática', anio: 1, email: '' }, []).ok).toBe(true)
    expect(validarPedido({ nombre: 'Gramática', anio: 1, email: 'no-es-mail' }, []).ok).toBe(false)
  })
})

describe('esArchivoDePedido', () => {
  it('PDF y Word sí', () => {
    expect(esArchivoDePedido('programa.pdf', 'application/pdf')).toBe(true)
    expect(esArchivoDePedido('programa.docx', '')).toBe(true)
    expect(esArchivoDePedido('programa.doc', 'application/msword')).toBe(true)
  })
  it('fotos, planillas y ejecutables no', () => {
    expect(esArchivoDePedido('foto.png', 'image/png')).toBe(false)
    expect(esArchivoDePedido('a.xlsx', 'application/vnd.ms-excel')).toBe(false)
    expect(esArchivoDePedido('a.exe', 'application/octet-stream')).toBe(false)
  })
})

describe('la marca', () => {
  const marca = armarMarca({ nombre: 'Lengua', anio: 2, carrera: dos[0], email: 'a@b.co' }, 'guest_1', new Date('2026-12-21T15:00:00Z'))
  it('se lee desde el perfil', () => {
    expect(leerMarca({ pedidoDeAlumno: marca })).toEqual({ fecha: marca.fecha, anio: 2 })
    expect(leerMarca({})).toBeNull()
    expect(leerMarca(null)).toBeNull()
  })
  it('fecha corta en el día argentino', () => expect(fechaCorta('2026-12-22T01:00:00Z')).toBe('21/12/2026'))
  it('no pasa a la materia de otro alumno: sinMarcaDelPedido saca el email y el id', () => {
    expect(sinMarcaDelPedido({ area: 'lengua', pedidoDeAlumno: marca })).toEqual({ area: 'lengua' })
    expect(sinMarcaDelPedido(null)).toEqual({})
  })
  it('el mail: asunto del consejo, link al borrador, sin saltos de línea del alumno', () => {
    const m = armarMailDelPedido({ instituto: 'Instituto Demo', marca: { ...marca, nombre: 'Lengua\nBcc: x' }, url: 'https://s.test/admin/programas/7' })
    expect(m.asunto).toBe(`Pedido de materia: Lengua Bcc: x · 2.º año · ${dos[0]}`)
    expect(m.texto).toContain('https://s.test/admin/programas/7')
    expect(m.texto).toContain('Dejó su email')
    expect(m.html).toContain('href="https://s.test/admin/programas/7"')
  })
  it('el html escapa lo que escribió el alumno', () => {
    const m = armarMailDelPedido({ instituto: 'I', marca: { ...marca, nombre: '<script>x</script>' }, url: 'https://s.test/a' })
    expect(m.html).not.toContain('<script>')
  })
  it('DA1 · al publicar queda fecha, año y carrera; se van email, nombre e invitadoId', () => {
    const r = marcaAlPublicar({ area: 'lengua', pedidoDeAlumno: marca }, (id) => `h(${id})`)
    expect(r).toEqual({ area: 'lengua', pedidoDeAlumno: { fecha: marca.fecha, anio: 2, carrera: dos[0], invitadoHash: 'h(guest_1)' } })
    expect(JSON.stringify(r)).not.toMatch(/a@b\.co|"guest_1"|Lengua"/)
  })
  it('DA1 · una marca sin invitadoId igual pierde email y nombre, y no inventa hash', () => {
    const { invitadoId: _i, ...sinId } = marca
    void _i
    expect(marcaAlPublicar({ pedidoDeAlumno: sinId })).toEqual({ pedidoDeAlumno: { fecha: marca.fecha, anio: 2, carrera: dos[0] } })
  })
  it('DA1 · sin marca (o sin perfil) no cambia nada: devuelve null', () => {
    expect(marcaAlPublicar(null)).toBeNull()
    expect(marcaAlPublicar({ area: 'x' })).toBeNull()
  })
  it('DA1 · volver a publicar una marca ya reducida no cambia nada', () => {
    const una = marcaAlPublicar({ pedidoDeAlumno: marca }, (id) => 'h' + id) as Record<string, unknown>
    expect(marcaAlPublicar(una)).toBeNull()
  })
})
