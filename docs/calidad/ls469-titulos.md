# LS469 · Títulos de pestaña (WCAG 2.4.2)

## Inventario

El formato ya estaba resuelto en `app/layout.tsx`: `title.template = '%s · MaestrIA'`, y los títulos viven en `TITULOS` (`lib/textos.ts`) con los armadores de `lib/titulos.ts`. Las 61 `page.tsx` de `app/` tienen título propio (o el de un layout que es solo suyo): lo vigila `tests/titulos-de-pestana.test.ts` (LS364), que cubre `(app)`, `(focus)`, `(entrada)`, `(aula)`, `(publica)` y `admin`. La única que usa el título por defecto es la portada, con motivo.

Las dinámicas ya llevaban el nombre cuando se lee barato y solo para el docente dueño (BD11, BD15, LS364): grupo («Lengua · Tareas»), ficha del alumno, tarea a revisar, materia propia, panel (`tituloDelPanel`), muestra por nivel, guías y novedades. En las públicas el título es fijo: el link de grupo («Unirte a un grupo»), el informe por token («Informe») y el resto no llevan nombres.

## Lo que estaba mal: títulos repetidos

Dos pantallas distintas con el mismo título (el lector de pantalla no las distingue; en las hojas, además, el título es el nombre con que el navegador guarda el PDF):

| Antes | Ahora |
| --- | --- |
| «Imprimir» en las cuatro hojas | «Imprimir el examen» (`tareas/[id]/imprimir`), «Imprimir la tarea» (`imprimir-una`), «Imprimir el diagnóstico», «Imprimir el informe del grupo» |
| «Invitación» para la ficha de un alumno invitado y para unirse a una institución | «Alumno invitado» y «Unirte a una institución» |

## Guardia

`tests/titulos-distintos.test.ts`: (1) dos páginas con título fijo de `TITULOS` no se llaman igual, salvo excepción con motivo (`/sign-in/dev` repite «Ingresar»: solo existe en desarrollo; «Mis tareas» es la palabra del alumno y del docente, nunca juntas); (2) ninguna pantalla de `(entrada)`, `(aula)` o `(publica)` arma su título con `tituloConNombre`, `tituloDelGrupo` o `nombreDelAlumno` (privacidad). Rojo comprobado antes de cambiar los títulos. La guardia «toda page.tsx tiene título» ya estaba (LS364) y no se duplicó.

## Textos nuevos (para Mauro)

En `TITULOS`: `imprimirExamen` «Imprimir el examen», `imprimirTarea` «Imprimir la tarea», `imprimirDiagnostico` «Imprimir el diagnóstico», `imprimirInforme` «Imprimir el informe del grupo», `unirseAUnaInstitucion` «Unirte a una institución»; `invitacion` pasa de «Invitación» a «Alumno invitado». Se borró `imprimir`.

## No se tocó

`privacidad`, `términos`, `ayuda`, `informe`, `profes` y `precios` tienen su título escrito en la propia página (legal o de marketing, con su `openGraph`), no en `TITULOS`: es la convención de esas páginas y cambiarla no mejora nada para quien navega.
