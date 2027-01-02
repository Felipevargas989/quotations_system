import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import Modal from "../../components/Modal";
import { toast } from "../../components/toast/Toast";
import {
  getApertura,
  guardarApertura,
  quitarApertura,
  type Apertura,
} from "../../services/contabilidad.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { montoDelLibro, saldoDelLibro } from "./libros";
import { CELDA, NUMERO, TITULO } from "./PiezasDeLibro";

// EL ASIENTO DE APERTURA (doc 29 §3.9, 02-01-2027), como el de Clay: los
// saldos del año que terminó, propuestos para revisar y después guardar.

const sumaDe = (a: Apertura, lado: "debe" | "haber") =>
  a.lineas.reduce((s, l) => s + Number(l[lado]), 0);

function Propuesta({ apertura }: { readonly apertura: Apertura }) {
  const debe = sumaDe(apertura, "debe");
  const haber = sumaDe(apertura, "haber");
  const cuadra = Math.abs(debe - haber) < 1;
  const Icono = cuadra ? CheckCircle2 : AlertTriangle;
  return (
    <>
      <p
        className={`mb-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
          cuadra ? "bg-green-50 text-green-900" : "bg-amber-50 text-amber-900"
        }`}
      >
        <Icono size={16} className="shrink-0" />
        {cuadra
          ? `Cuadra: $${saldoDelLibro(debe)} en cada lado.`
          : `No cuadra por $${saldoDelLibro(Math.abs(debe - haber))}: vuelve a cargar los libros.`}
      </p>
      {!apertura.cerrado && (
        <p className="mb-3 text-sm text-gray-600">
          {apertura.anio - 1} todavía tiene meses abiertos. Si cambia, la
          pantalla te avisa y lo guardas de nuevo.
        </p>
      )}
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
            {apertura.lineas.map((l) => (
              <tr key={`${l.codigo} ${l.detalle}`}>
                <td className={CELDA}>
                  <span className="tabular-nums text-gray-500">{l.codigo}</span>{" "}
                  {l.cuenta}
                  {l.detalle && (
                    <span className="block text-xs text-gray-500">
                      {l.detalle}
                    </span>
                  )}
                </td>
                <td className={`${CELDA} ${NUMERO}`}>
                  {montoDelLibro(l.debe)}
                </td>
                <td className={`${CELDA} ${NUMERO}`}>
                  {montoDelLibro(l.haber)}
                </td>
              </tr>
            ))}
            <tr className="bg-gray-50 font-semibold">
              <td className={CELDA}>Total</td>
              <td className={`${CELDA} ${NUMERO}`}>{saldoDelLibro(debe)}</td>
              <td className={`${CELDA} ${NUMERO}`}>{saldoDelLibro(haber)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function AsientoDeApertura({
  anio,
  onCerrar,
}: {
  readonly anio: number;
  readonly onCerrar: () => void;
}) {
  const cliente = useQueryClient();
  const [quitando, setQuitando] = useState(false);
  const { data, isError } = useQuery({
    queryKey: ["contabilidad", "apertura", anio],
    queryFn: () => getApertura(anio),
  });
  const cambio = useMutation({
    mutationFn: (que: "guardar" | "quitar") =>
      que === "guardar" ? guardarApertura(anio) : quitarApertura(anio),
    onSuccess: (apertura, que) => {
      cliente.setQueryData(["contabilidad", "apertura", anio], apertura);
      cliente.invalidateQueries({ queryKey: ["contabilidad"] });
      toast.success(
        que === "guardar"
          ? `Asiento de apertura ${anio} guardado.`
          : `Asiento de apertura ${anio} eliminado.`,
      );
      onCerrar();
    },
    onError: (e) => {
      cliente.invalidateQueries({ queryKey: ["contabilidad", "apertura"] });
      toast.error(humanizeApiError(e, "No se pudo cambiar la apertura."));
    },
  });
  const guardado = data?.guardado;
  const cuadra =
    !!data && Math.abs(sumaDe(data, "debe") - sumaDe(data, "haber")) < 1;

  return (
    <Modal
      titulo={`Asiento de Apertura al 01-01-${anio}`}
      subtitulo={`Asiento de apertura para el año ${anio}`}
      onCerrar={onCerrar}
      pie={
        data && (
          <>
            {guardado && (
              <div className="mr-auto">
                {quitando ? (
                  <ConfirmInline
                    question="¿Eliminar este asiento?"
                    busy={cambio.isPending}
                    onYes={() => cambio.mutate("quitar")}
                    onNo={() => setQuitando(false)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setQuitando(true)}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                  >
                    Eliminar
                  </button>
                )}
              </div>
            )}
            {guardado?.alDia ? (
              <span className="flex items-center gap-2 py-2 text-sm font-medium text-green-800">
                <CheckCircle2 size={16} /> Guardado
              </span>
            ) : (
              <button
                type="button"
                disabled={!cuadra || !data.lineas.length || cambio.isPending}
                onClick={() => cambio.mutate("guardar")}
                className="whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {cambio.isPending
                  ? "Guardando…"
                  : guardado
                    ? "Guardar de nuevo"
                    : "Guardar"}
              </button>
            )}
          </>
        )
      }
    >
      {isError && (
        <p className="text-sm text-gray-700">No se pudo cargar la apertura.</p>
      )}
      {!data && !isError && <p className="text-sm text-gray-600">Cargando…</p>}
      {data && <Propuesta apertura={data} />}
    </Modal>
  );
}
