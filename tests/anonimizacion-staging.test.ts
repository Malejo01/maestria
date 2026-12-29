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
  it('BL2 · cubre las columnas con datos personales de las migraciones 063 en adelante', () => {
    expect(fuente).toContain('UPDATE gasto_anuncios SET cargado_por = NULL')
    expect(fuente).toContain('UPDATE hitos_docente SET ref = NULL')
    expect(fuente).toMatch(/UPDATE instituciones SET nombre/)
    expect(fuente).toContain('DELETE FROM invitaciones_institucion')
    expect(fuente).toContain('DELETE FROM links_personales')
    expect(fuente).toContain("UPDATE instituciones SET slug = 'instituto-' || id, descripcion = '', carreras = '[]'::jsonb, portal_activo = FALSE")
  })

  it('BZ1 · los cursos (076): nombre ficticio, sin hash ni vencimiento, y en el bloque que omite solo «no existe»', () => {
    expect(fuente).toContain("UPDATE cursos_institucion SET nombre = 'Curso ' || id, token_hash = NULL, vence_el = NULL")
    const bloque = fuente.slice(fuente.indexOf('const deLa06x'), fuente.indexOf('for (const [que, correr] of deLa06x)'))
    expect(bloque).toContain('UPDATE cursos_institucion')
  })

  it('BR · programas compartidos (071) y opiniones (072): sin el email del admin, el nombre del archivo, el nombre y la carrera del programa ni los comentarios', () => {
    expect(fuente).toMatch(/UPDATE programas_compartidos SET creado_por = [^,]+, archivo_nombre = NULL, nombre = 'Programa ' \|\| id, carrera = 'Carrera ' \|\| id/)
    expect(fuente).toContain('UPDATE opiniones_materia SET comentario = NULL')
    expect(fuente).toContain('UPDATE respuestas_reveladas SET feedback = NULL')
  })

  it('BR · cada anonimización de 063 en adelante está en el bloque que omite solo «no existe» (una branch sin la 071 o la 072 no corta)', () => {
    const bloque = fuente.slice(fuente.indexOf('const deLa06x'), fuente.indexOf('for (const [que, correr] of deLa06x)'))
    for (const tabla of ['programas_compartidos', 'opiniones_materia', 'respuestas_reveladas']) expect(bloque, tabla).toContain(`UPDATE ${tabla}`)
    expect(bloque).toContain('DELETE FROM links_personales')
  })

  it('COM8a (083) · avisos_de_pedido guarda el email de quien pidió que le avisen: se anula, en el bloque que omite solo «no existe»', () => {
    expect(fuente).toContain('UPDATE avisos_de_pedido SET email = NULL')
    const bloque = fuente.slice(fuente.indexOf('const deLa06x'), fuente.indexOf('for (const [que, correr] of deLa06x)'))
    expect(bloque).toContain('UPDATE avisos_de_pedido')
  })

  it('EQE4 (087) · las marcas de las cuentas borradas no pasan a staging', () => {
    const bloque = fuente.slice(fuente.indexOf('const deLa06x'), fuente.indexOf('for (const [que, correr] of deLa06x)'))
    for (const sentencia of ['UPDATE ai_usage_log SET cuenta_borrada = NULL', 'UPDATE practicas_extra SET cuenta_borrada = NULL', 'DELETE FROM cuentas_borradas']) expect(bloque).toContain(sentencia)
  })

  it('BL2 · toda columna de texto nueva de 063 en adelante está clasificada (anonimizada o sin datos personales)', () => {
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
      // 071: el slug, el nivel y el estado no identifican a nadie (nombre y carrera sí: se anonimizan, abajo)
      'programas_compartidos.slug', 'programas_compartidos.nivel', 'programas_compartidos.estado',
      // 072: el momento y el «recomendaría» (sí, tal vez, no) no identifican a nadie
      'opiniones_materia.momento', 'opiniones_materia.recomendaria',
      // 076: la clave del texto de consentimiento que aceptó el alumno (una versión, no una persona)
      'teacher_programs.consentimiento_version',
      // 076: docente_id es la clave a users (ya anonimizada con ellos)
      'cursos_institucion.docente_id',
      // 080 (COM2a): el banco del programa es contenido del temario: claves por nombre de tema, huellas, tipo, modelo y estado. Ninguna fila lleva texto de una alumna. pedido_por es el id del admin (clave a users, ya anonimizada con ellos).
      'banco_programa_preguntas.unidad_clave', 'banco_programa_preguntas.tema_clave', 'banco_programa_preguntas.tema_nombre', 'banco_programa_preguntas.tipo',
      'banco_programa_preguntas.huella', 'banco_programa_preguntas.firma_numerica', 'banco_programa_preguntas.verificacion', 'banco_programa_preguntas.origen',
      'banco_programa_preguntas.modelo', 'banco_programa_preguntas.estado', 'banco_programa_preguntas.retirada_motivo',
      'banco_programa_lotes.unidad_clave', 'banco_programa_lotes.pedido_por', 'banco_programa_lotes.estado',
      // 081 (COM4b): el alcance del pase (dos valores fijos) y el nombre del turno del calendario (lo escribe el admin: «Mesa de febrero»), no una persona
      'pases_del_instituto.alcance', 'pases_del_instituto.turno',
      // 082 (COM6a): el turno es una fecha (AAAA-MM-DD) o el nombre del turno del calendario, y el resultado uno de tres valores fijos. Sin texto libre ni nota.
      'resultados_de_examen.turno', 'resultados_de_examen.resultado',
      // 083 (COM8a): el estado del aviso (cuatro valores fijos) y la clave del texto de la casilla que vio quien pidió (una versión, no una persona)
      'avisos_de_pedido.texto_version', 'avisos_de_pedido.estado',
      // 090 (EQE6.2): qué cambió en la fecha de la tarea (valores fijos del código)
      'classroom_assignments.cambio',
    ])
    const anonimizadas = new Set([
      'hitos_docente.ref', 'gasto_anuncios.cargado_por', 'instituciones.nombre', 'invitaciones_institucion.token_hash', 'links_personales.token_hash', 'cursos_institucion.nombre', 'cursos_institucion.token_hash',
      // 070: lo que la IA dijo al corregir (puede citar al alumno). 071: el email del admin, el nombre del archivo y el nombre y la carrera (identifican al instituto). 072: texto libre.
      'respuestas_reveladas.feedback', 'programas_compartidos.creado_por', 'programas_compartidos.archivo_nombre', 'programas_compartidos.nombre', 'programas_compartidos.carrera',
      'opiniones_materia.comentario',
      // 074: slug y descripción del portal (el admin puede escribir el nombre real del instituto)
      'instituciones.slug', 'instituciones.descripcion',
      // 083 (COM8a): el email de quien pidió que le avisen
      'avisos_de_pedido.email',
      // 087 (EQE4): la marca de quien borró su cuenta (un HMAC de su email)
      'cuentas_borradas.marca', 'ai_usage_log.cuenta_borrada', 'practicas_extra.cuenta_borrada',
    ])
    const columnas = new Set<string>()
    // De la 063 en adelante, sin tope: una migración nueva con texto libre sin clasificar hace fallar este test.
    for (const archivo of readdirSync('scripts').filter((n) => /^\d{3}-.*\.sql$/.test(n) && Number(n.slice(0, 3)) >= 63)) {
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

describe('BL2 · el bloque 063 en adelante solo se omite si la tabla o la columna no existe', () => {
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
