/**
 * EQC1.2 · El envío del resultado de «Me preparo solo» (`POST /api/autodidacta/<id>/resultados`), recordado FUERA del componente.
 * La pantalla de resultados se puede montar de nuevo con el mismo cuestionario (la revancha falla y vuelve de «cargando», o se sale
 * por un enlace y se vuelve atrás) y el servidor suma cada envío: la práctica contaba doble en el plan.
 *
 * Vive en la memoria de la pestaña, igual que el cuestionario en curso (el store no lo persiste): al recargar se van los dos.
 */

export type EstadoDelEnvio = 'enviando' | 'guardado' | 'fallo' | 'fallo_definitivo'

export interface EnvioDelResultado {
  estado: EstadoDelEnvio
  /** Se cumple (nunca se rechaza) cuando `estado` ya es el desenlace. */
  promesa: Promise<void>
}

/** Cuántas corridas se recuerdan; se olvida la más vieja. */
export const MAX_ENVIOS_RECORDADOS = 20

const envios = new Map<string, EnvioDelResultado>()

/**
 * Materia, tipo y momento en que empezó. La materia es de una sola persona y el inicio va al milisegundo. Sin inicio no hay cómo
 * distinguir dos cuestionarios: `null`, no se recuerda (mejor repetir un envío que perder el de un cuestionario nuevo).
 */
export function claveDelEnvio(materia: { programId: number; tipo: string }, inicio: string | null): string | null {
  return inicio ? `${materia.programId}|${materia.tipo}|${inicio}` : null
}

export function envioRecordado(clave: string | null): EnvioDelResultado | undefined {
  return clave ? envios.get(clave) : undefined
}

/** Manda (también para reintentar) y recuerda este envío en lugar del anterior de la misma clave. */
export function enviarResultado(clave: string | null, url: string, pedido: RequestInit): EnvioDelResultado {
  const envio: EnvioDelResultado = { estado: 'enviando', promesa: Promise.resolve() }
  envio.promesa = fetch(url, pedido)
    .then((res) => {
      // CC2: un 400 es definitivo (el pedido no se va a aceptar nunca).
      envio.estado = res.ok ? 'guardado' : res.status === 400 ? 'fallo_definitivo' : 'fallo'
    })
    .catch(() => {
      envio.estado = 'fallo'
    })
  if (clave) {
    envios.delete(clave)
    envios.set(clave, envio)
    if (envios.size > MAX_ENVIOS_RECORDADOS) envios.delete(envios.keys().next().value!)
  }
  return envio
}

/** Sólo para las pruebas. */
export function olvidarEnvios(): void {
  envios.clear()
}
