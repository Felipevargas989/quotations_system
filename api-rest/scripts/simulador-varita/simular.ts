/**
 * EL SIMULADOR DE LA VARITA «ORDENAR PAGOS» (Felipe, 11-12-2026: «veamos
 * la historia, simulemos cómo se comportaría el ordenar con los eventos ya
 * cargados y pagados en producción, y luego definimos bordes y reglas»).
 *
 * Corre la MISMA `OrdenarPagosService.proponer` del motor sobre los
 * eventos de una base y NO ESCRIBE NADA en ninguna base: ni pagos, ni
 * cuotas, ni bitácora, ni fotos del plan, ni lecturas, ni uso de la IA.
 * A la base y al almacenamiento solo les hace SELECT y GET (un cliente que
 * revienta ante cualquier escritura).
 *
 * Los comprobantes los lee, si se le pide (--leer), la MISMA pieza de la
 * varita (`LeerComprobanteService.leer`, Haiku, mismas instrucciones) y lo
 * leído queda en una caché en disco, por ruta del comprobante: si se corta,
 * la próxima corrida sigue desde ahí y nunca se paga dos veces.
 *
 * Modos (desde api-rest/):
 *   npx ts-node -r tsconfig-paths/register --transpile-only \
 *     scripts/simulador-varita/simular.ts [--contar | --leer] [opciones]
 *
 *   (sin modo)  simula con lo que ya está leído (no gasta nada).
 *   --contar    dice cuántos comprobantes leería, con qué modelo y cuánto
 *               costaría, y termina (no gasta nada).
 *   --leer      lee los que faltan (con tope y pausa) y después simula.
 *
 * Opciones:
 *   --eventos 495,496    solo esos números (por defecto, todos).
 *   --max-lecturas N     tope de lecturas de esta corrida (por defecto 50).
 *   --pausa-ms N         pausa entre lecturas (por defecto 1500).
 *   --cache archivo      la caché en disco (por defecto <salida>/lecturas.json).
 *   --salida carpeta     deja resumen.md, resultado.json y la caché (por
 *                        defecto, ./simulacion-varita).
 *   --foto foto.json     usar una foto (foto.sql) en vez de leer la base;
 *   --extras extras.json y sus extras (foto-extras.sql).
 *   --cuota-chica N      una cuota por cobrar menor que esto es «chica».
 *   --empresa N          la empresa (por defecto 1).
 *
 * Credenciales (nunca se imprimen), por variables de entorno o desde un
 * archivo «NOMBRE=valor» que se indica con SIM_ENV_ARCHIVO:
 *   SUPABASE_URL (o SIM_SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY (o SIM_SUPABASE_KEY)
 *   ANTHROPIC_API_KEY (solo para --leer)
 * Son los mismos nombres que usa el motor (api-rest) en Railway.
 */
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import 'reflect-metadata';
import { MODELO_HAIKU } from '../../src/oportunidades/analisis/comun';
import {
  baseDeSoloLectura,
  credenciales,
  fotoDesdeLaBase,
  leerJson,
  nombreDeLaBase,
  type Extras,
  type Foto,
} from './foto';
import {
  abrirCache,
  costoPorLectura,
  guardarCache,
  lecturasJuntas,
  leerLosQueFaltan,
  porLeer,
} from './lecturas';
import { resumenParaBordes, simular } from './simulacion';

