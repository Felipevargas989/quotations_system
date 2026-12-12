import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useParams } from "react-router-dom";
import { Check, CheckCircle2, Eye, EyeOff, X } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import IconoWhatsApp from "../../components/IconoWhatsApp";
import {
  responderTurnos,
  verMisTurnos,
  type MisTurnos,
  type TurnoDeLaPersona,
} from "../../services/turnos.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatFechaEvento } from "../../utils/dates";

// MIS TURNOS (doc 10 §27, 12-12-2026)
//
// La página que abre cada freelance desde WhatsApp, pensada para teléfono.
// Solo puede decir «Confirmo» o «No puedo ir»: el día, el horario y el monto
// se leen, no se tocan. El nombre, el logo y el color son de la empresa dueña.
//
// LAS CAPTURAS: ninguna página web puede impedirlas. Lo que sí se hace es
// desanimarlas: montos tapados hasta que los pide, se vuelven a tapar al
// salir de la página, el nombre de la persona repetido de fondo, no se puede
// seleccionar ni imprimir, y el link vence.

const ESTILO = `
  .mis-turnos { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  @media print { .mis-turnos { display: none !important; } }
`;

/** El nombre repetido en diagonal, encima de todo y sin estorbar el toque. */
function marcaDeAgua(nombre: string): CSSProperties {
  const limpio = nombre.replace(/[<>&"']/g, "");
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='130'><text x='10' y='90' transform='rotate(-24 120 65)' font-family='sans-serif' font-size='15' font-weight='600' fill='#0f172a' fill-opacity='0.07'>${limpio}</text></svg>`;
  return {
    backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
  };
}

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const pesos = (n: number) => `$${n.toLocaleString("es-CL")}`;

function Aviso({
  titulo,
  children,
}: {
  readonly titulo: string;
  readonly children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-5">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow">
        <p className="text-lg font-semibold text-gray-900">{titulo}</p>
        {children}
      </div>
    </div>
  );
}

function Tarjeta({
  t,
  conMonto,
  ocupado,
  cerrado,
  onResponder,
}: {
  readonly t: TurnoDeLaPersona;
  readonly conMonto: boolean;
  readonly ocupado: boolean;
  /** Ya respondió todos: no se cambia desde acá. */
  readonly cerrado: boolean;
  readonly onResponder: (r: "si" | "no") => void;
}) {
  const [cambiando, setCambiando] = useState(false);
  const [seguro, setSeguro] = useState(false);
  useEffect(() => {
    setCambiando(false);
    setSeguro(false);
  }, [t.estado, t.firma]);

  const elige = t.estado === "pendiente" || cambiando;
  const borde =
    t.estado === "si"
      ? "border-l-emerald-500"
      : t.estado === "no"
        ? "border-l-red-500"
        : "border-l-amber-400";

  return (
    <li
      className={`rounded-2xl border-l-[6px] bg-white p-4 shadow-sm ${borde}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-bold text-gray-900">
            {mayuscula(formatFechaEvento(t.dia, "diaYMes"))}
          </p>
          <p className="mt-0.5 text-base tabular-nums text-gray-800">
            {t.entrada && t.salida
              ? `${t.entrada} a ${t.salida}`
              : "Horario por definir"}
          </p>
          <p className="mt-0.5 text-sm text-gray-600">
            {[t.cargo, t.evento].filter(Boolean).join(" · ")}
          </p>
        </div>
        <p className="shrink-0 whitespace-nowrap text-base font-bold tabular-nums text-gray-900">
          {!t.monto ? (
            <span className="text-sm font-medium text-gray-500">
              Por definir
            </span>
          ) : conMonto ? (
            pesos(t.monto)
          ) : (
            <span aria-label="Monto oculto">$ ••••</span>
          )}
        </p>
      </div>

      {elige ? (
        seguro ? (
          <div className="mt-3">
            <ConfirmInline
              question="¿Seguro que no puedes?"
              yesLabel="No puedo ir"
              busy={ocupado}
              onYes={() => onResponder("no")}
              onNo={() => setSeguro(false)}
            />
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={ocupado || !t.monto || t.estado === "si"}
              onClick={() => onResponder("si")}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-base font-semibold text-white active:bg-emerald-700 disabled:opacity-40"
            >
              <Check className="h-5 w-5" /> Confirmo
            </button>
            <button
              type="button"
              disabled={ocupado || t.estado === "no"}
              onClick={() => setSeguro(true)}
              className="min-h-[46px] rounded-xl border border-red-200 bg-red-50 text-base font-semibold text-red-700 active:bg-red-100 disabled:opacity-40"
            >
              No puedo ir
            </button>
          </div>
        )
      ) : (
        <div className="mt-3 flex items-center justify-between">
          <span
            className={`flex items-center gap-1.5 text-sm font-semibold ${
              t.estado === "si" ? "text-emerald-700" : "text-red-700"
            }`}
          >
            {t.estado === "si" ? (
              <Check className="h-4 w-4" />
            ) : (
              <X className="h-4 w-4" />
            )}
            {t.estado === "si" ? "Confirmado" : "No puedes ir"}
          </span>
          {!cerrado && (
            <button
              type="button"
              onClick={() => setCambiando(true)}
              className="px-2 py-1 text-sm font-medium text-gray-600 underline"
            >
              Cambiar
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export default function MisTurnosPage() {
  const { codigo = "" } = useParams();
  const [datos, setDatos] = useState<MisTurnos | null>(null);
  const [invalido, setInvalido] = useState<string | null>(null);
  const [conMonto, setConMonto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // Para no mostrar «Gracias» a quien solo vuelve a mirar.
  const [recien, setRecien] = useState(false);
  const arriba = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vivo = true;
    document.title = "Tus turnos";
    verMisTurnos(codigo)
      .then((d) => vivo && setDatos(d))
      .catch(
        (e) =>
          vivo &&
          setInvalido(humanizeApiError(e, "Este link ya no está disponible.")),
      );
    return () => {
      vivo = false;
    };
  }, [codigo]);

  // Al salir de la página, los montos se tapan solos.
  useEffect(() => {
    const tapar = () => {
      if (!document.hidden) return;
      setConMonto(false);
      setAviso(null);
    };
    document.addEventListener("visibilitychange", tapar);
    return () => document.removeEventListener("visibilitychange", tapar);
  }, []);

  if (invalido)
    return (
      <Aviso titulo="No pudimos abrir tus turnos">
        <p className="mt-2 text-sm text-gray-600">{invalido}</p>
      </Aviso>
    );
  if (!datos)
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-base text-gray-500">
        Cargando tus turnos…
      </div>
    );

  const { empresa, turnos } = datos;
  const pendientes = turnos.filter((t) => t.estado === "pendiente");
  const porConfirmar = pendientes.filter((t) => t.monto);
  const si = turnos.filter((t) => t.estado === "si").length;
  const no = turnos.filter((t) => t.estado === "no").length;
  const listo = turnos.length > 0 && pendientes.length === 0;
  const cargos = [...new Set(turnos.map((t) => t.cargo).filter(Boolean))];

  const responder = async (
    cuales: TurnoDeLaPersona[],
    respuesta: "si" | "no",
  ) => {
    setAviso(null);
    // Nadie confirma un monto que no ha visto: el primer toque lo muestra.
    if (respuesta === "si" && !conMonto) {
      setConMonto(true);
      setAviso("Revisa los montos y toca de nuevo para confirmar.");
      return;
    }
    setOcupado(true);
    try {
      const nuevos = await responderTurnos(
        codigo,
        cuales.map((t) => ({ turno: t.turno, firma: t.firma, respuesta })),
      );
      setDatos(nuevos);
      if (nuevos.turnos.every((t) => t.estado !== "pendiente")) {
        setRecien(true);
        arriba.current?.scrollIntoView({ block: "start" });
      }
    } catch (e) {
      setAviso(humanizeApiError(e, "No se pudo guardar. Intenta de nuevo."));
      // Algo cambió mientras miraba: se le muestra como quedó.
      await verMisTurnos(codigo)
        .then(setDatos)
        .catch(() => undefined);
    } finally {
      setOcupado(false);
    }
  };

  const contacto = empresa.whatsapp && (
    <a
      href={empresa.whatsapp}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-semibold text-white"
    >
      <IconoWhatsApp /> Escríbenos por WhatsApp
    </a>
  );

  return (
    <div
      ref={arriba}
      className="mis-turnos relative min-h-screen bg-slate-100"
      onContextMenu={(e) => e.preventDefault()}
    >
      <style>{ESTILO}</style>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-30"
        style={marcaDeAgua(datos.nombre_completo)}
      />

      <header className="text-white" style={{ backgroundColor: empresa.color }}>
        <div className="mx-auto max-w-md px-5 pb-6 pt-5">
          <div className="flex items-center gap-3">
            {empresa.logo && (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white p-1">
                <img
                  src={empresa.logo}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-contain"
                />
              </span>
            )}
            <p className="text-sm font-semibold">{empresa.nombre}</p>
          </div>
          <h1 className="mt-4 text-2xl font-bold">
            {recien && listo
              ? `Gracias, ${datos.nombre}`
              : `Hola, ${datos.nombre}`}
          </h1>
          <p className="mt-1 text-base">
            {turnos.length === 0
              ? "No tienes turnos por ahora"
              : [
                  turnos.length === 1
                    ? "Tienes 1 turno"
                    : `Tienes ${turnos.length} turnos`,
                  ...cargos,
                ].join(" · ")}
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-3 px-4 pb-36 pt-4">
        {listo && (
          <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <p className="mt-2 text-base font-bold text-gray-900">
              {[
                si > 0 && (si === 1 ? "1 confirmado" : `${si} confirmados`),
                no > 0 && `${no} no puedes ir`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="mb-3 mt-1 text-sm text-gray-600">¿Cambió algo?</p>
            {contacto}
          </div>
        )}

        {turnos.length > 0 && (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-gray-700">
              {pendientes.length === 0
                ? "Respondiste todo"
                : pendientes.length === 1
                  ? "Te falta 1 por responder"
                  : `Te faltan ${pendientes.length} por responder`}
            </p>
            <button
              type="button"
              onClick={() => setConMonto(!conMonto)}
              className="flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-800"
            >
              {conMonto ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
              {conMonto ? "Ocultar montos" : "Ver montos"}
            </button>
          </div>
        )}

        <ul className="space-y-3">
          {turnos.map((t) => (
            <Tarjeta
              key={t.turno}
              t={t}
              conMonto={conMonto}
              ocupado={ocupado}
              cerrado={listo}
              onResponder={(r) => void responder([t], r)}
            />
          ))}
        </ul>

        <p className="pt-2 text-center text-xs text-gray-600">
          Link personal, no lo compartas. Vence el {datos.vence}.
        </p>
      </main>

      {(aviso || porConfirmar.length > 1) && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200 bg-white">
          <div className="mx-auto max-w-md space-y-2 px-4 py-3">
            {aviso && (
              <p
                role="alert"
                className="text-center text-sm font-medium text-amber-800"
              >
                {aviso}
              </p>
            )}
            {porConfirmar.length > 1 && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void responder(porConfirmar, "si")}
                className="min-h-[50px] w-full rounded-xl text-base font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: empresa.color }}
              >
                {ocupado
                  ? "Guardando…"
                  : porConfirmar.length === turnos.length
                    ? "Confirmar todos"
                    : `Confirmar los ${porConfirmar.length} que faltan`}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
