import { describe, expect, it } from 'vitest'
import { SECCION_ADMIN, tituloConNombre, tituloDeAdmin } from '@/lib/titulos'

describe('LS364 · título de las páginas de /admin', () => {
  it('«Embudo · Administración»: la sección y el panel (la marca la agrega el template del layout)', () => {
    expect(tituloDeAdmin(SECCION_ADMIN.embudo)).toBe('Embudo · Administración')
    expect(tituloDeAdmin(SECCION_ADMIN.usoDeIA)).toBe('Uso de IA · Administración')
  })
  it('sin nombre usable, el título genérico', () => {
    expect(tituloConNombre('  ', 'Mi materia')).toBe('Mi materia')
    expect(tituloConNombre(' Biología  II ', 'Mi materia')).toBe('Biología II')
  })
})
