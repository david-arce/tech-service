/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta tomada de las texturas de marca: azul marino profundo
        // como base y naranja como acento (el mismo del logo).
        brand: {
          50: '#eef2f9',
          100: '#d8e1f0',
          200: '#b0c2e0',
          300: '#7e97c6',
          400: '#4d6ba8',
          500: '#2c4a86',
          600: '#1d3a6e',
          700: '#15305A',
          800: '#0f2749',
          900: '#0c1f3d',
        },
        accent: {
          50: '#fdf6ee',
          100: '#f8e7d0',
          200: '#f0cda1',
          300: '#e5ac6c',
          400: '#d68f45',
          500: '#C6762E',
          600: '#a75e24',
          700: '#85491f',
          800: '#6a3b1e',
          900: '#57321c',
        },
        cream: '#F8F0E0',
      },
      fontFamily: {
        // Una sola fuente de marca para todo el proyecto (títulos,
        // subtítulos, botones, tablas, formularios), autoalojada desde
        // public/fonts (ver ese README para los nombres de archivo exactos).
        //
        // Se mantienen las cuatro claves (display/heading/sans/mono) porque
        // ya están sembradas en clases por toda la interfaz (font-display,
        // font-heading, font-mono, y sans es la fuente por defecto de
        // Tailwind) — cambiar cada una habría significado tocar decenas de
        // archivos. Al apuntar las cuatro a la misma pila, el resultado
        // visual es una sola tipografía en todas partes, sin ese riesgo.
        display: ['Comfortaa', 'system-ui', 'sans-serif'],
        heading: ['Comfortaa', 'system-ui', 'sans-serif'],
        sans: ['Comfortaa', 'system-ui', 'sans-serif'],
        mono: ['Comfortaa', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(12 31 61 / 0.04), 0 4px 16px -4px rgb(12 31 61 / 0.08)',
        'card-hover': '0 2px 4px 0 rgb(12 31 61 / 0.06), 0 12px 28px -6px rgb(12 31 61 / 0.14)',
      },
      backgroundImage: {
        // Texturas de circuito de la marca, usadas como elementos decorativos
        'circuit-lines': "url('/textures/tex-4-c1.png')",
        'circuit-lines-light': "url('/textures/tex-4-c4.png')",
        'circuit-flow': "url('/textures/tex-9-c1.png')",
        'circuit-flow-light': "url('/textures/tex-9-c4.png')",
        'circuit-accent': "url('/textures/tex-9-c3.png')",
        'dot-grid': "url('/textures/tex-1-c1.png')",
        'dot-grid-light': "url('/textures/tex-1-c4.png')",
      },
    },
  },
  plugins: [],
};
