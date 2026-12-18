# Gestión de activos y análisis de riesgos

Proyecto de Seguridad de la Información basado en el caso de la Clínica Altovalle. Permite registrar activos, evaluar riesgos y relacionarlos con controles, incidentes y planes de recuperación.

## Cómo ejecutarlo

Con Docker y Docker Compose instalados, abre una terminal en la carpeta del proyecto y ejecuta

```sh
docker compose up -d --build
```

Abre [localhost:5000](http://localhost:5000). Para detener el servidor usa `docker compose stop` y para volver a iniciarlo, `docker compose start`.

Si el puerto 5000 está ocupado, crea un archivo `.env` junto a `compose.yaml` con la línea `SGSI_PORT=5050`. Vuelve a ejecutar el primer comando y abre [localhost:5050](http://localhost:5050).

## Datos del taller

La primera vez se carga el caso de Altovalle desde `seed.json`. Los puntajes de los riesgos son estimaciones del ejercicio. Falta contrastar las probabilidades con fuentes externas.

Para trabajar con otra organización, entra en **Datos y exportación**, descarga una copia JSON y selecciona **Vaciar datos**. Se mantienen el historial y los 93 controles de la SoA, que vuelven al estado «Sin evaluar».

## Informe consolidado

En **Datos y exportación**, selecciona **Descargar informe PDF**. El servidor genera el documento con la última versión guardada en SQLite, sin aplicar los filtros de pantalla. Incluye el inventario, la matriz, los tratamientos, un resumen de la SoA, los incidentes y las métricas del DRP.

## Alcance y limitaciones

Esta aplicación se diseñó para practicar la gestión de riesgos en un equipo local. Usa solo datos ficticios. Quien tenga acceso al servicio puede consultar y modificar los registros. La aplicación no incluye inicio de sesión, permisos por rol, cifrado de la base de datos ni respaldos automáticos. No la uses en producción ni ingreses información personal, sensible o confidencial.

## Respaldos

El JSON permite recuperar el caso con **Importar JSON**. Para incluir también el historial, guarda una copia de la base completa con estos comandos. Cambia el nombre del archivo de destino si ya tienes una copia.

```sh
docker compose exec -T web python -c "import sqlite3; sqlite3.connect('/data/sgsi.sqlite3').backup(sqlite3.connect('/tmp/copia.sqlite3'))"
docker compose cp web:/tmp/copia.sqlite3 ./copia.sqlite3
```

SQLite guarda los datos en el volumen `sgsi-academico_datos`. **Evita ejecutar `docker compose down -v`**, porque elimina ese volumen.
