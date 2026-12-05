// EL CUERPO DEL DASHBOARD MIENTRAS LLEGAN LOS NÚMEROS (05-12-2026).
// Felipe: «el Dashboard todavía baila cuando recién entro». El esqueleto
// de primera carga tenía su propia cabecera inventada, sin la barra del
// período: cuando llegaban los datos, todo aparecía ~70 px más abajo que
// las cajas grises. Ahora la cabecera es la de verdad (la misma de la
// página) y esto dibuja solo lo de abajo, con las mismas grillas y el
// mismo alto que lo real: las cinco tarjetas del período y las dos filas
// de gráficos de la tendencia.

interface Props {
  /** Con el margen hay cinco tarjetas en la fila de KPIs; sin él, cuatro. */
  conMargen: boolean;
}

export default function EsqueletoCuerpo({ conMargen }: Props) {
  const caja = "rounded-lg bg-gray-200 animate-pulse";
  return (
    <>
      <div
        aria-hidden="true"
        className={`grid grid-cols-1 md:grid-cols-2 gap-6 ${
          conMargen ? "lg:grid-cols-5" : "lg:grid-cols-4"
        }`}
      >
        {Array.from({ length: conMargen ? 5 : 4 }, (_, i) => (
          <div key={i} className={`h-[118px] ${caja}`} />
        ))}
      </div>
      {[0, 1].map((fila) => (
        <div
          key={fila}
          aria-hidden="true"
          className="grid grid-cols-1 lg:grid-cols-2 gap-6"
        >
          <div className={`h-[364px] ${caja}`} />
          <div className={`h-[364px] ${caja}`} />
        </div>
      ))}
    </>
  );
}
