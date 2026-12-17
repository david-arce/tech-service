import { useEffect, useId, useState } from 'react';
import { Input } from '../common/UI.jsx';
import { equipmentApi } from '../../api/equipment.js';

// Requerimiento: área de la empresa a la que pertenece el equipo
// (Contabilidad, Recepción, Bodega...). Sugiere las áreas que ese cliente
// ya usa en sus otros equipos, para que se escriban siempre igual y luego
// se puedan buscar y agrupar sin variantes ("Contabilidad" / "contab.").
export default function AreaInput({ clientId, value, onChange, label = 'Área (opcional)', extraAreas = [] }) {
  const listId = useId();
  const [areas, setAreas] = useState([]);

  useEffect(() => {
    if (!clientId) {
      setAreas([]);
      return;
    }
    let activo = true;
    equipmentApi
      .list({ clientId })
      .then((equipos) => {
        if (!activo) return;
        const unicas = new Map();
        (equipos || []).forEach((e) => {
          const area = e.area?.trim();
          if (area && !unicas.has(area.toLowerCase())) unicas.set(area.toLowerCase(), area);
        });
        setAreas([...unicas.values()].sort((a, b) => a.localeCompare(b, 'es')));
      })
      .catch(() => setAreas([]));
    return () => {
      activo = false;
    };
  }, [clientId]);

  // Área registrada en el cliente (Client.area) + las de sus otros equipos
  const sugerencias = (() => {
    const unicas = new Map();
    [...(extraAreas || []), ...areas].forEach((a) => {
      const area = a?.trim();
      if (area && !unicas.has(area.toLowerCase())) unicas.set(area.toLowerCase(), area);
    });
    return [...unicas.values()].sort((a, b) => a.localeCompare(b, 'es'));
  })();

  return (
    <>
      <Input
        label={label}
        placeholder="Ej: Contabilidad, Recepción, Bodega"
        list={listId}
        maxLength={80}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={listId}>
        {sugerencias.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
    </>
  );
}
