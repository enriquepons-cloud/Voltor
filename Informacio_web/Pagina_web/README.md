# Página de Voltor

La portada en catalán adapta el diseño de Eric Díaz. «Jugar» abre el juego de Three.js. «Minijoc» abre el juego de reflejos, con campaña y contrarreloj. Las puntuaciones se guardan en el navegador.

- `index.html` contiene la portada, la introducción, los controles y la sinopsis.
- `styles.css` adapta el cartel a la pantalla y al tema del sistema.
- `menu.js` controla los diálogos y el minijuego.

Para ver página y juego juntos, instala las dependencias y arranca el servidor de Node desde la carpeta del juego:

```bash
cd juego-threejs
npm ci
npm start
```

Abre http://127.0.0.1:5173/Pagina_web/ y pulsa «Jugar». El mismo servidor sirve también las carpetas `assets` (modelos y audios).
