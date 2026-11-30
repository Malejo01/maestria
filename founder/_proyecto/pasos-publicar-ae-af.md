# MaestrIA · Publicar AE + AD + AF y retomar la cadena (30/11)

## Estado verificado (30/11, 12:10)
- **Hechas:** AE (#182–#187), AD (#188, #190–#192), AF (#193–#198) y el hotfix de privacidad #189. Todas con el CI en verde, ninguna mergeada.
- **No hechas:** AG, AH, AI, AJ, AK y AL. El lead cerró AF a las 02:24 y la sesión no siguió.
- `tanda-af/integracion` contiene todo (AE + AD + AF + el arreglo de #189) y `main` es su ancestro: se mergea sin conflictos.
- **Migraciones nuevas:** 051, 052 y 053. **Sin variables nuevas** en Vercel y sin cambios en `vercel.json`.
- Gemini gastado en las tres tandas: USD 0,044.

---

## Paso 1 · Probar en staging (opcional, 15 min)
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
git fetch origin
git checkout tanda-af/integracion
npm run dev:staging
```
En http://localhost:3000/sign-in/dev, con un docente de prueba:
- **Agregar alumno:** nivel, año, qué prepara, fecha y «Otra materia».
- **Un grupo → Armar diagnóstico →** mandarlo → **Nivelar**: la propuesta, destildar y «Deshacer».
- **Mis grupos** con la vista nueva, el armado del temario y `/history`.

Cortá el servidor con Ctrl + C.

## Paso 2 · Mergear todo en una sola PR (5 min)
Apuntá la PR de cierre de AF a `main` y mergeala:
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
gh pr edit 198 --repo Malejo01/maestria --base main --title "Integración AE + AD + AF (cadena del 29/11)"
gh pr checks 198 --repo Malejo01/maestria --watch
```
Cuando los checks estén en verde: 🔗 https://github.com/Malejo01/maestria/pull/198 → **Merge pull request** → **Confirm merge**.

Cerrá las demás. Su contenido ya entró con la #198, incluido el arreglo de privacidad de la #189:
```powershell
foreach ($n in 182..197) { gh pr close $n --repo Malejo01/maestria --comment "Entró con #198" 2>$null }
gh pr close 189 --repo Malejo01/maestria --comment "El arreglo entró con #198"
gh pr list --repo Malejo01/maestria --state open
```

## Paso 3 · Repo local al día (1 min)
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
git checkout main
git pull
git status -s
```

## Paso 4 · Migraciones en producción, en orden (5 min)
Cada una pide escribir el id del proyecto: `noisy-smoke-23995229`.
```powershell
npx tsx scripts/run-migration-051.ts
```
```powershell
npx tsx scripts/run-migration-052.ts
```
```powershell
npx tsx scripts/run-migration-053.ts
```
Si alguna falla, **no sigas con la siguiente**: pasame el error.

## Paso 5 · Verificar (5 min)
- 🔗 https://vercel.com/lizarraga-mauros-projects/v0-malejo-math-app/deployments → el deploy de la #198 en **Ready**.
- 🔗 https://maestria-edu.vercel.app/teacher → **Agregar alumno** muestra nivel, año y qué prepara.
- Avisame y reviso desde acá las migraciones y los errores.

---

## Decisiones que tomó el lead (para revisar, no bloquean)
1. Deshacer el reparto: una práctica **sin intentos se borra; con intentos se cierra**.
2. Un solo reparto activo por diagnóstico.
3. Un diagnóstico cerrado acepta entregas durante 2 h de quien ya lo estaba rindiendo.
4. **La materia de ejemplo ya no tiene entrada** para el docente nuevo (el arranque guiado reemplazó al botón). El lead sacó la promesa de la guía de ayuda y propone volver a ponerla dentro del arranque. → **Recomiendo que sí**: va como AG9 en la cadena.
5. `tw-animate-css` se queda (lo usan 26 componentes).

## Hallazgos importantes
- 🔴 **Las respuestas correctas viajan al alumno** (anterior a esta cadena): `GET /api/student/assignments/[id]` manda `correctAnswer`. Un alumno las ve con las herramientas del navegador. → **Prioridad 1 de AL**, adelantada en la cadena.
- 🟠 **Privacidad, arreglado en esta integración:** el reporte del diagnóstico del 10/08 lo veía cualquier docente (porcentajes de tus alumnos, sin nombres). Ahora es solo para admin.
- 🟡 Staging tiene un invitado con un nombre que parece real: correr `npx tsx scripts/anonymize-staging.ts --env=staging`.
- 🟡 Una pregunta generada tenía dos respuestas correctas y la clave marcaba solo una. Es justo lo que mide AJ.

## Paso 6 · Retomar la cadena: AH → AJ → AI → AG → AK → AL
Orden nuevo, por dos razones:
- **AJ** necesita lo de AH2 y tiene que correr **antes del 4/12**, cuando vence el crédito de Anthropic.
- **AG** va después, para que llegue el feedback de tu mamá.

Sesión nueva en Antigravity, **después del paso 3**:
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
claude
```
Pegá el mensaje de `claude/prompt-cadena-ah-al-maestria-30-11.md`.
