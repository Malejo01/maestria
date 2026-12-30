'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { almacenDelNavegador } from '@/lib/almacen-local'
import { debeMostrarPrimeraVez, marcarPrimeraVezVista } from '@/lib/primera-vez'
import { useAppStore } from '@/lib/store'
import { PRIMERA_VEZ as T } from '@/lib/textos'

/**
 * AZ1 · Los tres pasos de la primera entrada del alumno (invitado o con cuenta).
 * «Saltear» está siempre; al saltear, terminar o cerrar con Escape no vuelve
 * (`localStorage`, una clave por usuario). Radix maneja el foco y Escape.
 *
 * EQC2.2 · Con un cuestionario abierto (un toque temprano lo abre apenas carga) no se muestra: el diálogo quedaba arriba de la capa,
 * inerte, y la página sin responder. No se marca como vista: aparece al volver.
 */
const hayCuestionario = () => {
  const { activeView } = useAppStore.getState()
  return activeView === 'loading' || activeView === 'quiz' || activeView === 'results'
}

/**
 * EQF8 · `conTarea`: quien entró por el link de su profe, sin cuenta, con una tarea para hacer ya sabe a qué vino. Los tres pasos tapaban
 * «Empezar tarea» y repetían lo que dice cada pregunta (la pista). Cuentan como vistos: después de hacerla tampoco hacen falta.
 */
export function PrimeraVez({ usuarioId, invitado = false, sinGrupo = false, conTarea = false }: { usuarioId: string; invitado?: boolean; sinGrupo?: boolean; conTarea?: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const [indice, setIndice] = useState(0)
  const sinMovimiento = useReducedMotion()
  const tapado = useAppStore(hayCuestionario)

  const directo = invitado && conTarea
  useEffect(() => {
    if (directo) {
      marcarPrimeraVezVista(almacenDelNavegador(), usuarioId)
      return
    }
    // El almacenamiento sólo existe en el navegador: se decide después de montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo se lee en el cliente, después de hidratar: leerlo en render rompe la hidratación
    setAbierto(debeMostrarPrimeraVez(almacenDelNavegador(), usuarioId))
  }, [usuarioId, directo])

  function cerrar() {
    marcarPrimeraVezVista(almacenDelNavegador(), usuarioId)
    setAbierto(false)
  }

  // BK7: sin grupo (solo materias para el examen) no hay «Mis tareas»: se saltea ese paso y el primero habla del plan.
  const pasos = sinGrupo && !invitado ? T.pasos.filter((p) => !('soloConGrupo' in p)) : T.pasos
  const paso = pasos[indice]
  // LS10: el invitado no puede practicar solo (pide cuenta): se le promete lo que sí tiene.
  const textoDelPaso = invitado && 'textoInvitado' in paso ? paso.textoInvitado : sinGrupo && 'textoSinGrupo' in paso ? paso.textoSinGrupo : paso.texto
  const ultimo = indice === pasos.length - 1

  return (
    <Dialog open={abierto && !tapado} onOpenChange={(o) => !o && cerrar()}>
      {/* Un clic afuera no es «Saltear»: cierran Saltear, Empezar y Escape. */}
      <DialogContent
        showCloseButton={false}
        className="gap-4"
        data-primera-vez
        onInteractOutside={(e) => e.preventDefault()}
        // Cerrada porque se abrió el cuestionario: el foco es de la capa.
        onCloseAutoFocus={(e) => {
          if (hayCuestionario()) e.preventDefault()
        }}
      >
        {/* El nombre del diálogo es fijo: lo que cambia entre pasos es el encabezado de cada uno. */}
        <DialogTitle className="sr-only">{T.titulo}</DialogTitle>
        <p className="nota text-texto-suave">{T.paso(indice + 1, pasos.length)}</p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={indice}
            initial={sinMovimiento ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={sinMovimiento ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0 }}
            transition={{ duration: sinMovimiento ? 0 : 0.18 }}
            className="flex flex-col gap-2"
          >
            <h2 className="titulo-m text-texto">{paso.titulo}</h2>
            <DialogDescription className="text-texto-suave">{textoDelPaso}</DialogDescription>
          </motion.div>
        </AnimatePresence>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Boton variante="secundario" onClick={cerrar}>
            {T.saltear}
          </Boton>
          <Boton onClick={() => (ultimo ? cerrar() : setIndice(indice + 1))}>{ultimo ? T.empezar : T.siguiente}</Boton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
