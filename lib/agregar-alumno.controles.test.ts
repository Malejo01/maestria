import { describe, expect, it } from 'vitest'
import { validarAlta, type FormularioDeAlta } from '@/lib/agregar-alumno'

/** LS404 · El alta de un alumno (nombre, materia nueva, «otro» de la preparación) no admite caracteres de control: el cliente los frena con maxLength y la ruta, acá. */
const MATERIAS = [{ id: 2, nombre: 'Matemática', nivel: 'Secundario' as const, grado: '3er Año' }]
const ctx = { materias: MATERIAS, hayLa051: true }
const base: FormularioDeAlta = {
  nombre: 'Juan Prueba',
  nivel: 'Secundario',
  grado: '3er Año',
  materia: { tipo: 'existente', id: 2 },
  preparacion: { tipo: 'mesa', otro: '', fecha: null },
}
const errores = (form: FormularioDeAlta) => {
  const r = validarAlta(form, ctx)
  return r.ok ? null : r.errores
}
const CONTROLES = ['\u0000', '\u0007', '\u001B', '\u007F', '\u0085', '\u2028']

describe('validarAlta · LS404', () => {
  it('un nombre con un carácter de control es un error en nombre', () => {
    for (const c of CONTROLES) expect(errores({ ...base, nombre: `Juan${c}Prueba` }), JSON.stringify(c)).toHaveProperty('nombre')
  })
  it('un nombre normal con tilde, ñ y apóstrofo pasa', () => {
    expect(validarAlta({ ...base, nombre: "Íñigo D'Ángelo" }, ctx).ok).toBe(true)
  })
  it('el nombre de una materia nueva con un control es un error en materia', () => {
    for (const c of CONTROLES) {
      expect(errores({ ...base, materia: { tipo: 'nueva', nombre: `Fí${c}sica` } }), JSON.stringify(c)).toHaveProperty('materia')
    }
  })
  it('«otro» de la preparación con un control es un error en preparacion', () => {
    for (const c of CONTROLES) {
      expect(errores({ ...base, preparacion: { tipo: 'otro', otro: `Olim${c}píada`, fecha: null } }), JSON.stringify(c)).toHaveProperty('preparacion')
    }
  })
  it('«otro» sólo importa cuando el tipo es «otro»', () => {
    expect(validarAlta({ ...base, preparacion: { tipo: 'mesa', otro: 'a\u0000b', fecha: null } }, ctx).ok).toBe(true)
  })
})

describe('validarAlta · LS413', () => {
  it('el nombre de una materia nueva de más de 80 caracteres es un error en materia (antes se cortaba sin avisar)', () => {
    const largo = errores({ ...base, materia: { tipo: 'nueva', nombre: 'a'.repeat(81) } })
    expect(largo).toHaveProperty('materia')
    expect(errores({ ...base, materia: { tipo: 'nueva', nombre: 'a'.repeat(80) } })).toBeNull()
  })
})
