/**
 * L66-1 · Chequeo de solo lectura de lo publicado: solo GET, sin cookies, sin datos y sin tocar ninguna base.
 *
 *   npx tsx scripts/qa/chequeo-de-anuncios.ts --base=http://localhost:3100 [--portal=<slug>] [--con-pixel]
 *
 * Sin `--base` no corre. Sale con 1 si algo falla y con 2 si está mal usado.
 */
import { chequearAnuncios, LO_QUE_NO_SE_VE, type Traer } from '../../lib/chequeo-de-anuncios'

const arg = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)

const traer: Traer = async (url) => {
  const r = await fetch(url, {
    method: 'GET',
    redirect: 'manual',
    credentials: 'omit',
    headers: { 'user-agent': 'chequeo-de-anuncios' },
    signal: AbortSignal.timeout(30_000),
  })
  const tipo = r.headers.get('content-type')
  return {
    estado: r.status,
    tipo,
    csp: r.headers.get('content-security-policy') ?? r.headers.get('content-security-policy-report-only'),
    cookies: r.headers.getSetCookie(),
    cuerpo: tipo?.startsWith('text/') ? await r.text() : '',
  }
}

async function main() {
  const base = arg('base')
  if (!base) {
    console.error('Falta --base=<url>. Ejemplo: npx tsx scripts/qa/chequeo-de-anuncios.ts --base=http://localhost:3100')
    process.exitCode = 2
    return
  }
  const resultados = await chequearAnuncios(base, traer, { portal: arg('portal'), conPixel: process.argv.includes('--con-pixel') })
  for (const r of resultados) {
    console.log(`${r.fallas.length ? 'MAL ' : 'bien'}  ${r.ruta}`)
    for (const falla of r.fallas) console.log(`        falla: ${falla}`)
    for (const aviso of r.avisos) console.log(`        aviso: ${aviso}`)
  }
  console.log('\nLo que este chequeo no puede ver:')
  for (const linea of LO_QUE_NO_SE_VE) console.log(`  - ${linea}`)
  const mal = resultados.filter((r) => r.fallas.length).length
  console.log(mal ? `\n${mal} de ${resultados.length} con fallas.` : `\n${resultados.length} revisadas, sin fallas.`)
  if (mal) process.exitCode = 1
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 2
})
