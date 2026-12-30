import { textoSeguro } from '@/lib/texto-de-campo'

/** L62-6 · «¿Para quién es?»: el rótulo opcional de una invitación de docente (094). No va en el link ni en la URL. */
export const LARGO_MAXIMO_PARA_QUIEN = 80

const ESQUEMA = textoSeguro({ max: LARGO_MAXIMO_PARA_QUIEN })

/** El rótulo que llega en el cuerpo del pedido: ausente o vacío es «sin rótulo»; lo que no sirve se rechaza con su motivo. */
export function leerParaQuien(cuerpo: unknown): { ok: true; valor: string | null } | { ok: false; error: string } {
  const crudo = (cuerpo as { paraQuien?: unknown } | null | undefined)?.paraQuien
  if (crudo === undefined || crudo === null) return { ok: true, valor: null }
  const r = ESQUEMA.safeParse(crudo)
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? '' }
  return { ok: true, valor: r.data || null }
}
