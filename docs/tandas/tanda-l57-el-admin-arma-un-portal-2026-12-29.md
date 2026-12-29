# Tanda L57 · El admin arma el portal de un instituto (29/12)

Sale de ux60 sobre `da972e322`: el admin crea un instituto nuevo, carga un programa, lo publica, recibe un pedido e invita a la coordinación. Sin IA real. El programa y el pedido se sembraron en la base, porque esas dos pantallas llaman a la IA. Todo es del equipo A. Cada ítem lleva test (primero en rojo, después en verde) en un archivo propio `*.l57x.test.ts(x)`.

| Ítem | Qué | Dónde | Criterio de aceptación | Quién |
|---|---|---|---|---|
| C681 (alta) | Desde la pantalla no hay forma de tener una coordinación. El instituto nace sin ella, el link suma siempre como `docente` y el único camino es un POST sin pantalla que crea **otro** instituto | `app/admin/instituciones/[id]/page.tsx`, `components/admin/instituciones/docentes-del-instituto.tsx`, `lib/instituciones-admin-server.ts` | Migración 093 (solo staging). Si el instituto no tiene coordinación, el admin puede «Generar link de coordinación». Al aceptarlo, la persona queda como coordinación; si para entonces ya hay una, falla con un error claro y el link no se gasta. La coordinación nunca genera links de coordinación. Sin la columna, todo igual que hoy | prog-l40b |
| C682 (alta) | El pedido del alumno pide «Tu email (opcional). Solo para avisarte cuando esté lista», pero sin aviso por mail el POST lo descarta | `components/portal/pedir-materia.tsx:253`, `app/api/i/[slug]/pedir-materia/route.ts` | Sin `conAviso`, no se muestra el campo. Con aviso, igual que hoy | prog-l40a |
| C683 | Subir programas no avisa que cada archivo se lee con IA | `components/admin/subir-programas.tsx:90`, `lib/textos.ts:5088` | «Cada archivo se lee con IA (tiene costo) y queda como borrador.» | prog-l40d |
| C684 | El foco se cae al body después de «Crear instituto» con error, «Guardar datos», «Guardar programas» y «Prender el portal» | `nueva-institucion.tsx:65`, `editor-de-institucion.tsx:305, 416, 464` | El foco vuelve al botón (o queda en el mensaje), como en el resto del admin | prog-l40d |
| C685 | Al abrir un pedido no se dice si al alumno se le avisa al publicar | `app/admin/programas/[clave]/page.tsx:145-148` | Sin aviso guardado: «No dejó aviso: la materia va a aparecer en el portal cuando la publiques.» (cambiado después de ux61: el panel no dice quién lo pidió) Con email y aviso prendido: «Se le manda un mail al publicar.» | prog-l40c |
| C686 | La ficha del instituto lista a la docente sin enlace, y «Abrir» en la lista de institutos abre el editor | `docentes-del-instituto.tsx:147-151`, la lista de institutos | El nombre enlaza a `/admin/docentes/{id}` y el botón de la lista dice «Editar» | prog-l40c |

**Textos:** son del admin y no son comerciales ni de privacidad, así que los aprueba el consejo. Van marcados «Aprobado por el consejo (L57)».

**Decisión del consejo (para revisar):** C681 va como un link de invitación de coordinación (migración 093, `invitaciones_institucion.rol`), que solo genera el admin y solo si el instituto no tiene coordinación. Primero se probó «Hacerla coordinación» sobre una docente ya sumada y se descartó por tres razones: no se puede deshacer, obliga a sus alumnos a volver a aceptar el consentimiento (es privacidad) y pedía una excepción nueva en la guardia de seguridad del admin.

**Queda fuera:** «Cargar a mano», un editor vacío sin IA para el programa. Es un cambio mayor y queda para Mauro.

**Para revisar (revisión de L57):** quien ya es docente del instituto no puede pasar a coordinarlo con el link, porque «Ya integrás un instituto». Desde la pantalla no hay salida: el admin no puede quitar docentes y la coordinación todavía no existe. Puede pasar si el admin generó un link de docente cuando quería uno de coordinación. Va con la decisión de Mauro sobre pasar a coordinación a una docente ya sumada.
