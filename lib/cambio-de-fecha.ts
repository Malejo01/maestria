import { cierreYaPasado } from '@/lib/fecha-de-cierre'

export type CambioDeFecha = 'fecha' | 'reabierta'

interface Fechas {
  opensAt: Date | string | null
  dueAt: Date | string | null
}

const alMinuto = (f: Date | string | null) => (f ? Math.floor(new Date(f).getTime() / 60_000) : null)

/**
 * EQE6.2 (J11) · Qué tiene que saber el alumno cuando la docente guarda otras fechas en una tarea ya mandada. Pura.
 *
 *  - Se reabre: había cerrado y ahora no.
 *  - Cambió la fecha: el cierre es otro (al minuto, como lo muestra el campo).
 *  - Nada: cerrarla (la tarjeta ya lo dice), cambiar solo la apertura o los intentos, o una tarea que todavía no abrió (el alumno no
 *    la vio: cuando abra, le llega como nueva).
 */
export function cambioDeFecha(antes: Fechas, despues: Fechas, ahora: Date = new Date()): CambioDeFecha | null {
  const sinAbrir = (f: Fechas) => Boolean(f.opensAt && new Date(f.opensAt) > ahora)
  if (sinAbrir(antes) || sinAbrir(despues)) return null
  if (cierreYaPasado(despues.dueAt, null, ahora, 0)) return null
  if (cierreYaPasado(antes.dueAt, null, ahora, 0)) return 'reabierta'
  return alMinuto(antes.dueAt) === alMinuto(despues.dueAt) ? null : 'fecha'
}
