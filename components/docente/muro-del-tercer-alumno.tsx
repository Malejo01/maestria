'use client'

import { formatearPesos } from '@/lib/numeros'
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Check, ShieldCheck } from 'lucide-react'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { AccionesDelLink, useCursosAbiertos } from '@/components/docente/acciones-del-link'
import { AvisoSinLink } from '@/components/docente/aviso-sin-link'
import { Cargando } from '@/components/sistema/cargando'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { ResumenDePago } from '@/components/pagos/resumen-de-pago'
import { fraseDeEvidencia, hayEvidencia, type Evidencia } from '@/lib/evidencia-del-muro'
import { pedirJson } from '@/lib/pedir-json'
import type { Modalidad } from '@/lib/modalidad'
import { cursoQueRecibe } from '@/lib/recibe-por-link'
import { ALUMNOS_POR_BLOQUE, CURSOS_GRATIS, alumnosMaximosPorCurso } from '@/lib/planes'
import { AGREGAR_ALUMNO, CURSO_DEL_ALTA, CURSO_POR_LINK, MURO as T, PLAN, vocabularioDe } from '@/lib/textos'
import { cn } from '@/lib/utils'

interface VistaProps {
  cupoGratis: number
  alumnos?: number
  /** `precioMensual(1)`, o null sin la variable: la oferta no dice el número. */
  precioBloque: number | null
  /** undefined mientras se lee; null si no se pudo leer (se muestra el texto honesto). */
  evidencia: Evidencia | null | undefined
  ahora?: Date
  /** El pago: «¿Tenés un código?» y el botón al checkout. */
  pago: ReactNode
  /** L66: justo debajo de «Podés seguir gratis…» (volver a invitar, desde el alta). */
  bajoSeguirGratis?: ReactNode
  onVolver: () => void
}

/**
 * AB6 · El muro del 3.er alumno, presentación pura: la evidencia primero, la
 * oferta después, la garantía, «sin débito automático» y el pago (con el
 * código fundador que crea Mauro en /admin/codigos).
 */
export function VistaDelMuro({ cupoGratis, alumnos, precioBloque, evidencia, ahora = new Date(), pago, bajoSeguirGratis, onVolver }: VistaProps) {
  const conEvidencia = hayEvidencia(evidencia)
  return (
    <div className="flex flex-col gap-4" data-muro>
      <DialogTitle className="text-texto">{T.titulo(cupoGratis)}</DialogTitle>

      <section
        aria-label={T.evidencia}
        className={cn('rounded-lg border p-4', conEvidencia ? 'border-accion-tenue-borde bg-accion-tenue' : 'border-borde bg-superficie-suave')}
        data-evidencia={conEvidencia ? 'si' : 'no'}
      >
        <DialogDescription className="text-texto">
          {evidencia === undefined ? T.cargando : fraseDeEvidencia(evidencia, ahora, cupoGratis, alumnos)}
        </DialogDescription>
      </section>

      {/* §36 de B · Solo si ya usa el cupo: a quien tiene menos (una planilla que no entra) no se le habla de «tus N». */}
      {(alumnos ?? cupoGratis) >= cupoGratis && <p className="cuerpo-s text-texto">{T.seguirGratis(cupoGratis)}</p>}
      {bajoSeguirGratis}

      <div className="space-y-2">
        <p className="cuerpo font-bold text-texto" data-oferta>
          {T.oferta(precioBloque === null ? null : formatearPesos(precioBloque), ALUMNOS_POR_BLOQUE)}
        </p>
        <ul role="list" className="space-y-1">
          <li className="cuerpo-s flex items-start gap-2 text-texto">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accion" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {T.garantia}
          </li>
          <li className="cuerpo-s flex items-start gap-2 text-texto">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-accion" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {T.sinDebito}
          </li>
        </ul>
      </div>

      {pago}

      <Boton variante="secundario" onClick={onVolver}>
        {PLAN.limite.volver}
      </Boton>
    </div>
  )
}

