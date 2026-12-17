# Diseño de Tagora

- `demo/index.html`: prototipo tocable hecho por Keane. Es la referencia de **cómo se ve y cómo se mueve** cada pantalla. Se abre directo en el navegador.
- `demo/img`: Erika, la guía, en seis poses (`feliz`, `saluda`, `calma`, `guino`, `duda`, `triste`), y el fondo del chat.
- `demo/f`: letra Barlow (pesos 500, 600 y 700) y Barlow Condensed 700.
- `mensajes/`: el trabajo, en orden. **Uno por vez.** No empieces el siguiente sin el OK de Keane.

## Si la demo y las reglas no coinciden

Mandan `CLAUDE.md` y los mensajes. La demo es solo visual: no guarda nada y sus personas, precios y lugares son inventados. Diferencias que ya conocemos:

- La demo muestra "Otro" en los eventos. En la app **no existe**: se usa la lista cerrada.
- La demo tiene chat y mapa. Todavía no se hacen (ver el mensaje 3).
- La demo funciona como una sola página. La app usa sus rutas y su servidor.

## Reglas que valen para todos los mensajes

1. Trabajá en la rama `fase-2`. No la unas a la principal ni toques la base real.
2. Las migraciones que ya existen **ya se corrieron en la base real**. No las edites: todo cambio va en un archivo de migración nuevo, que funcione sobre una base con datos.
3. No quites ninguna regla de seguridad, de privacidad ni ninguna prueba para que algo pase.
4. Textos en español boliviano con voseo. Nunca: cita, novia, novio, pareja, match, escort, dama de compañía, acompañante. Sin corazones.
5. Al terminar: tipos, lint, build y todas las pruebas, también las de base de datos. Subí a `fase-2` y contale a Keane, en pocas líneas y sin tecnicismos, qué cambió y qué tiene que hacer él a mano.
6. La carpeta `diseno/` es solo de consulta: excluila de Tailwind, del lint y del build. No la borres.
