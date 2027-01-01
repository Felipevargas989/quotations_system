export const API_ROUTES = {
  COMPANIES: "/companies",

  // quotations
  QUOTATIONS: "/quotations",
  QUOTATIONS_CHECK_CONFLICTS: "/quotations/check-conflicts",
  QUOTATIONS_PUBLIC: "/quotations/public",

  // BelIA, la asistente con IA (doc 20)
  ASISTENTE_MENSAJES: "/asistente/mensajes",
  ASISTENTE_EN_VIVO: "/asistente/mensajes/en-vivo",
  ASISTENTE_ESTADO: "/asistente/estado",
  // La conversación de quien escribe (doc 20 §13, migración 182).
  ASISTENTE_CONVERSACION: "/asistente/conversacion",
  // La guía de la casa que lee BelIA (doc 20 §18, migración 202).
  GUIA_DE_LA_CASA: "/guia-de-la-casa",
  // fase 2: + "/<id>/aplicar", "/<id>/descartar" o "/<id>/deshacer"
  ASISTENTE_PROPUESTAS: "/asistente/propuestas",

  // bitácora comercial (migración 59)
  FOLLOWUPS: "/quotation-followups",
  FOLLOWUPS_MAP: "/quotation-followups/map",
  FOLLOWUPS_BY_QUOTATION: "/quotation-followups/by-quotation",

  // clients
  CLIENTS: "/clients",
  CLIENT_TYPES: "/clients/types",
  CLIENT_TYPES_PUBLIC: "/clients/types/public",

  // payments
  PAYMENTS: "/payments",
  PAYMENTS_PLAN: "/payments/plan",
  PAYMENTS_EVENTOS_SIN_PLAN: "/payments/eventos-sin-plan",
  PAYMENTS_TRANSACTIONS: "/payments/transactions",
  PAYMENTS_TRANSACTIONS_OVERFLOW: "/payments/transactions/overflow",
  // Pagaron de más al registrar (doc 14, caso 353, sprint 2).
  PAYMENTS_TRANSACTIONS_SOBRANTE: "/payments/transactions/sobrante",
  // Lo cobrado como adicional por evento (doc 14, punto 9).
  PAYMENTS_ADICIONALES_MAP: "/payments/adicionales-map",
  // La varita «Ordenar pagos», el plan acordado y BelIA que lee el
  // comprobante (doc 14 §Ordenar pagos, 10-12-2026).
  PAYMENTS_ORDENAR: "/payments/ordenar",
  PAYMENTS_ORDENAR_PROPUESTA: "/payments/ordenar/propuesta",
  PAYMENTS_PLAN_ACORDADO: "/payments/plan-acordado",
  PAYMENTS_COMPROBANTES_LEER: "/payments/comprobantes/leer",

  // services
  SERVICES: "/services",
  SERVICES_BULK: "/services/bulk",
  SERVICES_VARIABLE: "/services/variable",
  SERVICES_FIXED: "/services/fixed",
  SERVICES_CATEGORIES: "/services/categories",

  // service groups
  SERVICE_GROUPS: "/service-groups",

  // service group collections (paquetes)
  SERVICE_GROUP_COLLECTIONS: "/service-group-collections",

  // logística ("una sola puerta", mudanzas #2 y #3)
  LOGISTICS_SUPPLIERS: "/logistics/suppliers",
  LOGISTICS_SUPPLIERS_USAGE: "/logistics/suppliers/usage",
  LOGISTICS_SUPPLIES: "/logistics/supplies",
  // La pestaña «Costos» de Proveedores (doc 25; antes «Stock»).
  LOGISTICS_STOCK: "/logistics/stock",
  LOGISTICS_SUPPLIES_USAGE: "/logistics/supplies/usage",
  LOGISTICS_FURNITURE: "/logistics/furniture",
  LOGISTICS_FURNITURE_USAGE: "/logistics/furniture/usage",
  LOGISTICS_RESOURCES: "/logistics/resources",
  LOGISTICS_RESOURCES_USAGE: "/logistics/resources/usage",
  LOGISTICS_ACCEPTED_EVENTS: "/logistics/purchasing/accepted-events",
  LOGISTICS_WON_EVENTS: "/logistics/purchasing/won-events",
  LOGISTICS_MARK_PROVISIONED: "/logistics/purchasing/mark-provisioned",
  LOGISTICS_CLEAR_PROVISIONED: "/logistics/purchasing/clear-provisioned",
  LOGISTICS_PROVISIONING: "/logistics/purchasing/provisioning",
  LOGISTICS_SUPPLY_PROVISIONS: "/logistics/purchasing/supply-provisions",
  LOGISTICS_SUPPLY_PROVISIONS_DELETE:
    "/logistics/purchasing/supply-provisions/delete",
  LOGISTICS_EVENT_RESOURCES: "/logistics/event-resources",
  LOGISTICS_KITCHEN_TIMES: "/logistics/kitchen/times",
  LOGISTICS_KITCHEN_NOTES: "/logistics/kitchen/notes",
  LOGISTICS_KITCHEN_DAY_PRINTS: "/logistics/kitchen/day-prints",
  LOGISTICS_RECIPES: "/logistics/recipes",
  LOGISTICS_RECIPES_ALL: "/logistics/recipes/all",
  LOGISTICS_FIXED_COSTS: "/logistics/fixed-costs",
  LOGISTICS_FIXED_COST_ITEMS: "/logistics/fixed-cost-items",

  // mudanza #7: los 6 servicios chicos
  REFUNDS_BY_QUOTATION: "/refunds/by-quotation",
  REFUNDS_PAID_MAP: "/refunds/paid-map",
  REFUNDS_REGISTRAR: "/refunds/registrar",
  EVENT_DOCUMENTS: "/event-documents",
  ANALYTICS_HOY: "/analytics/hoy",
  // El Dashboard operativo (30-11-2026, mapa 13 §9). Marcar coordinado:
  // POST/DELETE `${ANALYTICS_OPERATIVO_COORDINADO}/:cotizacion/:proveedor`.
  ANALYTICS_OPERATIVO: "/analytics/operativo",
  ANALYTICS_OPERATIVO_COORDINADO: "/analytics/operativo/coordinado",
  CLIENT_CONTACTS: "/client-contacts",
  PORTAL: "/portal",
  // La página pública del convenio del cliente (doc 24).
  CONVENIO_PUBLICO: "/convenio-publico",
  // Confirmar turnos desde un link (doc 10 §27)
  TURNOS: "/turnos",
  TURNOS_PUBLICOS: "/turnos-publicos",
  PORTAL_RECEIPTS: "/portal-receipts",
  SECTIONS: "/sections",
  SECTIONS_MENU_ORDER: "/sections/menu-order",
  SUPER_ADMIN_COMPANIES: "/super-admin/companies",

  // super admin
  SUPER_ADMIN: "/super-admin",
  SUPER_ADMIN_STATS_LAST_MONTH: "/super-admin/stats/last-month",
  // Mudanza #1 "una sola puerta": registrar lead (guardar + avisar).
  SUPER_ADMIN_LEAD: "/super-admin/lead",
  // Torre de Control (tanda 1, 05-08): tarjetas + quién ha entrado.
  SUPER_ADMIN_TORRE: "/super-admin/torre",

  // analytics
  ANALYTICS_DASHBOARD: "/analytics/dashboard",
  ANALYTICS_COMPLETE_STATS: "/analytics/complete",

  // users
  USERS: "/users",
  USERS_PASSWORD: "/users/password",
  USERS_SIGNUP: "/users/signup",
  // El personaje y el color de cada uno (migración 167).
  USERS_APARIENCIAS: "/users/apariencias",
  USERS_APARIENCIA: "/users/apariencia",
  // Los permisos por cargo (doc 22): la pantalla, un interruptor (PUT) y
  // «Volver a lo de fábrica».
  PERMISOS: "/permisos",
  PERMISOS_FABRICA: "/permisos/fabrica",
  PERMISOS_TIPOS: "/permisos/tipos",
  PERMISOS_CANALES: "/permisos/canales",

  // plans
  PLAN_CONFIRMATION: "/plans/confirmation",

  // pagos (sprint B del paso 4+5: el cobro con Mercado Pago)
  PAGOS_SUSCRIBIR: "/pagos/suscribir",
  PAGOS_ESTADO: "/pagos/estado",
  PAGOS_CAMBIAR_PLAN_COTIZAR: "/pagos/cambiar-plan/cotizar",
  PAGOS_CAMBIAR_PLAN: "/pagos/cambiar-plan",
  PAGOS_CANCELAR: "/pagos/cancelar",

  // refunds
  REFUNDS: "/refunds",

  // people (modulo de gestion de personas)
  PEOPLE: "/people",
  PEOPLE_ROLES: "/people/roles",
  PEOPLE_STAFF: "/people/staff",

  // customer satisfaction survey
  CUSTOMER_SATISFACTION_SURVEY_ANSWERS: "/customer-satisfaction-survey/answers",
  CUSTOMER_SATISFACTION_SURVEY_TEMPLATE:
    "/customer-satisfaction-survey/template",
  CUSTOMER_SATISFACTION_SURVEY_ANSWER: "/customer-satisfaction-survey/answer",
  CUSTOMER_SATISFACTION_SURVEY: "/customer-satisfaction-survey",
  MARKETING: "/marketing",
  OPORTUNIDADES: "/oportunidades",
  CONSULTAS: "/consultas",
  // La bandeja de Messenger e Instagram (doc 28).
  CONVERSACIONES: "/conversaciones",
  // El resultado, la caja y el balance (doc 29).
  CONTABILIDAD: "/contabilidad",
  // El banco y sus cruces (doc 29 §8).
  BANCO: "/banco",
  // El F29 de cada mes (doc 29 §9).
  IMPUESTOS: "/impuestos",
  EVENT_TYPES: "/event-types",
};
