import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "../../components/toast/Toast";
import {
  cruzarMovimiento,
  dejarEnEspera,
  deshacerCruce,
  getBanco,
  LLAVE_DEL_BANCO,
  type MovimientoPendiente,
  type NuevoCruce,
} from "../../services/banco.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatMomento } from "../../utils/dates";
import PestanasDeFacturacion from "../facturacion/PestanasDeFacturacion";
import Cruzados from "./Cruzados";
import CruzarMovimiento from "./CruzarMovimiento";
import { conSigno, diaYMes, pesos } from "./textos";

// BANCO (doc 29 §8; Felipe, 01-01-2027, sobre la maqueta: *"veamos cómo queda
// esto en laboratorio"*). Lo que falta cruzar a la izquierda, primero lo que
// trae propuesta; a la derecha, con qué se cruza.

type Pestana = "revisar" | "cruzados";

const ordenar = (a: MovimientoPendiente, b: MovimientoPendiente) =>
  Number(a.en_espera) - Number(b.en_espera);

export default function BancoPage() {
  const queryClient = useQueryClient();
  const [pestana, setPestana] = useState<Pestana>("revisar");
  const [banco, setBanco] = useState<string | null>(null);
  const [elegido, setElegido] = useState<number | null>(null);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: LLAVE_DEL_BANCO,
    queryFn: getBanco,
  });
  const alDia = () =>
    queryClient.invalidateQueries({ queryKey: LLAVE_DEL_BANCO });
  const fallo = (que: string) => (e: unknown) => {
    toast.error(humanizeApiError(e, que));
    void alDia();
  };

  const cruzar = useMutation({
    mutationFn: ({ cruce }: { cruce: NuevoCruce; con: string }) =>
      cruzarMovimiento(cruce),
    onSuccess: (_, { con }) => {
      toast.success(`Cruzado con ${con}. Está en «Cruzados».`);
      return alDia();
    },
    onError: fallo("No se pudo cruzar."),
  });
  const deshacer = useMutation({
    mutationFn: deshacerCruce,
    onSuccess: () => {
      toast.success("Deshecho. Volvió a «Por revisar».");
      return alDia();
    },
    onError: fallo("No se pudo deshacer."),
  });
  const esperar = useMutation({
    mutationFn: (v: { id: number; en_espera: boolean }) =>
      dejarEnEspera(v.id, v.en_espera),
    onSuccess: alDia,
    onError: fallo("No se pudo guardar."),
  });
  const ocupado = cruzar.isPending || deshacer.isPending || esperar.isPending;

  if (isPending)
    return <p className="p-6 text-sm text-gray-600">Cargando el banco…</p>;
  if (isError)
    return (
      <div className="m-6 rounded-xl bg-white p-6 text-gray-700 shadow-sm">
        <p className="mb-3">No se pudo leer el banco.</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Intentar de nuevo
        </button>
      </div>
    );

  const { cuentas, pendientes } = data;
  const delBanco = (b: string | null) =>
    pendientes.filter((m) => !b || m.banco === b);
  const visibles = [...delBanco(banco)].sort(ordenar);
  const conPropuesta = visibles.filter((m) => m.propuesta);
  const sinPropuesta = visibles.filter((m) => !m.propuesta);
  const actual =
    visibles.find((m) => m.id === elegido) ??
    conPropuesta[0] ??
    sinPropuesta[0];
  const ultimoDia = cuentas.reduce(
    (u, c) => (c.saldo_al && c.saldo_al > u ? c.saldo_al : u),
    "",
  );

  const fila = (m: MovimientoPendiente) => (
    <button
      key={m.id}
      type="button"
      aria-pressed={actual?.id === m.id}
      onClick={() => setElegido(m.id)}
      className={`grid w-full grid-cols-[3rem_1fr_auto] gap-2 border-l-4 px-2 py-2.5 text-left text-sm ${
        actual?.id === m.id
          ? "border-blue-600 bg-blue-50"
          : "border-transparent hover:bg-gray-50"
      }`}
    >
      <span className="text-gray-600">{diaYMes(m.fecha)}</span>
      <span className="min-w-0">
        <span className="block truncate font-medium text-gray-900">
          {m.glosa}
        </span>
        <span className="text-gray-600">{m.banco}</span>
        {m.en_espera && (
          <span className="ml-2 whitespace-nowrap rounded-full bg-blue-100 px-2 text-xs font-semibold text-blue-800">
            Espera factura
          </span>
        )}
      </span>
      <span className="whitespace-nowrap text-right">
        <span
          className={`font-semibold ${m.monto > 0 ? "text-blue-700" : "text-gray-900"}`}
        >
          {conSigno(m.monto)}
        </span>
        {m.falta !== Math.abs(m.monto) && (
          <span className="block text-xs text-amber-800">
            faltan {pesos(m.falta)}
          </span>
        )}
      </span>
    </button>
  );
  const bloque = (
    titulo: string,
    filas: MovimientoPendiente[],
    color: string,
  ) =>
    filas.length > 0 && (
      <div>
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-gray-900">
          {titulo}
          <span className={`rounded-full px-2 text-xs font-semibold ${color}`}>
            {filas.length}
          </span>
        </h2>
        <div className="divide-y divide-gray-100">{filas.map(fila)}</div>
      </div>
    );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Banco</h1>
        <p className="text-sm text-gray-600">
          Cada movimiento con su documento.
          {cuentas[0] &&
            ` Leído el ${formatMomento(cuentas[0].leido_en, "diaMes")}.`}
        </p>
      </div>

      {cuentas.length === 0 ? (
        <div className="rounded-xl bg-white p-6 text-gray-700 shadow-sm">
          <p>
            Todavía no hay movimientos del banco. Se cargan en{" "}
            <Link
              to="/company-configuration?tab=conexiones"
              className="font-medium text-blue-700 hover:underline"
            >
              Mi empresa, Conexiones
            </Link>
            .
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                banco: null,
                titulo: "Todos los bancos",
                saldo: cuentas.reduce((s, c) => s + c.saldo, 0),
              },
              ...cuentas.map((c) => ({ ...c, titulo: c.banco })),
            ].map((c) => (
              <button
                key={c.titulo}
                type="button"
                aria-pressed={banco === c.banco}
                onClick={() => setBanco(c.banco)}
                className={`rounded-xl bg-white p-4 text-left shadow-sm hover:bg-gray-50 ${banco === c.banco ? "ring-2 ring-blue-500" : ""}`}
              >
                <span className="block text-sm text-gray-700">{c.titulo}</span>
                <span className="block whitespace-nowrap text-xl font-bold text-blue-700 sm:text-2xl">
                  {pesos(c.saldo)}
                </span>
                <span className="text-xs text-gray-600">
                  {delBanco(c.banco).length} por revisar
                </span>
              </button>
            ))}
          </div>

          <PestanasDeFacturacion<Pestana>
            pestanas={[
              {
                key: "revisar",
                label: "Por revisar",
                pendientes: delBanco(banco).length,
              },
              { key: "cruzados", label: "Cruzados" },
            ]}
            valor={pestana}
            onCambio={setPestana}
          />

          {pestana === "cruzados" ? (
            <Cruzados
              banco={banco}
              ultimo={ultimoDia.slice(0, 7) || undefined}
              ocupado={ocupado}
              onDeshacer={(g) => deshacer.mutate(g)}
            />
          ) : !actual ? (
            <div className="rounded-xl bg-white p-6 text-gray-700 shadow-sm">
              <b>Todo cruzado.</b> No queda nada por revisar
              {banco ? ` en ${banco}` : ""}.
            </div>
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
              <section className="order-2 space-y-5 rounded-xl bg-white p-4 shadow-sm lg:order-1">
                {bloque(
                  "Con propuesta",
                  conPropuesta,
                  "bg-green-100 text-green-800",
                )}
                {bloque(
                  "Falta saber qué es",
                  sinPropuesta,
                  "bg-amber-100 text-amber-800",
                )}
              </section>
              <section className="order-1 rounded-xl bg-white p-4 shadow-sm lg:sticky lg:top-4 lg:order-2">
                <CruzarMovimiento
                  key={actual.id}
                  movimiento={actual}
                  ocupado={ocupado}
                  onCruzar={(cruce, con) => cruzar.mutate({ cruce, con })}
                  onEsperar={(en_espera) =>
                    esperar.mutate({ id: actual.id, en_espera })
                  }
                />
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
