/**
 * LS290 · Privacidad de los datos de la persona, a nivel de esquema:
 *
 * 1. Toda clave que apunta a `users(id)` dice qué pasa al borrar a la persona (CASCADE o SET NULL): ninguna se queda
 *    en NO ACTION, que bloquearía el borrado o dejaría filas huérfanas con datos personales.
 * 2. Cada tabla que cuelga de una persona está clasificada frente al traspaso de un invitado que crea su cuenta
 *    (`/api/student/guest/claim`): o se mueve, o el invitado no puede escribir en ella, o queda con el invitado y está
 *    anotado. Una tabla nueva sin clasificar rompe este test: quien la crea decide qué pasa con ella.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const SQL = readdirSync(path.join(RAIZ, 'scripts'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => ({ f, t: readFileSync(path.join(RAIZ, 'scripts', f), 'utf8') }))

/** Tabla → columnas que apuntan a users(id), con la línea de su definición. */
function referenciasAUsers(): { tabla: string; linea: string; archivo: string }[] {
  const salida: { tabla: string; linea: string; archivo: string }[] = []
  for (const { f, t } of SQL) {
    for (const m of t.matchAll(/CREATE TABLE(?: IF NOT EXISTS)? (\w+)\s*\(([\s\S]*?)\n\);/g)) {
      for (const l of m[2].split('\n')) if (/REFERENCES users\s*\(id\)/i.test(l)) salida.push({ tabla: m[1], linea: l.trim(), archivo: f })
    }
    for (const m of t.matchAll(/ALTER TABLE (?:IF EXISTS )?(\w+)([\s\S]*?);/g)) {
      for (const l of m[2].split('\n')) if (/REFERENCES users\s*\(id\)/i.test(l)) salida.push({ tabla: m[1], linea: l.trim(), archivo: f })
    }
  }
  return salida
}

describe('LS290 · borrar a una persona no deja filas huérfanas ni queda bloqueado', () => {
  const refs = referenciasAUsers()
  it('hay referencias que revisar', () => expect(refs.length).toBeGreaterThan(40))
  it.each(refs.map((r) => [`${r.tabla} (${r.archivo})`, r] as const))('%s dice qué pasa al borrar', (_n, r) => {
    expect(r.linea, r.linea).toMatch(/ON DELETE (CASCADE|SET NULL)/i)
  })
})

/** El claim las mueve (o las borra si la cuenta ya las tenía). */
const MUEVE_EL_CLAIM = [
  'quiz_attempts', // y sus quiz_answers, que cuelgan del intento
  'student_misconceptions',
  'rachas_alumno', // por pasarRachaDeInvitado (lib/racha-server.ts)
  'classroom_members',
  'ai_usage_log',
  'classroom_assignments', // solo_user_id
  'diagnosticos',
  'classroom_assignment_alumnos', // LS290
  'trabajos_entregados', // CQ3: el invitado del portal entrega su TP; lo mueven destinatario-server y links-personales-server
  'banco_programa_servidas', // COM2e: lo que le salió del banco del programa viaja con ella (destinatario-server y links-personales-server)
  'intentos_de_mas', // EQE6.1: el intento o el plazo que le dio su docente (destinatario-server y links-personales-server)
  'resultados_de_examen', // COM6a: las respuestas de «¿Cómo te fue?» viajan con la materia (destinatario-server y links-personales-server)
]

/** Un invitado no escribe ahí: hace falta una cuenta (docente, pago, mails, autodidacta, institución...). */
const SOLO_CON_CUENTA = [
  'accounts', 'teacher_programs', 'teacher_program_uploads', 'teacher_quizzes', 'classrooms', 'fichas_alumno',
  'correcciones_ensayo', 'pregunta_valoraciones', 'repartos_de_practica', 'banco_guardadas', 'informes_compartidos',
  'mails_preferencias', 'mails_enviados', 'hitos_docente', 'miembros_institucion', 'instituciones',
  'invitaciones_institucion', 'cursos_institucion', 'referidos', 'pagos', 'codigos_descuento_usos', 'codigos_descuento',
  'autodidacta_resultados', 'autodidacta_usos', 'opiniones_materia', 'feedback_reports',
  'topic_mastery', // AM12: ya no se usa
  'ai_generation_log', // ninguna ruta escribe hoy en ella
  'users', // claimed_by_user_id: es la marca del propio claim
  'banco_programa_lotes', // COM2a: pedido_por es el admin que arma el banco
  'pases_del_instituto', // COM4b: lo escribe el cobro (webhook) de una cuenta; un invitado no paga
]

/**
 * El invitado puede escribir y el claim NO lo mueve: quedan con el id del invitado (que no se borra, queda reclamado).
 * Detalle en docs/calidad/ls290-privacidad.md. Si alguna pasa a moverse, sacarla de acá y ponerla en MUEVE_EL_CLAIM.
 */
const QUEDA_CON_EL_INVITADO = [
  'respuestas_reveladas', 'pistas_en_tareas', 'progreso_en_vivo', 'practicas_extra', 'avisos_lectura',
  'avisos_guardados', 'diagnostico_resultados_impresos',
  'avisos_de_pedido', // COM8a: lo escribe el invitado del portal al pedir una materia; el email se borra al mandar el aviso, y la fila sigue la suerte del invitado
]

describe('LS290 · cada tabla de una persona está clasificada frente al claim del invitado', () => {
  const tablas = [...new Set(referenciasAUsers().map((r) => r.tabla))].sort()
  const clasificadas = new Set([...MUEVE_EL_CLAIM, ...SOLO_CON_CUENTA, ...QUEDA_CON_EL_INVITADO])

  it.each(tablas)('%s', (t) => {
    expect(clasificadas.has(t), `la tabla ${t} cuelga de una persona y no está clasificada en tests/privacidad-datos.test.ts`).toBe(true)
  })

  it('las tablas que el claim mueve las mueve de verdad', () => {
    const claim = readFileSync(path.join(RAIZ, 'app/api/student/guest/claim/route.ts'), 'utf8') +
      readFileSync(path.join(RAIZ, 'lib/reclamar-invitado-server.ts'), 'utf8') +
      readFileSync(path.join(RAIZ, 'lib/destinatario-server.ts'), 'utf8')
    for (const t of MUEVE_EL_CLAIM.filter((x) => x !== 'quiz_attempts' && x !== 'rachas_alumno')) expect(claim, t).toContain(t)
    expect(claim).toMatch(/UPDATE quiz_attempts SET user_id/)
  })

  it('ninguna tabla está en dos listas', () => {
    const todas = [...MUEVE_EL_CLAIM, ...SOLO_CON_CUENTA, ...QUEDA_CON_EL_INVITADO]
    expect(todas.length).toBe(new Set(todas).size)
  })
})
