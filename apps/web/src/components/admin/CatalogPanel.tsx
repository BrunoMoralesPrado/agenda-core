"use client";

import {
  adminResourceSchema,
  adminServiceSchema,
  createResourceInputSchema,
  createServiceInputSchema,
  updateResourceInputSchema,
  updateServiceInputSchema,
  type AdminResource,
  type AdminService
} from "@agenda-core/api";
import type { ResourceKind, ServiceMode } from "@agenda-core/core";
import {
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type FormEvent
} from "react";
import {
  formatCentsToPesosInput,
  formatPriceMxn,
  formatResourceKindLabel,
  formatServiceModeLabel,
  parseApiErrorMessage,
  parseMxnPesosToCents
} from "./admin-format";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  EditIcon,
  LayersIcon,
  PlusIcon,
  UserIcon
} from "./admin-icons";

export interface CatalogPanelProps {
  readonly tenantSlug: string;
  readonly resources: readonly AdminResource[];
  readonly services: readonly AdminService[];
  readonly onResourcesChange: (next: AdminResource[]) => void;
  readonly onServicesChange: (next: AdminService[]) => void;
  readonly onAnnounce: (message: string) => void;
}

function parseResourcePayload(rawJson: unknown): AdminResource | null {
  const direct = adminResourceSchema.safeParse(rawJson);
  if (direct.success) {
    return direct.data;
  }
  if (rawJson && typeof rawJson === "object" && "resource" in rawJson) {
    const nested = adminResourceSchema.safeParse(
      (rawJson as { resource?: unknown }).resource
    );
    if (nested.success) {
      return nested.data;
    }
  }
  return null;
}

function parseServicePayload(rawJson: unknown): AdminService | null {
  const direct = adminServiceSchema.safeParse(rawJson);
  if (direct.success) {
    return direct.data;
  }
  if (rawJson && typeof rawJson === "object" && "service" in rawJson) {
    const nested = adminServiceSchema.safeParse(
      (rawJson as { service?: unknown }).service
    );
    if (nested.success) {
      return nested.data;
    }
  }
  return null;
}

type ServiceFieldName = "name" | "duration" | "price" | "capacity";
type ServiceFieldErrors = Partial<Record<ServiceFieldName, string>>;

function validateServiceFormValues(values: {
  readonly name: string;
  readonly mode: ServiceMode;
  readonly capacity: string;
  readonly duration: string;
  readonly pricePesos: string;
}): ServiceFieldErrors {
  const errors: ServiceFieldErrors = {};

  const trimmedName = values.name.trim();
  if (trimmedName.length < 2) {
    errors.name = "Escribe un nombre de al menos 2 caracteres.";
  } else if (trimmedName.length > 120) {
    errors.name = "El nombre no puede superar 120 caracteres.";
  }

  const parsedDuration = Number.parseInt(values.duration.trim(), 10);
  if (!/^\d+$/u.test(values.duration.trim()) || Number.isNaN(parsedDuration)) {
    errors.duration = "Indica la duración en minutos enteros.";
  } else if (parsedDuration < 5 || parsedDuration > 480) {
    errors.duration = "La duración debe estar entre 5 y 480 minutos.";
  }

  const parsedCents = parseMxnPesosToCents(values.pricePesos);
  if (parsedCents === null) {
    errors.price = "Ingresa un monto válido en pesos (por ejemplo, 550 o 550.50).";
  }

  if (values.mode === "group") {
    const parsedCapacity = Number.parseInt(values.capacity.trim(), 10);
    if (!/^\d+$/u.test(values.capacity.trim()) || Number.isNaN(parsedCapacity)) {
      errors.capacity = "Indica cuántas personas pueden reservar a la vez.";
    } else if (parsedCapacity < 2 || parsedCapacity > 200) {
      errors.capacity = "Los servicios grupales requieren entre 2 y 200 lugares.";
    }
  }

  return errors;
}

