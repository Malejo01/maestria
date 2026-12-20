import type { ProgramTopic, ProgramUnit } from '@/lib/types'

/**
 * CH1 · Editar los temas de una materia ya creada: solo se quita y se vuelve a poner, nunca se escribe un tema nuevo.
 *
 * Lo quitado sale de `units` (de ahí leen «Para hoy», el plan, el diagnóstico y el progreso por unidad) y se guarda en
 * `pedagogy_profile.temasQuitados` con su unidad y su posición original, para poder volver a ponerlo. Los resultados
 * (`autodidacta_resultados`) no se tocan: un tema vuelve con su historia. Todo es puro: nada lee ni escribe la base.
 */
export interface TemaQuitado {
  /** El tema tal cual estaba (id, nombre, origen). */
  tema: ProgramTopic
  /** La unidad a la que pertenecía, por si salió entera. */
  unidad: { id: string; name: string; caracter?: ProgramUnit['caracter']; caracterManual?: ProgramUnit['caracterManual'] }
  /** Posición de la unidad y del tema en el temario completo (con lo quitado adentro). */
  posUnidad: number
  posTema: number
}

export interface Reparto {
  unidades: ProgramUnit[]
  quitados: TemaQuitado[]
}

const meta = (u: ProgramUnit | TemaQuitado['unidad']): TemaQuitado['unidad'] => ({
  id: u.id,
  name: u.name,
  ...(u.caracter ? { caracter: u.caracter } : {}),
  ...(u.caracterManual ? { caracterManual: u.caracterManual } : {}),
})

/** Lo que se guardó, leído con cuidado: lo que no tiene la forma de un tema quitado se descarta. */
export function leerQuitados(crudo: unknown): TemaQuitado[] {
  if (!Array.isArray(crudo)) return []
  return crudo.flatMap((q): TemaQuitado[] => {
    const tema = q?.tema
    const unidad = q?.unidad
    if (typeof tema?.id !== 'string' || typeof tema?.name !== 'string' || typeof unidad?.id !== 'string' || typeof unidad?.name !== 'string') return []
    const posUnidad = Number.isInteger(q.posUnidad) && q.posUnidad >= 0 ? q.posUnidad : 0
    const posTema = Number.isInteger(q.posTema) && q.posTema >= 0 ? q.posTema : 0
    return [{ tema: tema as ProgramTopic, unidad: meta(unidad), posUnidad, posTema }]
  })
}

/** El temario como era antes de quitar nada: lo de hoy y lo quitado, cada cosa en su lugar. Un tema quitado trae `quitado: true`. */
export function temarioCompleto(unidades: readonly ProgramUnit[], quitados: readonly TemaQuitado[]): { unidad: ProgramUnit; temas: { tema: ProgramTopic; quitado: boolean }[] }[] {
  const completo = unidades.map((u) => ({ unidad: u, temas: u.topics.map((tema) => ({ tema, quitado: false })) }))
  const vigentes = new Set(unidades.flatMap((u) => u.topics.map((t) => t.id)))
  const porUnidad = new Map<string, TemaQuitado[]>()
  for (const q of quitados) {
    if (vigentes.has(q.tema.id)) continue // ya está de vuelta: lo quitado no pisa lo vigente
    porUnidad.set(q.unidad.id, [...(porUnidad.get(q.unidad.id) ?? []), q])
  }
  const sueltas: { unidad: ProgramUnit; temas: { tema: ProgramTopic; quitado: boolean }[]; pos: number }[] = []
  for (const [idUnidad, lista] of porUnidad) {
    const ordenados = [...lista].sort((a, b) => a.posTema - b.posTema)
    const existente = completo.find((c) => c.unidad.id === idUnidad)
    if (existente) {
      for (const q of ordenados) existente.temas.splice(Math.min(q.posTema, existente.temas.length), 0, { tema: q.tema, quitado: true })
    } else {
      const temas: { tema: ProgramTopic; quitado: boolean }[] = []
      for (const q of ordenados) temas.splice(Math.min(q.posTema, temas.length), 0, { tema: q.tema, quitado: true })
      sueltas.push({ unidad: { ...meta(ordenados[0].unidad), topics: [] }, temas, pos: Math.min(...ordenados.map((q) => q.posUnidad)) })
    }
  }
  for (const s of sueltas.sort((a, b) => a.pos - b.pos)) completo.splice(Math.min(s.pos, completo.length), 0, { unidad: s.unidad, temas: s.temas })
  return completo
}

/**
 * Reparte el temario según lo que queda marcado (`conservar`, ids de tema). Un id que no existe se ignora; con 0
 * marcados no hay cambio. Una unidad sin ningún tema marcado sale entera; una unidad que ya venía sin temas no se toca.
 */
export function repartirTemas(unidades: readonly ProgramUnit[], quitados: readonly TemaQuitado[], conservar: readonly string[]): Reparto {
  const completo = temarioCompleto(unidades, quitados)
  const marcados = new Set(conservar)
  const hayAlgunoMarcado = completo.some((c) => c.temas.some((t) => marcados.has(t.tema.id)))
  if (!hayAlgunoMarcado) return { unidades: [...unidades], quitados: [...quitados] }

  const nuevasUnidades: ProgramUnit[] = []
  const nuevosQuitados: TemaQuitado[] = []
  completo.forEach((c, posUnidad) => {
    const quedan = c.temas.filter((t) => marcados.has(t.tema.id)).map((t) => t.tema)
    c.temas.forEach((t, posTema) => {
      if (!marcados.has(t.tema.id)) nuevosQuitados.push({ tema: t.tema, unidad: meta(c.unidad), posUnidad, posTema })
    })
    if (quedan.length > 0 || c.temas.length === 0) nuevasUnidades.push({ ...c.unidad, topics: quedan })
  })
  return { unidades: nuevasUnidades, quitados: nuevosQuitados }
}
