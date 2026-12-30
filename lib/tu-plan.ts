import { estadoEnElAvatar } from '@/lib/distintivo-del-plan'
import { fechaCortaAR } from '@/lib/fecha-ar'
import type { ResumenDelPlan } from '@/lib/planes'
import { TU_PLAN as T } from '@/lib/textos'

export interface TuPlan {
  titulo: string
  lineas: string[]
  accion: { texto: string; href: string } | null
}

const conMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** EQE7.1 (K14) · «Tu plan» en Mi cuenta: lo mismo que dice el menú del avatar, con la fecha siempre a la vista. null: no hay plan que contar (la cuenta de admin). */
export function tuPlan(resumen: ResumenDelPlan): TuPlan | null {
  const e = estadoEnElAvatar(resumen)
  if (!e.titulo) return null
  // A días de vencer y en la prueba, el menú dice cuántos faltan y se guarda la fecha: acá van las dos.
  const soloDias = (resumen.estado === 'activo' && e.punto) || resumen.estado === 'prueba'
  const fecha = soloDias && resumen.venceEl ? T.venceEl(fechaCortaAR(resumen.venceEl)) : null
  return { titulo: e.titulo, lineas: [e.cupo?.texto, e.detalle, fecha].filter((l): l is string => Boolean(l)).map(conMayuscula), accion: e.accion }
}
