# Voltor

Proyecto DAW con una página de presentación y un prototipo FPS con Three.js.

- Página: `Informacio_web/Pagina_web/index.html`.
- Juego e instrucciones: `Informacio_web/Pagina_web/juego-threejs/README.md`.

## Ejecutar página y juego

Necesitas Node.js 20 o superior y npm.

Desde la raíz del repositorio:

```bash
cd Informacio_web/Pagina_web/juego-threejs
npm ci
npm start
```

Abre http://127.0.0.1:5173/Pagina_web/ y pulsa «Abrir el juego». El mismo servidor de Node sirve la página, el juego y las carpetas `assets` (modelos y audios). Usa Chrome de escritorio con teclado y ratón. Ctrl+C detiene el servidor.

El juego también se abre directamente en http://127.0.0.1:5173.
