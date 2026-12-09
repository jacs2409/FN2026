# Feliz Navidad

Postal vectorial gótica en escala de grises. Three.js añade nieve en profundidad y niebla al SVG. GSAP coordina el paralaje, la iluminación y la aparición del saludo.

## Vista previa y publicación

- Sirve esta carpeta con un servidor HTTP local para cargar los módulos de JavaScript.
- Sube el contenido completo a la carpeta de publicación de GitHub Pages. Los recursos usan rutas relativas y las bibliotecas están incluidas en `vendor/`.

El SVG sigue visible cuando WebGL 2 no está disponible. Con movimiento reducido, la postal utiliza la ilustración estática.

## Bibliotecas

- Three.js r187 (MIT). [Licencia incluida](vendor/THREE-LICENSE.txt).
- GSAP 3.15.1. [Licencia estándar](https://gsap.com/standard-license/).

## Animaciones ampliadas

El SVG conserva su dibujo y sus dos composiciones adaptables. Se animan de manera independiente:
- Luna, halo, estrellas titilantes y estrellas fugaces.
- Niebla, humo de las casitas, ventanas y bosque.
- Árbol de Navidad, adornos, luces, estrella y regalo.
- Muñeco de nieve respirando, brazos saludando, ojos parpadeando, sombrero y bufanda.
- Farol, ramas, espiral de nieve y saludo.
- Nieve WebGL más abundante y ráfagas de viento; nieve SVG de emergencia si WebGL no está disponible.

Las animaciones se pausan al ocultar la pestaña. Se respeta la preferencia de movimiento reducido del dispositivo.
