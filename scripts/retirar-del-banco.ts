/**
 * L31-a (C464) · Retira del banco del programa (080) las preguntas de una lista, con su motivo; L32-a (C470), con `--no-aptas`,
 * las activas que hoy no pasan `motivoDeNoAptaParaElBanco` (la regla con la que el banco sirve). No borra nada:
 * escribe `estado = 'retirada'` y `retirada_motivo`, así que se deshace con «Reactivar» del admin.
 *
 *   npx tsx scripts/retirar-del-banco.ts --archivo=docs/calidad/f8-retiros-2026-12-28.json          (staging, en seco)
 *   npx tsx scripts/retirar-del-banco.ts --env=production --archivo=<json>                          (producción, en seco)
 *   npx tsx scripts/retirar-del-banco.ts --env=production --archivo=<json> --aplicar                (pide el id del proyecto)
 *   npx tsx scripts/retirar-del-banco.ts --no-aptas                                                 (staging, en seco)
 *   npx tsx scripts/retirar-del-banco.ts --env=production --no-aptas [--aplicar]
 *
 * Con --no-aptas: --programa=<id o slug> revisa solo ese · --salida=<carpeta fuera del repo> deja un JSON con ids y motivos ·
 * si a un programa se le retiraría más del 40 % de las activas, --aplicar se niega, salvo con --aceptar-mas-del-40.
 *
 * El archivo es una lista de `{ id, tipo, motivo, detalle? }`. Sin --env va a staging: DB_TARGET se ignora.
 * Solo retira las activas cuyo tipo en la base coincide con el del archivo. La consola nunca muestra el texto de las preguntas.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  MAXIMO_DE_IDS_POR_RETIRO,
  MAXIMO_DEL_DETALLE_DE_RETIRO,
  MOTIVOS_DE_RETIRO,
  motivoDeNoAptaParaElBanco,
  textoDelRetiro,
  type MotivoDeRetiro,
} from '../lib/programas-compartidos-banco'
import { BANCO_DEL_PROGRAMA } from '../lib/textos'
import { argumentosConEntorno, leerBanco, rutaDeSalida } from './medir-banco-del-programa'
import type { Sql } from './lib/db-target'

export interface FilaARetirar {
  id: number
  tipo: string
  motivo: MotivoDeRetiro
  detalle: string
}

export interface Deps {
  sql: Sql
  log(mensaje: string): void
  /** Escribe el JSON de `--salida`. */
  guardar?(ruta: string, contenido: string): void
}

export interface OpcionesNoAptas {
  aplicar: boolean
  programa: string | null
  aceptarMasDel40: boolean
  /** La carpeta de `--salida`, ya resuelta y fuera del repo. */
  salida: string | null
}

export type Argumentos = { archivo: string; aplicar: boolean } | ({ noAptas: true } & OpcionesNoAptas)

/** C470 · Sobre este porcentaje de las activas de un programa, --aplicar se niega: un error en una regla no puede vaciar un banco. */
const PORCENTAJE_QUE_FRENA = 40

export function leerArgumentos(argv: string[]): Argumentos {
  let archivo: string | null = null
  let programa: string | null = null
  let salida: string | null = null
  let aplicar = false
  let noAptas = false
  let aceptarMasDel40 = false
  for (const a of argv) {
    if (a === '--aplicar') aplicar = true
    else if (a === '--no-aptas') noAptas = true
    else if (a === '--aceptar-mas-del-40') aceptarMasDel40 = true
    else if (a.startsWith('--archivo=')) archivo = a.slice('--archivo='.length)
    else if (a.startsWith('--programa=') && a.length > '--programa='.length) programa = a.slice('--programa='.length)
    else if (a.startsWith('--salida=') && a.length > '--salida='.length) salida = a.slice('--salida='.length)
    else if (!a.startsWith('--env=')) throw new Error(`No entiendo «${a}».`)
  }
  if (noAptas) {
    if (archivo !== null) throw new Error('--archivo y --no-aptas no van juntos: elegí uno.')
    const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
    return { noAptas, aplicar, programa, aceptarMasDel40, salida: salida === null ? null : rutaDeSalida(salida, repo) }
  }
  if (programa !== null || salida !== null || aceptarMasDel40) throw new Error('--programa, --salida y --aceptar-mas-del-40 solo van con --no-aptas.')
  if (!archivo) throw new Error('Falta --archivo=<json con los ids a retirar> o --no-aptas.')
  return { archivo, aplicar }
}

