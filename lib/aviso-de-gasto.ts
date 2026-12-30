/**
 * L66-3 (N10) · Si un anuncio gasta sin traer registros: la parte que se decide sin base. La usa
 * scripts/qa/aviso-de-gasto.ts. El gasto entra a mano, como en el resumen de los lunes. Nada de acá lleva nombres ni emails.
 */
import { diaArgentino } from '@/lib/autodidacta'
import { ANGULOS, anguloDeLaUrl } from '@/lib/profes'
import { registradosEnLaVentana, ventanaDelResumen, type GastoPorAngulo } from '@/lib/resumen-del-lunes'

export interface RegistroDeDocente {
  registro: string | Date
  utmContent?: string | null
  canal: string | null
}

/** `no-se-sabe`: falta un dato; nunca se lee como «todo bien». */
export type EstadoDelAviso = 'avisar' | 'sin-aviso' | 'no-se-sabe'

const UN_DIA = 86_400_000
/** Un solo día sin registros es esperable con $1000 por día y un tope de $3000 por docente: se miran tres. */
export const DIAS_DEL_AVISO = 3

/** Los 3 días anteriores a hoy (en Argentina), o `--desde` y `--hasta`. */
export function ventanaDelAviso(ahora: Date, desde?: string | null, hasta?: string | null): { desde: string; hasta: string } {
  const hace = (n: number) => diaArgentino(new Date(ahora.getTime() - n * UN_DIA))
  return ventanaDelResumen(ahora, desde ?? hace(DIAS_DEL_AVISO), hasta ?? hace(1))
}

/** Qué días se miran: el `--gasto` tiene que ser el de esos mismos. */
export function cabeceraDelAviso({ desde, hasta }: { desde: string; hasta: string }): string {
  const dias = (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / UN_DIA + 1
  return `Del ${desde} al ${hasta} (${dias === 1 ? '1 día' : `${dias} días`}). El --gasto tiene que ser el de ${dias === 1 ? 'ese día' : `esos ${dias} días`}.`
}

export function avisoDeGasto({ ventana, gasto, docentes }: {
  ventana: { desde: string; hasta: string }
  gasto: GastoPorAngulo
  /** `null` si no hay de dónde sacarlos (sin la migración 064). */
  docentes: readonly RegistroDeDocente[] | null
}): { estado: EstadoDelAviso; lineas: string[] } {
  if (docentes === null) return { estado: 'no-se-sabe', lineas: ['No se sabe: falta la migración 064, no hay registros por utm_content.'] }
  const anguloDe = (utm: string | null | undefined) => (utm ? anguloDeLaUrl(new URLSearchParams({ utm_content: utm })) : null)
  const deLaVentana = registradosEnLaVentana(docentes, ventana)
  const lineas: string[] = []
  let avisa = false
  let falta = false
  for (const angulo of ANGULOS) {
    const n = deLaVentana.filter((d) => anguloDe(d.utmContent) === angulo).length
    const g = gasto[angulo]
    if (g === undefined) {
      falta = true
      lineas.push(`${angulo}: no sé cuánto gastó (--gasto ${angulo}=…). Registros: ${n}.`)
    } else if (g > 0 && n === 0) {
      avisa = true
      lineas.push(`AVISO ${angulo}: gastó $${g} y no trajo ningún docente registrado.`)
    } else {
      lineas.push(`${angulo}: gastó $${g} y trajo ${n}.`)
    }
  }
  const sinAngulo = deLaVentana.filter((d) => d.canal === 'meta' && anguloDe(d.utmContent) === null).length
  if (sinAngulo > 0) lineas.push(`Hubo ${sinAngulo} registros del anuncio sin ángulo: revisá el utm_content de los anuncios.`)
  return { estado: avisa ? 'avisar' : falta ? 'no-se-sabe' : 'sin-aviso', lineas }
}
