import { headers } from 'next/headers'
import { enAppDeMeta, type IngresoEnApp } from '@/lib/app-de-meta'
import { emailDisponible } from '@/lib/ingreso-email'

/** L60-7b · Lo que las páginas con un botón de Google le pasan a su pantalla. Si no se puede saber, como afuera. */
export async function ingresoEnAppDelPedido(): Promise<IngresoEnApp> {
  try {
    if (!enAppDeMeta((await headers()).get('user-agent'))) return null
    return emailDisponible() ? 'con-email' : 'sin-email'
  } catch {
    return null
  }
}