export function CatalogPanel({
  tenantSlug,
  resources,
  services,
  onResourcesChange,
  onServicesChange,
  onAnnounce
}: CatalogPanelProps) {
  // Resource form state
  const [editingResourceId, setEditingResourceId] = useState<string | null>(
    null
  );
  const [resourceName, setResourceName] = useState<string>("");
  const [resourceKind, setResourceKind] = useState<ResourceKind>("specialist");
  const [resourceNameTouched, setResourceNameTouched] =
    useState<boolean>(false);
  const [resourceHasSubmitted, setResourceHasSubmitted] =
    useState<boolean>(false);
  const [resourceNameError, setResourceNameError] = useState<string | null>(
    null
  );
  const [resourceAlert, setResourceAlert] = useState<string | null>(null);
  const [resourceNotice, setResourceNotice] = useState<string | null>(null);
  const [isSavingResource, setIsSavingResource] = useState<boolean>(false);
  const [togglingResourceId, setTogglingResourceId] = useState<string | null>(
    null
  );

  const resourceNameInputRef = useRef<HTMLInputElement | null>(null);

  // Service form state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceName, setServiceName] = useState<string>("");
  const [serviceMode, setServiceMode] = useState<ServiceMode>("one_to_one");
  const [serviceCapacity, setServiceCapacity] = useState<string>("1");
  const [serviceDuration, setServiceDuration] = useState<string>("45");
  const [servicePricePesos, setServicePricePesos] = useState<string>("500");

  const [serviceTouched, setServiceTouched] = useState<
    Record<ServiceFieldName, boolean>
  >({
    name: false,
    duration: false,
    price: false,
    capacity: false
  });
  const [serviceHasSubmitted, setServiceHasSubmitted] =
    useState<boolean>(false);
  const [serviceFieldErrors, setServiceFieldErrors] =
    useState<ServiceFieldErrors>({});
  const [serviceAlert, setServiceAlert] = useState<string | null>(null);
  const [serviceNotice, setServiceNotice] = useState<string | null>(null);
  const [isSavingService, setIsSavingService] = useState<boolean>(false);

  const serviceNameInputRef = useRef<HTMLInputElement | null>(null);

  const validateResourceName = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (trimmed.length < 2) {
      return "Escribe un nombre de al menos 2 caracteres.";
    }
    if (trimmed.length > 120) {
      return "El nombre no puede superar 120 caracteres.";
    }
    return null;
  };

  const resetResourceForm = () => {
    setEditingResourceId(null);
    setResourceName("");
    setResourceKind("specialist");
    setResourceNameTouched(false);
    setResourceHasSubmitted(false);
    setResourceNameError(null);
  };

  const handleStartEditResource = (resource: AdminResource) => {
    setEditingResourceId(resource.id);
    setResourceName(resource.name);
    setResourceKind(resource.kind);
    setResourceNameTouched(false);
    setResourceHasSubmitted(false);
    setResourceNameError(null);
    setResourceAlert(null);
    setResourceNotice(null);
    resourceNameInputRef.current?.focus();
  };

  const handleResourceSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResourceHasSubmitted(true);
    setResourceAlert(null);
    setResourceNotice(null);

    const nameError = validateResourceName(resourceName);
    setResourceNameError(nameError);
    if (nameError) {
      resourceNameInputRef.current?.focus();
      return;
    }

    setIsSavingResource(true);

    try {
      const isEditing = editingResourceId !== null;
      const url = isEditing
        ? `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/resources/${encodeURIComponent(editingResourceId)}`
        : `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/resources`;

      const payload = isEditing
        ? updateResourceInputSchema.parse({
            name: resourceName.trim(),
            kind: resourceKind
          })
        : createResourceInputSchema.parse({
            name: resourceName.trim(),
            kind: resourceKind,
            isActive: true
          });

      const response = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setResourceAlert(
          parseApiErrorMessage(
            rawJson,
            "No pudimos guardar el especialista o espacio."
          )
        );
        return;
      }

      const saved = parseResourcePayload(rawJson);
      if (!saved) {
        setResourceAlert("Recibimos una respuesta inesperada al guardar.");
        return;
      }

      const nextList = isEditing
        ? resources.map((item) => (item.id === saved.id ? saved : item))
        : [...resources, saved].sort((a, b) => a.name.localeCompare(b.name));

      onResourcesChange(nextList);
      const message = isEditing
        ? `Datos de "${saved.name}" actualizados.`
        : `"${saved.name}" agregado al catálogo.`;
      setResourceNotice(message);
      onAnnounce(message);
      resetResourceForm();
    } catch {
      setResourceAlert(
        "No pudimos conectar con el servidor para guardar los cambios."
      );
    } finally {
      setIsSavingResource(false);
    }
  };

  const handleToggleResourceActive = async (resource: AdminResource) => {
    setTogglingResourceId(resource.id);
    setResourceAlert(null);
    setResourceNotice(null);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/resources/${encodeURIComponent(resource.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !resource.isActive })
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setResourceAlert(
          parseApiErrorMessage(
            rawJson,
            "No pudimos cambiar el estado de disponibilidad."
          )
        );
        return;
      }

      const updated = parseResourcePayload(rawJson) ?? {
        ...resource,
        isActive: !resource.isActive
      };

      onResourcesChange(
        resources.map((item) => (item.id === updated.id ? updated : item))
      );

      const message = updated.isActive
        ? `"${updated.name}" ahora está activo para recibir citas.`
        : `"${updated.name}" quedó pausado en la página pública.`;
      setResourceNotice(message);
      onAnnounce(message);
    } catch {
      setResourceAlert(
        "No pudimos conectar con el servidor para actualizar el recurso."
      );
    } finally {
      setTogglingResourceId(null);
    }
  };

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setServiceName("");
    setServiceMode("one_to_one");
    setServiceCapacity("1");
    setServiceDuration("45");
    setServicePricePesos("500");
    setServiceTouched({
      name: false,
      duration: false,
      price: false,
      capacity: false
    });
    setServiceHasSubmitted(false);
    setServiceFieldErrors({});
  };

  const handleStartEditService = (service: AdminService) => {
    setEditingServiceId(service.id);
    setServiceName(service.name);
    setServiceMode(service.mode);
    setServiceCapacity(String(service.capacity));
    setServiceDuration(String(service.durationMinutes));
    setServicePricePesos(formatCentsToPesosInput(service.priceCents));
    setServiceTouched({
      name: false,
      duration: false,
      price: false,
      capacity: false
    });
    setServiceHasSubmitted(false);
    setServiceFieldErrors({});
    setServiceAlert(null);
    setServiceNotice(null);
    serviceNameInputRef.current?.focus();
  };

  const handleServiceModeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextMode = event.target.value as ServiceMode;
    setServiceMode(nextMode);
    if (nextMode === "one_to_one") {
      setServiceCapacity("1");
      setServiceFieldErrors((prev) => ({ ...prev, capacity: undefined }));
    } else {
      const currentCap = Number.parseInt(serviceCapacity, 10);
      if (Number.isNaN(currentCap) || currentCap < 2) {
        setServiceCapacity("6");
      }
    }
  };

  const handleServiceFieldBlur = (event: FocusEvent<HTMLInputElement>) => {
    const field = event.currentTarget.dataset.field as
      | ServiceFieldName
      | undefined;
    if (!field) {
      return;
    }
    setServiceTouched((prev) => ({ ...prev, [field]: true }));
    const errors = validateServiceFormValues({
      name: serviceName,
      mode: serviceMode,
      capacity: serviceCapacity,
      duration: serviceDuration,
      pricePesos: servicePricePesos
    });
    setServiceFieldErrors((prev) => ({ ...prev, [field]: errors[field] }));
  };

  const shouldShowServiceError = (field: ServiceFieldName): boolean =>
    Boolean(
      (serviceHasSubmitted || serviceTouched[field]) &&
        serviceFieldErrors[field]
    );

  const handleServiceSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServiceHasSubmitted(true);
    setServiceAlert(null);
    setServiceNotice(null);

    const errors = validateServiceFormValues({
      name: serviceName,
      mode: serviceMode,
      capacity: serviceCapacity,
      duration: serviceDuration,
      pricePesos: servicePricePesos
    });
    setServiceFieldErrors(errors);

    if (Object.values(errors).some(Boolean)) {
      return;
    }

    const priceCents = parseMxnPesosToCents(servicePricePesos);
    if (priceCents === null) {
      return;
    }

    const durationMinutes = Number.parseInt(serviceDuration.trim(), 10);
    const capacity =
      serviceMode === "one_to_one"
        ? 1
        : Number.parseInt(serviceCapacity.trim(), 10);

    setIsSavingService(true);

    try {
      const isEditing = editingServiceId !== null;
      const url = isEditing
        ? `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/services/${encodeURIComponent(editingServiceId)}`
        : `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/services`;

      const payload = isEditing
        ? updateServiceInputSchema.parse({
            name: serviceName.trim(),
            durationMinutes,
            priceCents,
            mode: serviceMode,
            capacity
          })
        : createServiceInputSchema.parse({
            name: serviceName.trim(),
            durationMinutes,
            priceCents,
            mode: serviceMode,
            capacity
          });

      const response = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setServiceAlert(
          parseApiErrorMessage(rawJson, "No pudimos guardar este servicio.")
        );
        return;
      }

      const saved = parseServicePayload(rawJson);
      if (!saved) {
        setServiceAlert(
          "Recibimos una respuesta inesperada al guardar el servicio."
        );
        return;
      }

      const nextList = isEditing
        ? services.map((item) => (item.id === saved.id ? saved : item))
        : [...services, saved].sort((a, b) => a.name.localeCompare(b.name));

      onServicesChange(nextList);
      const message = isEditing
        ? `Servicio "${saved.name}" actualizado.`
        : `Servicio "${saved.name}" creado.`;
      setServiceNotice(message);
      onAnnounce(message);
      resetServiceForm();
    } catch {
      setServiceAlert(
        "No pudimos conectar con el servidor para guardar el servicio."
      );
    } finally {
      setIsSavingService(false);
    }
  };

  const resourceErrorVisible = Boolean(
    (resourceHasSubmitted || resourceNameTouched) && resourceNameError
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="relative overflow-hidden rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <svg
          width="24"
          height="34"
          viewBox="0 0 24 34"
          fill="none"
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute right-5 top-0 hidden sm:block"
        >
          <path d="M2 0H22V31L12 24.5L2 31V0Z" fill="var(--marker)" />
        </svg>

        <div className="sm:pr-8">
          <h2 className="font-serif text-[1.625rem] leading-[1.15] text-primary sm:text-[1.875rem]">
            Servicios y espacios de atención
          </h2>
          <p className="mt-1.5 max-w-[62ch] text-[0.9375rem] leading-[1.55] text-muted">
            Registra quién atiende o qué salas tienes disponibles, junto con la
            duración, cupo y tarifa de cada servicio que ofreces.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recursos */}
        <section
          aria-labelledby="catalog-resources-heading"
          className="flex flex-col gap-4 rounded-2xl border border-subtle bg-surface p-5"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <UserIcon size={20} />
            </span>
            <div>
              <h3
                id="catalog-resources-heading"
                className="text-[1.25rem] font-semibold leading-[1.3] text-primary"
              >
                Especialistas y espacios
              </h3>
              <p className="mt-0.5 text-[0.9375rem] text-muted">
                Personas, consultorios o salas que atienden las citas.
              </p>
            </div>
          </div>

        {resourceAlert ? (
          <div
            role="alert"
            className="ui-reveal flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3 text-[0.9375rem] text-state-conflict"
          >
            <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{resourceAlert}</span>
          </div>
        ) : null}

        {resourceNotice ? (
          <div className="ui-reveal flex items-start gap-3 rounded-xl border border-state-success-border bg-state-success-bg px-4 py-3 text-[0.9375rem] text-state-success">
            <CheckCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{resourceNotice}</span>
          </div>
        ) : null}

        <form
          onSubmit={handleResourceSubmit}
          noValidate
          className="flex flex-col gap-3 rounded-xl border border-subtle bg-subtle/65 p-4"
        >
          <p className="text-[0.9375rem] font-semibold text-primary">
            {editingResourceId
              ? "Editar especialista o espacio"
              : "Agregar especialista o espacio"}
          </p>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="resource-name-input"
              className="text-[0.875rem] font-medium text-primary"
            >
              Nombre visible
            </label>
            <input
              ref={resourceNameInputRef}
              id="resource-name-input"
              type="text"
              required
              maxLength={120}
              disabled={isSavingResource}
              value={resourceName}
              placeholder="Ej. Dra. Sofía Ramírez o Sala Funcional 1"
              aria-invalid={resourceErrorVisible ? "true" : "false"}
              aria-describedby={
                resourceErrorVisible ? "resource-name-error" : undefined
              }
              onChange={(event) => {
                const val = event.target.value;
                setResourceName(val);
                if (resourceNameError) {
                  setResourceNameError(validateResourceName(val));
                }
              }}
              onBlur={() => {
                setResourceNameTouched(true);
                setResourceNameError(validateResourceName(resourceName));
              }}
              className="touch-target min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
            />
            {resourceErrorVisible ? (
              <p
                id="resource-name-error"
                className="text-[0.8125rem] font-medium text-state-conflict"
              >
                {resourceNameError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="resource-kind-select"
              className="text-[0.875rem] font-medium text-primary"
            >
              Tipo
            </label>
            <div className="relative">
              <select
                id="resource-kind-select"
                disabled={isSavingResource}
                value={resourceKind}
                onChange={(event) =>
                  setResourceKind(event.target.value as ResourceKind)
                }
                className="touch-target min-h-[48px] w-full appearance-none rounded-xl border border-strong bg-surface py-2.5 pl-3.5 pr-10 text-base text-primary"
              >
                <option value="specialist">Especialista o instructor</option>
                <option value="room">Espacio, consultorio o sala</option>
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                <ChevronDownIcon size={17} />
              </span>
            </div>
          </div>

          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isSavingResource}
              className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <PlusIcon size={17} />
              <span>
                {isSavingResource
                  ? "Guardando..."
                  : editingResourceId
                    ? "Guardar cambios"
                    : "Agregar al catálogo"}
              </span>
            </button>
            {editingResourceId ? (
              <button
                type="button"
                disabled={isSavingResource}
                onClick={resetResourceForm}
                className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl border border-strong bg-surface px-4 py-2.5 text-[0.9375rem] font-medium text-primary hover:bg-subtle"
              >
                Cancelar edición
              </button>
            ) : null}
          </div>
        </form>

        {resources.length === 0 ? (
          <p className="rounded-xl border border-subtle bg-subtle px-4 py-6 text-center text-[0.9375rem] text-muted">
            Aún no hay especialistas ni espacios registrados.
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {resources.map((resource) => {
              const isToggling = togglingResourceId === resource.id;

              return (
                <li
                  key={resource.id}
                  className="flex flex-col gap-3 rounded-xl border border-subtle bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-primary">
                        {resource.name}
                      </span>
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[0.75rem] font-semibold ${
                          resource.isActive
                            ? "border-state-success-border bg-state-success-bg text-state-success"
                            : "border-subtle bg-subtle text-muted"
                        }`}
                      >
                        {resource.isActive ? "Activo" : "Inactivo"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[0.875rem] text-muted">
                      {formatResourceKindLabel(resource.kind)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleStartEditResource(resource)}
                      className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-strong bg-surface px-3 py-2 text-[0.875rem] font-medium text-primary hover:bg-subtle"
                    >
                      <EditIcon size={15} />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      disabled={isToggling}
                      onClick={() => void handleToggleResourceActive(resource)}
                      className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl border border-strong bg-surface px-3 py-2 text-[0.875rem] font-medium text-primary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isToggling
                        ? "Actualizando..."
                        : resource.isActive
                          ? "Desactivar"
                          : "Activar"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Servicios */}
      <section
        aria-labelledby="catalog-services-heading"
        className="flex flex-col gap-4 rounded-2xl border border-subtle bg-surface p-5"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <LayersIcon size={20} />
          </span>
          <div>
            <h3
              id="catalog-services-heading"
              className="text-[1.25rem] font-semibold leading-[1.3] text-primary"
            >
              Servicios y tarifas
            </h3>
            <p className="mt-0.5 text-[0.9375rem] text-muted">
              Duración, modalidad individual o grupal y precio en MXN.
            </p>
          </div>
        </div>

        {serviceAlert ? (
          <div
            role="alert"
            className="ui-reveal flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3 text-[0.9375rem] text-state-conflict"
          >
            <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{serviceAlert}</span>
          </div>
        ) : null}

        {serviceNotice ? (
          <div className="ui-reveal flex items-start gap-3 rounded-xl border border-state-success-border bg-state-success-bg px-4 py-3 text-[0.9375rem] text-state-success">
            <CheckCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{serviceNotice}</span>
          </div>
        ) : null}

        <form
          onSubmit={handleServiceSubmit}
          noValidate
          className="flex flex-col gap-3 rounded-xl border border-subtle bg-subtle/65 p-4"
        >
          <p className="text-[0.9375rem] font-semibold text-primary">
            {editingServiceId ? "Editar servicio" : "Crear nuevo servicio"}
          </p>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="service-name-input"
              className="text-[0.875rem] font-medium text-primary"
            >
              Nombre del servicio
            </label>
            <input
              ref={serviceNameInputRef}
              id="service-name-input"
              data-field="name"
              type="text"
              required
              maxLength={120}
              disabled={isSavingService}
              value={serviceName}
              placeholder="Ej. Valoración inicial o Clase grupal de fuerza"
              aria-invalid={shouldShowServiceError("name") ? "true" : "false"}
              aria-describedby={
                shouldShowServiceError("name")
                  ? "service-name-error"
                  : undefined
              }
              onChange={(event) => {
                const val = event.target.value;
                setServiceName(val);
                if (serviceFieldErrors.name) {
                  const errs = validateServiceFormValues({
                    name: val,
                    mode: serviceMode,
                    capacity: serviceCapacity,
                    duration: serviceDuration,
                    pricePesos: servicePricePesos
                  });
                  setServiceFieldErrors((prev) => ({
                    ...prev,
                    name: errs.name
                  }));
                }
              }}
              onBlur={handleServiceFieldBlur}
              className="touch-target min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
            />
            {shouldShowServiceError("name") ? (
              <p
                id="service-name-error"
                className="text-[0.8125rem] font-medium text-state-conflict"
              >
                {serviceFieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="service-mode-select"
                className="text-[0.875rem] font-medium text-primary"
              >
                Modalidad
              </label>
              <div className="relative">
                <select
                  id="service-mode-select"
                  disabled={isSavingService}
                  value={serviceMode}
                  onChange={handleServiceModeChange}
                  className="touch-target min-h-[48px] w-full appearance-none rounded-xl border border-strong bg-surface py-2.5 pl-3.5 pr-10 text-base text-primary"
                >
                  <option value="one_to_one">Individual (1 persona)</option>
                  <option value="group">Grupal (2 o más cupos)</option>
                </select>
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                  <ChevronDownIcon size={17} />
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="service-capacity-input"
                className="text-[0.875rem] font-medium text-primary"
              >
                Cupo por horario
              </label>
              <input
                id="service-capacity-input"
                data-field="capacity"
                type="number"
                inputMode="numeric"
                min={serviceMode === "one_to_one" ? 1 : 2}
                max={200}
                disabled={isSavingService || serviceMode === "one_to_one"}
                value={serviceMode === "one_to_one" ? "1" : serviceCapacity}
                aria-invalid={
                  shouldShowServiceError("capacity") ? "true" : "false"
                }
                aria-describedby={
                  shouldShowServiceError("capacity")
                    ? "service-capacity-error"
                    : undefined
                }
                onChange={(event) => {
                  const val = event.target.value;
                  setServiceCapacity(val);
                  if (serviceFieldErrors.capacity) {
                    const errs = validateServiceFormValues({
                      name: serviceName,
                      mode: serviceMode,
                      capacity: val,
                      duration: serviceDuration,
                      pricePesos: servicePricePesos
                    });
                    setServiceFieldErrors((prev) => ({
                      ...prev,
                      capacity: errs.capacity
                    }));
                  }
                }}
                onBlur={handleServiceFieldBlur}
                className="touch-target tabular-nums min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary disabled:bg-subtle disabled:text-muted"
              />
              {shouldShowServiceError("capacity") ? (
                <p
                  id="service-capacity-error"
                  className="text-[0.8125rem] font-medium text-state-conflict"
                >
                  {serviceFieldErrors.capacity}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="service-duration-input"
                className="text-[0.875rem] font-medium text-primary"
              >
                Duración (minutos)
              </label>
              <input
                id="service-duration-input"
                data-field="duration"
                type="number"
                inputMode="numeric"
                min={5}
                max={480}
                step={5}
                required
                disabled={isSavingService}
                value={serviceDuration}
                aria-invalid={
                  shouldShowServiceError("duration") ? "true" : "false"
                }
                aria-describedby={
                  shouldShowServiceError("duration")
                    ? "service-duration-error"
                    : undefined
                }
                onChange={(event) => {
                  const val = event.target.value;
                  setServiceDuration(val);
                  if (serviceFieldErrors.duration) {
                    const errs = validateServiceFormValues({
                      name: serviceName,
                      mode: serviceMode,
                      capacity: serviceCapacity,
                      duration: val,
                      pricePesos: servicePricePesos
                    });
                    setServiceFieldErrors((prev) => ({
                      ...prev,
                      duration: errs.duration
                    }));
                  }
                }}
                onBlur={handleServiceFieldBlur}
                className="touch-target tabular-nums min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
              />
              {shouldShowServiceError("duration") ? (
                <p
                  id="service-duration-error"
                  className="text-[0.8125rem] font-medium text-state-conflict"
                >
                  {serviceFieldErrors.duration}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="service-price-input"
                className="text-[0.875rem] font-medium text-primary"
              >
                Precio (MXN)
              </label>
              <input
                id="service-price-input"
                data-field="price"
                type="text"
                inputMode="decimal"
                required
                disabled={isSavingService}
                value={servicePricePesos}
                placeholder="550"
                aria-invalid={
                  shouldShowServiceError("price") ? "true" : "false"
                }
                aria-describedby={
                  shouldShowServiceError("price")
                    ? "service-price-error"
                    : undefined
                }
                onChange={(event) => {
                  const val = event.target.value;
                  setServicePricePesos(val);
                  if (serviceFieldErrors.price) {
                    const errs = validateServiceFormValues({
                      name: serviceName,
                      mode: serviceMode,
                      capacity: serviceCapacity,
                      duration: serviceDuration,
                      pricePesos: val
                    });
                    setServiceFieldErrors((prev) => ({
                      ...prev,
                      price: errs.price
                    }));
                  }
                }}
                onBlur={handleServiceFieldBlur}
                className="touch-target tabular-nums min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
              />
              {shouldShowServiceError("price") ? (
                <p
                  id="service-price-error"
                  className="text-[0.8125rem] font-medium text-state-conflict"
                >
                  {serviceFieldErrors.price}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isSavingService}
              className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <PlusIcon size={17} />
              <span>
                {isSavingService
                  ? "Guardando..."
                  : editingServiceId
                    ? "Guardar servicio"
                    : "Crear servicio"}
              </span>
            </button>
            {editingServiceId ? (
              <button
                type="button"
                disabled={isSavingService}
                onClick={resetServiceForm}
                className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl border border-strong bg-surface px-4 py-2.5 text-[0.9375rem] font-medium text-primary hover:bg-subtle"
              >
                Cancelar edición
              </button>
            ) : null}
          </div>
        </form>

        {services.length === 0 ? (
          <p className="rounded-xl border border-subtle bg-subtle px-4 py-6 text-center text-[0.9375rem] text-muted">
            Aún no hay servicios configurados en este negocio.
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {services.map((service) => (
              <li
                key={service.id}
                className="flex flex-col gap-3 rounded-xl border border-subtle bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-primary">{service.name}</p>
                  <p className="tabular-nums mt-0.5 text-[0.875rem] text-muted">
                    {service.durationMinutes} min ·{" "}
                    {formatPriceMxn(service.priceCents)} MXN ·{" "}
                    {formatServiceModeLabel(service.mode, service.capacity)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleStartEditService(service)}
                  className="ui-press touch-target inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-strong bg-surface px-3.5 py-2 text-[0.875rem] font-medium text-primary hover:bg-subtle"
                >
                  <EditIcon size={15} />
                  <span>Editar</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}
