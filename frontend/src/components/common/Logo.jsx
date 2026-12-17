// Logo de la empresa. Cada ubicación puede usar una imagen DISTINTA:
//   variant="login"    → VITE_LOGO_LOGIN_URL   (pantalla de inicio de sesión)
//   variant="sidebar"  → VITE_LOGO_SIDEBAR_URL (barra lateral, visible en todo el panel)
//
// Si una variable específica está vacía, se usa VITE_COMPANY_LOGO_URL como
// respaldo; y si esa tampoco está, se muestra un recuadro punteado con
// "LOGO" para dejar claro dónde va y que falta configurarlo.
const LOGO_URLS = {
  login: import.meta.env.VITE_LOGO_LOGIN_URL || '',
  sidebar: import.meta.env.VITE_LOGO_SIDEBAR_URL || '',
};
const FALLBACK_LOGO = import.meta.env.VITE_COMPANY_LOGO_URL || '';
const COMPANY_NAME = import.meta.env.VITE_COMPANY_NAME || 'TechService';

const SIZES = {
  sm: { box: 'h-9 w-9', text: 'text-[9px]' },
  md: { box: 'h-12 w-12', text: 'text-[10px]' },
  lg: { box: 'h-20 w-20', text: 'text-xs' },
  // Para logos horizontales/apaisados (encabezados sueltos)
  wide: { box: 'h-10 w-auto max-w-[180px]', text: 'text-xs' },
  // Versión grande para la pantalla de inicio de sesión
  login: { box: 'h-20 w-auto max-w-[260px]', text: 'text-sm' },
  // Ocupa TODO el ancho disponible del panel lateral; la altura se ajusta
  // sola según la proporción real de la imagen (con un tope razonable).
  panel: { box: 'w-full h-auto max-h-16', text: 'text-xs' },
};

export default function Logo({ variant = 'sidebar', size = 'md', className = '' }) {
  const { box, text } = SIZES[size] || SIZES.md;
  const url = LOGO_URLS[variant] || FALLBACK_LOGO;

  if (url) {
    return (
      <img
        src={url}
        alt={COMPANY_NAME}
        className={`${box} rounded-lg object-contain ${className}`}
      />
    );
  }

  // El placeholder necesita una altura explícita cuando el ancho es "full"
  // (w-full por sí solo no da altura al div punteado)
  const placeholderBox = size === 'panel' ? 'w-full h-14' : box;

  return (
    <div
      className={`flex ${placeholderBox} flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 text-gray-400 ${className}`}
      title={`Configura VITE_LOGO_${variant.toUpperCase()}_URL en frontend/.env para mostrar el logo aquí`}
    >
      <span className={`${text} font-medium leading-none`}>LOGO</span>
    </div>
  );
}
