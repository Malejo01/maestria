import Image from 'next/image'
import { Logo } from '@/components/sistema/logo'
import { EmpezarAlumnos } from '@/components/alumnos/empezar-alumnos'
import { GRATIS } from '@/lib/autodidacta'
import { CAPTURA_DE_EXAMEN } from '@/lib/portada'
import { ALUMNOS_LANDING as T } from '@/lib/textos'

/** L61-2 (M2) · El cuerpo de /alumnos, con el molde de /profes. Sin píxel: quien se prepara solo puede ser menor (C16). */
export function PaginaAlumnos() {
  return (
    <div className="flex w-full max-w-xl flex-col gap-6" data-alumnos>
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

      <div className="flex flex-col gap-2">
        <EmpezarAlumnos texto={T.empezar} />
        <p className="nota text-center text-texto">{T.gratis(GRATIS.diagnostico, GRATIS.practica)}</p>
      </div>

      {/* ux67 · La de la portada, con sus tres anchos como en /profes. */}
      <figure className="flex flex-col gap-2">
        <picture>
          <source type="image/webp" srcSet={CAPTURA_DE_EXAMEN.srcSet} sizes="(min-width: 640px) 576px, calc(100vw - 32px)" />
          <Image
            src={CAPTURA_DE_EXAMEN.src}
            alt={T.captura.alt}
            width={CAPTURA_DE_EXAMEN.ancho}
            height={CAPTURA_DE_EXAMEN.alto}
            className="h-auto w-full rounded-lg border border-borde dark:brightness-90"
            loading="lazy"
            data-captura-alumnos
          />
        </picture>
        <figcaption className="cuerpo-s text-texto">
          <span className="font-semibold">{T.captura.titulo}.</span> {T.captura.detalle}
        </figcaption>
        <p className="nota text-center text-texto-suave">{T.captura.datosDeEjemplo}</p>
      </figure>

      <div className="flex flex-col gap-1 text-center">
        <p className="nota text-texto-suave">{T.pase}</p>
        <p className="nota text-texto-suave">{T.para}</p>
      </div>
    </div>
  )
}