export function leerFilas(contenido: string): FilaARetirar[] {
  const crudo: unknown = JSON.parse(contenido)
  if (!Array.isArray(crudo) || crudo.length === 0) throw new Error('El archivo tiene que ser una lista con al menos una fila.')
  if (crudo.length > MAXIMO_DE_IDS_POR_RETIRO) throw new Error(`Se pueden retirar hasta ${MAXIMO_DE_IDS_POR_RETIRO} por vez y el archivo trae ${crudo.length}.`)
  const vistos = new Set<number>()
  return crudo.map((cruda, i) => {
    const f = (cruda ?? {}) as Record<string, unknown>
    const motivo = MOTIVOS_DE_RETIRO.find((m) => m === f.motivo)
    const detalle = typeof f.detalle === 'string' ? f.detalle.trim() : ''
    const id = f.id
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > 2147483647 || typeof f.tipo !== 'string' || !f.tipo || !motivo || (motivo === 'otro' && !detalle)) {
      throw new Error(`La fila ${i + 1} está mal: id entero, tipo, motivo (${MOTIVOS_DE_RETIRO.join(', ')}) y, con «otro», el detalle.`)
    }
    if (vistos.has(id)) throw new Error(`El id ${id} está repetido.`)
    vistos.add(id)
    return { id, tipo: f.tipo, motivo, detalle }
  })
}

/**
 * El formato del retiro del admin: la medición de origen («F8:» si el detalle no trae otra, como «M2:»), el motivo
 * elegido y el detalle, cortado en el máximo del detalle.
 */
export function motivoDeLaFila(f: FilaARetirar): string {
  const origen = /^([A-Za-z]\d+):\s*/.exec(f.detalle)
  const partes = [f.motivo === 'otro' ? '' : BANCO_DEL_PROGRAMA.varias.motivos[f.motivo], f.detalle.replace(/^[A-Za-z]\d+:\s*/, '')]
  const detalle = `${origen ? origen[1].toUpperCase() : 'F8'}: ${partes.filter(Boolean).join(' · ')}`.slice(0, MAXIMO_DEL_DETALLE_DE_RETIRO)
  return textoDelRetiro('otro', detalle) as string
}

/** Una sola sentencia: solo las que siguen activas y con el mismo tipo. Devuelve cuántas cambió. */
async function retirarLote(sql: Sql, lote: { id: number; tipo: string; texto: string }[]): Promise<number> {
  const cambiadas = (await sql`
    UPDATE banco_programa_preguntas AS b
    SET estado = 'retirada', retirada_motivo = r.motivo
    FROM unnest(${lote.map((f) => f.id)}::int[], ${lote.map((f) => f.texto)}::text[], ${lote.map((f) => f.tipo)}::text[]) AS r(id, motivo, tipo)
    WHERE b.id = r.id AND b.tipo = r.tipo AND b.estado = 'activa'
    RETURNING b.id
  `) as unknown[]
  return cambiadas.length
}

