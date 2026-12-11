// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }), notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost:3000' }) }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'admin@ejemplo.test' }) }))

const base = { carrera: 'Carrera ficticia', anio: 2, nivel: 'Superior', unidades: 2, temas: 6, creadoEl: '2026-12-11T10:00:00.000Z', actualizadoEl: '2026-12-11T10:00:00.000Z', publicadoEl: null }
const { programas, codigos } = vi.hoisted(() => ({ programas: { actual: [] as unknown[] }, codigos: { actual: 'lista' as 'lista' | 'sin_migracion' } }))
vi.mock('@/lib/programas-compartidos-server', () => ({
  listarProgramas: async () => programas.actual,
  obtenerPrograma: async () => ({
    id: 1, slug: 'abcdefg', estado: 'publicado', nombre: 'Materia ficticia', carrera: 'C', anio: 2, nivel: 'Superior', archivoNombre: null, version: 'v1',
    temario: [{ id: 'u-1', name: 'U', topics: [{ id: 'u-1-t-1', name: 'T' }] }],
  }),
}))
vi.mock('@/lib/codigos-descuento-server', () => ({
  listarCodigos: async () =>
    codigos.actual === 'sin_migracion'
      ? 'sin_migracion'
      : [{ id: 1, codigo: 'NOVALE-27', porcentaje: 27, aplica: 'todos', forma: 'ambos', meses: 3, usosMaximos: 10, usosHechos: 7, venceEl: null, fundadora: false, activo: true, nota: null, creadoPor: 'a@x', creadoEl: '2026-12-01T00:00:00Z', usos: [{ nombre: 'Persona real', primerUsoEl: '2026-12-02T00:00:00Z' }] }],
}))

import ProgramasAdminPage from '@/app/admin/programas/page'
import ProgramaAdminPage from '@/app/admin/programas/[clave]/page'
import { CompartirPrograma } from './compartir-programa'
import { SubirProgramas } from './subir-programas'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'
import type { CodigoDeDescuento } from '@/lib/codigos-descuento'

afterEach(cleanup)

describe('BR11 · la lista de programas', () => {
  it('cada fila dice «Revisar» con una flecha, y los publicados cuentan cuántos alumnos entraron', async () => {
    programas.actual = [
      { ...base, id: 1, slug: 'abcdefg', nombre: 'Publicado con alumnos', estado: 'publicado', alumnos: 5 },
      { ...base, id: 2, slug: 'hijklmn', nombre: 'Publicado sin nadie', estado: 'publicado', alumnos: 0 },
      { ...base, id: 3, slug: null, nombre: 'Borrador', estado: 'borrador', alumnos: 0 },
      { ...base, id: 4, slug: 'zzzzzzz', nombre: 'Archivado', estado: 'archivado', alumnos: 2 },
    ]
    const { container } = render(await ProgramasAdminPage())
    const fila = (id: string) => container.querySelector(`[data-programa="${id}"]`) as HTMLElement
    expect(fila('abcdefg').querySelector('[data-alumnos-que-entraron]')?.textContent).toBe('5 alumnos entraron')
    expect(fila('hijklmn').querySelector('[data-alumnos-que-entraron]')?.textContent).toBe(T.lista.sinAlumnos)
    expect(fila('3').querySelector('[data-alumnos-que-entraron]')).toBeNull()
    // BR11d · Cada estado se distingue por palabra, ícono y forma del borde, no solo por color.
    const insignia = (id: string) => fila(id).querySelector('[data-estado-del-programa] > span') as HTMLElement
    expect(insignia('abcdefg').textContent).toBe(T.estados.publicado)
    expect(insignia('3').textContent).toBe(T.estados.borrador)
    expect(insignia('abcdefg').className).toContain('bg-logrado-fondo')
    expect(insignia('3').className).toContain('border-dashed')
    for (const id of ['abcdefg', '3']) expect(insignia(id).querySelector('svg')).not.toBeNull()
    expect(insignia('zzzzzzz').textContent).toBe(T.estados.archivado)
    expect(insignia('zzzzzzz').className).toContain('bg-superficie-suave')
    expect(new Set(['abcdefg', '3', 'zzzzzzz'].map((id) => insignia(id).className)).size).toBe(3)
    for (const id of ['abcdefg', 'hijklmn', '3']) {
      expect(fila(id).textContent).toContain(T.lista.abrir)
      expect(fila(id).querySelector('svg')).not.toBeNull()
    }
  })
})

