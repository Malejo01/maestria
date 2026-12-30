import { Logo } from '@/components/sistema/logo'
import { EmpezarCursos } from '@/components/cursos/empezar-cursos'
import { alumnosMaximosPorCurso } from '@/lib/planes'
import { CURSOS_LANDING as T } from '@/lib/textos'

/** L61-4 (M2) · El cuerpo de /cursos, con el molde de /profes. Sin píxel (hasta que Mauro lo decida) y sin precios. */
export function PaginaCursos() {
  const porCurso = alumnosMaximosPorCurso()
  return (
    <div className="flex w-full max-w-xl flex-col gap-6" data-cursos>
      <header className="flex flex-col items-center gap-3 text-center">
        <Logo />
        <h1 className="titulo-l text-balance text-texto">{T.titulo}</h1>
        <p className="cuerpo-l font-semibold text-texto">{T.bajada}</p>
      </header>

      <ol role="list" className="flex flex-col gap-3" aria-label={T.titulo}>
        {T.pasos.map((paso, i) => (
          <li key={paso} className="flex gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
            <span aria-hidden="true" className="etiqueta flex size-7 shrink-0 items-center justify-center rounded-full bg-accion text-texto-sobre-accion">
              {i + 1}
            </span>
            <p className="cuerpo-s text-texto">{paso}</p>
          </li>
        ))}
      </ol>

      {/* O4: sin promesa de gratis hasta que Mauro decida el de quien da clases en un curso (antes del 15/2). */}
      <EmpezarCursos texto={T.empezar} />

      <p className="nota text-center text-texto-suave">{T.planAula(porCurso)}</p>
    </div>
  )
}
