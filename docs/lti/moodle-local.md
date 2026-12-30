# Moodle local para probar LTI 1.3 (L64-0a)

**Sin probar.** Escrita el 30/12/2026 sin correr Docker: los comandos y variables de `moodle-docker` hay que confirmarlos contra su README. Antes del 18/1, alguien la sigue de cero y saca este aviso.

Solo datos ficticios. Nunca el Moodle de un instituto.

## Qué hace falta

- Docker con Compose, y Git Bash en Windows.
- La versión de Moodle del instituto del piloto, si ya se sabe (punto 6 del plan). Si no, la estable vigente.

## Levantarlo

Fuera del repo:

```bash
git clone https://github.com/moodlehq/moodle-docker.git
git clone --depth 1 -b MOODLE_XXX_STABLE https://github.com/moodle/moodle.git moodle
cd moodle-docker
export MOODLE_DOCKER_WWWROOT=../moodle
export MOODLE_DOCKER_DB=pgsql
export MOODLE_DOCKER_WEB_HOST=moodle.test
cp config.docker-template.php "$MOODLE_DOCKER_WWWROOT/config.php"
bin/moodle-docker-compose up -d
bin/moodle-docker-wait-for-db
bin/moodle-docker-compose exec webserver php admin/cli/install_database.php \
  --agree-license --fullname="Moodle de prueba" --shortname="prueba" \
  --adminpass="<clave local>" --adminemail="admin@moodle.invalid"
```

`MOODLE_XXX_STABLE` es la rama de la versión elegida.

## Nombres de host distintos

La app y Moodle no pueden ser dos puertos de `localhost`: el navegador los toma como el mismo sitio y el problema de las cookies no aparece. En el archivo `hosts` de la máquina:

```
127.0.0.1 moodle.test
127.0.0.1 maestria.test
```

## HTTPS

El alta de la plataforma solo admite URL `https`, y la cookie del `state` es `Secure`. Falta decidir y probar cómo se sirven los dos con un certificado local:

- un certificado de una autoridad local (por ejemplo `mkcert`) y un proxy delante de cada uno;
- Node tiene que confiar en esa autoridad para pedir el JWKS y el token a Moodle (`NODE_EXTRA_CA_CERTS`). No se apaga la verificación de certificados.

La app se levanta contra **staging** (`npm run dev:staging`), nunca con `.env.local`.

## Datos ficticios

En Moodle, como admin:

1. Un curso «Matemática de prueba».
2. Una persona con rol de profesor y dos con rol de estudiante, con nombres inventados y emails `@moodle.invalid`.
3. Con el profesor, en el curso: agregar actividad, «Herramienta externa», y elegir MaestrIA (antes hay que [darla de alta](registro-en-moodle.md)).

## Apagarlo

```bash
bin/moodle-docker-compose stop
```
