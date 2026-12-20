/**
 * BS0b2 · GUARDIÁN: cada tabla que cuelga de una persona (columna `user_id` o clave a `users`) está en la unión de dos invitados
 * (`lib/links-personales-server.ts`, «Unir») o en la lista de abajo de lo que NO se mueve, con su motivo. Una tabla nueva sin
 * clasificar rompe este test: quien la crea decide si «Unir» la mueve.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const SQL = readdirSync(path.join(RAIZ, 'scripts')).filter((f) => /^\d{3}-.*\.sql$/.test(f)).sort().map((f) => readFileSync(path.join(RAIZ, 'scripts', f), 'utf8').replace(/--.*$/gm, ''))

function tablasDeUnaPersona(): string[] {
  const salida = new Set<string>()
  for (const t of SQL) {
    for (const m of t.matchAll(/CREATE TABLE(?: IF NOT EXISTS)? (\w+)\s*\(([\s\S]*?)\n\);/g)) {
      if (m[2].split('\n').some((l) => /^\s*user_id\s/.test(l) || /REFERENCES users\s*\(id\)/i.test(l))) salida.add(m[1])
    }
    for (const m of t.matchAll(/ALTER TABLE (?:IF EXISTS )?(\w+)([\s\S]*?);/g)) {
      if (/REFERENCES users\s*\(id\)/i.test(m[2])) salida.add(m[1])
    }
  }
  salida.delete('users')
  return [...salida].sort()
}

/** Lo que «Unir» NO mueve, y por qué. */
const NO_SE_MUEVE: Record<string, string> = {
  accounts: 'cuentas de Google: un invitado no tiene',
  teacher_program_uploads: 'solo docentes',
  teacher_quizzes: 'solo docentes',
  classrooms: 'solo docentes',
  correcciones_ensayo: 'solo cuentas (docentes)',
  pregunta_valoraciones: 'solo cuentas (docentes)',
  repartos_de_practica: 'solo cuentas (docentes)',
  banco_guardadas: 'solo cuentas (docentes)',
  informes_compartidos: 'solo cuentas (docentes)',
  feedback_reports: 'el reporte queda con quien lo escribió; no es progreso',
  codigos_descuento_usos: 'pagos: solo cuentas',
  pagos: 'solo cuentas con Google',
  mails_preferencias: 'mails: solo cuentas con email',
  mails_enviados: 'mails: solo cuentas con email',
  hitos_docente: 'solo docentes',
  miembros_institucion: 'solo docentes',
  instituciones: 'solo docentes',
  invitaciones_institucion: 'solo docentes',
  referidos: 'solo cuentas',
  topic_mastery: 'en desuso (AM12): el dominio sale de quiz_attempts',
  ai_generation_log: 'sin lectores: ninguna ruta escribe hoy en ella',
}

describe('BS0b2 · «Unir» cubre cada tabla de una persona', () => {
  const fuente = readFileSync(path.join(RAIZ, 'lib/links-personales-server.ts'), 'utf8')
  const tablas = tablasDeUnaPersona()
  it('hay tablas que revisar', () => expect(tablas.length).toBeGreaterThan(40))
  it.each(tablas)('%s', (t) => {
    const seMueve = new RegExp(`(UPDATE|INSERT INTO|DELETE FROM) ${t}\\b`).test(fuente)
    const noSeMueve = t in NO_SE_MUEVE
    expect(seMueve || noSeMueve, `la tabla ${t} cuelga de una persona y «Unir» no la mueve ni está en NO_SE_MUEVE (tests/union-de-invitados-guardian.test.ts)`).toBe(true)
    expect(seMueve && noSeMueve, `${t} está en la unión y en NO_SE_MUEVE`).toBe(false)
  })
  it('lo que NO se mueve existe (sin motivos huérfanos)', () => {
    for (const t of Object.keys(NO_SE_MUEVE)) expect(tablas, t).toContain(t)
  })
})
