/**
 * AZ6 · Qué ve un alumno en «Mi progreso» → «Por tema», de SOLO LECTURA.
 *
 * Corre la misma función que la pantalla (`leerProgresoDelAlumno`, con la misma consulta) contra la base de
 * STAGING y la compara con el agrupamiento anterior (una fila por texto de tema, sin juntar variantes).
 * Se niega fuera de staging. Imprime tema, materia, estado y en cuántos cuestionarios estuvo: ni respuestas
 * ni datos personales.
 *
 *   npx tsx scripts/qa/progreso-de-un-alumno.ts --env=staging --buscar=Sofía
 *   npx tsx scripts/qa/progreso-de-un-alumno.ts --env=staging --usuario=<id>
 *
 * Desde la carpeta principal, para probar un worktree: agregar
 *   --tsconfig .claude/worktrees/<w>/tsconfig.json  (si no, los `@/` resuelven a la carpeta principal).
 */
import { resolveDbTarget } from '../lib/db-target'

const arg = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)

async function main() {
  if (!process.argv.includes('--env=staging')) throw new Error('Sólo corre contra staging: agregá --env=staging.')
  const target = await resolveDbTarget({ action: 'lectura del progreso de un alumno en staging (sólo lectura)' })
  if (target.environment !== 'staging') throw new Error(`La base no es staging (${target.environment}). Abortado.`)

  const buscar = arg('buscar')
  if (buscar) {
    const filas = (await target.sql`SELECT id, name FROM users WHERE name ILIKE ${'%' + buscar + '%'} ORDER BY name LIMIT 10`) as { id: string; name: string }[]
    for (const f of filas) console.log(`${f.id}\t${f.name}`)
    return
  }
  const usuario = arg('usuario')
  if (!usuario) throw new Error('Falta --usuario=<id> (o --buscar=<nombre> para encontrarlo).')

  // `@/lib/db` lee DATABASE_URL al primer uso: se le da la de staging ya verificada, y recién ahí se importa.
  process.env.DATABASE_URL = target.url
  const { leerIntentosDelAlumno } = await import('@/lib/progreso-del-alumno-server')
  const { progresoPorTema } = await import('@/lib/progreso-del-alumno')
  const { temasDeIntentos } = await import('@/lib/alumnos-docente')
  const { normalizarTema } = await import('@/lib/a-reforzar')
  const { temaCortoParaAlumno } = await import('@/lib/tema-corto')

  const intentos = await leerIntentosDelAlumno(usuario)
  const filas = progresoPorTema(intentos)

  // Antes: una fila por texto de tema (normalizado), sin juntar las variantes del mismo tema.
  const antes = new Set<string>()
  for (const [materia, lista] of Object.entries(Object.groupBy(intentos, (i) => i.materia))) {
    for (const temas of temasDeIntentos(lista ?? []).values()) for (const t of temas) antes.add(`${materia}|${normalizarTema(t.tema)}`)
  }

  console.log(`intentos leídos: ${intentos.length}`)
  console.log(`filas ANTES (una por texto de tema): ${antes.size}`)
  console.log(`filas AHORA (una por tema y materia): ${filas.length}`)
  console.log('estado\tmateria\ttema\tcuestionarios')
  for (const f of filas) {
    const clave = normalizarTema(temaCortoParaAlumno(f.tema)) || normalizarTema(f.tema)
    const cuestionarios = intentos.filter((i) => i.materia === f.materia && i.temas.some((t) => (normalizarTema(temaCortoParaAlumno(t)) || normalizarTema(t)) === clave)).length
    console.log(`${f.estado}\t${f.materia}\t${temaCortoParaAlumno(f.tema)}\t${cuestionarios}`)
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
