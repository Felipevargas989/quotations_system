import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { NumberInput } from "../../components/inputs";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import { updateCompany } from "../../services/companies.service";
import { gruposChicosDe } from "../../utils/gruposChicos";

/** El mínimo de personas del formulario público y los dos botones de su
 *  aviso (migración 255, Felipe, 19-12-2026: «el piso es 10»). Vive en
 *  Mi empresa → Formulario web, con su propio «Guardar». Vacío = sin
 *  mínimo: el formulario funciona como siempre. */
export default function GruposChicosDelFormulario() {
  const { company, loadUserProfile } = useAuth();
  const [valor, setValor] = useState(gruposChicosDe(company));
  const [guardando, setGuardando] = useState(false);
  useEffect(() => setValor(gruposChicosDe(company)), [company]);

  const guardar = async () => {
    if (!company) return;
    setGuardando(true);
    try {
      await updateCompany(company.name, undefined, undefined, undefined, {
        minimo_personas_formulario: valor.minimo.trim()
          ? Number(valor.minimo)
          : null,
        enlace_reservas: valor.reservas.trim() || null,
        enlace_carta: valor.carta.trim() || null,
      });
      await loadUserProfile();
      toast.success("Guardado. El formulario ya lo aplica.");
    } catch {
      toast.error("No se pudo guardar. Inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  const caja =
    "w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500";
  return (
    <div className="max-w-2xl space-y-4 rounded-lg bg-white p-6 shadow">
      <div className="flex items-center gap-2">
        <Users className="h-6 w-6 text-amber-600" />
        <h2 className="text-xl font-bold text-gray-900">Grupos chicos</h2>
      </div>
      <p className="text-sm text-gray-600">
        Si piden para menos personas (adultos y niños), el formulario no envía y
        muestra «Cotizamos eventos desde N personas» con los botones «Reservar
        cabaña» y «Ver la carta». El enlace que dejes vacío no sale.
      </p>
      <div className="space-y-1">
        <label className="block text-sm font-medium text-gray-700">
          Mínimo de personas
        </label>
        <NumberInput
          name="minimo_personas_formulario"
          value={valor.minimo ? Number(valor.minimo) : undefined}
          onChange={(v) => setValor({ ...valor, minimo: v ? String(v) : "" })}
          min={2}
          max={1000}
          placeholder="Ej: 10 — vacío = sin mínimo"
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700">
            Enlace para reservar cabaña
          </label>
          <input
            type="text"
            value={valor.reservas}
            onChange={(e) => setValor({ ...valor, reservas: e.target.value })}
            maxLength={300}
            placeholder="https://…"
            className={caja}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700">
            Enlace de la carta
          </label>
          <input
            type="text"
            value={valor.carta}
            onChange={(e) => setValor({ ...valor, carta: e.target.value })}
            maxLength={300}
            placeholder="https://…"
            className={caja}
          />
        </div>
      </div>
      <button
        type="button"
        onClick={guardar}
        disabled={guardando || !company}
        className="rounded-md bg-blue-600 px-6 py-2 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
      >
        {guardando ? "Guardando..." : "Guardar"}
      </button>
    </div>
  );
}