function opcion(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const bandera = (nombre: string) => process.argv.includes(`--${nombre}`);

async function main() {
  const salida = opcion('salida') ?? './simulacion-varita';
  mkdirSync(salida, { recursive: true });
  const archivoCache = opcion('cache') ?? join(salida, 'lecturas.json');
  const numeros = opcion('eventos')
    ?.split(',')
    .map((x) => Number(x.trim()));
  const empresa = Number(opcion('empresa') ?? 1);
  const maximo = Number(opcion('max-lecturas') ?? 50);
  const pausaMs = Number(opcion('pausa-ms') ?? 1500);
  const cuotaChica = Number(opcion('cuota-chica') ?? 50000);
  const contar = bandera('contar');
  const leer = bandera('leer');

  const cred = credenciales();
  const db =
    cred.url && cred.llave ? baseDeSoloLectura(cred.url, cred.llave) : null;

  // La foto: de un archivo o de la base (solo SELECT).
  let foto: Foto;
  let extras: Extras = { lecturas: [], adicionales: [] };
  let existe: (ruta: string) => Promise<boolean>;
  let origen: string;
  const archivoFoto = opcion('foto');
  if (archivoFoto) {
    foto = leerJson<Foto>(archivoFoto, 'foto');
    const archivoExtras = opcion('extras');
    if (archivoExtras) extras = leerJson<Extras>(archivoExtras, 'extras');
    const archivos = new Set(foto.archivos ?? []);
    existe = (r) => Promise.resolve(archivos.has(r));
    origen = `foto ${archivoFoto}`;
  } else if (db && cred.url) {
    console.log(
      `Leyendo la base ${nombreDeLaBase(cred.url)}, empresa ${empresa} (solo lectura)…`,
    );
    ({ foto, extras, existe } = await fotoDesdeLaBase(db, empresa));
    origen = `base ${nombreDeLaBase(cred.url)}, empresa ${empresa}`;
  } else {
    throw new Error(
      'Faltan las credenciales de la base (SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY) o --foto.',
    );
  }
  const eventos = foto.eventos.filter(
    (e) => !numeros || numeros.includes(e.quotation_number),
  );

  const cache = abrirCache(archivoCache);
  // Sin los que ya se sabe que no están en el almacenamiento.
  const pendientes: ReturnType<typeof porLeer> = [];
  for (const c of porLeer(eventos, empresa, extras, cache)) {
    if (await existe(c.ruta)) pendientes.push(c);
  }
  const precio = costoPorLectura(cache);
  const lineas: string[] = [];
  const cuenta = [
    `Eventos: ${eventos.length}`,
    `Comprobantes por leer: ${pendientes.length} (sin contar los que ya están en la caché ni los que no están en el almacenamiento)`,
    `Modelo: ${MODELO_HAIKU} (el mismo de la varita)`,
    `Costo por lectura: US$${precio.costo.toFixed(4)} (${precio.medido ? 'promedio medido en esta caché' : 'estimado, doc 20 §27'})`,
    `Costo estimado de leerlos todos: US$${(pendientes.length * precio.costo).toFixed(2)}`,
    `Tope de esta corrida (--max-lecturas): ${maximo}`,
  ];
  if (contar) {
    console.log(cuenta.join('\n'));
    return;
  }

  if (leer) {
    if (!db)
      throw new Error(
        'Para --leer hacen falta las credenciales de la base (para bajar los archivos).',
      );
    if (!cred.anthropic)
      throw new Error('Para --leer hace falta ANTHROPIC_API_KEY.');
    console.log(cuenta.join('\n'));
    const r = await leerLosQueFaltan({
      db,
      pendientes,
      empresa,
      cache,
      archivoCache,
      maximo,
      pausaMs,
      avisar: (t) => console.log(`  ${t}`),
    });
    guardarCache(archivoCache, cache);
    lineas.push(
      `Esta corrida | ${r.leidas} leídos, ${r.fallidas} fallidos, de ${r.intentadas} intentados; US$${r.costo.toFixed(4)}`,
    );
  }
  const total = Object.values(cache.lecturas).reduce(
    (s, l) => s + (l.costo ?? 0),
    0,
  );
  lineas.push(
    `Modelo | ${MODELO_HAIKU}`,
    `Gastado en la caché del disco | US$${total.toFixed(4)} (${Object.keys(cache.lecturas).length} lecturas)`,
  );

  // Lo que el disco sabe que no está también cuenta como «no está».
  const noEstan = new Set(cache.noEstan);
  const existeDe = async (ruta: string) =>
    !noEstan.has(ruta) && (await existe(ruta));
  const r = await simular(
    { ...foto, eventos },
    { ...extras, lecturas: lecturasJuntas(extras, cache) },
    existeDe,
    { cuotaChica },
  );
  writeFileSync(join(salida, 'resultado.json'), JSON.stringify(r, null, 2));
  const texto = resumenParaBordes(r, { origen, lecturas: lineas });
  writeFileSync(join(salida, 'resumen.md'), texto);
  console.log(texto);
}

if (require.main === module) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
