import { AUTODIDACTA as T } from '@/lib/textos'

/** L18-c · «Lo que ya sabés»: mientras no haya ningún tema, no se dibuja. */
export function LoQueYaSabes({ temas }: { temas: readonly string[] }) {
  if (temas.length === 0) return null
  return (
    <div className="space-y-1 rounded-lg border border-borde bg-logrado-fondo p-4">
      <h2 className="etiqueta text-logrado">{T.loQueSabes}</h2>
      <ul role="list" className="cuerpo-s space-y-0.5 text-texto">
        {temas.map((t) => (
          <li key={t} className="break-words">{t}</li>
        ))}
      </ul>
    </div>
  )
}
