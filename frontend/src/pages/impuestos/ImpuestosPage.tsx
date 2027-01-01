import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  getImpuestos,
  LLAVE_DE_IMPUESTOS,
  type MesDeImpuestos,
} from "../../services/impuestos.service";
import { fechaCorta } from "../../utils/ordenesDeCompra";
import SelectorDeMes from "../banco/SelectorDeMes";
import { nombreDelMes, pesos } from "../banco/textos";
import DeDondeSale from "./DeDondeSale";

// IMPUESTOS (doc 29 §9): el F29 de cada mes, calculado con lo que está en el
// SII y comparado con lo que se presentó. Desde acá no se presenta ni se paga.

const ESTADOS = {
  declarado: ["Declarado", "bg-green-100 text-green-800"],
  pagado: ["Pagado", "bg-green-100 text-green-800"],
  por_declarar: ["Por declarar", "bg-amber-100 text-amber-800"],
} as const;

function Tarjeta({
  titulo,
  valor,
  nota,
  color = "text-gray-900",
}: {
  readonly titulo: string;
  readonly valor: string;
  readonly nota?: string;
  readonly color?: string;
}) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm">
      <p className="text-sm text-gray-700">{titulo}</p>
      <p className={`whitespace-nowrap text-xl font-bold sm:text-2xl ${color}`}>
        {valor}
      </p>
      {nota && <p className="text-xs text-gray-600">{nota}</p>}
    </div>
  );
}

/** Lo que hay que mirar antes de presentar. */
function Avisos({
  mes,
  meses,
}: {
  readonly mes: MesDeImpuestos;
  readonly meses: readonly MesDeImpuestos[];
}) {
  const salto = meses
    .filter((m) => m.saldoSinUsar > 0 && m.mes <= mes.mes)
    .pop();
  const avisos: { clave: string; titulo: string; texto: string }[] = [];
  if (salto)
    avisos.push({
      clave: "saldo",
      titulo: `${nombreDelMes(salto.mes)} no usó ${pesos(salto.saldoSinUsar)} de saldo a favor`,
      texto:
        mes.estado === "por_declarar" && mes.siSeCorrige
          ? `Si el contador confirma que se puede corregir, este mes bajaría de ${pesos(mes.total)} a ${pesos(mes.siSeCorrige.total)}, y quedarían ${pesos(mes.siSeCorrige.saldoSiguiente)} a favor.`
          : "El F29 presentado partió sin el saldo que venía del mes anterior. Hay que revisarlo con el contador.",
    });
  const sin = mes.documentos.sinAceptar.reduce((s, r) => s + r.n, 0);
  if (sin && mes.estado === "por_declarar")
    avisos.push({
      clave: "aceptar",
      titulo: sin === 1 ? "1 compra sin aceptar" : `${sin} compras sin aceptar`,
      texto: "Todavía no cuenta en el registro del SII.",
    });
  if (!avisos.length) return null;
  return (
    <div className="space-y-2">
      {avisos.map((a) => (
        <div
          key={a.clave}
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm"
        >
          <p className="font-semibold text-amber-900 first-letter:uppercase">
            {a.titulo}
          </p>
          <p className="text-gray-800">{a.texto}</p>
        </div>
      ))}
    </div>
  );
}

