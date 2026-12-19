import { API_ROUTES } from "../constants/api.routes";
import { Company } from "../types/companies.types";
import { apiRequest } from "./api";

export const getCompany = async (companyId: string) => {
  const response = await apiRequest(
    `${API_ROUTES.COMPANIES}/${companyId}`,
    "GET",
  );
  return { data: response.data as Company, error: response.error };
};

// Mudanza #7 (28-07): la cara PÚBLICA de la empresa (nombre, logo,
// colores, moneda) — para las páginas sin sesión (cotización pública y
// encuesta). La ficha completa quedó solo con sesión.
export const getCompanyPublic = async (companyId: string | number) => {
  const response = await apiRequest(
    `${API_ROUTES.COMPANIES}/public/${companyId}`,
    "GET",
  );
  return { data: response.data as Company, error: response.error };
};

export const updateCompany = async (
  name: Company["name"],
  logo_url?: Company["logo_url"],
  colors?: Company["colors"],
  notifications?: Company["notifications"],
  extras?: {
    tagline?: Company["tagline"];
    high_value_threshold?: Company["high_value_threshold"];
    // Migración 160: el % de abono para reservar la fecha.
    abono_reserva_pct?: number | null;
    // Migración 252: la hoja de condiciones de la cotización.
    condiciones_reserva?: Company["condiciones_reserva"];
    bank_details?: Company["bank_details"];
    // Marca de los correos de marketing (migraciones 95-96).
    banner_url?: Company["banner_url"];
    whatsapp?: Company["whatsapp"];
    instagram?: Company["instagram"];
    facebook?: Company["facebook"];
    sitio_web?: Company["sitio_web"];
    // Migración 255: el mínimo de personas del formulario público.
    minimo_personas_formulario?: Company["minimo_personas_formulario"];
    enlace_reservas?: Company["enlace_reservas"];
    enlace_carta?: Company["enlace_carta"];
  },
) => {
  const response = await apiRequest(`${API_ROUTES.COMPANIES}`, "PATCH", {
    name,
    logo_url,
    colors,
    notifications,
    ...(extras?.tagline !== undefined ? { tagline: extras.tagline } : {}),
    ...(extras?.high_value_threshold !== undefined
      ? { high_value_threshold: extras.high_value_threshold }
      : {}),
    ...(extras?.bank_details !== undefined
      ? { bank_details: extras.bank_details }
      : {}),
    ...(extras?.banner_url !== undefined
      ? { banner_url: extras.banner_url }
      : {}),
    ...(extras?.whatsapp !== undefined ? { whatsapp: extras.whatsapp } : {}),
    ...(extras?.instagram !== undefined ? { instagram: extras.instagram } : {}),
    ...(extras?.facebook !== undefined ? { facebook: extras.facebook } : {}),
    ...(extras?.sitio_web !== undefined ? { sitio_web: extras.sitio_web } : {}),
    ...(extras?.minimo_personas_formulario !== undefined
      ? { minimo_personas_formulario: extras.minimo_personas_formulario }
      : {}),
    ...(extras?.enlace_reservas !== undefined
      ? { enlace_reservas: extras.enlace_reservas }
      : {}),
    ...(extras?.enlace_carta !== undefined
      ? { enlace_carta: extras.enlace_carta }
      : {}),
    ...(extras?.abono_reserva_pct !== undefined
      ? { abono_reserva_pct: extras.abono_reserva_pct }
      : {}),
    ...(extras?.condiciones_reserva !== undefined
      ? { condiciones_reserva: extras.condiciones_reserva }
      : {}),
  });
  return { data: response };
};
