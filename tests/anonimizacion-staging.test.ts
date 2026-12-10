import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { faltaTablaOColumna } from '@/scripts/lib/omitir-si-no-existe'

/** AQ6 · La anonimización cubre a los alumnos agregados por nombre y las fichas (AF5). */
describe('scripts/anonymize-staging.ts', () => {
  const fuente = readFileSync('scripts/anonymize-staging.ts', 'utf8')
  it('reemplaza classroom_invitations.nombre y limpia el contacto de las fichas', () => {
    expect(fuente).toMatch(/UPDATE classroom_invitations\s+SET nombre/)
    expect(fuente).toMatch(/UPDATE fichas_alumno\s+SET contacto = NULL, responsable = NULL/)
  })
  it('AQ6b · también anula contexto, preparacion_otro, como_evalua y temas_dificiles', () => {
    expect(fuente).toContain('UPDATE classroom_invitations SET contexto = NULL')
    expect(fuente).toContain('UPDATE classroom_members SET contexto = NULL')
    expect(fuente).toContain('como_evalua = NULL')
    expect(fuente).toContain('temas_dificiles')
    expect(fuente).toContain('preparacion_otro = NULL')
  })
  it('sigue cerrando con markEnvironment (la regla de «sin emails reales» no se toca)', () => {
    expect(fuente).toContain("markEnvironment(target, 'staging'")
  })
  it('BL2 · cubre las columnas con datos personales de las migraciones 063–068', () => {
    expect(fuente).toContain('UPDATE gasto_anuncios SET cargado_por = NULL')
    expect(fuente).toContain('UPDATE hitos_docente SET ref = NULL')
    expect(fuente).toMatch(/UPDATE instituciones SET nombre/)
    expect(fuente).toContain('DELETE FROM invitaciones_institucion')
  })

  it('BL2 · toda columna de texto nueva de 063–068 está clasificada (anonimizada o sin datos personales)', () => {
    const sinDatosPersonales = new Set([
      // 063
      'pistas_en_tareas.question_id',
      // 064
      'hitos_docente.hito', 'hitos_docente.canal', 'hitos_docente.utm_source', 'hitos_docente.utm_medium',
      'hitos_docente.utm_campaign', 'hitos_docente.utm_content', 'gasto_anuncios.canal', 'gasto_anuncios.campana',
      // 065
      'mails_enviados.tipo',
      // 066
      'miembros_institucion.rol',
    ])
    const anonimizadas = new Set([
      'hitos_docente.ref', 'gasto_anuncios.cargado_por', 'instituciones.nombre', 'invitaciones_institucion.token_hash',
    ])
    const columnas = new Set<string>()
    for (const archivo of readdirSync('scripts').filter((n) => /^06[3-8]-.*\.sql$/.test(n))) {
      const sql = readFileSync(`scripts/${archivo}`, 'utf8').replace(/--.*$/gm, '')
      for (const bloque of sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\);/g)) {
        for (const linea of bloque[2].split('\n')) {
          const m = linea.trim().match(/^(\w+)\s+TEXT\b/i)
          if (m) columnas.add(`${bloque[1]}.${m[1]}`)
        }
      }
      for (const m of sql.matchAll(/ALTER TABLE (\w+) ADD COLUMN IF NOT EXISTS (\w+) TEXT/gi)) columnas.add(`${m[1]}.${m[2]}`)
    }
    const sinClasificar = [...columnas].filter((c) => !sinDatosPersonales.has(c) && !anonimizadas.has(c) && !/\.(user_id|creada_por|usada_por)$/.test(c))
    expect(sinClasificar).toEqual([])
    for (const c of anonimizadas) expect(columnas.has(c)).toBe(true)
  })
})

describe('BL2 · el bloque 063–068 solo se omite si la tabla o la columna no existe', () => {
  it('42P01 y 42703 se omiten; cualquier otro error corta', () => {
    expect(faltaTablaOColumna({ code: '42P01' })).toBe(true)
    expect(faltaTablaOColumna({ code: '42703' })).toBe(true)
    for (const otro of [{ code: '57014' }, { code: '08006' }, { code: '23503' }, new Error('timeout'), null, undefined, 'x']) {
      expect(faltaTablaOColumna(otro)).toBe(false)
    }
  })
  it('el script relanza lo que no es «no existe»', () => {
    const fuente = readFileSync('scripts/anonymize-staging.ts', 'utf8')
    expect(fuente).toMatch(/if \(!faltaTablaOColumna\(error\)\) throw error/)
  })
})
