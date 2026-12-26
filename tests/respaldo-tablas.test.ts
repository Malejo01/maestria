/**
 * LS305b · Cada tabla que cuelga de una persona (clave a `users(id)`) está clasificada frente al respaldo diario:
 * o va en `TABLAS_CRITICAS`, o está acá afuera con su motivo. Una tabla nueva sin clasificar rompe este test:
 * quien la crea decide si restaurar sin ella rompe algo (bajas de mails, destinatarios de una tarea...) y si
 * meterla en el archivo suma datos personales de un tipo nuevo.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { TABLAS_CRITICAS } from '@/lib/respaldo'

const RAIZ = path.resolve(__dirname, '..')
const SQL = readdirSync(path.join(RAIZ, 'scripts'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(path.join(RAIZ, 'scripts', f), 'utf8'))

function tablasConClaveAUsers(): string[] {
  const tablas = new Set<string>()
  for (const t of SQL) {
    for (const m of t.matchAll(/CREATE TABLE(?: IF NOT EXISTS)? (\w+)\s*\(([\s\S]*?)\n\);/g)) {
      if (/REFERENCES users\s*\(id\)/i.test(m[2])) tablas.add(m[1])
    }
    for (const m of t.matchAll(/ALTER TABLE (?:IF EXISTS )?(\w+)([\s\S]*?);/g)) {
      if (/REFERENCES users\s*\(id\)/i.test(m[2])) tablas.add(m[1])
    }
  }
  return [...tablas].sort()
}

/** Tabla → por qué no va en el respaldo (o por qué se dejó para decidir). Detalle en docs/calidad/ls305-crons.md. */
const FUERA_DEL_RESPALDO: Record<string, string> = {
  accounts: 'tokens de Google: nunca en un archivo',
  ai_usage_log: 'registro del tope de IA',
  ai_generation_log: 'ninguna ruta escribe hoy en ella',
  teacher_program_uploads: 'bytes de archivos que vencen solos',
  topic_mastery: 'ya no se usa (AM12)',
  respuestas_reveladas: 'estado de un intento en curso (claves ya corregidas); se regenera al rendir',
  pistas_en_tareas: 'estado de un intento en curso: solo ids y hora',
  progreso_en_vivo: 'estado efímero del en vivo',
  avisos_guardados: 'avisos de la campanita: se vuelven a generar',
  avisos_lectura: 'solo la hora en que se vio la campanita',
  banco_programa_servidas: 'COM2a: solo ids de qué pregunta del banco le salió a cada persona; si se pierde, la alumna vuelve a ver alguna ya vista',
  pases_del_instituto: 'COM4b: PENDIENTE (lead): un pase pagado por persona e instituto, sin texto personal; se repone desde pagos aprobados (pago_id). Decidir si entra a TABLAS_CRITICAS cuando la 081 esté en producción',
  resultados_de_examen: 'COM6a: PENDIENTE (lead): solo cuál de tres botones tocó cada persona por materia y turno, sin texto ni nota; dato de uso, no se pierde nada crítico. Decidir si entra a TABLAS_CRITICAS cuando la 082 esté en producción',
  avisos_de_pedido: 'COM8a: el email de quien pidió que le avisen vive solo hasta mandar el aviso (o 90 días): respaldarlo sería guardarlo más de lo que prometimos; si se pierde, ese aviso no sale',
  banco_programa_lotes: 'COM2a: registro de lo gastado al armar el banco, sin datos de alumnas',
  // Para decidir (Mauro): ver docs/calidad/ls305-crons.md
  banco_guardadas: 'PENDIENTE (Mauro): contenido del docente, sin datos personales; perderlo es perder su trabajo',
  hitos_docente: 'PENDIENTE (Mauro): canal, UTM y consentimiento de cookies de Meta: dato de marketing',
  instituciones: 'PENDIENTE (Mauro): estructura de una institución',
  miembros_institucion: 'PENDIENTE (Mauro): quién es de qué institución',
  invitaciones_institucion: 'PENDIENTE (Mauro): hashes de invitaciones que vencen',
  cursos_institucion: 'PENDIENTE (Mauro): cursos de los docentes del instituto y el hash de su link (BZ1); sin datos de alumnos',
  opiniones_materia: 'PENDIENTE (Mauro): comentario libre del alumno (dato nuevo)',
  repartos_de_practica: 'PENDIENTE (Mauro): reparto de práctica del docente (y su hija reparto_practicas, que guarda ids de alumnos pero no tiene clave a users)',
}

describe('LS305b · cada tabla de una persona está en el respaldo o afuera con motivo', () => {
  const tablas = tablasConClaveAUsers()
  it('hay tablas que revisar', () => expect(tablas.length).toBeGreaterThan(40))
  it.each(tablas)('%s', (t) => {
    const dentro = (TABLAS_CRITICAS as readonly string[]).includes(t)
    const fuera = t in FUERA_DEL_RESPALDO
    expect(dentro || fuera, `la tabla ${t} cuelga de una persona y no está en TABLAS_CRITICAS ni en FUERA_DEL_RESPALDO (tests/respaldo-tablas.test.ts)`).toBe(true)
    expect(dentro && fuera, `${t} está en las dos listas`).toBe(false)
  })
  it('lo que queda afuera existe (sin motivos huérfanos)', () => {
    for (const t of Object.keys(FUERA_DEL_RESPALDO)) expect(tablas, t).toContain(t)
  })
  it('lo imprescindible para no reenviar mails ni perder destinatarios va dentro', () => {
    for (const t of ['mails_preferencias', 'mails_enviados', 'classroom_assignment_alumnos']) expect(TABLAS_CRITICAS).toContain(t)
  })
  it('la lista no repite tablas y las madres van antes que las hijas', () => {
    expect(new Set(TABLAS_CRITICAS).size).toBe(TABLAS_CRITICAS.length)
    const i = (t: string) => (TABLAS_CRITICAS as readonly string[]).indexOf(t)
    expect(i('classroom_assignment_alumnos')).toBeGreaterThan(i('classroom_assignments'))
    expect(i('classroom_assignment_alumnos')).toBeGreaterThan(i('classroom_invitations'))
    expect(i('mails_preferencias')).toBeGreaterThan(i('users'))
  })
})
