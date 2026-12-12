# LS477 · Escape y las capas propias (WCAG 2.1.2 y 1.4.13)

## Qué se barrió

Las capas, paneles y ayudas que NO son Radix (Radix ya maneja Escape, foco, inerte y, en el tooltip, descartar/pasar el mouse). Para no depender de la memoria se escribió una guardia que lista las capas dibujadas a mano (`role="dialog" | "alertdialog" | "listbox" | "menu" | "tooltip"` como atributo JSX fuera de `components/ui/`) y exige que su archivo maneje `Escape` o figure con razón.

## Tabla

| Capa | Escape | Foco al cerrar | Modal / foco | Hallazgo | Qué se hizo |
| --- | --- | --- | --- | --- | --- |
| Panel «Reportar un problema» (`feedback-button`) | Cierra | Vuelve al botón (LS400, test) | No modal, sin trampa | **Escape cerraba también cuando había un diálogo modal de Radix encima** (los dos escuchan `document`) | Si hay un `[role=dialog|alertdialog][data-state=open]`, el panel lo deja pasar y se queda. Test |
| Rótulo del botón de reportar (se despliega al pasar el puntero o enfocar) y la píldora de la primera vez | **No se podía descartar** (1.4.13) | — | — | Sólo salía al mover el mouse o por tiempo | Escape lo achica sin mover el mouse; no vuelve hasta que el puntero salga y entre; el Escape se consume sólo si descartó algo (así el cuestionario no abre «¿Salís?»). El rótulo no desaparece solo mientras el puntero está encima. Tests |
| Buscador de la barra (combobox, y pantalla completa en celular) | Cierra lista, borra, o cierra la pantalla (Radix) | Vuelve a la lupa / queda en el campo (tests existentes) | Pantalla completa: modal de Radix | Sin hallazgos | — |
| Buscador de alumnos (`listbox`) | Cierra lista, luego borra | Queda en el campo | No modal | Sin hallazgos; faltaba el test | Test nuevo |
| Recorrido (globo) | Cierra y borra el recorrido, aunque el foco esté en otro lado | Vuelve a donde estaba (LS400) | No modal por diseño | Sin hallazgos | — |
| Cuestionario en curso (`QuizOverlay` + atajos) | **Abre «¿Salís del cuestionario?»; nunca descarta.** Ignora el Escape si hay otro diálogo abierto (por eso el panel de reportar lo resuelve él) | Vuelve al cuestionario (test existente) | Modal (fondo inerte) | Sin hallazgos | — |
| «Tenés un cuestionario empezado» (`quiz-borrador`) | **No hace nada, a propósito**: es elegir entre seguir y empezar de nuevo, y Escape no puede elegir (ni descartar el borrador) | — | Modal: el foco entra y el fondo queda inerte | Sin hallazgos | Test: Escape no descarta ni cierra. Queda en la lista de la guardia con su razón |
| Teclado matemático (`barra-matematica`) | — | — | Es una barra de herramientas en el flujo, no una capa | No aplica | — |
| Menú «Más», menú de cuenta, diálogos, tooltips, toasts | Radix | Radix | Radix | No tocados | — |
| Banner de cookies, «Instalar la app», avisos (`Aviso`) | No aplica: son avisos fijos que se resuelven con un botón; Escape no puede aceptar ni rechazar por la persona | — | No modales, sin trampa | Sin hallazgos | — |
| Acordeones y detalles (`aria-expanded` en listas, `question-type-selector`, `valorar-pregunta`, `origen-del-tema`…) | No aplica: se abren dentro del flujo de la página, no flotan | — | — | Sin hallazgos | — |

## Cambios

- `components/feedback-button.tsx`: dos cambios, la guarda por diálogo modal y el descarte del rótulo con Escape.

## Tests

- `components/feedback-button.test.tsx`: 6 nuevos (rótulo descartado sin mover el mouse y que no vuelve; píldora; Escape consumido sólo si descartó algo; el rótulo no se va solo con el puntero encima; con un diálogo encima Escape no cierra el panel, después sí).
- `components/docente/buscador-de-alumnos.test.tsx`: Escape cierra la lista y deja el foco en el campo.
- `components/quiz-borrador-capa.test.tsx`: Escape no descarta el borrador.
- `tests/escape-capas.test.ts`: guardia (con el compilador de TS) y 1 test del analizador. Las capas encontradas manejan Escape salvo `quiz-borrador`, que está con su razón.
- Ya cubiertos antes (no se repiten): Escape + foco en el panel de reportar, la lupa del buscador, el recorrido, el «¿Salís?» del cuestionario.

## Límites y para revisar a mano

- La guardia ve el archivo que dibuja la capa y si menciona `Escape`: no prueba que el foco vuelva (lo prueban los tests por capa).
- En un navegador: abrir el reporte dentro de un cuestionario y apretar Escape (cierra sólo el panel); pasar el mouse por el botón de reportar y apretar Escape sin moverlo.
- Nada para Mauro: sin migraciones ni variables.
