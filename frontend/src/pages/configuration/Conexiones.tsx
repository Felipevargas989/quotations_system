import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, type ReactNode } from "react";
import { toast } from "../../components/toast/Toast";
import { useAuth } from "../../contexts/AuthContext";
import { tieneDerecho } from "../../constants/permissions";
import {
  cargarBanco,
  getBanco,
  LLAVE_DEL_BANCO,
} from "../../services/banco.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatMomento } from "../../utils/dates";
import { fechaCorta } from "../../utils/ordenesDeCompra";
import ProbarLaConexion from "../facturacion/ProbarLaConexion";

// MI EMPRESA → CONEXIONES (doc 29 §8.5; Felipe, 01-01-2027: *"conexiones
// debería estar en la configuración de la empresa"*). De dónde lee Eventia
// cada cosa. Ninguna clave se escribe ni se muestra acá.

function Conexion({
  titulo,
  detalle,
  estado,
  children,
}: {
  readonly titulo: string;
  readonly detalle: string;
  readonly estado?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section className="space-y-2 rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-gray-900">{titulo}</h3>
          <p className="text-sm text-gray-600">{detalle}</p>
        </div>
        {estado}
      </div>
      {children}
    </section>
  );
}

function Bancos() {
  const queryClient = useQueryClient();
  const archivo = useRef<HTMLInputElement>(null);
  const { data } = useQuery({ queryKey: LLAVE_DEL_BANCO, queryFn: getBanco });
  const cargar = useMutation({
    mutationFn: cargarBanco,
    onSuccess: (r) => {
      toast.success(
        r.movimientos || r.facturas
          ? `Cargado: ${r.movimientos} movimientos y ${r.facturas} facturas nuevas.`
          : "El archivo no trae nada nuevo.",
      );
      return queryClient.invalidateQueries({ queryKey: LLAVE_DEL_BANCO });
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo cargar el archivo.")),
  });
  const cuentas = data?.cuentas ?? [];
  return (
    <Conexion
      titulo="Bancos"
      detalle="Los movimientos y el saldo de cada cuenta."
      estado={
        <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
          Por archivo
        </span>
      }
    >
      {cuentas.length > 0 && (
        <ul className="divide-y divide-gray-100 text-sm">
          {cuentas.map((c) => (
            <li key={c.banco} className="flex justify-between gap-3 py-1.5">
              <span className="text-gray-900">{c.banco}</span>
              <span className="text-gray-600">
                {c.saldo_al ? `Hasta el ${fechaCorta(c.saldo_al)}` : ""} ·
                cargado el {formatMomento(c.leido_en, "diaMes")}
              </span>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={archivo}
        type="file"
        accept=".json,application/json"
        aria-label="Archivo del banco"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) cargar.mutate(f);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={cargar.isPending}
        onClick={() => archivo.current?.click()}
        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        {cargar.isPending ? "Cargando…" : "Cargar un archivo"}
      </button>
    </Conexion>
  );
}

export default function Conexiones() {
  const { company, permisos } = useAuth();
  const conBanco =
    permisos.includes("contabilidad") && tieneDerecho(company, "contabilidad");
  return (
    <div className="space-y-4">
      {conBanco && <Bancos />}
      <Conexion
        titulo="facturacion.cl"
        detalle="Emite nuestras facturas y boletas, y trae del SII las que nos hacen los proveedores."
      >
        <ProbarLaConexion que="conexion" />
      </Conexion>
      <Conexion
        titulo="Folios"
        detalle="Cuántos quedan de cada documento. Los nuevos se piden en facturacion.cl."
      >
        <ProbarLaConexion que="folios" />
      </Conexion>
    </div>
  );
}
