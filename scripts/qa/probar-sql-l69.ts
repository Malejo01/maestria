/**
 * L69 · Corre contra la base las consultas nuevas del banco (L69-6) y de la lista de tareas (L69-5), que se escribieron sin base,
 * y dice de cada una filas, bytes aproximados y tiempo. Solo conteos: nunca ids, nombres ni contenido.
 *
 *   npx tsx scripts/qa/probar-sql-l69.ts            (staging por defecto)
 *
 * Solo lectura: `prenderSoloLectura()` manda cada consulta en una transacción READ ONLY. Contra producción se niega.
 */
import { neonConfig } from '@neondatabase/serverless'
import { resolveDbTarget } from '../lib/db-target'
import { prenderSoloLectura, sql } from '../../lib/db'
import { leerBanco } from '../../lib/banco-server'
import { leerTareasDelDocente } from '../../lib/tareas-del-docente-server'
import { depsDelLoteDeLaRuta, stockDeLosTemas } from '../../lib/programas-compartidos-banco-server'
import { anotando, consultaDeMedida, nombreDeConsulta, type Pedido } from './lib/medir-consultas'

async function run() {
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push('--env=staging')
  const destino = await resolveDbTarget({ action: 'prueba del SQL de L69 (solo lectura)', destructive: false })
  if (destino.isRealProduction) throw new Error('Este script no corre contra producción.')
  process.env.DATABASE_URL = destino.url
  prenderSoloLectura()

  // La docente con más preguntas guardadas: el peor caso. Su id no se imprime.
  const [elegida] = (await sql`
    SELECT user_id, COUNT(*)::int AS tareas FROM teacher_quizzes
    GROUP BY user_id ORDER BY SUM(CASE WHEN jsonb_typeof(questions) = 'array' THEN jsonb_array_length(questions) ELSE 0 END) DESC LIMIT 1
  `) as { user_id: string; tareas: number }[]
  if (!elegida) throw new Error('No hay ninguna tarea guardada en esta base.')
  const docente = elegida.user_id
  const [materia] = (await sql`
    SELECT teacher_program_id AS id FROM teacher_quizzes WHERE user_id = ${docente} AND teacher_program_id IS NOT NULL
    GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1
  `) as { id: number }[]

  const pedidos: Pedido[] = []
  neonConfig.fetchFunction = anotando(fetch, pedidos)
  let fallas = 0

  async function probar<T>(nombre: string, correr: () => Promise<T>): Promise<T | null> {
    pedidos.length = 0
    const desde = performance.now()
    let salida: T | null = null
    let cayo: string | null = null
    try {
      salida = await correr()
    } catch (error) {
      cayo = (error as { code?: string }).code ?? 'error sin código'
    }
    const total = performance.now() - desde
    const hechos = [...pedidos]
    const filas: Record<string, unknown>[] = []
    for (const p of hechos) {
      for (const c of p.consultas) {
        const fila: Record<string, unknown> = { consulta: nombreDeConsulta(c.query), ms: Math.round(p.ms), filas: '', bytes: '', error: p.error ?? '' }
        if (p.error) fallas++
        else {
          try {
            const [m] = (await sql.query(consultaDeMedida(c.query), c.params)) as { filas: number; bytes: string }[]
            fila.filas = m.filas
            fila.bytes = Number(m.bytes)
          } catch (error) {
            fila.error = `al medir: ${(error as { code?: string }).code ?? '?'}`
          }
        }
        filas.push(fila)
      }
    }
    if (cayo) fallas++
    const bytes = filas.reduce((n, f) => n + (Number(f.bytes) || 0), 0)
    console.log(`\n== ${nombre}: ${cayo ? `FALLÓ (${cayo})` : 'corrió'} · ${Math.round(total)} ms · ${bytes} bytes`)
    console.table(filas)
    return salida
  }

  console.log(`Docente con más preguntas: ${elegida.tareas} tareas.`)
  const apertura = await probar('Banco, apertura', () => leerBanco(docente))
  if (apertura) console.log(`preguntas: ${apertura.total} · hay más: ${apertura.hayMas ? 'sí' : 'no'}`)
  await probar('Banco, «Ver más» (600)', () => leerBanco(docente, {}, 600, 600))
  if (materia) await probar('Banco, una materia', () => leerBanco(docente, { materiaId: Number(materia.id) }))
  // Las claves de la apertura, hasta 50: lo que lleva una tarea.
  const claves = (apertura?.preguntas ?? []).slice(0, 50).map((p) => p.clave)
  if (claves.length > 0) {
    const r = await probar(`Banco, claves= (${claves.length})`, () => leerBanco(docente, { claves }))
    if (r && r.preguntas.length !== claves.length) {
      fallas++
      console.log(`FALLA: se pidieron ${claves.length} claves y volvieron ${r.preguntas.length}.`)
    }
  }
  // Las guardadas con tope salen en la apertura y en la materia; acá, las pedidas por `g:`.
  const guardadas = (apertura?.preguntas ?? []).filter((p) => p.guardadaId !== undefined).slice(0, 50).map((p) => p.clave)
  if (guardadas.length > 0) await probar(`Banco, claves= de guardadas (${guardadas.length})`, () => leerBanco(docente, { claves: guardadas }))
  else console.log('\nSin guardadas en esta docente: no se prueban las claves g:.')
  await probar('Lista de tareas del panel (resumen y mandadas)', () => leerTareasDelDocente(docente, { resumen: true, conMandadas: true }))
  await probar('Lista de tareas, solo resumen', () => leerTareasDelDocente(docente, { resumen: true }))

  // L69-7: lo que lee un lote del banco del programa antes de armar un tema (el tema con más preguntas). No escribe nada.
  const [tema] = (await sql`
    SELECT programa_id, tema_clave FROM banco_programa_preguntas WHERE estado = 'activa'
    GROUP BY 1, 2 ORDER BY COUNT(*) DESC LIMIT 1
  `) as { programa_id: number; tema_clave: string }[]
  if (tema) {
    const { stockDeTema } = depsDelLoteDeLaRuta({ modeloPara: () => ({ proveedor: 'google', id: 'sin-uso' }), generarTema: () => Promise.reject(new Error('sin IA')) })
    const r = await probar('Lote del banco del programa, stock de un tema', () => stockDeTema(Number(tema.programa_id), tema.tema_clave))
    if (r) console.log(`aptas: ${r.activas} · activas: ${r.previas.length}`)
    // Servir y armar: la segunda vez no tiene que volver a traer el JSON.
    const temas = (await sql`SELECT DISTINCT tema_clave FROM banco_programa_preguntas WHERE programa_id = ${tema.programa_id} AND estado = 'activa'`) as { tema_clave: string }[]
    const claves = temas.map((t) => t.tema_clave)
    await probar('Banco del programa, todos los temas (memoria vacía)', () => stockDeLosTemas(Number(tema.programa_id), claves))
    await probar('Banco del programa, todos los temas (ya en memoria)', () => stockDeLosTemas(Number(tema.programa_id), claves))
  } else console.log('\nSin banco del programa en esta base.')

  console.log(fallas === 0 ? '\nTodas corrieron.' : `\n${fallas} falla(s).`)
  if (fallas > 0) process.exitCode = 1
}

run().catch((e) => {
  // Solo el código o el mensaje propio: un error de la base puede citar datos.
  console.error((e as { code?: string }).code ?? (e instanceof Error ? e.message : String(e)))
  process.exit(1)
})
