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

/** El cuerpo de la definición, con los paréntesis balanceados: sirve para una tabla de una sola línea y no depende de `\n);`. */
function cuerposDeTablas(t: string): { tabla: string; cuerpo: string }[] {
  const salida: { tabla: string; cuerpo: string }[] = []
  for (const m of t.matchAll(/CREATE TABLE(?: IF NOT EXISTS)? (\w+)\s*\(/g)) {
    let nivel = 1
    let i = (m.index ?? 0) + m[0].length
    const desde = i
    for (; i < t.length && nivel > 0; i += 1) {
      if (t[i] === '(') nivel += 1
      else if (t[i] === ')') nivel -= 1
    }
    salida.push({ tabla: m[1], cuerpo: t.slice(desde, i - 1) })
  }
  return salida
}

function tablasDeUnaPersona(): string[] {
  const salida = new Set<string>()
  for (const t of SQL) {
    for (const { tabla, cuerpo } of cuerposDeTablas(t)) {
      // Cada columna va separada por coma de primer nivel; basta mirar el comienzo de cada columna y cada REFERENCES.
      if (/(^|[,\n(]\s*)user_id\s/.test(cuerpo) || /REFERENCES users\s*\(id\)/i.test(cuerpo)) salida.add(tabla)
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
  repartos_de_practica: 'solo docentes: lo escribe lib/reparto-practica-server.ts con teacher_id (los alumnos viven en reparto_practicas.user_ids, que SÍ se mueve)',
  banco_guardadas: 'solo cuentas (docentes)',
  codigos_descuento_usos: 'pagos: solo cuentas',
  pagos: 'solo cuentas con Google',
  mails_preferencias: 'mails: solo cuentas con email',
  mails_enviados: 'mails: solo cuentas con email',
  hitos_docente: 'solo docentes',
  miembros_institucion: 'solo docentes',
  instituciones: 'solo docentes',
  invitaciones_institucion: 'solo docentes',
  cursos_institucion: 'solo docentes: el curso lo crea una docente (docente_id); los alumnos se suman con cuenta y su materia lleva curso_id (el claim y la unión la sueltan)',
  referidos: 'solo cuentas: lo escribe registrarReferido al registrarse con Google (auth.ts → lib/referidos-server.ts) y el referente es siempre un DOCENTE; un invitado nunca entra',
  topic_mastery: 'en desuso (AM12): el dominio sale de quiz_attempts',
  ai_generation_log: 'sin lectores: ninguna ruta escribe hoy en ella',
  banco_programa_lotes: 'solo el admin que arma el banco del programa (COM2a)',
  pases_del_instituto: 'solo cuentas con Google: lo acredita el webhook de un pago (COM4b)',
  avisos_de_pedido: 'COM8a: el aviso es de quien pidió la materia y lleva su email solo hasta mandarlo (o a los 90 días): no viaja a otra persona, y si el invitado se une a una cuenta la fila queda con el id del invitado (que no se borra) y el mail sale igual',
}

describe('BS0b2 · «Unir» cubre cada tabla de una persona', () => {
  // Solo el cuerpo de `consultasDeUnion`: un UPDATE en otra función del archivo no cuenta como «se mueve».
  const completo = readFileSync(path.join(RAIZ, 'lib/links-personales-server.ts'), 'utf8')
  const fuente = completo.slice(completo.indexOf('export function consultasDeUnion'), completo.indexOf('const TABLAS_OPCIONALES'))
  const tablas = tablasDeUnaPersona()
  it('el recorte del cuerpo es el de la unión', () => {
    expect(fuente).toContain('UPDATE quiz_attempts')
    expect(fuente).not.toContain('unirMiembros')
  })
  it('la detección ve una tabla de una sola línea y paréntesis anidados', () => {
    expect(cuerposDeTablas('CREATE TABLE IF NOT EXISTS x (id INT, user_id TEXT REFERENCES users(id))').map((c) => c.tabla)).toEqual(['x'])
    expect(cuerposDeTablas('CREATE TABLE y (a NUMERIC(5,2), b TEXT);')[0].cuerpo).toBe('a NUMERIC(5,2), b TEXT')
  })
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
