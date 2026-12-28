/**
 * L31-a (C464) · Retira del banco del programa (080) las preguntas de una lista, con su motivo. No borra nada:
 * escribe `estado = 'retirada'` y `retirada_motivo`, así que se deshace con «Reactivar» del admin.
 *
 *   npx tsx scripts/retirar-del-banco.ts --archivo=docs/calidad/f8-retiros-2026-12-28.json          (staging, en seco)
 *   npx tsx scripts/retirar-del-banco.ts --env=production --archivo=<json>                          (producción, en seco)
 *   npx tsx scripts/retirar-del-banco.ts --env=production --archivo=<json> --aplicar                (pide el id del proyecto)
 *
 * El archivo es una lista de `{ id, tipo, motivo, detalle? }`. Sin --env va a staging: DB_TARGET se ignora.
 * Solo retira las activas cuyo tipo en la base coincide con el del archivo. La consola nunca muestra el texto de las preguntas.
 */
import { readFileSync } from 'node:fs'
import {
  MAXIMO_DE_IDS_POR_RETIRO,
  MAXIMO_DEL_DETALLE_DE_RETIRO,
  MOTIVOS_DE_RETIRO,
  textoDelRetiro,
  type MotivoDeRetiro,
} from '../lib/programas-compartidos-banco'
import { BANCO_DEL_PROGRAMA } from '../lib/textos'
import { argumentosConEntorno } from './medir-banco-del-programa'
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
}

export function leerArgumentos(argv: string[]): { archivo: string; aplicar: boolean } {
  let archivo: string | null = null
  let aplicar = false
  for (const a of argv) {
    if (a === '--aplicar') aplicar = true
    else if (a.startsWith('--archivo=')) archivo = a.slice('--archivo='.length)
    else if (!a.startsWith('--env=')) throw new Error(`No entiendo «${a}».`)
  }
  if (!archivo) throw new Error('Falta --archivo=<json con los ids a retirar>.')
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

/** El formato del retiro del admin, con «F8:», el motivo elegido y el detalle, cortado en el máximo del detalle. */
export function motivoDeLaFila(f: FilaARetirar): string {
  const partes = [f.motivo === 'otro' ? '' : BANCO_DEL_PROGRAMA.varias.motivos[f.motivo], f.detalle.replace(/^F8:\s*/i, '')]
  const detalle = `F8: ${partes.filter(Boolean).join(' · ')}`.slice(0, MAXIMO_DEL_DETALLE_DE_RETIRO)
  return textoDelRetiro('otro', detalle) as string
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
    const cambiadas = (await d.sql`
      UPDATE banco_programa_preguntas AS b
      SET estado = 'retirada', retirada_motivo = r.motivo
      FROM unnest(${aRetirar}::int[], ${elegidas.map(motivoDeLaFila)}::text[], ${elegidas.map((f) => f.tipo)}::text[]) AS r(id, motivo, tipo)
      WHERE b.id = r.id AND b.tipo = r.tipo AND b.estado = 'activa'
      RETURNING b.id
    `) as unknown[]
    retiradas = cambiadas.length
    d.log(`Retiradas: ${retiradas} de ${aRetirar.length}.`)
  } else {
    d.log('Retiradas: 0. No había nada que cambiar.')
  }
  return { aRetirar, retiradas, noCoinciden, yaRetiradas, noExisten }
}

// ─── Lo de verdad (archivo y base) ───────────────────────────────────────────

async function main() {
  const { argv, pedido } = argumentosConEntorno(process.argv.slice(2), process.env)
  // db-target lee la bandera de process.argv.
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${pedido}`)
  const args = leerArgumentos(argv)
  // El archivo se valida antes de tocar la base.
  const filas = leerFilas(readFileSync(args.archivo, 'utf8'))

  const { resolveDbTarget } = await import('./lib/db-target')
  // En seco solo lee, así que no pide la confirmación de producción; con --aplicar, sí.
  const target = await resolveDbTarget({ action: `retirar ${filas.length} preguntas del banco`, destructive: args.aplicar })
  if (target.isRealProduction && pedido !== 'production' && pedido !== 'local') {
    throw new Error(`Se pidió «${pedido}» pero el destino es PRODUCCIÓN. Para producción: --env=production.`)
  }

  await ejecutar(filas, args.aplicar, { sql: target.sql, log: (m) => console.log(m) })
}

// Solo corre como script: los tests importan lo de arriba sin disparar nada.
if (/retirar-del-banco\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
