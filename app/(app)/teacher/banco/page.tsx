import { PestanasDeTareas } from '@/components/docente/pestanas-de-tareas'
import { ListaDelBanco } from '@/components/docente/banco-de-preguntas'
import { BANCO } from '@/lib/textos'

/** Ronda W · W1 — El banco de preguntas del docente (buscar y leer; se suman al armar una tarea). */
export default function BancoPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6">
      <PestanasDeTareas activa="banco" />
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{BANCO.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{BANCO.detalle}</p>
      </header>
      <section className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <ListaDelBanco />
      </section>
    </div>
  )
}