/**
 * EQB27.1 · El muro de quien da cursos: el curso entra completo por su link, así que no se ofrece plan ni pago.
 */
function MuroDelCurso({
  cupoGratis,
  alumnosPorCurso,
  destino,
  materiaDelAlta,
  alIr,
  onVolver,
}: {
  cupoGratis: number
  alumnosPorCurso: number
  destino: number | null | undefined
  materiaDelAlta?: number
  alIr?: () => void
  onVolver: () => void
}) {
  const cursos = useCursosAbiertos(destino !== null)
  const elegido = cursos?.find((c) => c.id === destino)
  const volver = (
    <Boton variante="secundario" onClick={onVolver}>
      {PLAN.limite.volver}
    </Boton>
  )
  // EQB29.1b · Alta sin curso donde quedar: los links de otras materias llevarían a los alumnos al curso equivocado.
  if (destino === null) {
    return (
      <div className="flex flex-col gap-4" data-muro>
        <DialogTitle className="text-texto">{CURSO_DEL_ALTA.sinCursoTitulo}</DialogTitle>
        <DialogDescription className="text-texto">{CURSO_DEL_ALTA.porNombre(cupoGratis)}</DialogDescription>
        <p className="cuerpo-s text-texto">{CURSO_DEL_ALTA.sinCurso}</p>
        <Boton asChild>
          <Link href={`/teacher?seccion=alumnos&vista=grupos&crear=grupo${materiaDelAlta ? `&materia=${materiaDelAlta}` : ''}`} onClick={alIr}>
            {CURSO_DEL_ALTA.crearCurso}
          </Link>
        </Boton>
        {volver}
      </div>
    )
  }
  // EQB29.1 · Con un curso elegido, hasta saber si recibe no se promete ningún link.
  if (destino !== undefined && cursos === undefined) {
    return (
      <div className="flex flex-col gap-4" data-muro>
        <DialogTitle className="text-texto">{AGREGAR_ALUMNO.titulo}</DialogTitle>
        <DialogDescription className="flex items-center gap-2 text-texto-suave">
          <Cargando />
          {CURSO_DEL_ALTA.buscando}
        </DialogDescription>
        {volver}
      </div>
    )
  }
  // EQB29.1 · El elegido no recibe: copiar el link de otro mandaría a sus alumnos al curso equivocado.
  if (cursos && elegido?.recibePorLink === false) {
    return (
      <div className="flex flex-col gap-4" data-muro>
        <DialogTitle className="text-texto">{CURSO_DEL_ALTA.sinLinkTitulo(elegido.name)}</DialogTitle>
        <DialogDescription className="text-texto">{CURSO_DEL_ALTA.porNombre(cupoGratis)}</DialogDescription>
        <AvisoSinLink
          cursoQueRecibe={cursoQueRecibe(cursos)}
          vocabulario={vocabularioDe('curso')}
          conInvitados={(elegido.student_count ?? elegido.member_count) > 0}
          alIr={alIr}
        />
        {volver}
      </div>
    )
  }
  // EQB28.2 · Solo el link de un curso que recibe. EQB29.1 · Con un curso elegido, solo el suyo; el botón lo nombra.
  const candidatos = elegido ? [elegido] : (cursos?.filter((c) => c.recibePorLink !== false) ?? [])
  return (
    <div className="flex flex-col gap-4" data-muro>
      <DialogTitle className="text-texto">{CURSO_POR_LINK.titulo}</DialogTitle>
      <DialogDescription className="text-texto">{CURSO_POR_LINK.texto(cupoGratis, alumnosPorCurso)}</DialogDescription>
      {cursos && cursos.length > CURSOS_GRATIS && (
        <p className="cuerpo-s text-texto">
          {cursos.some((c) => c.recibePorLink === false) ? CURSO_POR_LINK.unSoloCurso(cursoQueRecibe(cursos)) : CURSO_POR_LINK.unSoloCursoElPrimero}
        </p>
      )}
      {candidatos.map((c) => (
        <AccionesDelLink
          key={c.id}
          nombre={c.name}
          codigo={c.join_code}
          soloCopiar={{ etiqueta: CURSO_POR_LINK.copiarDe(c.name) }}
        />
      ))}
      {cursos === null && <p className="cuerpo-s text-texto" role="alert">{CURSO_POR_LINK.noSeLeyo}</p>}
      {cursos?.length === 0 && <p className="cuerpo-s text-texto">{CURSO_POR_LINK.sinCurso}</p>}
      {volver}
    </div>
  )
}

