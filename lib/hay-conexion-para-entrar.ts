import { getProviders } from 'next-auth/react'

/**
 * EQC8.5 · Antes de `signIn`: sin poder leer los proveedores, Auth.js navega a /api/auth/error (aun con `redirect: false`) y sin red
 * el navegador muestra su página de error: la persona queda fuera de la app.
 */
export async function hayConexionParaEntrar(): Promise<boolean> {
  try {
    return Boolean(await getProviders())
  } catch {
    return false
  }
}
