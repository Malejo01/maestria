import { resolveDbTarget } from '../lib/db-target'
import { argumentosConEntorno } from '../medir-banco-del-programa'
import { prenderSoloLectura } from '../../lib/db'
import { docentesConHitos } from '../../lib/embudo-hitos-server'
import { avisoDeGasto, cabeceraDelAviso, ventanaDelAviso } from '../../lib/aviso-de-gasto'
import { leerGasto } from '../../lib/resumen-del-lunes'

/**
 * L66-3 (N10) · La lectura diaria: ¿algún ángulo gastó sin traer un docente registrado? SOLO LECTURA.
 *
 *   npx tsx scripts/qa/aviso-de-gasto.ts --gasto a1=1000,a2=1000,a3=1000 [--desde=AAAA-MM-DD --hasta=AAAA-MM-DD]
 *
 * Sin fechas mira los 3 días anteriores a hoy; el `--gasto` es el de Meta de esos mismos días (la suma de los tres). Sale con 0 sin avisos, 1 si hay un aviso y 2 si no se
 * puede saber. Sin `--env` va a staging; contra producción lo corre Claude con el OK de Mauro.
 */
function argumento(nombre: string): string | null {
  const i = process.argv.findIndex((a) => a === `--${nombre}` || a.startsWith(`--${nombre}=`))
  if (i < 0) return null
  const propio = process.argv[i]
  return propio.startsWith(`--${nombre}=`) ? propio.slice(nombre.length + 3) : (process.argv[i + 1] ?? '')
}

async function run() {
  const { pedido } = argumentosConEntorno(process.argv.slice(2), process.env)
  // db-target lee la bandera de process.argv.
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${pedido}`)
  const ventana = ventanaDelAviso(new Date(), argumento('desde'), argumento('hasta'))
  const gasto = leerGasto(argumento('gasto'))

  await resolveDbTarget({ action: 'aviso de gasto sin registros (solo lectura)', destructive: true })
  prenderSoloLectura() // Todo lo que sigue va en transacciones READ ONLY.

  const { estado, lineas } = avisoDeGasto({ ventana, gasto, docentes: await docentesConHitos() })
  console.log(`\n${cabeceraDelAviso(ventana)}`)
  for (const linea of lineas) console.log(linea)
  process.exitCode = estado === 'avisar' ? 1 : estado === 'no-se-sabe' ? 2 : 0
}

run().catch((error) => {
  // Solo el mensaje: un error de la base puede traer datos en sus otros campos.
  console.error(error instanceof Error ? error.message : 'No se pudo leer.')
  process.exit(2)
})
