import { resolveDbTarget } from '../lib/db-target'
import { prenderSoloLectura, sql } from '../../lib/db'
import { isAdminEmail } from '../../lib/ai-rate-limit'
import { diaArgentino } from '../../lib/autodidacta'
import { cohortesPorSemanaYCanal } from '../../lib/embudo-hitos'
import { docentesConHitos } from '../../lib/embudo-hitos-server'
import { cohortesDePublico, PASOS_AUTODIDACTA, PASOS_DE_CURSO, type PasoDePublico, type PersonaDelPublico } from '../../lib/embudo-publicos'
import { autodidactasDelEmbudo, docentesDeCursoDelEmbudo } from '../../lib/embudo-publicos-server'
import { costoPorAngulo, decisionN4, leerGasto, pagosPorDiaYPlan, registrosPorUtm, ventanaDelResumen, TOPE_POR_DOCENTE } from '../../lib/resumen-del-lunes'
import { lunesDe } from '../../lib/aviso-semanal'

/**
 * L62-4 · El resumen de los lunes (N4, N5, N10): embudo por público, pagos aprobados por día y plan, registros por
 * `utm_content` y costo por docente registrado de cada ángulo. SOLO LECTURA: solo lee, no escribe en la base ni en disco.
 *
 *   npx tsx scripts/qa/resumen-del-lunes.ts --gasto a1=7000,a2=7000,a3=7000 [--desde=AAAA-MM-DD --hasta=AAAA-MM-DD] [--semanas=4]
 *
 * Sin `--env` va a staging. Contra producción (`--env=production`) lo corre Claude con el OK de Mauro: db-target pide el id
 * del proyecto. La salida son conteos y montos: nunca nombres, emails ni ids de personas.
 */
function argumento(nombre: string): string | null {
  const i = process.argv.findIndex((a) => a === `--${nombre}` || a.startsWith(`--${nombre}=`))
  if (i < 0) return null
  const propio = process.argv[i]
  return propio.includes('=') && propio.startsWith(`--${nombre}=`) ? propio.slice(nombre.length + 3) : (process.argv[i + 1] ?? '')
}

const faltaTabla = (error: unknown) => (error as { code?: string })?.code === '42P01'

function tablaDePublico<P extends PasoDePublico>(titulo: string, personas: PersonaDelPublico<P>[], pasos: readonly P[], desdeSemana: string) {
  const filas = cohortesDePublico(personas, pasos).filas.filter((f) => f.semana >= desdeSemana)
  console.log(`\n── ${titulo} (por semana de registro y canal)`)
  if (filas.length === 0) console.log('Sin registros en esas semanas.')
  else console.table(filas.map((f) => ({ semana: f.semana, canal: f.canal, ...f.conteos })))
}

async function run() {
  if (!process.argv.some((a) => a.startsWith('--env=')) && !process.env.DB_TARGET) process.argv.push('--env=staging')
  const ahora = new Date()
  const ventana = ventanaDelResumen(ahora, argumento('desde'), argumento('hasta'))
  const gasto = leerGasto(argumento('gasto'))
  const semanas = Number(argumento('semanas') ?? 4)
  if (!Number.isInteger(semanas) || semanas < 1 || semanas > 52) throw new Error('--semanas va de 1 a 52.')

  await resolveDbTarget({ action: 'resumen de los lunes (solo lectura)', destructive: true })
  prenderSoloLectura() // Todo lo que sigue, embudos incluidos, va en transacciones READ ONLY.
  const desdeSemana = lunesDe(new Date(ahora.getTime() - (semanas - 1) * 7 * 86_400_000))

  const docentes = await docentesConHitos()
  const [autodidactas, deCurso] = await Promise.all([autodidactasDelEmbudo(), docentesDeCursoDelEmbudo()])

  console.log(`\nResumen del ${diaArgentino(ahora)} · semana que se decide: ${ventana.desde} a ${ventana.hasta} · embudos: últimas ${semanas} semanas`)

  console.log('\n── Docentes (por semana de registro y canal)')
  if (docentes === null) console.log('Falta la migración 064: no hay embudo de docentes ni registros por utm_content.')
  else {
    const filas = cohortesPorSemanaYCanal(docentes).filter((f) => f.campana === null && f.semana >= desdeSemana)
    if (filas.length === 0) console.log('Sin registros en esas semanas.')
    else console.table(filas.map((f) => ({ semana: f.semana, canal: f.canal, ...f.conteos })))
  }
  tablaDePublico('Me preparo solo', autodidactas, PASOS_AUTODIDACTA, desdeSemana)
  tablaDePublico('Docentes de curso', deCurso, PASOS_DE_CURSO, desdeSemana)

  console.log(`\n── Pagos aprobados, del ${ventana.desde} al ${ventana.hasta} (sin canjes en $0 ni cuentas de admin)`)
  let aprobados: { dia: string; plan: string; monto: number }[] | null = null
  try {
    const crudos = (await sql`
      SELECT (p.acreditado_el AT TIME ZONE 'America/Argentina/Buenos_Aires')::date::text AS dia, p.plan, p.monto, u.email
      FROM pagos p LEFT JOIN users u ON u.id = p.user_id
      WHERE p.estado = 'aprobado' AND p.monto > 0
        AND (p.acreditado_el AT TIME ZONE 'America/Argentina/Buenos_Aires')::date BETWEEN ${ventana.desde}::date AND ${ventana.hasta}::date
    `) as { dia: string; plan: string; monto: number; email: string | null }[]
    aprobados = crudos.filter((p) => !isAdminEmail(p.email)).map((p) => ({ dia: p.dia, plan: p.plan, monto: Number(p.monto) }))
    const pagos = pagosPorDiaYPlan(aprobados)
    if (pagos.filas.length > 0) console.table(pagos.filas)
    console.log(`Total: ${pagos.pagos} pagos, $${pagos.monto}.`)
  } catch (error) {
    if (!faltaTabla(error)) throw error
    console.log('Falta la migración 039: no hay pagos desde la app.')
  }

  console.log('\n── N4: autodidactas desde el 18/1')
  console.log(decisionN4({ ventana, gasto, pagos: aprobados }).linea)

  if (docentes === null) return
  const deLaVentana = docentes.filter((d) => {
    const dia = diaArgentino(new Date(d.registro))
    return dia >= ventana.desde && dia <= ventana.hasta
  })
  console.log(`\n── Docentes registrados del ${ventana.desde} al ${ventana.hasta}, por utm_content`)
  if (deLaVentana.length === 0) console.log('Ninguno.')
  else console.table(registrosPorUtm(deLaVentana))

  console.log(`\n── N5: costo por docente registrado (se pausa el que pasa de $${TOPE_POR_DOCENTE})`)
  const angulos = costoPorAngulo(gasto, deLaVentana)
  if (angulos.length === 0) console.log('Sin gasto cargado (--gasto a1=…) ni registros con ángulo.')
  else console.table(angulos)
}

run().catch((error) => {
  // Solo el mensaje: un error de la base puede traer datos en sus otros campos.
  console.error(error instanceof Error ? error.message : 'No se pudo armar el resumen.')
  process.exit(1)
})
