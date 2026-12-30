'use client'

import { usePathname } from 'next/navigation'
import { SessionProvider } from 'next-auth/react'
import { MarcoDeEntrada } from '@/components/entrada/marco-de-entrada'

/**
 * Marco de las pantallas de entrada: la raíz, el ingreso y el link de grupo (ver `MarcoDeEntrada`).
 *
 * LS41: la entrada no sabe la sesión en el servidor (hay pantallas estáticas, como sin-conexion): la lee el navegador, una
 * vez. El link de grupo (/aula/<código>) vive aparte, en `app/(aula)`, porque sí la trae del servidor.
 *
 * L60-2: las páginas de anuncio no la montan (nada la usa y el pedido de /api/auth/session atrasaba la carga en el celular).
 * Por eso es un componente de cliente: depende de la ruta.
 */
const SIN_SESION = /^\/(profes|alumnos|institutos|cursos)(\/|$)/

export default function EntradaLayout({ children }: { children: React.ReactNode }) {
  const marco = <MarcoDeEntrada>{children}</MarcoDeEntrada>
  if (SIN_SESION.test(usePathname() ?? '')) return marco
  return (
    <SessionProvider>
      {marco}
    </SessionProvider>
  )
}
