'use client'

import { formatearPesos } from '@/lib/numeros'
import { useEffect, useState, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Check, ShieldCheck } from 'lucide-react'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { AccionesDelLink, useCursosAbiertos } from '@/components/docente/acciones-del-link'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { ResumenDePago } from '@/components/pagos/resumen-de-pago'
import { fraseDeEvidencia, hayEvidencia, type Evidencia } from '@/lib/evidencia-del-muro'
import { pedirJson } from '@/lib/pedir-json'
import type { Modalidad } from '@/lib/modalidad'
import { cursoQueRecibe } from '@/lib/recibe-por-link'
import { ALUMNOS_POR_BLOQUE, CURSOS_GRATIS, alumnosMaximosPorCurso } from '@/lib/planes'
import { CURSO_POR_LINK, MURO as T, PLAN } from '@/lib/textos'
import { cn } from '@/lib/utils'

interface VistaProps {
  cupoGratis: number
  /** `precioMensual(1)`, o null sin la variable: la oferta no dice el número. */
  precioBloque: number | null
  /** undefined mientras se lee; null si no se pudo leer (se muestra el texto honesto). */
  evidencia: Evidencia | null | undefined
  ahora?: Date
  /** El pago: «¿Tenés un código?» y el botón al checkout. */
  pago: ReactNode
  onVolver: () => void
}

/**
 * AB6 · El muro del 3.er alumno, presentación pura: la evidencia primero, la
 * oferta después, la garantía, «sin débito automático» y el pago (con el
 * código fundador que crea Mauro en /admin/codigos).
 */
export function VistaDelMuro({ cupoGratis, precioBloque, evidencia, ahora = new Date(), pago, onVolver }: VistaProps) {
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
          {evidencia === undefined ? T.cargando : fraseDeEvidencia(evidencia, ahora, cupoGratis)}
        </DialogDescription>
      </section>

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
function MuroDelCurso({ cupoGratis, alumnosPorCurso, onVolver }: { cupoGratis: number; alumnosPorCurso: number; onVolver: () => void }) {
  const cursos = useCursosAbiertos(true)
  // EQB28.2 · Solo el link de un curso que recibe. Si todavía reciben todos, va uno por curso con su nombre.
  const candidatos = cursos?.filter((c) => c.recibePorLink !== false) ?? []
  return (
    <div className="flex flex-col gap-4" data-muro>
      <DialogTitle className="text-texto">{CURSO_POR_LINK.titulo}</DialogTitle>
      <DialogDescription className="text-texto">{CURSO_POR_LINK.texto(cupoGratis, alumnosPorCurso)}</DialogDescription>
      {cursos && cursos.length > CURSOS_GRATIS && (
        <p className="cuerpo-s text-texto">
          {candidatos.length < cursos.length ? CURSO_POR_LINK.unSoloCurso(cursoQueRecibe(cursos)) : CURSO_POR_LINK.unSoloCursoElPrimero}
        </p>
      )}
      {candidatos.map((c) => (
        <AccionesDelLink
          key={c.id}
          nombre={c.name}
          codigo={c.join_code}
          soloCopiar={{ etiqueta: candidatos.length > 1 ? CURSO_POR_LINK.copiarDe(c.name) : CURSO_POR_LINK.copiar }}
        />
      ))}
      {cursos === null && <p className="cuerpo-s text-texto" role="alert">{CURSO_POR_LINK.noSeLeyo}</p>}
      {cursos?.length === 0 && <p className="cuerpo-s text-texto">{CURSO_POR_LINK.sinCurso}</p>}
      <Boton variante="secundario" onClick={onVolver}>
        {PLAN.limite.volver}
      </Boton>
    </div>
  )
}

interface MuroProps {
  cupoGratis: number
  precioBloque: number | null
  /** EQB27.1 · Con 'curso', el muro manda el link del curso en lugar de ofrecer el plan Particular. */
  modalidad?: Modalidad | null
  alumnosPorCurso?: number
  onVolver: () => void
}

export function MuroDelTercerAlumno({ modalidad, alumnosPorCurso = alumnosMaximosPorCurso(), ...props }: MuroProps) {
  if (modalidad === 'curso') return <MuroDelCurso cupoGratis={props.cupoGratis} alumnosPorCurso={alumnosPorCurso} onVolver={props.onVolver} />
  return <MuroConOferta {...props} />
}

/**
 * El muro con sus datos: lee la evidencia (GET /api/teacher/evidencia) y pone
 * el resumen de pago de siempre (el plan Particular de 1 bloque, por mes).
 */
function MuroConOferta({
  cupoGratis,
  precioBloque,
  onVolver,
}: {
  cupoGratis: number
  precioBloque: number | null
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
      precioBloque={precioBloque}
      evidencia={evidencia}
      onVolver={onVolver}
      pago={<ResumenDePago pedido={{ plan: 'particular', forma: 'mensual', cantidad: 1 }} />}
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
