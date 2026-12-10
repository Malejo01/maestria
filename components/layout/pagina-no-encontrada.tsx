import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { Isotipo } from '@/components/sistema/logo'
import { NO_ENCONTRADA } from '@/lib/textos'

/**
 * BD10 · El cuerpo de la 404. Sin datos de la persona (ni nombre ni correo):
 * la misma pantalla la ve un visitante, un alumno o alguien sin permiso de admin.
 */
export function PaginaNoEncontrada({ inicio }: { inicio: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-superficie-base p-6">
      <div className="flex max-w-md flex-col items-start gap-4">
        <Isotipo size={40} decorativo />
        <h1 className="titulo-l text-texto">{NO_ENCONTRADA.titulo}</h1>
        <p className="cuerpo font-normal text-texto-suave">{NO_ENCONTRADA.detalle}</p>
        <Boton asChild>
          <Link href={inicio}>{NO_ENCONTRADA.irAlInicio}</Link>
        </Boton>
      </div>
    </main>
  )
}
