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
import {
  cargarImpuestos,
  getImpuestos,
  LLAVE_DE_IMPUESTOS,
} from "../../services/impuestos.service";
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

function PorArchivo() {
  return (
    <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
      Por archivo
    </span>
  );
}

function CargarArchivo({
  nombre,
  ocupado,
  onArchivo,
}: {
  readonly nombre: string;
  readonly ocupado: boolean;
  readonly onArchivo: (archivo: File) => void;
}) {
  const archivo = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={archivo}
        type="file"
        accept=".json,application/json"
        aria-label={nombre}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onArchivo(f);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={ocupado}
        onClick={() => archivo.current?.click()}
        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        {ocupado ? "Cargando…" : "Cargar un archivo"}
      </button>
    </>
  );
}

function Bancos() {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: LLAVE_DEL_BANCO, queryFn: getBanco });
  const cargar = useMutation({
    mutationFn: cargarBanco,
    onSuccess: (r) => {
      toast.success(
        r.movimientos || r.facturas || r.solos
          ? `Cargado: ${r.movimientos} movimientos y ${r.facturas} facturas nuevas. ${r.solos} se cruzaron solos.`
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
      estado={<PorArchivo />}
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
      <CargarArchivo
        nombre="Archivo del banco"
        ocupado={cargar.isPending}
        onArchivo={cargar.mutate}
      />
    </Conexion>
  );
}

/** El registro de compras y ventas: de ahí sale el F29 (doc 29 §9). */
function Sii() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: LLAVE_DE_IMPUESTOS,
    queryFn: getImpuestos,
  });
  const cargar = useMutation({
    mutationFn: cargarImpuestos,
    onSuccess: (r) => {
      toast.success(
        r.meses === 1 ? "Cargado: 1 mes." : `Cargado: ${r.meses} meses.`,
      );
      return queryClient.invalidateQueries({ queryKey: LLAVE_DE_IMPUESTOS });
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo cargar el archivo.")),
  });
  const ultimo = data?.[data.length - 1]?.registroAl;
  return (
    <Conexion
      titulo="SII"
      detalle="Las compras y ventas registradas de cada mes, para calcular los impuestos."
      estado={<PorArchivo />}
    >
      {ultimo && (
        <p className="text-sm text-gray-600">Hasta el {fechaCorta(ultimo)}</p>
      )}
      <CargarArchivo
        nombre="Archivo del SII"
        ocupado={cargar.isPending}
        onArchivo={cargar.mutate}
      />
    </Conexion>
  );
}

export default function Conexiones() {
  const { company, permisos } = useAuth();
  const conFinanzas =
    permisos.includes("contabilidad") && tieneDerecho(company, "contabilidad");
  return (
    <div className="space-y-4">
      {conFinanzas && <Bancos />}
      {conFinanzas && <Sii />}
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
