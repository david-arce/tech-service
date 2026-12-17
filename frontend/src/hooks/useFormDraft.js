import { useState, useEffect, useCallback, useRef } from 'react';

// Persiste el estado de un formulario para que NO se pierda al navegar entre
// pestañas de la barra lateral (React desmonta la página al cambiar de ruta,
// y con ella su estado local).
//
// Se guarda en sessionStorage, así que el borrador:
//   - sobrevive al cambiar de pestaña y volver
//   - sobrevive a un F5 accidental
//   - se borra solo al cerrar la pestaña del navegador
//
// Uso:
//   const [form, setForm, clearDraft] = useFormDraft('intake:client', initialClient);
//   ...
//   await guardar(); clearDraft();   // limpiar tras enviar con éxito

const PREFIX = 'draft:';

function readDraft(key, fallback) {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    // Se fusiona con el valor inicial para que, si más adelante se agregan
    // campos nuevos al formulario, los borradores viejos no queden incompletos.
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && fallback && typeof fallback === 'object' && !Array.isArray(fallback)) {
      return { ...fallback, ...parsed };
    }
    return parsed;
  } catch {
    // Si sessionStorage no está disponible (modo privado en algunos
    // navegadores) o el JSON está corrupto, se sigue con el valor inicial.
    return fallback;
  }
}

export function useFormDraft(key, initialValue) {
  const [value, setValue] = useState(() => readDraft(key, initialValue));
  const initialRef = useRef(initialValue);

  useEffect(() => {
    try {
      sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Sin persistencia disponible: el formulario sigue funcionando normal,
      // solo que su contenido no sobrevivirá al cambio de pestaña.
    }
  }, [key, value]);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(PREFIX + key);
    } catch {
      /* ignorado a propósito */
    }
    setValue(initialRef.current);
  }, [key]);

  return [value, setValue, clearDraft];
}

// Borra varios borradores de una vez. Útil cuando una pantalla maneja varios
// formularios relacionados y todos deben limpiarse tras guardar con éxito.
export function clearDrafts(...keys) {
  keys.forEach((k) => {
    try {
      sessionStorage.removeItem(PREFIX + k);
    } catch {
      /* ignorado a propósito */
    }
  });
}

// Descarta TODOS los borradores guardados. Se llama al cerrar sesión para no
// dejar datos de un cliente visibles al siguiente usuario del mismo equipo.
export function clearAllDrafts() {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* ignorado a propósito */
  }
}