describe('BR11 · la ficha de un programa publicado', () => {
  it('«Ver cómo les va a los alumnos» es un botón del sistema que lleva a los alumnos', async () => {
    render(await ProgramaAdminPage({ params: Promise.resolve({ clave: 'abcdefg' }) }))
    const enlace = screen.getByRole('link', { name: T.editor.alumnosYNumeros })
    expect(enlace.getAttribute('href')).toBe('/admin/programas/abcdefg/alumnos')
    expect(enlace.getAttribute('data-slot')).toBe('button')
    expect(enlace.className).toContain('min-h-11')
  })

  it('el editor recibe los códigos sin los nombres de quien los usó', async () => {
    const { container } = render(await ProgramaAdminPage({ params: Promise.resolve({ clave: 'abcdefg' }) }))
    fireEvent.change(screen.getByLabelText(T.compartir.codigo), { target: { value: 'novale-27' } })
    expect(container.querySelector('[data-estado-del-codigo]')?.textContent).toBe('Código válido: 27 % por 3 meses. Quedan 3 usos.')
    expect(container.textContent).not.toContain('Persona real')
  })

  it('sin la tabla de códigos no hay línea de estado ni falla la página', async () => {
    codigos.actual = 'sin_migracion'
    const { container } = render(await ProgramaAdminPage({ params: Promise.resolve({ clave: 'abcdefg' }) }))
    fireEvent.change(screen.getByLabelText(T.compartir.codigo), { target: { value: 'novale-27' } })
    expect(container.querySelector('[data-estado-del-codigo]')?.textContent).toBe('')
    codigos.actual = 'lista'
  })
})

describe('BR11 · el código del link', () => {
  const CODIGO: CodigoDeDescuento = { id: 1, codigo: 'NOVALE-27', porcentaje: 27, aplica: 'todos', forma: 'ambos', meses: 3, usosMaximos: 10, usosHechos: 7, venceEl: null, fundadora: false, activo: true, nota: null }
  const escribir = (valor: string) => fireEvent.change(screen.getByLabelText(T.compartir.codigo), { target: { value: valor } })

  it('la línea de estado existe desde el principio (región viva montada) y dice «Código válido»', () => {
    const { container } = render(<CompartirPrograma slug="abcdefg" nombre="X" base="https://ejemplo.test" codigos={[CODIGO]} />)
    const linea = container.querySelector('[data-estado-del-codigo]') as HTMLElement
    expect(linea.getAttribute('role')).toBe('status')
    expect(linea.textContent).toBe('')
    escribir('NOVALE-27')
    expect(linea.textContent).toContain('Código válido: 27 %')
  })

  it('un código que no existe avisa que el alumno no tendría descuento', () => {
    const { container } = render(<CompartirPrograma slug="abcdefg" nombre="X" base="https://ejemplo.test" codigos={[CODIGO]} />)
    escribir('OTRO-COD')
    const linea = container.querySelector('[data-estado-del-codigo]') as HTMLElement
    expect(linea.getAttribute('data-estado-del-codigo')).toBe('aviso')
    expect(linea.textContent).toContain('no tendría descuento')
  })

  it('hay un enlace a /admin/codigos', () => {
    render(<CompartirPrograma slug="abcdefg" nombre="X" base="https://ejemplo.test" codigos={[CODIGO]} />)
    expect(screen.getByRole('link', { name: T.compartir.codigoVer }).getAttribute('href')).toBe('/admin/codigos')
  })

  it('el mensaje de WhatsApp nuevo es el que se copia', async () => {
    const escribirEnElPortapapeles = vi.fn(async () => {})
    Object.assign(navigator, { clipboard: { writeText: escribirEnElPortapapeles } })
    render(<CompartirPrograma slug="abcdefg" nombre="Materia ficticia" base="https://ejemplo.test" />)
    fireEvent.click(screen.getByRole('button', { name: T.compartir.copiarMensaje }))
    expect(escribirEnElPortapapeles).toHaveBeenCalledWith(expect.stringContaining('Armé el temario de Materia ficticia en MaestrIA'))
  })
})

describe('BR11 · subir programas', () => {
  it('el selector es del sistema: botón en español y los nombres elegidos a la vista', () => {
    const { container } = render(<SubirProgramas />)
    expect(screen.getByText(T.subir.elegir)).toBeTruthy()
    expect(container.querySelector('[data-archivos-elegidos]')?.textContent).toBe(T.subir.ningunoElegido)
    const entrada = container.querySelector('input[type="file"]') as HTMLInputElement
    expect(entrada.className).toContain('sr-only')
    expect(entrada.multiple).toBe(true)
    fireEvent.change(entrada, { target: { files: [new File(['a'], 'uno.pdf'), new File(['b'], 'dos.pdf')] } })
    expect(container.querySelector('[data-archivos-elegidos]')?.textContent).toBe('uno.pdf, dos.pdf')
  })
})
