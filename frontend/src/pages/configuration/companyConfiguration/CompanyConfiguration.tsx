import { useState, useEffect } from "react";
import { Coins, Landmark } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { NumberInput } from "../../../components/inputs";
import GruposChicosDelFormulario from "./GruposChicosDelFormulario";
import { gruposChicosDe } from "../../../utils/gruposChicos";
import { pctDeAbono } from "../../../utils/abonoParaReservar";
import { updateCompany } from "../../../services/companies.service";
import {
  uploadCompanyBanner,
  uploadCompanyLogo,
} from "../../../services/storage.service";
import {
  BankDetails,
  CondicionesDeLaReserva,
} from "../../../types/companies.types";
import { condicionesEscritas } from "../../../utils/hojaDeCondiciones";
import EditorDeCondiciones from "./EditorDeCondiciones";

const SIN_CONDICIONES: CondicionesDeLaReserva = { puntos: [], cierre: null };

/** El % guardado (llega como texto, "30.00") como texto de la caja. */
const abonoComoTexto = (v: unknown) => {
  const pct = pctDeAbono(v);
  return pct === null ? "" : String(pct);
};

export default function CompanyConfiguration() {
  const { company, loadUserProfile } = useAuth();

  const [name, setName] = useState(company?.name || "");
  // Subtítulo de marca y datos de cobro (migración 46): los usan los
  // correos al cliente y el portal de pagos.
  const [tagline, setTagline] = useState(company?.tagline || "");
  const [bank, setBank] = useState<BankDetails>(company?.bank_details || {});
  // Umbral de alto valor (migración 60): 💎 en el tablero. Vacío = sin marca.
  const [umbral, setUmbral] = useState(
    company?.high_value_threshold ? String(company.high_value_threshold) : "",
  );
  // Canales de la marca (migración 95): los correos de marketing los
  // llevan por defecto — botón de WhatsApp y redes en el pie. Vacío =
  // ese botón/enlace simplemente no aparece.
  // El abono para reservar la fecha (migración 160): vacío = no sale.
  const [abono, setAbono] = useState(
    abonoComoTexto(company?.abono_reserva_pct),
  );
  // La hoja de condiciones de la cotización (migración 252).
  const [condiciones, setCondiciones] = useState<CondicionesDeLaReserva>(
    company?.condiciones_reserva ?? SIN_CONDICIONES,
  );
  const [whatsapp, setWhatsapp] = useState(company?.whatsapp || "");
  const [instagram, setInstagram] = useState(company?.instagram || "");
  const [facebook, setFacebook] = useState(company?.facebook || "");
  const [sitioWeb, setSitioWeb] = useState(company?.sitio_web || "");
  // El mínimo de personas del formulario público (migración 255).
  const [gruposChicos, setGruposChicos] = useState(gruposChicosDe(company));
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(
    company?.logo_url || null,
  );
  // Banner de correos (migración 96): imagen ancha que reemplaza el
  // encabezado del correo de marketing cuando existe.
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(
    company?.banner_url || null,
  );
  const [bannerQuitado, setBannerQuitado] = useState(false);
  const [primaryColor, setPrimaryColor] = useState(
    company?.colors?.primary || "#667eea",
  );
  const [secondaryColor, setSecondaryColor] = useState(
    company?.colors?.secondary || "#059669",
  );
  const [isLoading, setIsLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Update local state when auth context changes
  useEffect(() => {
    setName(company?.name || "");
    setTagline(company?.tagline || "");
    setBank(company?.bank_details || {});
    setUmbral(
      company?.high_value_threshold ? String(company.high_value_threshold) : "",
    );
    setAbono(abonoComoTexto(company?.abono_reserva_pct));
    setCondiciones(company?.condiciones_reserva ?? SIN_CONDICIONES);
    setWhatsapp(company?.whatsapp || "");
    setInstagram(company?.instagram || "");
    setFacebook(company?.facebook || "");
    setSitioWeb(company?.sitio_web || "");
    setGruposChicos(gruposChicosDe(company));
    setLogoPreview(company?.logo_url || null);
    setBannerPreview(company?.banner_url || null);
    setBannerQuitado(false);
    setPrimaryColor(company?.colors?.primary || "#667eea");
    setSecondaryColor(company?.colors?.secondary || "#059669");
  }, [company]);

  // La misma validación para logo y banner: tipo y peso.
  const validarImagen = (file: File): string | null => {
    const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return "Tipo de archivo no válido. Solo se permiten imágenes (JPG, PNG, WebP)";
    }
    if (file.size > 5 * 1024 * 1024) {
      return "El archivo es demasiado grande. Máximo 5MB";
    }
    return null;
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const error = validarImagen(file);
    if (error) {
      setErrorMessage(error);
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
    setErrorMessage("");
  };

  const handleBannerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const error = validarImagen(file);
    if (error) {
      setErrorMessage(error);
      return;
    }
    setBannerFile(file);
    setBannerPreview(URL.createObjectURL(file));
    setBannerQuitado(false);
    setErrorMessage("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage("");
    setSuccessMessage("");

    // Validate colors
    if (!primaryColor || !secondaryColor) {
      setErrorMessage("Ambos colores (primario y secundario) son requeridos");
      setIsLoading(false);
      return;
    }

    try {
      let logoUrl = company?.logo_url;

      // Upload logo if a new file is selected
      if (logoFile && company?.id) {
        const uploadResult = await uploadCompanyLogo(
          company?.id.toString(),
          logoFile,
        );
        if (uploadResult.success && uploadResult.url) {
          logoUrl = uploadResult.url;
        } else {
          throw new Error(uploadResult.error || "Error al subir el logo");
        }
      }

      // El banner: sube si hay archivo nuevo; null si lo quitó.
      let bannerUrl = bannerQuitado ? null : (company?.banner_url ?? null);
      if (bannerFile && company?.id) {
        const subida = await uploadCompanyBanner(
          company.id.toString(),
          bannerFile,
        );
        if (subida.success && subida.url) {
          bannerUrl = subida.url;
        } else {
          throw new Error(subida.error || "Error al subir el banner");
        }
      }

      // Prepare colors object
      const colors = {
        primary: primaryColor,
        secondary: secondaryColor,
      };

      // Update company name, logo URL, colors, tagline and bank data
      await updateCompany(name, logoUrl || undefined, colors, undefined, {
        tagline: tagline.trim() || null,
        bank_details: bank,
        high_value_threshold: umbral.trim() ? Number(umbral) : null,
        abono_reserva_pct: abono.trim() ? Number(abono) : null,
        condiciones_reserva: condicionesEscritas(condiciones),
        whatsapp: whatsapp.trim() || null,
        instagram: instagram.trim() || null,
        facebook: facebook.trim() || null,
        sitio_web: sitioWeb.trim() || null,
        minimo_personas_formulario: gruposChicos.minimo.trim()
          ? Number(gruposChicos.minimo)
          : null,
        enlace_reservas: gruposChicos.reservas.trim() || null,
        enlace_carta: gruposChicos.carta.trim() || null,
        banner_url: bannerUrl,
      });

      // Refresh user profile to get updated data
      await loadUserProfile();

      setSuccessMessage("Información de la empresa actualizada exitosamente");
      setLogoFile(null);
      setBannerFile(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Error al actualizar la empresa",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6">Configuración de la Empresa</h1>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Company Name */}
        <div>
          <label
            htmlFor="companyName"
            className="block text-sm font-medium text-gray-700 mb-2"
          >
            Nombre de la Empresa
          </label>
          <input
            type="text"
            id="companyName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        {/* Subtítulo de marca */}
        <div>
          <label
            htmlFor="companyTagline"
            className="block text-sm font-medium text-gray-700 mb-2"
          >
            Subtítulo de la empresa
          </label>
          <input
            type="text"
            id="companyTagline"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            maxLength={60}
            placeholder="Ej: Eventos & Banquetería"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="mt-1 text-sm text-gray-500">
            Aparece bajo el nombre en los correos que reciben tus clientes
          </p>
        </div>

        {/* Canales de la marca (migración 95): los correos de marketing
            los llevan por defecto. Vacío = no aparece. */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Canales de contacto (correos de marketing)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              maxLength={20}
              placeholder="WhatsApp (ej: +56 9 8765 4321)"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="text"
              value={sitioWeb}
              onChange={(e) => setSitioWeb(e.target.value)}
              maxLength={200}
              placeholder="Sitio web (ej: valledelsolquillon.cl)"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="text"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              maxLength={200}
              placeholder="Instagram (link del perfil)"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="text"
              value={facebook}
              onChange={(e) => setFacebook(e.target.value)}
              maxLength={200}
              placeholder="Facebook (link de la página)"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Van por defecto en tus correos de marketing: botón de WhatsApp (el
            link abreviado se genera solo) y los enlaces en el pie. El que dejes
            vacío no aparece.
          </p>
        </div>

        {/* Company Currency (Read-only) */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            <Coins className="inline w-4 h-4 mr-2" />
            Moneda
          </label>
          <p className="text-gray-900 text-base">
            {company?.currency || "N/A"}
          </p>
          <p className="mt-1 text-sm text-gray-500">
            La moneda se establece al crear la cuenta y no puede ser modificada
          </p>
        </div>

        {/* Company Logo */}
        <div>
          <label
            htmlFor="companyLogo"
            className="block text-sm font-medium text-gray-700 mb-2"
          >
            Logo de la Empresa
          </label>

          {logoPreview && (
            <div className="mb-4">
              <img
                src={logoPreview}
                alt="Company Logo Preview"
                className="w-32 h-32 object-contain border border-gray-300 rounded-md"
              />
            </div>
          )}

          <input
            id="companyLogo"
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp"
            onChange={handleLogoChange}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="mt-1 text-sm text-gray-500">
            Formatos permitidos: JPG, PNG, WebP. Tamaño máximo: 5MB
          </p>
        </div>

        {/* Banner de correos (migración 96) */}
        <div>
          <label
            htmlFor="companyBanner"
            className="block text-sm font-medium text-gray-700 mb-2"
          >
            Banner de correos (optativo)
          </label>
          {bannerPreview && !bannerQuitado && (
            <div className="mb-3 relative">
              <img
                src={bannerPreview}
                alt="Vista previa del banner"
                className="w-full max-h-40 object-contain border border-gray-300 rounded-md bg-gray-50"
              />
              <button
                type="button"
                onClick={() => {
                  setBannerQuitado(true);
                  setBannerFile(null);
                  setBannerPreview(null);
                }}
                className="absolute top-2 right-2 px-2 py-1 text-xs bg-white/90 border border-gray-300 rounded-md text-gray-600 hover:text-red-600 hover:border-red-300"
              >
                Quitar banner
              </button>
            </div>
          )}
          <input
            id="companyBanner"
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp"
            onChange={handleBannerChange}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="mt-1 text-sm text-gray-500">
            Imagen ancha con tu marca (ideal ~1200×300). Cuando existe,
            reemplaza el encabezado de los correos de marketing — y por ser
            imagen se ve idéntica en modo claro y oscuro.
          </p>
        </div>

        {/* Brand Colors */}
        <div>
          <div className="block text-sm font-medium text-gray-700 mb-3">
            Colores de Marca
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Primary Color */}
            <div>
              <label
                htmlFor="primaryColor"
                className="block text-sm font-medium text-gray-600 mb-2"
              >
                Color Primario
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="primaryColor"
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-12 w-20 border border-gray-300 rounded-md cursor-pointer"
                  required
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                  placeholder="#667eea"
                  pattern="^#[0-9A-Fa-f]{6}$"
                  required
                />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Usado en encabezados y elementos principales
              </p>
            </div>

            {/* Secondary Color */}
            <div>
              <label
                htmlFor="secondaryColor"
                className="block text-sm font-medium text-gray-600 mb-2"
              >
                Color Secundario
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="secondaryColor"
                  type="color"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="h-12 w-20 border border-gray-300 rounded-md cursor-pointer"
                  required
                />
                <input
                  type="text"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                  placeholder="#059669"
                  pattern="^#[0-9A-Fa-f]{6}$"
                  required
                />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Usado en secciones de servicios y detalles
              </p>
            </div>
          </div>
          <p className="mt-3 text-sm text-gray-500">
            Estos colores se aplicarán automáticamente en las cotizaciones
            generadas en PDF
          </p>
        </div>

        {/* Datos de cobro */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            <Landmark className="inline w-4 h-4 mr-2" />
            Datos de cobro
          </label>
          <p className="text-sm text-gray-500 mb-3">
            Aparecen en los recordatorios de pago que reciben tus clientes y en
            su portal de pagos
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(
              [
                ["titular", "Titular de la cuenta", "Valle del Sol SpA"],
                ["rut", "RUT del titular", "76.123.456-7"],
                ["banco", "Banco", "Banco Estado"],
                ["tipo_cuenta", "Tipo de cuenta", "Cuenta Corriente"],
                ["numero", "Número de cuenta", "123456789"],
                [
                  "correo_pagos",
                  "Correo para comprobantes",
                  "pagos@tuempresa.cl",
                ],
              ] as const
            ).map(([campo, etiqueta, ejemplo]) => (
              <div key={campo}>
                <label
                  htmlFor={`bank-${campo}`}
                  className="block text-xs font-medium text-gray-600 mb-1"
                >
                  {etiqueta}
                </label>
                <input
                  type="text"
                  id={`bank-${campo}`}
                  value={bank[campo] || ""}
                  onChange={(e) =>
                    setBank((p) => ({ ...p, [campo]: e.target.value }))
                  }
                  placeholder={ejemplo}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Messages */}
        {successMessage && (
          <div className="p-3 bg-green-100 text-green-700 rounded-md">
            {successMessage}
          </div>
        )}

        {errorMessage && (
          <div className="p-3 bg-red-100 text-red-700 rounded-md">
            {errorMessage}
          </div>
        )}

        {/* Submit Button */}
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700">
            ⭐ Umbral de cotización de alto valor (CLP)
          </label>
          {/* La caja numérica de la casa: puntos de miles
                automáticos (pedido de Felipe 04-08). */}
          <NumberInput
            name="high_value_threshold"
            value={umbral ? Number(umbral) : undefined}
            onChange={(value) => setUmbral(value ? String(value) : "")}
            min={0}
            formatThousands={true}
            placeholder="Ej: 1.000.000 — vacío = sin marca"
          />
          <p className="text-xs text-gray-500">
            Las cotizaciones del tablero con monto igual o superior se destacan
            con borde dorado y estrella.
          </p>
        </div>

        {/* EL ABONO PARA RESERVAR LA FECHA (Felipe, 22-10-2026). */}
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700">
            Abono para reservar la fecha (%)
          </label>
          <NumberInput
            name="abono_reserva_pct"
            value={abono ? Number(abono) : undefined}
            onChange={(value) => setAbono(value ? String(value) : "")}
            min={0}
            max={100}
            placeholder="Ej: 30 — vacío = no sale en la cotización"
          />
          <p className="text-xs text-gray-500">
            Bajo el total de cada cotización sale «La fecha queda reservada solo
            al recibir el abono del X%: $Y», calculado sobre el total con IVA,
            sin la propina sugerida.
          </p>
        </div>

        {/* GRUPOS CHICOS EN EL FORMULARIO PÚBLICO (Felipe, 19-12-2026). */}
        <GruposChicosDelFormulario
          valor={gruposChicos}
          onChange={setGruposChicos}
        />

        {/* LAS CONDICIONES DE LA RESERVA (Felipe, 16-12-2026). */}
        <EditorDeCondiciones valor={condiciones} onChange={setCondiciones} />

        <div className="flex gap-4">
          <button
            type="submit"
            disabled={isLoading}
            className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? "Guardando..." : "Guardar Cambios"}
          </button>
        </div>
      </form>
    </div>
  );
}
