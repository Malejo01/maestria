import type { ProgramUnit } from '@/lib/types'
import { normalizeTopicKey } from './clave-de-tema'

/**
 * EQG3 · Las unidades con lo que quedó escrito en «Escribí un tema» sin tocar «+». Un repetido no se suma.
 * Sin nada para sumar devuelve el mismo array: así quien llama sabe que no cambió.
 */
export function sumarTemasEscritos(units: ProgramUnit[], escritos: Record<string, string>, yaEstan: ReadonlySet<string>): ProgramUnit[] {
  const vistos = new Set(yaEstan)
  let sumo = false
  const nuevas = units.map((unit) => {
    const name = (escritos[unit.id] ?? '').trim()
    const clave = normalizeTopicKey(name)
    if (!name || vistos.has(clave)) return unit
    vistos.add(clave)
    sumo = true
    return { ...unit, topics: [...unit.topics, { id: `escrito-${unit.id}-${clave}`, name, origin: 'custom' as const }] }
  })
  return sumo ? nuevas : units
}