interface MuroProps {
  cupoGratis: number
  /** Los alumnos que tiene hoy (§36 de B). */
  alumnos?: number
  precioBloque: number | null
  /** EQB27.1 · Con 'curso', el muro manda el link del curso en lugar de ofrecer el plan Particular. */
  modalidad?: Modalidad | null
  alumnosPorCurso?: number
  /** EQB29.1 · El curso donde iba a quedar el alumno del alta; null: su materia no tiene ninguno. Sin alta (la campanita), ausente. */
  destino?: number | null
  /** EQB31.2 · La materia del alta, para que «Crear el curso» la traiga elegida. */
  materiaDelAlta?: number
  /** EQB29.1 · Antes de ir a los planes (se cierra el diálogo del alta). */
  alIr?: () => void
  bajoSeguirGratis?: ReactNode
  onVolver: () => void
}

export function MuroDelTercerAlumno({ modalidad, alumnosPorCurso = alumnosMaximosPorCurso(), destino, materiaDelAlta, alIr, ...props }: MuroProps) {
  if (modalidad === 'curso') return <MuroDelCurso cupoGratis={props.cupoGratis} alumnosPorCurso={alumnosPorCurso} destino={destino} materiaDelAlta={materiaDelAlta} alIr={alIr} onVolver={props.onVolver} />
  return <MuroConOferta {...props} />
}

/**
 * El muro con sus datos: lee la evidencia (GET /api/teacher/evidencia) y pone
 * el resumen de pago de siempre (el plan Particular de 1 bloque, por mes).
 */
function MuroConOferta({
  cupoGratis,
  alumnos,
  precioBloque,
  bajoSeguirGratis,
  onVolver,
}: {
  cupoGratis: number
  alumnos?: number
  precioBloque: number | null
  bajoSeguirGratis?: ReactNode
  onVolver: () => void
}) {
  const [evidencia, setEvidencia] = useState<Evidencia | null | undefined>(undefined)
  useEffect(() => {
    let vigente = true
    void pedirJson<{ evidencia: Evidencia }>('/api/teacher/evidencia').then((res) => {
      if (vigente) setEvidencia('error' in res ? null : res.data.evidencia)
    })
    return () => {
      vigente = false
    }
  }, [])
  return (
    <VistaDelMuro
      cupoGratis={cupoGratis}
      alumnos={alumnos}
      precioBloque={precioBloque}
      evidencia={evidencia}
      bajoSeguirGratis={bajoSeguirGratis}
      onVolver={onVolver}
      pago={<ResumenDePago pedido={{ plan: 'particular', forma: 'mensual', cantidad: 1 }} sinVolver />}
    />
  )
}

/**
 * AC1 · El muro abierto desde el aviso de la campanita («Un alumno nuevo quiso
 * entrar…», `href: /teacher?muro=1`). El mismo de AB6, en su diálogo.
 */
export function MuroDesdeElAviso(props: Omit<MuroProps, 'onVolver'>) {
  const router = useRouter()
  const params = useSearchParams()
  const abierto = params?.get('muro') === '1'
  const cerrar = () => router.replace('/teacher')
  return (
    <Dialog open={abierto} onOpenChange={(a) => !a && cerrar()}>
      <DialogContent className="rounded-lg border-borde sm:max-w-[560px]">
        {abierto && <MuroDelTercerAlumno {...props} onVolver={cerrar} />}
      </DialogContent>
    </Dialog>
  )
}
