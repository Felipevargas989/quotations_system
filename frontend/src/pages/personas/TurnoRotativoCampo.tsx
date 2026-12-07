import NumberInput from "../../components/inputs/NumberInput";
import { hoyEnChile } from "../../utils/dates";
import {
  esDiaLibre,
  rigeElTurno,
  type ConDiasLibres,
  type TurnoRotativo,
} from "../../utils/diaLibre";

// EL TURNO ROTATIVO EN LA FICHA (doc 10 §24, 06-12-2026)
//
// Felipe: «los recepcionistas van a estar 4x4 hasta febrero… como que se
// va corriendo, no es fijo». Aprobó la maqueta («Sí, en el lab»): dos
// modos, «Días fijos de la semana» (lo de siempre) y «Turno rotativo»
// (trabaja N, descansa M, desde una fecha, hasta otra). Debajo, cómo
// queda en Planificación las próximas 4 semanas. Fuera de la ventana del
// turno rigen sus días fijos de arriba, y lo cambiado a mano en un día
// sigue mandando (la proyección lo pasa de largo).

const DIAS = ["do", "lu", "ma", "mi", "ju", "vi", "sá"];
const casilla =
  "w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

const diaMas = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

export default function TurnoRotativoCampo({
  datos,
  onCambiar,
}: {
  readonly datos: ConDiasLibres;
  readonly onCambiar: (turno: TurnoRotativo | null) => void;
}) {
  const turno = datos.turno_rotativo ?? null;
  const hoy = hoyEnChile();
  const poner = (cambio: Partial<TurnoRotativo>) =>
    onCambiar({
      trabaja: 4,
      descansa: 4,
      desde: hoy,
      hasta: null,
      ...turno,
      ...cambio,
    });
  const boton = (activo: boolean) =>
    `px-3 py-1.5 text-sm font-medium transition-colors ${
      activo
        ? "bg-blue-600 text-white"
        : "bg-white text-gray-600 hover:bg-gray-50"
    }`;
  const tira = Array.from({ length: 28 }, (_, i) => diaMas(hoy, i));

  return (
    <div className="mt-4">
      <span className="block text-sm font-medium text-gray-700 mb-1">
        Cómo se reparten sus días
      </span>
      <div className="inline-flex overflow-hidden rounded-lg border border-gray-300">
        <button
          type="button"
          className={boton(!turno)}
          aria-pressed={!turno}
          onClick={() => onCambiar(null)}
        >
          Días fijos de la semana
        </button>
        <button
          type="button"
          className={`${boton(!!turno)} border-l border-gray-300`}
          aria-pressed={!!turno}
          onClick={() => !turno && poner({})}
        >
          Turno rotativo
        </button>
      </div>

      {turno && (
        <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50/40 p-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block">
              <span className="text-xs text-gray-500">Trabaja (días)</span>
              <NumberInput
                value={turno.trabaja}
                min={1}
                max={14}
                onChange={(v) =>
                  v && v >= 1 && v <= 14 && poner({ trabaja: v })
                }
                aria-label="Días que trabaja seguidos"
              />
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">Descansa (días)</span>
              <NumberInput
                value={turno.descansa}
                min={1}
                max={14}
                onChange={(v) =>
                  v && v >= 1 && v <= 14 && poner({ descansa: v })
                }
                aria-label="Días que descansa seguidos"
              />
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">
                Parte el (ese día trabaja)
              </span>
              <input
                type="date"
                value={turno.desde}
                max={turno.hasta ?? undefined}
                onChange={(e) =>
                  e.target.value && poner({ desde: e.target.value })
                }
                className={casilla}
              />
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">
                Hasta (vacío: sin fin)
              </span>
              <input
                type="date"
                value={turno.hasta ?? ""}
                min={turno.desde}
                onChange={(e) => poner({ hasta: e.target.value || null })}
                className={casilla}
              />
            </label>
          </div>

          <p className="mt-3 mb-1 text-xs text-gray-500">
            Así queda en Planificación las próximas 4 semanas
          </p>
          <div
            className="flex flex-wrap gap-1"
            aria-label="Vista previa del turno"
          >
            {tira.map((d) => {
              const libre = esDiaLibre(datos, d);
              const delTurno = rigeElTurno(turno, d);
              const fecha = new Date(`${d}T00:00:00Z`);
              return (
                <div
                  key={d}
                  title={`${d} · ${libre ? "descansa" : "trabaja"}${
                    delTurno ? "" : " (días fijos)"
                  }`}
                  className={`flex h-10 w-8 flex-col items-center justify-center rounded-md border text-[11px] leading-tight ${
                    libre
                      ? "border-gray-200 bg-gray-50 text-gray-400"
                      : "border-blue-300 bg-blue-100 text-blue-900"
                  } ${delTurno ? "" : "border-dashed"}`}
                >
                  <span>{DIAS[fecha.getUTCDay()]}</span>
                  <span className="font-semibold">{fecha.getUTCDate()}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-gray-500">
            Fuera del turno (borde punteado) rigen sus días fijos de arriba. Un
            día cambiado a mano en su calendario sigue mandando.
          </p>
        </div>
      )}
    </div>
  );
}
