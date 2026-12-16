# Página de Voltor

Página en HTML y CSS, decorada con paneles grises y detalles rojos como el juego, para presentar el proyecto y explicar sus controles. No necesita JavaScript.

- `index.html`: historia, vídeo de la intro, enlace al juego y controles.
- `styles.css`: estilos con tonos grises, bordes de panel y detalles rojos.
- `juego-threejs/`: prototipo del juego y sus instrucciones de ejecución.

Para ver solo la página puedes abrir `index.html`. Para jugar necesitas un servidor local y las dependencias instaladas: consulta el README de `juego-threejs`.

Para ver página y juego juntos, instala las dependencias y arranca el servidor de Node desde la carpeta del juego:

```bash
cd juego-threejs
npm ci
npm start
```

Abre http://127.0.0.1:5173/Pagina_web/ y pulsa «Abrir el juego». El mismo servidor sirve también las carpetas `assets` (modelos y audios).
