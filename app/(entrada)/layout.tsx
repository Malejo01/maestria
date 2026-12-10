import { SessionProvider } from 'next-auth/react'
import { MarcoDeEntrada } from '@/components/entrada/marco-de-entrada'

/**
 * Marco de las pantallas de entrada: la raíz, el ingreso y el link de grupo (ver `MarcoDeEntrada`).
 *
 * LS41: la entrada no sabe la sesión en el servidor (hay pantallas estáticas, como sin-conexion): la lee el navegador, una
 * vez. El link de grupo (/aula/<código>) vive aparte, en `app/(aula)`, porque sí la trae del servidor.
 */
export default function EntradaLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <MarcoDeEntrada>{children}</MarcoDeEntrada>
    </SessionProvider>
  )
}
