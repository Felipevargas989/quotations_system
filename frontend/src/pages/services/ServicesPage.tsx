import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, Pin, Plus, Search, Tag } from "lucide-react";
import { matchesSearch } from "../../utils/searchMatch";
import { FixedService, VariableService } from "../../types/services.types";
import { useAuth } from "../../contexts/AuthContext";
import { tieneDerecho } from "../../constants/permissions";
import {
  getAllFixedServiceCostItems,
  getManagementResources,
  getAllIngredientRecipeItems,
  getSupplies,
} from "../../services/logistics.service";
import { grossQty, toBaseQty } from "../../types/logistics.types";
import {
  deleteCategoryById,
  removeFixedService,
  removeVariableService,
  reorderCategories,
  updateCategoryById,
  updateFixedService,
  updateVariableService,
  getUsedServiceCodes,
  createCategory,
} from "../../services/services.service";
import MultiSelect, { MultiSelectOption } from "../../components/MultiSelect";
import ExcelUpload from "./components/ExcelUpload";
import VariableServicesByCategory from "./components/variableServices/VariableServicesByCategory";
import FixedServicesBySection from "./components/FixedServicesBySection";
import { useServices } from "../../hooks/useServices";
import { toast } from "../../components/toast/Toast";
import { ServiceType } from "./constants";
import VariableServiceForm from "./components/variableServices/VariableServiceForm";
import FixedServiceForm from "./components/FixedServiceForm";

