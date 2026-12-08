import { PestanasDeTareas } from '@/components/docente/pestanas-de-tareas'
import { ListaDelBanco } from '@/components/docente/banco-de-preguntas'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { BANCO, EXAMEN_VIEJO } from '@/lib/textos'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.banco }

/** Ronda W · W1 — El banco de preguntas del docente (buscar y leer; se suman al armar una tarea). */
export default function BancoPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6">
      <PestanasDeTareas activa="banco" />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="titulo-l text-texto">{BANCO.titulo}</h1>
          <p className="cuerpo-s text-texto-suave">{BANCO.detalle}</p>
        </div>
        <Boton asChild variante="secundario">
          <Link href="/teacher/banco/traer">{EXAMEN_VIEJO.boton}</Link>
        </Boton>
      </header>
      <section className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <ListaDelBanco />
      </section>
    </div>
  )
}
