import { describe, expect, it } from "vitest";
import type { DocumentoPedido } from "../../services/exigencias.service";
import type { ResultadoDeBases } from "../../services/oportunidades.service";
import {
  documentosDeUnAnalisisAnterior,
  documentosQuePiden,
  esOpcional,
} from "./checklistDeDocumentos";

// LOS DOCUMENTOS QUE PIDEN LAS BASES (19-10; desde la decisión 159.3, 05-12,
// solo QUÉ piden: si cada uno está lo dice «Validar todo»).

const pedido = (
  nombre: string,
  carpeta: string,
  extra: Partial<DocumentoPedido> = {},
): DocumentoPedido => ({
  nombre,
  parte: "administrativa",
  cuando: "con_la_oferta",
  obligatorio: true,
  condicion: "",
  carpeta,
  pagina: 0,
  ...extra,
});

describe("El Registro de Proveedores (Felipe, 19-10: «sácalo de los documentos a entregar»)", () => {
  it("no va en la lista, ni del análisis nuevo ni de uno anterior; otro registro sí", () => {
    const filas = documentosQuePiden({
      requisitos: [],
      formularios: [],
      documentos: [
        pedido("Inscripción en el Registro de Proveedores", "otro", {
          cuando: "al_adjudicar",
          condicion: "habilitado",
        }),
        pedido("Registro de empresa de guardias ante OS10", "otro"),
      ],
    });
    expect(filas.map((f) => f.nombre)).toEqual([
      "Registro de empresa de guardias ante OS10",
    ]);
    const anterior = {
      requisitos: [
        {
          que: "Estar inscrito en el Registro de Proveedores del Estado y no tener inhabilidades",
          tipo: "administrativo",
          obligatorio: true,
          documento: "Bases.pdf",
          pagina: 5,
        },
      ] as ResultadoDeBases["requisitos"],
    };
    expect(documentosDeUnAnalisisAnterior(anterior).length).toBe(1);
    expect(documentosQuePiden(anterior)).toEqual([]);
  });
});

describe("Un análisis de antes del checklist", () => {
  const requisito = (que: string, tipo = "administrativo", pagina = 9) => ({
    que,
    tipo,
    obligatorio: true,
    documento: "Bases.pdf",
    pagina,
  });

  it("los formularios que aplican y los requisitos que son documentos", () => {
    const documentos = documentosDeUnAnalisisAnterior({
      formularios: [
        {
          nombre: "Formulario Anexo N°1",
          archivo: "Bases.pdf",
          paginas: "16",
          aplica: true,
          por_que_no_aplica: "",
          se_entrega_en: "administrativa",
        },
        {
          nombre: "Formulario Anexo N°3 Experiencia",
          archivo: "Bases.pdf",
          paginas: "17-18",
          aplica: true,
          por_que_no_aplica: "",
          se_entrega_en: "tecnica",
        },
        {
          nombre: "Formulario Anexo N°6 UTP",
          archivo: "Bases.pdf",
          paginas: "21",
          aplica: false,
          por_que_no_aplica: "No postulas en unión temporal.",
          se_entrega_en: "administrativa",
        },
      ],
      requisitos: [
        // Ya está en los formularios.
        requisito("Anexo N°1 firmado por el representante legal"),
        // El de experiencia pide además las copias de sus respaldos.
        requisito(
          "Anexo N°3 con copias de órdenes de compra o facturas",
          "tecnico",
          17,
        ),
        requisito("Patente municipal vigente"),
        requisito("Todos los anexos firmados"),
        requisito("Almuerzo con plateada al horno", "tecnico", 19),
      ] as ResultadoDeBases["requisitos"],
    });
    expect(documentos.map((d) => [d.nombre, d.carpeta, d.pagina])).toEqual([
      ["Formulario Anexo N°1", "formulario", 16],
      ["Formulario Anexo N°3 Experiencia", "formulario", 17],
      [
        "Copias de las órdenes de compra o facturas de la experiencia",
        "respaldo_experiencia",
        17,
      ],
      ["Patente municipal vigente", "patente", 9],
    ]);
  });

  it("sin formularios (antes del 18-10), el «Anexo N°1» de los requisitos es un formulario", () => {
    const documentos = documentosDeUnAnalisisAnterior({
      requisitos: [
        requisito("Anexo N°1 firmado"),
        requisito("Boleta de garantía", "garantia"),
        requisito("Programa de integridad"),
      ] as ResultadoDeBases["requisitos"],
    });
    expect(documentos.map((d) => [d.nombre, d.carpeta, d.parte])).toEqual([
      ["Anexo N°1 firmado", "formulario", "administrativa"],
      ["Boleta de garantía", "otro", "otra"],
      ["Programa de integridad", "programa_integridad", "administrativa"],
    ]);
  });
});

describe("Una sola lista, la de postular (19-10)", () => {
  it("la factura para cobrar no va; la que se pide con la oferta, sí; lo de adjudicar y pagar va al final y es opcional", () => {
    const filas = documentosQuePiden({
      requisitos: [],
      formularios: [],
      documentos: [
        pedido("Certificado F30", "f30", { cuando: "al_pagar" }),
        pedido(
          "Factura electrónica a nombre de I. Municipalidad de Quillón, Depto. de Educación",
          "otro",
          { cuando: "al_pagar" },
        ),
        pedido("Copia de facturas de servicios similares", "otro"),
      ],
    });
    expect(filas.map((f) => [f.nombre.slice(0, 20), esOpcional(f)])).toEqual([
      ["Copia de facturas de", false],
      ["Certificado F30", true],
    ]);
  });
});
