// EL LUGAR DE «PARA ACTUAR HOY» MIENTRAS CARGA (03-12-2026). Felipe:
// «cuando coloco dashboard como que pega unos saltos». El bloque se
// dibujaba recién al llegar sus datos, después del resto, y empujaba la
// página 237 px hacia abajo. Este esqueleto ocupa el mismo lugar: el mismo
// título y la misma grilla, con tarjetas grises del alto de las de verdad.
// Lo usan la página y su esqueleto de primera carga.

/** El lugar del bloque «Para actuar hoy» mientras llegan sus datos: el
 *  mismo título y la misma grilla, con tarjetas grises del alto de las
 *  de verdad. */
export default function EsperandoHoy() {
  return (
    <div aria-hidden="true">
      <p className="text-[11px] font-extrabold uppercase tracking-widest text-gray-400 mb-2">
        Para actuar hoy
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[100px] rounded-lg bg-gray-100 animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}
