/** BV2 · Un pedido JSON a las rutas del admin: el resultado ya viene con el texto de error listo para mostrar. */
export interface RespuestaDelAdmin {
  ok: boolean
  error?: string
  campo?: string
  datos?: Record<string, unknown>
}

export async function pedirAlAdmin(url: string, metodo: 'POST' | 'PATCH' | 'PUT', cuerpo: unknown, falla: string): Promise<RespuestaDelAdmin> {
  try {
    const r = await fetch(url, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
    const datos = (await r.json().catch(() => ({}))) as Record<string, unknown>
    if (r.ok) return { ok: true, datos }
    return { ok: false, error: typeof datos.error === 'string' ? datos.error : falla, campo: typeof datos.campo === 'string' ? datos.campo : undefined }
  } catch {
    return { ok: false, error: falla }
  }
}
