import type { ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import { getAsiento } from "../../services/contabilidad.service";
import { humanizeApiError } from "../../utils/apiErrors";
import {
  POR_PAGINA,
  contraparteDelLibro,
  fechaDelLibro,
  montoDelLibro,
  nombreDelTipo,
  queSeVe,
  rutDelLibro,
} from "./libros";

// Lo que comparten el Libro Mayor y el Libro Diario (doc 29 §3.6).

export const TITULO =
  "whitespace-nowrap bg-gray-50 px-3 py-2 text-left text-sm font-medium text-gray-600";
export const CELDA =
  "whitespace-nowrap border-t border-gray-100 px-3 py-2 text-sm text-gray-800";
export const NUMERO = "text-right tabular-nums";

export function Buscador({
  texto,
  onTexto,
  ejemplo = "RUT, nombre o número",
}: {
  readonly texto: string;
  readonly onTexto: (t: string) => void;
  readonly ejemplo?: string;
}) {
  return (
    <div className="relative w-full sm:w-72">
      <Search
        size={16}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
      />
      <input
        type="search"
        value={texto}
        maxLength={120}
        onChange={(e) => onTexto(e.target.value)}
        placeholder={ejemplo}
        aria-label="Buscar en el libro"
        className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
    </div>
  );
}

export function BotonDescargar({
  descargar,
}: {
  readonly descargar: () => Promise<void>;
}) {
  const baja = useMutation({
    mutationFn: descargar,
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo descargar el libro.")),
  });
  return (
    <button
      type="button"
      disabled={baja.isPending}
      onClick={() => baja.mutate()}
      className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
    >
      <Download size={16} />
      {baja.isPending ? "Descargando…" : "Descargar"}
    </button>
  );
}

export function Paginas({
  pagina,
  total,
  onPagina,
}: {
  readonly pagina: number;
  readonly total: number;
  readonly onPagina: (p: number) => void;
}) {
  const ultima = Math.max(0, Math.ceil(total / POR_PAGINA) - 1);
  const clase =
    "rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-30";
  return (
    <div className="flex items-center gap-1 whitespace-nowrap text-sm text-gray-600">
      {queSeVe(pagina, total)}
      <button
        type="button"
        aria-label="Página anterior"
        disabled={pagina === 0}
        onClick={() => onPagina(pagina - 1)}
        className={clase}
      >
        <ChevronLeft size={18} />
      </button>
      <button
        type="button"
        aria-label="Página siguiente"
        disabled={pagina >= ultima}
        onClick={() => onPagina(pagina + 1)}
        className={clase}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

/** El número del asiento: al tocarlo se abre entero. */
export function NumeroDeAsiento({
  numero,
  onAbrir,
}: {
  readonly numero: number | null;
  readonly onAbrir: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="font-medium text-blue-700 hover:underline"
    >
      {numero ?? "Ver"}
    </button>
  );
}

/** El nombre de una cuenta: al tocarlo se va a su Mayor. */
export function CuentaDelAsiento({
  codigo,
  nombre,
  onCuenta,
}: {
  readonly codigo: string;
  readonly nombre: string;
  readonly onCuenta: (codigo: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onCuenta(codigo)}
      className="text-left text-blue-700 hover:underline"
    >
      <span className="tabular-nums">{codigo}</span> {nombre}
    </button>
  );
}

function Dato({
  nombre,
  children,
}: {
  readonly nombre: string;
  readonly children: ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{nombre}</dt>
      <dd className="text-sm text-gray-900">{children || "–"}</dd>
    </div>
  );
}

export function VerAsiento({
  id,
  onCuenta,
  onCerrar,
}: {
  readonly id: string;
  readonly onCuenta: (codigo: string) => void;
  readonly onCerrar: () => void;
}) {
  const { data, isError } = useQuery({
    queryKey: ["contabilidad", "asiento", id],
    queryFn: () => getAsiento(id),
  });
  const total = (data?.lineas ?? []).reduce((s, l) => s + Number(l.debe), 0);
  return (
    <Modal
      titulo={data ? `Asiento N° ${data.numero ?? ""}` : "Asiento"}
      subtitulo={data && nombreDelTipo(data.tipo)}
      onCerrar={onCerrar}
    >
      {isError && (
        <p className="p-4 text-sm text-gray-700">
          No se pudo abrir el asiento.
        </p>
      )}
      {!data && !isError && (
        <p className="p-4 text-sm text-gray-600">Cargando…</p>
      )}
      {data && (
        <div className="space-y-4 p-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Dato nombre="Fecha">{fechaDelLibro(data.fecha)}</Dato>
            <Dato nombre="Documento">{data.glosa}</Dato>
            <Dato nombre="Contraparte">{contraparteDelLibro(data)}</Dato>
            <Dato nombre="RUT">{rutDelLibro(data.rut)}</Dato>
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className={TITULO}>Cuenta</th>
                  <th className={`${TITULO} ${NUMERO}`}>Débito</th>
                  <th className={`${TITULO} ${NUMERO}`}>Crédito</th>
                </tr>
              </thead>
              <tbody>
                {data.lineas.map((l, i) => (
                  <tr key={i}>
                    <td className={CELDA}>
                      <CuentaDelAsiento
                        codigo={l.codigo}
                        nombre={l.cuenta}
                        onCuenta={onCuenta}
                      />
                    </td>
                    <td className={`${CELDA} ${NUMERO}`}>
                      {montoDelLibro(l.debe)}
                    </td>
                    <td className={`${CELDA} ${NUMERO}`}>
                      {montoDelLibro(l.haber)}
                    </td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className={CELDA}>Total</td>
                  <td className={`${CELDA} ${NUMERO}`}>
                    {montoDelLibro(total)}
                  </td>
                  <td className={`${CELDA} ${NUMERO}`}>
                    {montoDelLibro(
                      data.lineas.reduce((s, l) => s + Number(l.haber), 0),
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
