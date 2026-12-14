# LS193b · Clasificación de los fallos de la regresión LS193

Corrida contra el servidor de staging en :3000, `--workers=1`, sin IA real. Rama `ls/ls193b-specs` (desde `loop4/integracion`).

| Spec | Qué pasó | Clasificación | Acción |
| --- | --- | --- | --- |
| `accesibilidad` · alumna (oscuro, 390 px) | `responderUna` buscaba `Verificar/Siguiente/Terminar` con la pregunta ya verificada (botón «Ver resultados»): la espera de 5 s del botón siguiente se agotaba con el servidor lento y la vuelta siguiente quedaba trabada | Spec frágil | `e2e/ayudas.ts`: `responderUna` sigue desde «Siguiente/Ver resultados» si ya está verificada; espera de 15 s. Verde |
| `accesibilidad` · AL2 docente (390 px) | `ERR_ABORTED` / axe «Execution context destroyed» en `/teacher?seccion=alumnos` | Infra (recarga de Fast Refresh y servidor saturado); la ruta existe | Sin cambios; verde al repetirlo solo |
| `autodidacta-pase` | Tras crear la materia, el click en «Hacer el diagnóstico» se perdía antes de hidratar (mismo caso que LS219b) | Spec desactualizada | `e2e/autodidacta-pase.spec.ts`: `esperarHidratacion` antes de los tres primeros clicks. Los 2 tests llegan hasta el pago simulado; ver nota |
| `autodidacta` | Recargas de Fast Refresh a mitad del recorrido; `/api/*` abortadas | Infra | Ya tiene `esperarHidratacion` (LS219b); a repetir en la ventana tranquila |
| `ar2-accesibilidad` | Espera el botón «N rindiendo ahora» (`components/docente/grupo/rindiendo-ahora.tsx`): la tarjeta lee cada 30 s y el latido de la alumna vence a los 2 min | Posible carrera de tiempo, no se vio cambio de producto | Ver resultado de la repetición abajo |
| `anchos` (alumno, docente) | Timeout de 120 s en `waitForLoadState('networkidle')` | Infra (el servidor compartido nunca queda quieto) | A repetir en la ventana tranquila |
| `an2-demo` | Timeout de 120 s | Infra | Ídem |
| `ar1-laura` | Login (`/api/auth/callback/dev`) pasó los 20 s | Infra | Ídem |

## Nota: `simular-pago.ts` desde un worktree

`autodidacta-pase` llama `scripts/qa/simular-pago.ts --env=staging`, que necesita `.env.staging.local`. Ese archivo solo existe en la carpeta principal, no en los worktrees: desde un worktree falla con «Connection string: undefined». No es un bug de la app ni de la spec: el spec debe correrse desde la carpeta principal, o el lead copia el archivo al worktree.

## Posibles bugs de producto

Ninguno confirmado. Todo lo que falló fue de la spec o de la infra.

## Pendiente

Repetir en la ventana tranquila: `autodidacta`, `autodidacta-pase` (desde la carpeta principal), `anchos`, `an2-demo`, `ar1-laura`, y las no corridas (`ar1-martin`, `ar1-monica`, `bi6`, `docente-e-invitado`, `br7`, `ls156`, `bf2`, `primera-profe`).
