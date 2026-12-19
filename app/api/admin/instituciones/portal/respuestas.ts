import { NextResponse } from 'next/server'
import { ADMIN_INSTITUCIONES as T } from '@/lib/textos'

/** BV2 · Las respuestas que comparten las rutas de /api/admin/instituciones/portal. */
export const sinMigracion = () => NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
export const pedidoInvalido = () => NextResponse.json({ error: T.errores.pedido }, { status: 400 })
export const noExiste = () => NextResponse.json({ error: T.errores.noExiste }, { status: 404 })
export const noSePudo = () => NextResponse.json({ error: T.errores.noSePudoGuardar }, { status: 500 })

/** El id de la URL: un entero positivo del tamaño de un `int` de Postgres, o null. */
export function idDeLaUrl(valor: string): number | null {
  if (!/^\d{1,10}$/.test(valor)) return null
  const n = Number(valor)
  return n > 0 && n <= 2_147_483_647 ? n : null
}