export default function ServicesPage() {
  const [showUpload, setShowUpload] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  // Menú del botón "+ Nuevo servicio" (variable / fijo / importar Excel).
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  // "+ Nueva categoría" de la botonera (null = cerrado).
  const [newTopCategory, setNewTopCategory] = useState<string | null>(null);
  const [savingTopCategory, setSavingTopCategory] = useState(false);
  const crearCategoriaArriba = async () => {
    const name = (newTopCategory || "").trim();
    if (!name) return;
    setSavingTopCategory(true);
    try {
      await createCategory(name);
      setNewTopCategory(null);
      await loadServices();
    } finally {
      setSavingTopCategory(false);
    }
  };
  const createMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showCreateMenu) return;
    const onClick = (e: MouseEvent) => {
      if (!createMenuRef.current?.contains(e.target as Node)) {
        setShowCreateMenu(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowCreateMenu(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [showCreateMenu]);

  // ServiceForm states
  const [showFixedServiceForm, setShowFixedServiceForm] = useState(false);
  const [showVariableServiceForm, setShowVariableServiceForm] = useState(false);
  const [initialFormTab, setInitialFormTab] = useState<"datos" | "receta">(
    "datos",
  );
  const [editingService, setEditingService] = useState<
    VariableService | FixedService | null
  >(null);
  const [serviceType, setServiceType] = useState<ServiceType>(
    ServiceType.VARIABLE,
  );

  const {
    variableServices,
    rawFixedServices: fixedServices,
    orderedCategories,
    categoryLinks,
    loading,
    error,
    reload: loadServices,
  } = useServices();

  // Buscador del catálogo (22-07-2026): filtra AMBAS familias con la
  // búsqueda inteligente del sistema. Reemplazó al subtítulo redundante
  // "Servicios Variables".
  const [svcSearch, setSvcSearch] = useState("");
  // Inactivos ocultos por defecto (Felipe 30-07); el interruptor NO se
  // recuerda a propósito: al recargar vuelve a la vista limpia.
  const [showInactive, setShowInactive] = useState(false);
  const searchingSvc = svcSearch.trim() !== "";

  // Filtro por receta/costos (26-07-2026). Vacío = todos. Se aplica DENTRO de
  // cada familia: los variables siguen en sus categorías y los fijos en su
  // tabla; nunca se mezclan.
  const [recipeFilter, setRecipeFilter] = useState<string[]>([]);
  const recipeFilterActive = recipeFilter.length > 0;

  // Costo de insumos por persona de cada servicio variable (desde recetas),
  // para mostrar costo y margen junto al precio en la lista. Vía React
  // Query (Etapa 3): silencioso — la lista funciona igual sin costos.
  const { company, permisos } = useAuth();
  // «Catálogo: productos y precios» (doc 22 §10, 01-12-2026): sin él se ve
  // la carta y se trabajan las recetas y los costos, pero no se crea,
  // renombra, ordena, apaga ni borra, ni se cambia un precio. El motor lo
  // niega igual; acá solo se deja de ofrecer.
  const soloLectura = !permisos.includes("catalogo_productos");
  // Recetas y costos son del plan Opera y Crece (14-09-2026, paso 3.2). Sin
  // ese derecho las dos consultas de abajo no se disparan: el motor las
  // niega con 403 y la lista funciona igual sin costos. Pedirlas de todas
  // formas solo llenaría el registro de errores que nadie ve en pantalla.
  const conLogistica = tieneDerecho(company, "logistica");
  const queryClient = useQueryClient();

  // Códigos en uso en cotizaciones (migración 54): basureros apagados.
  const { data: usedCodesList = [] } = useQuery({
    queryKey: ["usedServiceCodes"],
    queryFn: getUsedServiceCodes,
  });
  const usedCodes = new Set(usedCodesList);

  const { data: recipeCosts = {} } = useQuery({
    queryKey: ["recipeCosts", company?.id],
    enabled: !!company?.id && conLogistica,
    queryFn: async (): Promise<Record<number, number>> => {
      const companyId = Number(company!.id);
      const [items, supplies] = await Promise.all([
        getAllIngredientRecipeItems(companyId),
        getSupplies(companyId),
      ]);
      const supplyById = new Map(supplies.map((s) => [s.id, s]));
      const costs: Record<number, number> = {};
      items.forEach((it) => {
        if (it.service_type !== "variable" || !it.supply_id) return;
        const supply = supplyById.get(it.supply_id);
        if (!supply) return;
        // Costo sobre la cantidad BRUTA (neta + merma), con la MISMA
        // pieza compartida del modal de receta, Compras y los eventos.
        // Antes multiplicaba la neta a secas y la carta mostraba un
        // costo optimista: $4.500 donde la receta decía $5.000
        // (Felipe, 04-09: "no me calzan los costos, hay un problema
        // con las mermas").
        costs[it.service_id] =
          (costs[it.service_id] || 0) +
          grossQty(toBaseQty(it.qty_per_person, it.unit), supply) *
            (supply.price || 0);
      });
      return costs;
    },
    retry: 0,
  });

  // Costos de los servicios FIJOS, en sus DOS componentes (fijo por
  // evento + variable por persona), calculados en vivo desde el precio
  // de lista de cada recurso — igual que la ficha de costos. Silencioso:
  // si falla, la lista funciona igual sin costos.
  const { data: fixedCosts = {} } = useQuery({
    queryKey: ["fixedCosts", company?.id],
    enabled: !!company?.id && conLogistica,
    queryFn: async (): Promise<
      Record<number, { fijo: number; pp: number }>
    > => {
      const companyId = Number(company!.id);
      const [items, resources] = await Promise.all([
        getAllFixedServiceCostItems(companyId),
        getManagementResources(companyId),
      ]);
      const resById = new Map(resources.map((r) => [r.id, r]));
      const costs: Record<number, { fijo: number; pp: number }> = {};
      items.forEach((it) => {
        const r = resById.get(it.resource_id);
        if (!r) return;
        const acc = (costs[it.fixed_service_id] ||= { fijo: 0, pp: 0 });
        acc.fijo += (r.list_price_fixed || 0) * (it.quantity || 1);
        acc.pp += (r.list_price_per_person || 0) * (it.quantity || 1);
      });
      return costs;
    },
    retry: 0,
  });
  const fixedCostIds = new Set(Object.keys(fixedCosts).map(Number));

  // "Tiene receta/costos": para variables, que exista costo calculado desde su
  // receta; para fijos, que tenga al menos una línea de costo. Los marcados
  // "sin costo en Eventia" (migración 57) son su propia casilla: no son
  // pendientes ni tienen receta — cuentan $0 real por diseño.
  const variableHasRecipe = (s: VariableService) =>
    recipeCosts[s.id] !== undefined;
  const fixedHasCosts = (s: FixedService) => fixedCostIds.has(s.id);
  const variableBucket = (s: VariableService) =>
    s.no_cost ? "sincosto" : variableHasRecipe(s) ? "con" : "sin";
  const fixedBucket = (s: FixedService) =>
    s.no_cost ? "sincosto" : fixedHasCosts(s) ? "con" : "sin";

  const passesRecipeFilter = (bucket: string) =>
    !recipeFilterActive || recipeFilter.includes(bucket);

  const searchedVariables = searchingSvc
    ? variableServices.filter((s) => matchesSearch(svcSearch, s.name))
    : variableServices;
  const searchedFixed = searchingSvc
    ? fixedServices.filter((s) => matchesSearch(svcSearch, s.name))
    : fixedServices;

  const shownVariableServices = searchedVariables
    .filter((s) => passesRecipeFilter(variableBucket(s)))
    .filter((s) => showInactive || s.is_active !== false);
  const shownFixedServices = searchedFixed
    .filter((s) => passesRecipeFilter(fixedBucket(s)))
    .filter((s) => showInactive || s.is_active !== false);
  const inactiveCount =
    variableServices.filter((s) => s.is_active === false).length +
    fixedServices.filter((s) => s.is_active === false).length;

  // Los conteos del filtro cuentan SOLO lo que la vista puede mostrar
  // (pillada Felipe 03-08: sumaba inactivos ocultos y el "Sin receta"
  // mentía). Con "Ver inactivos" encendido, ahí sí entran a la cuenta.
  const esVisible = (s: { is_active?: boolean }) =>
    showInactive || s.is_active !== false;
  const variablesVisibles = variableServices.filter(esVisible);
  const fijosVisibles = fixedServices.filter(esVisible);
  const conCount =
    variablesVisibles.filter((s) => variableBucket(s) === "con").length +
    fijosVisibles.filter((s) => fixedBucket(s) === "con").length;
  const sinCostoCount =
    variablesVisibles.filter((s) => s.no_cost).length +
    fijosVisibles.filter((s) => s.no_cost).length;
  const totalCount = variablesVisibles.length + fijosVisibles.length;
  const RECIPE_FILTER_OPTIONS: MultiSelectOption[] = [
    { value: "con", label: `Con receta (${conCount})` },
    {
      value: "sin",
      label: `Sin receta (${totalCount - conCount - sinCostoCount})`,
    },
    { value: "sincosto", label: `Sin costo (${sinCostoCount})` },
  ];

  const loadRecipeCosts = async () => {
    await queryClient.invalidateQueries({ queryKey: ["recipeCosts"] });
    // Los costos de FIJOS viven en su propia consulta: sin este aviso
    // quedaban congelados hasta recargar la página (pillada 31-07).
    await queryClient.invalidateQueries({ queryKey: ["fixedCosts"] });
  };

  const handleUploadSuccess = async () => {
    setUploadError(null);
    setUploadSuccess("✅ Servicios creados exitosamente");
    setShowUpload(false);
    // Reload services to show the newly created ones
    await loadServices();
  };

  const handleUploadClose = () => {
    setShowUpload(false);
    setUploadError(null);
    setUploadSuccess(null);
  };

  const handleCreateService = (type: ServiceType) => {
    setServiceType(type);
    if (type === ServiceType.VARIABLE) {
      setShowVariableServiceForm(true);
    } else {
      setShowFixedServiceForm(true);
    }
    setEditingService(null);
  };

  const handleEditService = (
    service: VariableService | FixedService,
    type: ServiceType,
  ) => {
    setInitialFormTab("datos");
    if (type === ServiceType.VARIABLE) {
      setShowVariableServiceForm(true);
    } else {
      setShowFixedServiceForm(true);
    }
    setServiceType(type);
    setEditingService(service);
  };

  // Abre el mismo modal de edición pero directo en la pestaña Receta.
  const handleEditRecipe = (
    service: VariableService | FixedService,
    type: ServiceType,
  ) => {
    setInitialFormTab("receta");
    if (type === ServiceType.VARIABLE) {
      setShowVariableServiceForm(true);
    } else {
      setShowFixedServiceForm(true);
    }
    setServiceType(type);
    setEditingService(service);
  };

  const handleServiceFormSuccess = async () => {
    // Cerrar ANTES de refrescar (pillada Felipe 03-08): el cierre iba al
    // final de los refrescos, y si el usuario abría otra ficha mientras
    // tanto, el apagado tardío cerraba SU modal recién abierto.
    if (serviceType === ServiceType.VARIABLE) {
      setShowVariableServiceForm(false);
    } else {
      setShowFixedServiceForm(false);
    }
    setEditingService(null);
    await loadServices();
    await loadRecipeCosts();
    // La despensa compartida (base-catalogo) viaja con la marca no_cost:
    // un solo aviso al guardar para que Gestión se entere sin esperar
    // los 5 minutos de frescura. No agrega viajes en la navegación.
    await queryClient.invalidateQueries({
      queryKey: ["logistica", "compras", "base"],
    });
  };

  const handleCloseServiceForm = () => {
    if (serviceType === ServiceType.VARIABLE) {
      setShowVariableServiceForm(false);
    } else {
      setShowFixedServiceForm(false);
    }
    setEditingService(null);
    // La receta se guarda por línea (sin pasar por onSuccess): refrescar
    // costos al cerrar el modal para que la lista quede al día.
    loadRecipeCosts();
  };

  const handleToggleActive = async (
    service: VariableService | FixedService,
    type: ServiceType,
  ) => {
    const nextActive = service.is_active === false;
    try {
      if (type === ServiceType.VARIABLE) {
        await updateVariableService(service.id, { is_active: nextActive });
      } else {
        await updateFixedService(service.id, { is_active: nextActive });
      }
      await loadServices();
    } catch (error) {
      console.error("Error al actualizar el estado del servicio", error);
      toast.error("No se pudo actualizar el estado del servicio.");
    }
  };

  const handleRenameCategory = async (id: number, name: string) => {
    await updateCategoryById(id, { name });
    await loadServices();
  };

  const handleToggleCategoryActive = async (
    id: number,
    nextActive: boolean,
  ) => {
    await updateCategoryById(id, { is_active: nextActive });
    await loadServices();
  };

  // «Lleva horario» (migración 218): apagado, sus servicios no piden hora
  // en la Ficha de Cocina ni en el resumen del día.
  const handleToggleCategoryHorario = async (
    id: number,
    llevaHorario: boolean,
  ) => {
    await updateCategoryById(id, { lleva_horario: llevaHorario });
    await loadServices();
  };

  const handleReorderCategories = async (orderedIds: number[]) => {
    await reorderCategories(orderedIds);
    await loadServices();
  };

  // Delete a category, surfacing the backend "orphan guard": if any service
  // would be left with no category, the backend returns 409 + service_ids.
  const handleDeleteCategory = async (id: number) => {
    try {
      await deleteCategoryById(id);
      await loadServices();
    } catch (err) {
      const data = (
        err as {
          response?: { data?: { message?: string; service_ids?: number[] } };
        }
      )?.response?.data;
      if (data?.service_ids?.length) {
        const names = data.service_ids
          .map((sid) => variableServices.find((s) => s.id === sid)?.name)
          .filter((n): n is string => !!n);
        const list = names.length
          ? names.join(", ")
          : `${data.service_ids.length} servicio(s)`;
        throw new Error(
          `No se puede eliminar: estos servicios quedarían sin categoría: ${list}. Asígnalos a otra categoría primero.`,
        );
      }
      throw new Error(data?.message || "No se pudo eliminar la categoría.");
    }
  };

  // (03-08, Tanda 3a) La confirmación vive en la fila (cajita de la
  // casa anclada al basurero), ya no en el diálogo del navegador.
  const handleDeleteService = async (serviceId: number, type: ServiceType) => {
    try {
      if (type === ServiceType.VARIABLE) {
        await removeVariableService(serviceId);
      } else {
        await removeFixedService(serviceId);
      }
    } catch (error) {
      console.error("Error al eliminar el servicio", error);
      // El servidor ahora rebota los servicios ocupados con un motivo
      // claro ("se usa en N cotizaciones…"): mostrarlo tal cual. Antes
      // este catch NO cortaba y el "Servicio eliminado." salía igual,
      // mintiendo encima del error (13-08).
      const motivo = (error as { response?: { data?: { message?: string } } })
        ?.response?.data?.message;
      toast.error(motivo || "No se pudo eliminar el servicio.");
      return;
    }
    toast.success("Servicio eliminado.");
    await loadServices();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">
          Gestión de Servicios
        </h1>
        {/* Botonera sobria (30-07): blanco y borde fino — el azul fuerte
            se reserva para Guardar. Nueva categoría vive arriba, a la
            vista, no escondida en el formulario de servicio. */}
        <div
          className={`flex items-center gap-2 ${soloLectura ? "hidden" : ""}`}
        >
          <div className="relative">
            {newTopCategory !== null ? (
              <span className="flex items-center gap-1">
                <input
                  autoFocus
                  value={newTopCategory}
                  onChange={(e) => setNewTopCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void crearCategoriaArriba();
                    if (e.key === "Escape") setNewTopCategory(null);
                  }}
                  placeholder="Nombre de la categoría"
                  className="w-56 px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={savingTopCategory || !newTopCategory.trim()}
                  onClick={() => void crearCategoriaArriba()}
                  className="px-3 py-2 text-sm font-semibold bg-blue-600 text-white rounded-lg disabled:opacity-50"
                >
                  Crear
                </button>
                <button
                  type="button"
                  onClick={() => setNewTopCategory(null)}
                  className="px-2 py-2 text-sm text-gray-500"
                >
                  ✕
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setNewTopCategory("")}
                className="bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 flex items-center space-x-2"
              >
                <Plus size={16} />
                <span>Nueva categoría</span>
              </button>
            )}
          </div>
          <div className="relative" ref={createMenuRef}>
            <button
              onClick={() => setShowCreateMenu((v) => !v)}
              className="bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 flex items-center space-x-2"
            >
              <Plus size={16} />
              <span>Nuevo servicio</span>
            </button>
            {showCreateMenu && (
              <div className="absolute right-0 top-full mt-1 z-20 w-56 bg-white border border-gray-200 rounded-lg shadow-lg py-1 text-gray-700">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateMenu(false);
                    handleCreateService(ServiceType.VARIABLE);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <Tag size={15} className="text-blue-600" /> Servicio variable
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateMenu(false);
                    handleCreateService(ServiceType.FIXED);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <Pin size={15} className="text-green-600" /> Servicio fijo
                </button>
                <div className="my-1 border-t border-gray-100" />
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateMenu(false);
                    setShowUpload(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <FileSpreadsheet size={15} className="text-gray-500" />{" "}
                  Importar desde Excel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Success/Error Messages */}
      {uploadSuccess && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <p className="text-green-800">{uploadSuccess}</p>
        </div>
      )}

      {uploadError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-red-800">{uploadError}</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-red-800">
            No se pudieron cargar los servicios: {error}
          </p>
        </div>
      )}

      {loading && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p className="text-blue-800">Cargando servicios…</p>
        </div>
      )}

      {/* Excel Upload Dialog */}
      <ExcelUpload
        isOpen={showUpload}
        onClose={handleUploadClose}
        onSuccess={handleUploadSuccess}
      />

      {/* Buscador del catálogo (en el lugar del antiguo subtítulo
          "Servicios Variables"): filtra variables Y fijos a la vez. */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-xs flex-1 min-w-[220px]">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            size={16}
          />
          <input
            value={svcSearch}
            onChange={(e) => setSvcSearch(e.target.value)}
            placeholder="Buscar servicio…"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <div className="min-w-[240px]">
          <MultiSelect
            options={RECIPE_FILTER_OPTIONS}
            value={recipeFilter}
            onChange={setRecipeFilter}
            placeholder="Filtrar por receta"
            className="w-full"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowInactive((v) => !v)}
          className={`px-3 py-2 text-sm font-semibold rounded-lg border whitespace-nowrap ${
            showInactive
              ? "bg-blue-50 border-blue-300 text-blue-700"
              : "bg-white border-gray-300 text-gray-600 hover:bg-gray-50"
          }`}
          title="Los servicios inactivos se ocultan por defecto"
        >
          {showInactive
            ? "Ocultar inactivos"
            : `Ver inactivos (${inactiveCount})`}
        </button>
        {recipeFilterActive && (
          <span className="text-sm text-gray-600">
            Mostrando {shownVariableServices.length + shownFixedServices.length}{" "}
            de {totalCount}
          </span>
        )}
      </div>

      {/* Variable services grouped by category. Each category box header has
          the drag handle (reorder categories) and the ⋮ menu (rename /
          activate-deactivate / delete). Services inside drag to reorder. */}
      <VariableServicesByCategory
        companyId={company?.id ? Number(company.id) : null}
        orderedCategories={orderedCategories.filter(
          (c) => showInactive || c.is_active !== false,
        )}
        variableServices={shownVariableServices}
        usedCodes={usedCodes}
        categoryLinks={categoryLinks}
        searchActive={searchingSvc || recipeFilterActive}
        soloLectura={soloLectura}
        onEdit={(s) => handleEditService(s, ServiceType.VARIABLE)}
        onEditRecipe={(s) => handleEditRecipe(s, ServiceType.VARIABLE)}
        recipeCosts={recipeCosts}
        onDelete={(id) => handleDeleteService(id, ServiceType.VARIABLE)}
        onToggleActive={(s) => handleToggleActive(s, ServiceType.VARIABLE)}
        onReordered={loadServices}
        onRenameCategory={handleRenameCategory}
        onToggleCategoryActive={handleToggleCategoryActive}
        onToggleCategoryHorario={handleToggleCategoryHorario}
        onDeleteCategory={handleDeleteCategory}
        onReorderCategories={handleReorderCategories}
      />

      {/* Servicios FIJOS por sección (migración 53): cajas con nombre
          libre y arrastre, ídem variables. Con filtro activo y sin
          coincidencias se avisa, en vez de dejar cajas vacías. */}
      <div className="mt-6">
        {(searchingSvc || recipeFilterActive) &&
        shownFixedServices.length === 0 ? (
          <p className="text-sm text-gray-500 italic">
            Ningún servicio fijo coincide con el filtro.
          </p>
        ) : (
          <FixedServicesBySection
            fixedServices={shownFixedServices}
            usedCodes={usedCodes}
            fixedCosts={fixedCosts}
            soloLectura={soloLectura}
            onEdit={(s) => handleEditService(s, ServiceType.FIXED)}
            onEditRecipe={(s) => handleEditRecipe(s, ServiceType.FIXED)}
            onDelete={(id) => handleDeleteService(id, ServiceType.FIXED)}
            onToggleActive={(s) => handleToggleActive(s, ServiceType.FIXED)}
            onServicesChanged={() => void loadServices()}
          />
        )}
      </div>

      <FixedServiceForm
        isOpen={showFixedServiceForm}
        onClose={handleCloseServiceForm}
        onSuccess={handleServiceFormSuccess}
        service={editingService as FixedService | undefined}
        isEditing={!!editingService}
        initialTab={initialFormTab}
        soloCosteo={soloLectura}
      />

      <VariableServiceForm
        isOpen={showVariableServiceForm}
        onClose={handleCloseServiceForm}
        onSuccess={handleServiceFormSuccess}
        service={editingService as VariableService | undefined}
        isEditing={!!editingService}
        initialTab={initialFormTab}
        allCategories={orderedCategories}
        allCategoryLinks={categoryLinks}
        soloCosteo={soloLectura}
      />
    </div>
  );
}