function LosMeses({
  meses,
  elegido,
  onElegir,
}: {
  readonly meses: readonly MesDeImpuestos[];
  readonly elegido: string;
  readonly onElegir: (mes: string) => void;
}) {
  return (
    <section className="rounded-xl bg-white p-4 shadow-sm">
      <h2 className="mb-2 text-base font-semibold text-gray-900">Mes a mes</h2>
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm">
          <thead>
            <tr className="bg-gray-50 text-left text-gray-600">
              <th className="px-2 py-2 font-medium">Mes</th>
              <th className="px-2 py-2 text-right font-medium">Calculado</th>
              <th className="px-2 py-2 text-right font-medium">Presentado</th>
              <th className="px-2 py-2 text-right font-medium">A favor</th>
              <th className="px-2 py-2 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {[...meses].reverse().map((m) => {
              const [texto, color] = ESTADOS[m.estado];
              return (
                <tr
                  key={m.mes}
                  className={`border-t border-gray-100 ${m.mes === elegido ? "bg-blue-50" : ""}`}
                >
                  <td className="px-2 py-2">
                    <button
                      type="button"
                      onClick={() => onElegir(m.mes)}
                      className="font-medium text-gray-900 first-letter:uppercase hover:text-blue-700"
                    >
                      {nombreDelMes(m.mes).split(" ")[0]}
                    </button>
                  </td>
                  <td className="px-2 py-2 text-right">{pesos(m.total)}</td>
                  <td
                    className={`px-2 py-2 text-right ${m.declarado !== null && m.declarado !== m.total ? "font-semibold text-amber-700" : ""}`}
                  >
                    {m.declarado === null ? "—" : pesos(m.declarado)}
                  </td>
                  <td className="px-2 py-2 text-right text-green-700">
                    {m.saldoSiguiente ? pesos(m.saldoSiguiente) : "—"}
                  </td>
                  <td className="px-2 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${color}`}
                    >
                      {texto}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ElMes({
  meses,
  mes,
  onElegir,
}: {
  readonly meses: readonly MesDeImpuestos[];
  readonly mes: MesDeImpuestos;
  readonly onElegir: (mes: string) => void;
}) {
  const abierto = mes.estado === "por_declarar";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SelectorDeMes
          mes={mes.mes}
          desde={meses[0].mes}
          hasta={meses[meses.length - 1].mes}
          onCambio={onElegir}
        />
        {mes.registroAl && abierto && (
          <p className="text-sm text-gray-600">
            Registro del SII al {fechaCorta(mes.registroAl)}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tarjeta
          titulo="Calculado"
          valor={pesos(mes.total)}
          color="text-blue-700"
          nota={
            abierto && !mes.sueldosConfirmados ? "Sin los sueldos" : undefined
          }
        />
        {abierto ? (
          <Tarjeta
            titulo="Vence"
            valor={fechaCorta(mes.vence)}
            color="text-amber-700"
          />
        ) : (
          <Tarjeta
            titulo={mes.estado === "declarado" ? "Presentado" : "Pagado"}
            valor={pesos(mes.declarado ?? 0)}
            nota={
              mes.pagado
                ? `Pagado el ${fechaCorta(mes.pagado.fecha)}`
                : undefined
            }
          />
        )}
        <Tarjeta
          titulo="IVA a pagar"
          valor={pesos(mes.iva - mes.anticipoUsado)}
        />
        <Tarjeta
          titulo="Queda a favor"
          valor={pesos(mes.saldoSiguiente)}
          color="text-green-700"
        />
      </div>
      <Avisos mes={mes} meses={meses} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <section className="rounded-xl bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-base font-semibold text-gray-900">
            De dónde sale
          </h2>
          <DeDondeSale key={mes.mes} mes={mes} />
        </section>
        <LosMeses meses={meses} elegido={mes.mes} onElegir={onElegir} />
      </div>
    </>
  );
}

export default function ImpuestosPage() {
  const [elegido, setElegido] = useState<string | null>(null);
  const { data, isPending, isError } = useQuery({
    queryKey: LLAVE_DE_IMPUESTOS,
    queryFn: getImpuestos,
  });
  const mes =
    data?.find((m) => m.mes === elegido) ??
    data?.find((m) => m.estado === "por_declarar") ??
    data?.[data.length - 1];
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Impuestos</h1>
        <p className="text-sm text-gray-600">
          El F29 de cada mes, calculado. Lo presenta el contador.
        </p>
      </div>
      {isPending && <p className="text-sm text-gray-600">Cargando…</p>}
      {isError && (
        <p className="text-sm text-red-600">
          No se pudieron leer los impuestos. Vuelve a entrar en un momento.
        </p>
      )}
      {data && !mes && (
        <p className="rounded-xl bg-white p-4 text-sm text-gray-700 shadow-sm">
          Todavía no hay meses cargados.{" "}
          <Link
            to="/company-configuration?tab=conexiones"
            className="font-semibold text-blue-700"
          >
            Cargar el registro del SII
          </Link>
        </p>
      )}
      {data && mes && <ElMes meses={data} mes={mes} onElegir={setElegido} />}
    </div>
  );
}
