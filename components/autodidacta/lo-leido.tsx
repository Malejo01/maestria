import { ChevronDown } from 'lucide-react'
import { AUTODIDACTA as T } from '@/lib/textos'

interface Props {
  unidades: { name: string; topics: { name: string }[] }[]
}

/** BI7e: lo que se leyó del programa, para revisarlo antes de crear la materia. */
export function LoLeido({ unidades }: Props) {
  return (
    <details className="group rounded-md border border-borde bg-superficie-tarjeta p-3">
      <summary className="cuerpo-s flex min-h-11 cursor-pointer items-center justify-between gap-2 font-semibold text-texto">
        {T.verLoLeido}
        <ChevronDown aria-hidden="true" className="size-5 shrink-0 motion-safe:transition-transform group-open:rotate-180" />
      </summary>
      <p className="nota mt-2 text-texto-suave">{T.verLoLeidoAyuda}</p>
      <ul role="list" className="mt-2 space-y-3">
        {unidades.map((u, i) => (
          <li key={`${i}-${u.name}`} className="min-w-0">
            <p className="cuerpo-s break-words font-semibold text-texto">{u.name}</p>
            <ul className="cuerpo-s list-disc space-y-0.5 pl-5 text-texto-suave">
              {u.topics.map((t, j) => (
                <li key={`${j}-${t.name}`} className="break-words">
                  {t.name}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </details>
  )
}
