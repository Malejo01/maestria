import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BANCO } from '@/lib/textos'

const leer = (ruta: string) => readFileSync(ruta, 'utf8')

describe('LS164 · el Banco a 390 px y el botón «Algo no anduvo» en la ficha', () => {
  const pagina = leer('app/(app)/teacher/banco/page.tsx')

  it('el encabezado del Banco apila título y botón en el celular y los pone en fila desde sm', () => {
    expect(pagina).toMatch(/<header className="flex flex-col gap-3 sm:flex-row/)
  })

  it('ya no hay un enlace suelto «Sumar del banco»: BO5 lo reemplaza con «Armar tarea con estas»', () => {
    expect(pagina).not.toContain('paraUsarlasHref')
    expect(BANCO.paraUsarlas).toContain(BANCO.armarConEstas(0).replace(' (0)', ''))
    expect(BANCO).not.toHaveProperty('paraUsarlasEnlace')
  })

  it('el campo de la ficha deja lugar abajo para el botón flotante al enfocarlo', () => {
    const ficha = leer('components/docente/ficha-alumno.tsx')
    expect(ficha).toContain('scroll-mb-[calc(4.25rem+')
    expect(ficha).toContain('sm:scroll-mb-[calc(5.5rem+')
  })
})
