import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CON_FILTRO, limiteDelFiltro, POR_ROL, rolDelFiltro, textoDeConteo } from './filtro-de-roles'

describe('ingreso de desarrollo · filtro por rol', () => {
  it('?rol= se traduce al rol de la base; lo desconocido es «sin filtro»', () => {
    expect(rolDelFiltro('docente')).toBe('DOCENTE')
    expect(rolDelFiltro('alumno')).toBe('ALUMNO')
    expect(rolDelFiltro('sin-rol')).toBe('sin rol')
    expect(rolDelFiltro('admin')).toBeNull()
    expect(rolDelFiltro(undefined)).toBeNull()
    expect(rolDelFiltro(['alumno', 'docente'])).toBe('ALUMNO')
  })

  it('sin filtro reparte 25 por rol; con filtro entran 60', () => {
    expect(limiteDelFiltro(null)).toBe(POR_ROL)
    expect(POR_ROL).toBe(25)
    expect(limiteDelFiltro('ALUMNO')).toBe(CON_FILTRO)
  })

  it('dice cuántos muestra de cuántos hay', () => {
    expect(textoDeConteo(50, 112)).toBe('mostrando 50 de 112')
  })

  it('la consulta numera por rol (ROW_NUMBER por COALESCE(role)) y no usa un LIMIT global', () => {
    const fuente = readFileSync(join(__dirname, 'page.tsx'), 'utf8')
    expect(fuente).toContain("ROW_NUMBER() OVER (PARTITION BY COALESCE(role, 'sin rol')")
    expect(fuente).toContain('WHERE n <= ${limite}')
    expect(fuente).not.toMatch(/\bLIMIT\b/)
  })
})