export async function ejecutar(filas: FilaARetirar[], aplicar: boolean, d: Deps) {
  const ids = filas.map((f) => f.id)
  const enLaBase = (await d.sql`
    SELECT id, tipo, estado FROM banco_programa_preguntas WHERE id = ANY(${ids}::int[])
  `) as { id: number; tipo: string; estado: string }[]
  const porId = new Map(enLaBase.map((f) => [Number(f.id), f]))

  const elegidas: FilaARetirar[] = []
  const noCoinciden: number[] = []
  const yaRetiradas: number[] = []
  const noExisten: number[] = []
  for (const f of filas) {
    const actual = porId.get(f.id)
    if (!actual) {
      noExisten.push(f.id)
      d.log(`id ${f.id} · no existe`)
    } else if (actual.tipo !== f.tipo) {
      noCoinciden.push(f.id)
      d.log(`id ${f.id} · ${actual.tipo} · ${actual.estado} · el archivo dice ${f.tipo}: no se retira`)
    } else if (actual.estado !== 'activa') {
      yaRetiradas.push(f.id)
      d.log(`id ${f.id} · ${actual.tipo} · ${actual.estado} · no hay nada que retirar`)
    } else {
      elegidas.push(f)
      d.log(`id ${f.id} · ${actual.tipo} · activa · se retiraría con «${motivoDeLaFila(f)}»`)
    }
  }
  const aRetirar = elegidas.map((f) => f.id)
  d.log(`\n${filas.length} en el archivo: ${aRetirar.length} para retirar, ${yaRetiradas.length} ya retiradas, ${noExisten.length} que no existen y ${noCoinciden.length} con otro tipo.`)

  let retiradas = 0
  if (!aplicar) {
    d.log('En seco: no se escribió nada. Para retirar: --aplicar.')
  } else if (aRetirar.length > 0) {
    retiradas = await retirarLote(d.sql, elegidas.map((f) => ({ id: f.id, tipo: f.tipo, texto: motivoDeLaFila(f) })))
    d.log(`Retiradas: ${retiradas} de ${aRetirar.length}.`)
  } else {
    d.log('Retiradas: 0. No había nada que cambiar.')
  }
  return { aRetirar, retiradas, noCoinciden, yaRetiradas, noExisten }
}

// ─── --no-aptas (C470) ───────────────────────────────────────────────────────

const agrupar = <T,>(filas: T[], clave: (f: T) => string) => {
  const grupos = new Map<string, T[]>()
  for (const f of filas) grupos.set(clave(f), [...(grupos.get(clave(f)) ?? []), f])
  return grupos
}
const conteo = <T,>(filas: T[], clave: (f: T) => string) => [...agrupar(filas, clave)].map(([k, v]) => `${k} ${v.length}`).join(' · ')

