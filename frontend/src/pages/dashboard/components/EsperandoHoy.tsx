// EL LUGAR DE «PARA ACTUAR HOY» MIENTRAS CARGA (03-12-2026). Felipe:
// «cuando coloco dashboard como que pega unos saltos». El bloque se
// dibujaba recién al llegar sus datos, después del resto, y empujaba la
// página 237 px hacia abajo. Este esqueleto ocupa el mismo lugar.
//
// 05-12-2026: las tarjetas grises tenían un alto fijo (100 px) y las de
// verdad no: a 1024 px el título «Enviadas sin respuesta (+7 días)» se
// parte en dos líneas y la fila real mide 20 px más. Ahora cada tarjeta
// gris lleva el MISMO título y el mismo relleno que la de verdad, y solo
// el número y la línea chica van en gris: mide lo mismo en cualquier
// ancho de pantalla.

const TITULOS = [
  "Por cobrar",
  "Eventos próximos 30 días",
  "Requerimientos sin responder",
  "Enviadas sin respuesta (+7 días)",
];

/** El lugar del bloque «Para actuar hoy» mientras llegan sus datos: el
 *  mismo título, la misma grilla y tarjetas del mismo alto que las de
 *  verdad. */
export default function EsperandoHoy() {
  return (
    <div aria-hidden="true">
      <p className="text-[11px] font-extrabold uppercase tracking-widest text-gray-400 mb-2">
        Para actuar hoy
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {TITULOS.map((titulo) => (
          <div
            key={titulo}
            className="bg-white p-4 rounded-lg shadow border-l-4 border-gray-200"
          >
            <p className="text-sm font-medium text-gray-400">{titulo}</p>
            <div className="h-7 py-1">
              <div className="h-full w-24 rounded bg-gray-200 animate-pulse" />
            </div>
            <div className="mt-0.5 h-4 py-0.5">
              <div className="h-full w-32 rounded bg-gray-100 animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
