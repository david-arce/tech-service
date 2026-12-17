# Fuentes de marca

## Darky Semibold (títulos)

Es una fuente **comercial**, no está en Google Fonts, así que no se puede
incluir en el repositorio. Para activarla:

1. Consigue los archivos de la fuente (quien diseñó el manual de marca
   debería poder entregártelos, o se compran en la fundición).
2. Conviértelos a formato web si vienen en `.otf` o `.ttf` — puedes usar
   [Transfonter](https://transfonter.org) o [CloudConvert](https://cloudconvert.com),
   generando `.woff2` (principal) y `.woff` (respaldo).
3. Colócalos en esta carpeta con estos nombres exactos:

```
public/fonts/Darky-SemiBold.woff2
public/fonts/Darky-SemiBold.woff
```

Listo — no hay que tocar código. La declaración `@font-face` en
`src/index.css` ya los busca con esos nombres.

## Mientras tanto

Si los archivos no están, los títulos usan **Comfortaa** como respaldo
(declarado en `tailwind.config.js`). Comfortaa comparte el carácter
geométrico redondeado de Darky, así que la interfaz se ve coherente y no
cae a una fuente genérica del sistema.

Vite avisará en cada build que esos archivos no se resolvieron — es
esperado mientras no los subas, y no rompe nada.

## Las otras dos fuentes

**Comfortaa** (subtítulos) y **Source Code Pro** (textos) sí están en Google
Fonts y se cargan automáticamente desde `src/index.css`. No requieren
ninguna instalación.