/** Lee las activas, calcula y, con --aplicar, retira: siempre sobre lo leído en esta misma corrida. Nunca imprime una pregunta. */
export async function ejecutarNoAptas(o: OpcionesNoAptas, d: Deps) {
  const activas = await leerBanco(d.sql, o.programa)
  if (o.programa !== null && activas.length === 0) d.log(`No hay preguntas activas del programa «${o.programa}»: revisá el id o el slug.`)

  const retiros = activas.flatMap((f) => {
    const motivo = motivoDeNoAptaParaElBanco(f.pregunta)
    return motivo ? [{ id: f.id, programaId: f.programa_id, tipo: f.tipo, motivo }] : []
  })
  const aRetirar = retiros.map((r) => r.id)

  const excedidos: number[] = []
  for (const [, suyas] of agrupar(activas, (f) => String(f.programa_id))) {
    const { programa_id: id, programa_nombre: nombre } = suyas[0]
    const n = retiros.filter((r) => r.programaId === id).length
    const excede = n * 100 > suyas.length * PORCENTAJE_QUE_FRENA
    if (excede) excedidos.push(id)
    const aviso = excede ? ` · ATENCIÓN: más del ${PORCENTAJE_QUE_FRENA} %` : ''
    d.log(`programa ${id} (${nombre}): ${n} de ${suyas.length} activas (${((n * 100) / suyas.length).toFixed(1)} %)${aviso}`)
  }
  d.log(`\n${aRetirar.length} de ${activas.length} activas no pasan las reglas.`)
  if (retiros.length > 0) {
    d.log(`Por tipo: ${conteo(retiros, (r) => r.tipo)}`)
    d.log(`Por motivo: ${conteo(retiros, (r) => r.motivo)}`)
    d.log('Ids:')
    for (const [grupo, suyos] of agrupar(retiros, (r) => `programa ${r.programaId} · ${r.motivo}`)) {
      d.log(`  ${grupo}: ${suyos.map((r) => r.id).join(', ')}`)
    }
  }

  let retiradas = 0
  const ruta = o.salida === null ? null : join(o.salida, `no-aptas-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  const guardarDetalle = () => {
    if (ruta !== null) d.guardar?.(ruta, JSON.stringify({ aplicar: o.aplicar, programa: o.programa, activas: activas.length, excedidos, retiradas, retiros }, null, 2))
  }
  if (ruta !== null && d.guardar) {
    guardarDetalle()
    d.log(`Detalle (ids y motivos): ${ruta}`)
  }

  if (!o.aplicar) {
    d.log('En seco: no se escribió nada. Para retirar: --aplicar.')
    if (excedidos.length > 0) d.log(`Con --aplicar se va a negar: hay que sumar --aceptar-mas-del-40 (programas: ${excedidos.join(', ')}).`)
    return { aRetirar, retiradas, excedidos }
  }
  if (excedidos.length > 0 && !o.aceptarMasDel40) {
    throw new Error(
      `No se escribió nada: a los programas ${excedidos.join(', ')} se les retiraría más del ${PORCENTAJE_QUE_FRENA} % de las activas. Si está bien, sumá --aceptar-mas-del-40.`,
    )
  }
  try {
    for (let i = 0; i < retiros.length; i += MAXIMO_DE_IDS_POR_RETIRO) {
      const lote = retiros.slice(i, i + MAXIMO_DE_IDS_POR_RETIRO)
      retiradas += await retirarLote(
        d.sql,
        lote.map((r) => ({ id: r.id, tipo: r.tipo, texto: textoDelRetiro('otro', `G1 · reglas de L31: ${r.motivo}`) as string })),
      )
      d.log(`Retiradas: ${retiradas} de ${aRetirar.length}.`)
    }
  } catch (error) {
    // L32-c (C479): los lotes anteriores ya quedaron escritos; repetir la corrida solo toma las que siguen activas.
    throw new Error(`Falló un lote: quedaron ${retiradas} retiradas; volvé a correr. Causa: ${error instanceof Error ? error.message : error}`)
  } finally {
    guardarDetalle()
  }
  if (retiros.length === 0) d.log('Retiradas: 0. No había nada que cambiar.')
  return { aRetirar, retiradas, excedidos }
}

// ─── Lo de verdad (archivo y base) ───────────────────────────────────────────

async function main() {
  const { argv, pedido } = argumentosConEntorno(process.argv.slice(2), process.env)
  // db-target lee la bandera de process.argv.
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${pedido}`)
  const args = leerArgumentos(argv)
  // El archivo se valida antes de tocar la base.
  const filas = 'archivo' in args ? leerFilas(readFileSync(args.archivo, 'utf8')) : null

  const { resolveDbTarget } = await import('./lib/db-target')
  // En seco solo lee, así que no pide la confirmación de producción; con --aplicar, sí.
  const action = filas ? `retirar ${filas.length} preguntas del banco` : 'retirar del banco las preguntas que no pasan las reglas de L31'
  const target = await resolveDbTarget({ action, destructive: args.aplicar })
  if (target.isRealProduction && pedido !== 'production' && pedido !== 'local') {
    throw new Error(`Se pidió «${pedido}» pero el destino es PRODUCCIÓN. Para producción: --env=production.`)
  }

  const d: Deps = {
    sql: target.sql,
    log: (m) => console.log(m),
    guardar: (ruta, contenido) => {
      mkdirSync(dirname(ruta), { recursive: true })
      writeFileSync(ruta, contenido)
    },
  }
  if (filas) await ejecutar(filas, args.aplicar, d)
  else if ('noAptas' in args) await ejecutarNoAptas(args, d)
}

// Solo corre como script: los tests importan lo de arriba sin disparar nada.
if (/retirar-del-banco\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
