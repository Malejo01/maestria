import { normalizeNeonHost, resolveDbTarget } from '../lib/db-target'
import { esSoloLectura } from '../../lib/lectura-del-piloto'
import {
  CONSULTA_ENTORNO, CONSULTA_MIGRACIONES, consultaDeInstitutos, estadoGeneral, institutoDeLaFila, migracionesDeLasFilas, revisar,
  type FilasDelPiloto,
} from '../../lib/listo-para-el-piloto'

/**
 * CZ3a · Listo para el piloto: qué falta antes de mandar los links, SOLO LECTURA (C206).
 *
 *   staging:     npx tsx scripts/qa/listo-para-el-piloto.ts --env=staging [--institucion=<id>] [--json]
 *   producción:  lo corre Mauro. Sin --env=staging, db-target pide el id del proyecto (o CONFIRM_PRODUCTION=<id>) antes de tocar nada.
 *
 * Garantías: cada consulta pasa `esSoloLectura` y corre dentro de una transacción READ ONLY; solo ids y conteos, nunca nombres,
 * mails, slugs ni nada de alumnos. No escribe archivos. Qué quiere decir cada «falta» y cada «aviso»:
 * docs/calidad/listo-para-el-piloto-cz3-2026-12-21.md.
 */
/** Un error propio del script (argumentos, guardia): su mensaje es seguro de imprimir. */
class ErrorDelScript extends Error {}

function enteroOpcional(nombre: string): number | null {
  const arg = process.argv.find((a) => a.startsWith(`--${nombre}=`))
  if (!arg) return null
  const valor = Number(arg.slice(nombre.length + 3))
  if (!Number.isInteger(valor) || valor < 1 || valor > 2_147_483_647) throw new ErrorDelScript(`--${nombre} debe ser un entero entre 1 y 2147483647.`)
  return valor
}

const MARCA: Record<string, string> = { listo: 'LISTO', aviso: 'AVISO', falta: 'FALTA' }

async function run() {
  const institucion = enteroOpcional('institucion')
  const soloJson = process.argv.includes('--json')

  const deInstitutos = [true, false].flatMap((con076) => [consultaDeInstitutos(con076, true), consultaDeInstitutos(con076, false)])
  for (const consulta of [CONSULTA_ENTORNO, CONSULTA_MIGRACIONES, ...deInstitutos]) {
    if (!esSoloLectura(consulta)) throw new ErrorDelScript('Una consulta no es de solo lectura. Me niego a ejecutarla.')
  }

  const target = await resolveDbTarget({ action: 'lectura de «listo para el piloto» (solo lectura)', destructive: true })

  const [marcador, columnas] = (await target.sql.transaction(
    (txn) => [txn.query(CONSULTA_ENTORNO), txn.query(CONSULTA_MIGRACIONES)],
    { readOnly: true },
  )) as unknown as [{ environment: 'production' | 'staging' | 'development'; origin_host: string | null }[], { table_name: string; column_name: string }[]]

  const migraciones = migracionesDeLasFilas(columnas)
  const origen = marcador[0]?.origin_host ?? null
  const entorno: FilasDelPiloto['entorno'] = {
    marca: marcador[0]?.environment ?? null,
    origenCoincide: origen === null ? null : normalizeNeonHost(origen) === normalizeNeonHost(target.host),
  }

  // Sin la 074 no hay slug ni portal: no hay institutos que mirar (y la consulta fallaría).
  let institutos: FilasDelPiloto['institutos'] = []
  if (migraciones['074']) {
    const [filas] = (await target.sql.transaction((txn) => [txn.query(consultaDeInstitutos(migraciones['076'], migraciones['080']), [institucion])], { readOnly: true })) as unknown as [Record<string, unknown>[]]
    institutos = filas.map(institutoDeLaFila)
  }

  const items = revisar({ entorno, migraciones, institutos })
  const general = estadoGeneral(items)

  if (soloJson) {
    console.log(JSON.stringify({ entorno: target.environment, generadoEl: new Date().toISOString(), institucion, estado: general, items }, null, 2))
    return
  }
  console.log(`entorno: ${target.environment} · instituto: ${institucion ?? 'todos los que tienen slug'}\n`)
  for (const i of items) console.log(`[${MARCA[i.estado]}] ${i.que}: ${i.detalle}`)
  const faltas = items.filter((i) => i.estado === 'falta').length
  const avisos = items.filter((i) => i.estado === 'aviso').length
  console.log(`\nResultado: ${MARCA[general]} (${faltas} falta, ${avisos} aviso, ${items.length - faltas - avisos} listo)`)
}

run().catch((e) => {
  if (e instanceof ErrorDelScript) {
    console.error(e.message)
    process.exit(1)
  }
  // Un error de conexión puede traer la cadena de conexión o el host: se imprime solo el código y un mensaje genérico.
  const codigo = (e as { code?: unknown })?.code
  console.error(`No se pudo leer la base${typeof codigo === 'string' ? ` (${codigo.replace(/[^\w.-]/g, '').slice(0, 40)})` : ''}. Revisá --env y la conexión.`)
  process.exit(1)
})
