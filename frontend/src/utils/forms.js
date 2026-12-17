// Evita que presionar Enter envíe el formulario por accidente — pasa muy
// fácil al escribir rápido en un campo de texto normal, y en formularios
// largos (como crear un servicio) eso guarda la orden antes de terminar de
// llenarla.
//
// Se deja pasar Enter con normalidad dentro de un <textarea> (ahí Enter
// significa "salto de línea", no "enviar") y cuando el foco está sobre el
// propio botón de enviar (activar el botón con Enter/Espacio es el
// comportamiento esperado de un botón, no un envío accidental).
//
// Uso: <form onSubmit={...} onKeyDown={preventEnterSubmit}>
export function preventEnterSubmit(e) {
  if (e.key !== 'Enter') return;
  const tag = e.target.tagName;
  if (tag === 'TEXTAREA' || tag === 'BUTTON') return;
  e.preventDefault();
}
