import { PestanasDeTareas } from '@/components/docente/pestanas-de-tareas'
import { ImportarDeMoodle } from '@/components/docente/importar-de-moodle'
import { IMPORTAR_MOODLE } from '@/lib/textos'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.importar }

/** Ronda W · W3 — Importar preguntas de Moodle (GIFT o Moodle XML) a un cuestionario nuevo. */
export default function ImportarPage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 py-6">
      <PestanasDeTareas activa="importar" />
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{IMPORTAR_MOODLE.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{IMPORTAR_MOODLE.detalle}</p>
      </header>
      <section className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <ImportarDeMoodle />
      </section>
    </div>
  )
}
