import { resolveDbTarget } from '../lib/db-target'
import {
  CONSULTA_DEL_PILOTO, CONSULTA_DEL_PILOTO_SIN_078, CONSULTA_HAY_078, esSoloLectura, informeDelPiloto, type FilaDelPiloto,
} from '../../lib/lectura-del-piloto'

/**
 * CU1 · Lectura del piloto: agregados por programa compartido, SOLO LECTURA.
 *
 *   staging:     npx tsx scripts/qa/lectura-del-piloto.ts --env=staging [--dias=14] [--institucion=<id>] [--json]
 *   producción:  es BT1, con los links y el OK de Mauro. Sin --env=staging, db-target pide el id del proyecto
 *                (o CONFIRM_PRODUCTION=<id>) antes de tocar nada.
 *
 * Garantías: dos consultas que `esSoloLectura` acepta, dentro de una transacción READ ONLY; solo conteos
 * (1 a 4 sale "<5"); nunca nombres, mails, ids de personas ni comentarios. Los programas salen por id.
 * No escribe archivos.
 */
function entero(nombre: string, porDefecto: number | null, min: number, max: number): number | null {
  const arg = process.argv.find((a) => a.startsWith(`--${nombre}=`))
  if (!arg) return porDefecto
  const valor = Number(arg.slice(nombre.length + 3))
  if (!Number.isInteger(valor) || valor < min || valor > max) throw new Error(`--${nombre} debe ser un entero entre ${min} y ${max}.`)
  return valor
}

async function run() {
  const dias = entero('dias', 14, 1, 90) as number
  const institucion = entero('institucion', null, 1, 2_147_483_647)
  const soloJson = process.argv.includes('--json')

  for (const consulta of [CONSULTA_DEL_PILOTO, CONSULTA_DEL_PILOTO_SIN_078, CONSULTA_HAY_078]) {
    if (!esSoloLectura(consulta)) throw new Error('Una consulta no es de solo lectura. Me niego a ejecutarla.')
  }

  const target = await resolveDbTarget({ action: 'lectura agregada del piloto (solo lectura)', destructive: true })

  // Ambas lecturas son transacciones READ ONLY: primero si existe la tabla del TP (078), después la consulta que corresponde.
  const [hay] = (await target.sql.transaction((txn) => [txn.query(CONSULTA_HAY_078)], { readOnly: true })) as unknown as [{ hay: boolean }[]]
  const tpDisponible = Boolean(hay[0]?.hay)
  const consulta = tpDisponible ? CONSULTA_DEL_PILOTO : CONSULTA_DEL_PILOTO_SIN_078
  const [filas] = (await target.sql.transaction((txn) => [txn.query(consulta, [dias, institucion])], { readOnly: true })) as unknown as [FilaDelPiloto[]]

  const informe = informeDelPiloto(filas, { dias, tpDisponible })
  const salida = { entorno: target.environment, generadoEl: new Date().toISOString(), institucion, ...informe }
  if (soloJson) {
    console.log(JSON.stringify(salida, null, 2))
    return
  }
  console.log(`entorno: ${target.environment} · ventana: ${dias} días · instituto: ${institucion ?? 'todos'} · TP (078): ${tpDisponible ? 'sí' : 'falta la 078'}`)
  if (informe.programas.length === 0) console.log('Ningún programa tuvo materias nuevas en la ventana.')
  else {
    console.table(informe.programas.map((p) => ({
      programa: p.programaId,
      entraron: p.entraron,
      invitados: p.invitados,
      cuentas: p.cuentas,
      con_resultado: p.conResultado,
      diagnostico: p.conDiagnostico,
      practicaron: p.pasos[1].cantidad,
      dos_o_mas: p.pasos[2].cantidad,
      tp: p.pasos[3].cantidad,
      examen_pasado: p.examenPasado,
      enc_2da_n: p.encuesta.segundaPractica.respuestas,
      enc_2da_prom: p.encuesta.segundaPractica.promedio ?? '-',
      enc_post_n: p.encuesta.postExamen.respuestas,
      enc_post_prom: p.encuesta.postExamen.promedio ?? '-',
    })))
  }
  console.log('\nJSON:')
  console.log(JSON.stringify(salida, null, 2))
}

run().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
