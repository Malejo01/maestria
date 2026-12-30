'use client'

import { usePathname } from 'next/navigation'

/**
 * L60-2 · Las páginas de anuncio no montan la sesión del navegador (nada la usa y el pedido de /api/auth/session atrasaba la
 * carga en el celular). Acá vive solo esa condición: lo que se dibuja llega armado desde el layout, que es de servidor.
 */
const SIN_SESION = /^\/(profes|alumnos|institutos|cursos)(\/|$)/

export function SegunLaPagina({ anuncio, children }: { anuncio: React.ReactNode; children: React.ReactNode }) {
  return SIN_SESION.test(usePathname() ?? '') ? anuncio : children
}
