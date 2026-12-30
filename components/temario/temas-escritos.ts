import type { ProgramUnit } from '@/lib/types'
import { normalizeTopicKey } from './clave-de-tema'

/**
 * EQG3 · Las unidades con lo que quedó escrito en «Escribí un tema» sin tocar «+». Un repetido no se suma.
 * Sin nada para sumar devuelve el mismo array: así quien llama sabe que no cambió.
 */
export function sumarTemasEscritos(units: ProgramUnit[], escritos: Record<string, string>): ProgramUnit[] {
  const vistos = new Set(units.flatMap((unit) => unit.topics.map((topic) => normalizeTopicKey(topic.name))))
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

/** Lo que quedó escrito y no se pudo sumar por repetido (unidad → texto). Sin repetidos, vacío. */
export function escritosRepetidos(units: ProgramUnit[], escritos: Record<string, string>): Record<string, string> {
  const sumadas = sumarTemasEscritos(units, escritos)
  return Object.fromEntries(units.flatMap((unit, i) => (escritos[unit.id]?.trim() && sumadas[i] === unit ? [[unit.id, escritos[unit.id]]] : [])))
}
