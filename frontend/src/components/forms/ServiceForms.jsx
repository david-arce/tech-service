import { Input, TextArea, Select } from '../common/UI.jsx';

// Requerimiento 2: "Se crearán distintos formularios dependiendo del tipo de servicio".
// Cada función recibe (formData, setFormData) y renderiza SOLO los campos
// relevantes para ese tipo de servicio. El objeto resultante se guarda tal
// cual en ServiceOrder.formData (columna JSON) en el backend.

function updateField(formData, setFormData, field, value) {
  setFormData({ ...formData, [field]: value });
}

export function MantenimientoPcForm({ formData, setFormData }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input
        label="Accesorios entregados"
        placeholder="Ej: cargador, mouse, maletín"
        value={formData.accesorios || ''}
        onChange={(e) => updateField(formData, setFormData, 'accesorios', e.target.value)}
      />
    </div>
  );
}

export function MantenimientoImpresoraForm({ formData, setFormData }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input
        label="Modelo de la impresora"
        value={formData.modeloImpresora || ''}
        onChange={(e) => updateField(formData, setFormData, 'modeloImpresora', e.target.value)}
      />
      <Select
        label="¿Trae cartuchos/tóner?"
        value={formData.tieneTinta || 'no'}
        onChange={(e) => updateField(formData, setFormData, 'tieneTinta', e.target.value)}
      >
        <option value="no">No</option>
        <option value="si">Sí</option>
      </Select>
      <TextArea
        label="Falla reportada"
        placeholder="Ej: no imprime, atasca papel, líneas en la impresión..."
        className="sm:col-span-2"
        value={formData.sintomas || ''}
        onChange={(e) => updateField(formData, setFormData, 'sintomas', e.target.value)}
      />
    </div>
  );
}

export function InstalacionProgramasForm({ formData, setFormData }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextArea
        label="Programas a instalar (uno por línea)"
        placeholder={'Ej:\nMicrosoft Office\nAutoCAD 2024\nAntivirus'}
        className="sm:col-span-2"
        value={formData.programas || ''}
        onChange={(e) => updateField(formData, setFormData, 'programas', e.target.value)}
      />
      <Select
        label="¿Requiere licencia comprada por la empresa?"
        value={formData.requiereLicencia || 'no'}
        onChange={(e) => updateField(formData, setFormData, 'requiereLicencia', e.target.value)}
      >
        <option value="no">No, el cliente la aporta</option>
        <option value="si">Sí, la gestiona la empresa</option>
      </Select>
    </div>
  );
}

export function InstalacionLicenciasForm({ formData, setFormData }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input
        label="Producto"
        placeholder="Ej: Windows 11 Pro, Office 365"
        value={formData.producto || ''}
        onChange={(e) => updateField(formData, setFormData, 'producto', e.target.value)}
      />
      <Select
        label="Tipo de licencia"
        value={formData.tipoLicencia || 'OEM'}
        onChange={(e) => updateField(formData, setFormData, 'tipoLicencia', e.target.value)}
      >
        <option value="OEM">OEM</option>
        <option value="RETAIL">Retail</option>
        <option value="SUSCRIPCION">Suscripción anual</option>
      </Select>
      <Input
        label="Número de licencia / clave de producto"
        className="sm:col-span-2"
        value={formData.numeroLicencia || ''}
        onChange={(e) => updateField(formData, setFormData, 'numeroLicencia', e.target.value)}
      />
    </div>
  );
}

export function DiagnosticoForm({ formData, setFormData }) {
  return (
    <TextArea
      label="Motivo del diagnóstico"
      placeholder="Describe qué debe revisar el técnico"
      value={formData.motivo || ''}
      onChange={(e) => updateField(formData, setFormData, 'motivo', e.target.value)}
    />
  );
}

export function OtroServicioForm({ formData, setFormData }) {
  return (
    <TextArea
      label="Descripción del servicio"
      value={formData.descripcion || ''}
      onChange={(e) => updateField(formData, setFormData, 'descripcion', e.target.value)}
    />
  );
}

// Mapa central: qué componente de formulario mostrar según el tipo de servicio.
// Para agregar un nuevo tipo de servicio en el futuro, solo hay que:
// 1) agregar el valor al enum ServiceType en el backend (prisma/schema.prisma)
// 2) crear el componente de formulario aquí
// 3) registrarlo en este mapa
export const SERVICE_FORM_MAP = {
  MANTENIMIENTO_PC: { label: 'Mantenimiento de PC', Component: MantenimientoPcForm },
  MANTENIMIENTO_IMPRESORA: { label: 'Mantenimiento de impresora', Component: MantenimientoImpresoraForm },
  INSTALACION_PROGRAMAS: { label: 'Instalación de programas', Component: InstalacionProgramasForm },
  INSTALACION_LICENCIAS: { label: 'Instalación de licencias', Component: InstalacionLicenciasForm },
  DIAGNOSTICO: { label: 'Diagnóstico', Component: DiagnosticoForm },
  OTRO: { label: 'Otro servicio', Component: OtroServicioForm },
};
