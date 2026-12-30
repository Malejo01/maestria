import { resolveDbTarget } from '../lib/db-target'
import { argumentosConEntorno, soloLectura } from '../medir-banco-del-programa'
import { informeDelRegistro, marcaValida, type RegistrosDelDia } from '../../lib/registro-de-prueba'

/**
 * L69-1 (H1) · ¿El registro de prueba quedó en el embudo con su marca? SOLO LECTURA y sin datos de nadie (cuenta por campaña y día).
 *
 *   npx tsx scripts/qa/registro-de-prueba.ts --utm-content=a2-prueba
 *
 * El registro solo se anota la primera vez que entra una cuenta. Sale con 0 si llegó, 1 si no llegó y 2 si no se sabe.
 * Sin `--env` va a staging; contra producción lo decide Mauro y pide el id del proyecto.
 */
async function run() {
  const i = process.argv.findIndex((a) => a === '--utm-content' || a.startsWith('--utm-content='))
  const marca = i < 0 ? null : (process.argv[i].split('=')[1] ?? process.argv[i + 1] ?? null)
  if (!marcaValida(marca)) {
    console.error('Falta --utm-content=<marca del link> (letras, números, punto y guion).')
    process.exit(2)
  }
  const { pedido } = argumentosConEntorno(process.argv.slice(2), process.env)
  // db-target lee la bandera de process.argv.
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${pedido}`)

  // db-target corta con 1 si no encuentra la base: acá 1 es «no llegó», así que cortar antes de leer es «no se sabe».
  let seLeyo = false
  process.on('exit', () => {
    if (!seLeyo) process.exitCode = 2
  })

  let filas: RegistrosDelDia[] | null = null
  try {
    const { sql } = await resolveDbTarget({ action: 'comprobar el registro de prueba (solo lectura)', destructive: true })
    filas = (await soloLectura(sql)`
      SELECT utm_campaign AS campana,
             to_char(ocurrio_el AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS dia,
             COUNT(*)::int AS cuantos
      FROM hitos_docente
      WHERE hito = 'registro' AND utm_content = ${marca}
      GROUP BY 1, 2
      ORDER BY 2 DESC, 1
      LIMIT 50
    `) as RegistrosDelDia[]
    seLeyo = true
  } catch (error) {
    // Solo el mensaje: un error de la base puede traer datos en sus otros campos.
    console.error(error instanceof Error ? error.message : 'No se pudo leer.')
  }

  const { codigo, lineas } = informeDelRegistro(marca, filas)
  for (const linea of lineas) console.log(linea)
  process.exitCode = codigo
}

void run()
