# Mensaje 4: salida segura (Fase 3)

Leé primero `diseno/LEEME.md` y la parte de seguridad de `CLAUDE.md`. Ese protocolo sigue igual: foto de los dos, reportes, frase clave y los pasos de 3, 5 y 10 minutos. Este mensaje le suma la ubicación y el reloj.

Es la parte más delicada. **Primero mostrale a Keane un plan completo y esperá su OK.** Programala en partes, con pruebas en cada una.

## Ubicación en el piloto
- Una web no puede seguir la ubicación con el celular guardado. En el piloto va por **WhatsApp**: cada persona comparte su ubicación en vivo con el equipo, por separado. Así no ven el número del otro.
- Pantalla "Compartí tu ubicación para empezar", como en la demo. El botón T2 abre el WhatsApp del equipo con un mensaje ya escrito. El número del equipo va en la configuración.
- WhatsApp no le avisa a la app. El administrador mira el chat y marca a mano en el panel: "está compartiendo" o "dejó de compartir". Nunca muestres un dato como automático si lo marcó una persona.
- **La salida no puede empezar** hasta que el administrador marque a los dos.
- Cliente y compañero no ven la ubicación del otro. Solo el equipo.

## Reloj de seguridad
- Lo usa el compañero y es opcional. Tiene chip propio, GPS y botón SOS que llama directo al equipo.
- El administrador registra los relojes (nombre y número del chip) y asigna uno a una salida. El número solo lo ve el administrador.
- En el panel se ve qué reloj lleva, con un botón para llamarlo y el recordatorio de que la ubicación está en la app del reloj.
- Al compañero, Erika le dice "Ponete el reloj y compartí tu ubicación".
- Al cliente no se le muestra nada del reloj, ni siquiera llamando directo al servidor.

## Panel de la salida
Como en la demo, en la pestaña "Piloto":
- Las dos personas con su ubicación, el reloj y los reportes con su hora.
- **El celular no responde:** si hay reloj, el primer paso es llamarlo. Después sigue el protocolo normal.
- **SOS:** el administrador lo marca cuando recibe la llamada. La salida pasa a `en_alerta` al instante y el panel dice que llame al 110 y les pase la última ubicación.
- "Activar alerta" siempre a mano.
- Queda registrado quién hizo cada cosa y a qué hora.

## Ayuda de Erika
Durante la salida, al tocar a Erika aparecen: "No llega", "Me siento incómodo", "Quiero terminar la salida" y "Es una emergencia". Cada opción le avisa de verdad al panel. Si no hay internet, se dice claro que el aviso no salió. El 110 se muestra siempre, aunque falle todo lo demás.

## Fuera de esto
- Mapa en vivo en el panel y app instalable con ubicación propia: más adelante.
- No guardes recorridos.

## Está listo cuando
- En una prueba con dos celulares, apagar uno dispara los avisos de 3, 5 y 10 minutos.
- Una salida no empieza sin los dos marcados ni sin el panel abierto.
- La frase clave avisa al panel sin que se note nada en el celular.

**No se hace ninguna salida real hasta que Keane haga esa prueba y dé su OK.**
