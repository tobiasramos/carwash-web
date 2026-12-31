"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch, getToken } from "@/src/lib/api";
import {
  VEHICLE_TYPE_OPTIONS,
  formatVehicleType,
} from "@/src/lib/vehicleTypes";
import { VehicleIcon } from "@/src/components/VehicleIcon/VehicleIcon";
import {
  APPOINTMENT_STATUS_OPTIONS,
  StatusLabel,
  type AppointmentStatus,
} from "@/src/components/StatusBadge/StatusBadge";
import { ModalSheet } from "@/src/components/ModalSheet/ModalSheet";
import { getServiceIcon } from "@/src/lib/serviceIcons";

interface ServiceItem {
  id: string;
  name: string;
  description: string | null;
  price: number | string;
  durationMin: number;
  vehicleType: string;
}

interface AdminAppointment {
  id: string;
  scheduledAt: string;
  status: AppointmentStatus;
  notes?: string | null;
  user?: {
    id: string;
    name: string;
    email: string;
  };
  vehicle: {
    id: string;
    plate: string;
    brand?: string;
    model: string;
    color?: string | null;
    type: string;
  };
  service: ServiceItem;
}

export default function AdminPage() {
  const router = useRouter();

  const [appointments, setAppointments] = useState<AdminAppointment[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<"ALL" | AppointmentStatus>(
    "ALL",
  );
  const [lastUpdatedId, setLastUpdatedId] = useState<string | null>(null);

  // Modals / Bottom Sheets
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] =
    useState<AdminAppointment | null>(null);
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null);
  const [serviceToDelete, setServiceToDelete] = useState<ServiceItem | null>(
    null,
  );
  const [deletingService, setDeletingService] = useState(false);

  // Service form (description required min 5 chars)
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [durationMin, setDurationMin] = useState("45");
  const [vehicleType, setVehicleType] = useState("CAR_SEDAN");
  const [serviceFormError, setServiceFormError] = useState<string | null>(null);
  const [savingService, setSavingService] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [appointmentsData, servicesData] = await Promise.all([
        apiFetch<AdminAppointment[]>("/appointments"),
        apiFetch<ServiceItem[]>("/services"),
      ]);

      setAppointments(appointmentsData);
      setServices(servicesData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao carregar dados administrativos.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = getToken();
    const role =
      typeof window !== "undefined" ? localStorage.getItem("role") : null;

    if (!token) {
      router.replace("/login");
      return;
    }

    if (role !== "ADMIN") {
      router.replace("/dashboard");
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      void loadData();
    });

    const handleAuthChange = () => {
      setFeedback(null);
      setError(null);
      setLastUpdatedId(null);
      setSelectedAppointment(null);
      setServiceModalOpen(false);
      setServiceToDelete(null);
      const nextToken = getToken();
      const nextRole =
        typeof window !== "undefined" ? localStorage.getItem("role") : null;
      if (!nextToken || nextRole !== "ADMIN") {
        setAppointments([]);
        return;
      }
      void loadData();
    };

    window.addEventListener("carwash-auth-change", handleAuthChange);
    window.addEventListener("storage", handleAuthChange);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("carwash-auth-change", handleAuthChange);
      window.removeEventListener("storage", handleAuthChange);
    };
  }, [loadData, router]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      setFeedback(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function handleStatusChange(
    appointmentId: string,
    newStatus: AppointmentStatus,
    skipConfirm = false,
  ) {
    if (newStatus === "CANCELLED" && !skipConfirm) {
      setPendingCancelId(appointmentId);
      return;
    }

    setError(null);
    setFeedback(null);
    setUpdatingId(appointmentId);

    try {
      await apiFetch(`/appointments/${appointmentId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });

      setPendingCancelId(null);
      setLastUpdatedId(appointmentId);
      setAppointments((prev) =>
        prev.map((apt) =>
          apt.id === appointmentId ? { ...apt, status: newStatus } : apt,
        ),
      );
      setSelectedAppointment((prev) =>
        prev && prev.id === appointmentId ? { ...prev, status: newStatus } : prev,
      );
      setFeedback("Status do agendamento atualizado.");
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const ch = new BroadcastChannel("carwash-availability");
          ch.postMessage({ type: "availability-updated" });
          ch.close();
        } catch {
          // Ignore BroadcastChannel errors
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao atualizar status.",
      );
      await loadData();
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCreateService(e: FormEvent) {
    e.preventDefault();
    setServiceFormError(null);
    setFeedback(null);

    const trimmedDesc = description.trim();
    if (trimmedDesc.length < 5) {
      setServiceFormError(
        "A descrição é obrigatória e deve ter pelo menos 5 caracteres.",
      );
      return;
    }

    if (!name.trim()) {
      setServiceFormError("Informe o nome do serviço.");
      return;
    }

    setSavingService(true);
    try {
      await apiFetch("/services", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: trimmedDesc,
          price: Number(price),
          durationMin: Number(durationMin),
          vehicleType,
        }),
      });

      setName("");
      setDescription("");
      setPrice("");
      setDurationMin("45");
      setServiceModalOpen(false);
      setFeedback("Serviço cadastrado com sucesso!");
      await loadData();
    } catch (err) {
      setServiceFormError(
        err instanceof Error ? err.message : "Erro ao criar serviço.",
      );
    } finally {
      setSavingService(false);
    }
  }

  async function handleConfirmDeleteService() {
    if (!serviceToDelete) return;
    setError(null);
    setFeedback(null);
    setDeletingService(true);

    try {
      await apiFetch(`/services/${serviceToDelete.id}`, {
        method: "DELETE",
      });
      setServiceToDelete(null);
      setFeedback("Serviço removido.");
      await loadData();
    } catch (err) {
      setServiceToDelete(null);
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível excluir o serviço (verifique se há agendamentos vinculados).",
      );
    } finally {
      setDeletingService(false);
    }
  }

  function formatCurrency(value: number | string) {
    const num = Number(value);
    return Number.isNaN(num)
      ? String(value)
      : num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function formatDateTime(iso?: string | null) {
    if (!iso) return "Data não informada";
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "Data inválida";
    return parsed.toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  }

  const filteredAppointments = useMemo(
    () =>
      statusFilter === "ALL"
        ? appointments
        : appointments.filter((apt) => apt.status === statusFilter),
    [appointments, statusFilter],
  );

  const counts = useMemo(
    () => ({
      total: appointments.length,
      pending: appointments.filter((a) => a.status === "PENDING").length,
      inProgress: appointments.filter((a) => a.status === "IN_PROGRESS").length,
      completed: appointments.filter((a) => a.status === "COMPLETED").length,
    }),
    [appointments],
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Painel Operacional
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Controle de agendamentos e catálogo de serviços do lava-rápido.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
            aria-label="Atualizar dados"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setServiceFormError(null);
              setServiceModalOpen(true);
            }}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0369a1] px-4 text-sm font-semibold text-white hover:bg-[#075985] sm:flex-none"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo serviço</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-start justify-between gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Fechar aviso"
            className="shrink-0 cursor-pointer rounded-lg p-0.5 text-red-500 transition-colors hover:bg-red-100 hover:text-red-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {feedback && (
        <div className="mb-5 flex items-start justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar mensagem"
            className="shrink-0 cursor-pointer rounded-lg p-0.5 text-emerald-600 transition-colors hover:bg-emerald-100 hover:text-emerald-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-10">
          {/* Operational KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Total</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {counts.total}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Pendentes</p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
                {counts.pending}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Em lavagem</p>
              <p className="mt-1 font-display text-2xl font-bold text-indigo-700 tabular-nums">
                {counts.inProgress}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Concluídos</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
                {counts.completed}
              </p>
            </div>
          </div>

          {/* General Schedule Section */}
          <section className="space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
                Agenda Geral
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                Exibindo {filteredAppointments.length} de {appointments.length}{" "}
                agendamento(s).
              </p>
            </div>

            {/* Filter strip */}
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === "ALL"
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span>Todos</span>
                <span
                  className={`font-mono tabular-nums ${
                    statusFilter === "ALL" ? "text-slate-300" : "text-slate-400"
                  }`}
                >
                  {appointments.length}
                </span>
              </button>

              {APPOINTMENT_STATUS_OPTIONS.map((opt) => {
                const count = appointments.filter(
                  (a) => a.status === opt.value,
                ).length;
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatusFilter(opt.value)}
                    className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`font-mono tabular-nums ${
                        active ? "text-slate-300" : "text-slate-400"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {filteredAppointments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Nenhum agendamento encontrado para o filtro selecionado.
              </div>
            ) : (
              <>
                {/* Mobile Card Stack */}
                <div className="grid gap-3 md:hidden">
                  {filteredAppointments.map((apt) => {
                    const isHighlighted = apt.id === lastUpdatedId;
                    return (
                      <button
                        key={apt.id}
                        type="button"
                        onClick={() => {
                          setPendingCancelId(null);
                          setSelectedAppointment(apt);
                        }}
                        className={`flex w-full cursor-pointer flex-col gap-3 rounded-2xl border p-4 text-left transition-colors active:scale-[0.99] ${
                          isHighlighted
                            ? "border-emerald-300 bg-emerald-50/40"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <StatusLabel status={apt.status} />
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {apt.service
                              ? formatCurrency(apt.service.price)
                              : "-"}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                            <VehicleIcon
                              type={apt.vehicle?.type}
                              className="h-5 w-7"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {apt.user?.name ?? "Cliente"}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {apt.vehicle?.brand
                                ? `${apt.vehicle.brand} `
                                : ""}
                              {apt.vehicle?.model} ·{" "}
                              <span className="font-mono">
                                {apt.vehicle?.plate}
                              </span>
                            </p>
                          </div>
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                          <span className="truncate pr-2 font-medium text-slate-700">
                            {apt.service?.name}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 font-mono tabular-nums">
                            <Clock
                              className="h-3.5 w-3.5 text-slate-400"
                              aria-hidden="true"
                            />
                            {formatDateTime(apt.scheduledAt)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                        <th className="px-5 py-3">Data / Hora</th>
                        <th className="px-4 py-3">Cliente</th>
                        <th className="px-4 py-3">Veículo</th>
                        <th className="px-4 py-3">Serviço</th>
                        <th className="px-4 py-3">Valor</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAppointments.map((apt) => {
                        const isHighlighted = apt.id === lastUpdatedId;
                        return (
                          <tr
                            key={apt.id}
                            className={`transition-colors hover:bg-slate-50/70 ${
                              isHighlighted ? "bg-emerald-50/40" : ""
                            }`}
                          >
                            <td className="px-5 py-3.5 font-medium text-slate-900 tabular-nums">
                              {formatDateTime(apt.scheduledAt)}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="font-medium text-slate-900">
                                {apt.user?.name ?? "Cliente"}
                              </div>
                              <div className="text-xs text-slate-500">
                                {apt.user?.email}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <VehicleIcon
                                  type={apt.vehicle?.type}
                                  className="h-5 w-7 shrink-0 text-slate-400"
                                />
                                <div>
                                  <div className="text-slate-800">
                                    {apt.vehicle?.brand
                                      ? `${apt.vehicle.brand} `
                                      : ""}
                                    {apt.vehicle?.model}
                                    {apt.vehicle?.color
                                      ? ` (${apt.vehicle.color})`
                                      : ""}
                                  </div>
                                  <div className="font-mono text-xs text-slate-500">
                                    {apt.vehicle?.plate} ·{" "}
                                    {formatVehicleType(apt.vehicle?.type)}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-slate-700">
                              <div>{apt.service?.name}</div>
                              {apt.notes && (
                                <div className="text-xs italic text-slate-500">
                                  Obs: {apt.notes}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 font-mono font-medium text-slate-900 tabular-nums">
                              {apt.service
                                ? formatCurrency(apt.service.price)
                                : "-"}
                            </td>
                            <td className="px-4 py-3.5">
                              <StatusLabel status={apt.status} />
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingCancelId(null);
                                  setSelectedAppointment(apt);
                                }}
                                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#0369a1] hover:bg-sky-50"
                              >
                                Gerenciar
                                <ChevronRight
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Services Catalog Management */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
                  Serviços Cadastrados
                </h2>
                <p className="text-xs text-slate-500">
                  Gerencie preços, descrições e portes atendidos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setServiceFormError(null);
                  setServiceModalOpen(true);
                }}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#0369a1] hover:bg-sky-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Novo
              </button>
            </div>

            {services.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Nenhum serviço cadastrado.
              </div>
            ) : (
              <>
                {/* Mobile Service Cards */}
                <div className="grid gap-3 md:hidden">
                  {services.map((srv) => {
                    const ServiceIcon = getServiceIcon(
                      srv.name,
                      srv.vehicleType,
                    );
                    return (
                      <div
                        key={srv.id}
                        className="rounded-2xl border border-slate-200 bg-white p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0369a1]">
                              <ServiceIcon
                                className="h-4.5 w-4.5"
                                aria-hidden="true"
                              />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900">
                                {srv.name}
                              </p>
                              <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
                                <VehicleIcon
                                  type={srv.vehicleType}
                                  className="h-3.5 w-5"
                                />
                                {formatVehicleType(srv.vehicleType)}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setServiceToDelete(srv)}
                            aria-label={`Excluir serviço ${srv.name}`}
                            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        {srv.description && (
                          <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                            {srv.description}
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 font-mono text-xs tabular-nums">
                          <span className="text-sm font-semibold text-slate-900">
                            {formatCurrency(srv.price)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {srv.durationMin} min
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                        <th className="px-5 py-3">Serviço</th>
                        <th className="px-4 py-3">Porte</th>
                        <th className="px-4 py-3">Duração</th>
                        <th className="px-4 py-3">Preço</th>
                        <th className="px-5 py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {services.map((srv) => {
                        const ServiceIcon = getServiceIcon(
                          srv.name,
                          srv.vehicleType,
                        );
                        return (
                          <tr
                            key={srv.id}
                            className="transition-colors hover:bg-slate-50/70"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-start gap-3">
                                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-[#0369a1]">
                                  <ServiceIcon
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                </span>
                                <div>
                                  <div className="font-medium text-slate-900">
                                    {srv.name}
                                  </div>
                                  {srv.description && (
                                    <div className="text-xs text-slate-500">
                                      {srv.description}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                                <VehicleIcon
                                  type={srv.vehicleType}
                                  className="h-4 w-6 text-slate-400"
                                />
                                {formatVehicleType(srv.vehicleType)}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-slate-700 tabular-nums">
                              {srv.durationMin} min
                            </td>
                            <td className="px-4 py-3.5 font-mono font-medium text-slate-900 tabular-nums">
                              {formatCurrency(srv.price)}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => setServiceToDelete(srv)}
                                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Excluir
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Manage Appointment ModalSheet */}
      <ModalSheet
        open={Boolean(selectedAppointment)}
        onClose={() => {
          setPendingCancelId(null);
          setSelectedAppointment(null);
        }}
        title={selectedAppointment?.user?.name ?? "Agendamento"}
        subtitle={
          selectedAppointment
            ? formatDateTime(selectedAppointment.scheduledAt)
            : undefined
        }
      >
        {selectedAppointment && (
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
              <StatusLabel status={selectedAppointment.status} />
              <span className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                {selectedAppointment.service
                  ? formatCurrency(selectedAppointment.service.price)
                  : "-"}
              </span>
            </div>

            <div className="flex items-center gap-3.5 border-b border-slate-100 pb-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0369a1]">
                <VehicleIcon
                  type={selectedAppointment.vehicle?.type}
                  className="h-6 w-8"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  {selectedAppointment.vehicle?.brand
                    ? `${selectedAppointment.vehicle.brand} `
                    : ""}
                  {selectedAppointment.vehicle?.model}
                  {selectedAppointment.vehicle?.color
                    ? ` (${selectedAppointment.vehicle.color})`
                    : ""}
                </p>
                <p className="font-mono text-xs text-slate-500">
                  {selectedAppointment.vehicle?.plate} ·{" "}
                  {formatVehicleType(selectedAppointment.vehicle?.type)}
                </p>
                {selectedAppointment.user?.email && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {selectedAppointment.user.email}
                  </p>
                )}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">Serviço</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {selectedAppointment.service?.name}
              </p>
              {selectedAppointment.notes && (
                <p className="mt-1.5 rounded-lg bg-slate-50 px-3 py-2 text-xs italic text-slate-600">
                  Obs: {selectedAppointment.notes}
                </p>
              )}
            </div>

            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold text-slate-700">
                Atualizar status
              </p>

              <div className="grid gap-2">
                {APPOINTMENT_STATUS_OPTIONS.map((opt) => {
                  const Icon = opt.Icon;
                  const active = selectedAppointment.status === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={updatingId === selectedAppointment.id}
                      onClick={() =>
                        handleStatusChange(selectedAppointment.id, opt.value)
                      }
                      className={`flex min-h-[46px] cursor-pointer items-center justify-between rounded-xl border px-3.5 text-sm font-medium transition-colors disabled:opacity-50 ${
                        active
                          ? `${opt.surfaceClass} ${opt.textClass} ring-1 ring-current`
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Icon
                          className={`h-4 w-4 ${opt.iconClass}`}
                          aria-hidden="true"
                        />
                        {opt.label}
                      </span>
                      {active && (
                        <span className="text-xs font-semibold">Atual</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {pendingCancelId === selectedAppointment.id && (
                <div className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs">
                  <p className="font-medium text-red-800">
                    Confirmar cancelamento deste agendamento?
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingCancelId(null)}
                      className="min-h-[40px] flex-1 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Voltar
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === selectedAppointment.id}
                      onClick={() =>
                        handleStatusChange(
                          selectedAppointment.id,
                          "CANCELLED",
                          true,
                        )
                      }
                      className="min-h-[40px] flex-1 cursor-pointer rounded-lg bg-red-600 px-3 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Sim, cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </ModalSheet>

      {/* New Service ModalSheet */}
      <ModalSheet
        open={serviceModalOpen}
        onClose={() => setServiceModalOpen(false)}
        title="Novo serviço"
        subtitle="Descrição obrigatória com mínimo de 5 caracteres."
      >
        <form onSubmit={handleCreateService} className="space-y-4">
          <div>
            <label
              htmlFor="srv-name"
              className="block text-xs font-semibold text-slate-700"
            >
              Nome do serviço
            </label>
            <input
              id="srv-name"
              type="text"
              required
              placeholder="Ex: Lavagem Completa + Cera"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="srv-desc"
                className="text-xs font-semibold text-slate-700"
              >
                Descrição (obrigatória, mín. 5 caract.)
              </label>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {description.trim().length}/5+
              </span>
            </div>
            <textarea
              id="srv-desc"
              rows={3}
              required
              minLength={5}
              placeholder="Ex: Lavagem externa, aspiração interna e cera"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="srv-price"
                className="block text-xs font-semibold text-slate-700"
              >
                Preço (R$)
              </label>
              <input
                id="srv-price"
                type="number"
                step="0.01"
                min="1"
                required
                placeholder="75.00"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
              />
            </div>

            <div>
              <label
                htmlFor="srv-duration"
                className="block text-xs font-semibold text-slate-700"
              >
                Duração (min)
              </label>
              <input
                id="srv-duration"
                type="number"
                min="5"
                required
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700">
              Porte do veículo
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {VEHICLE_TYPE_OPTIONS.map((t) => {
                const active = vehicleType === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setVehicleType(t.value)}
                    className={`flex min-h-[56px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition-colors ${
                      active
                        ? "border-[#0369a1] bg-sky-50 text-sky-800 ring-1 ring-[#0369a1]"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <VehicleIcon type={t.value} className="h-5 w-7" />
                    <span className="text-[11px] font-medium leading-tight">
                      {t.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {serviceFormError && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {serviceFormError}
            </p>
          )}

          <button
            type="submit"
            disabled={savingService}
            className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#0369a1] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#075985] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingService ? "Cadastrando..." : "Cadastrar serviço"}
          </button>
        </form>
      </ModalSheet>

      {/* Delete Service Confirmation ModalSheet (no window.confirm) */}
      <ModalSheet
        open={Boolean(serviceToDelete)}
        onClose={() => setServiceToDelete(null)}
        title="Excluir serviço"
        subtitle={serviceToDelete?.name}
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              disabled={deletingService}
              onClick={() => setServiceToDelete(null)}
              className="min-h-[46px] flex-1 cursor-pointer rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deletingService}
              onClick={() => void handleConfirmDeleteService()}
              className="min-h-[46px] flex-1 cursor-pointer rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deletingService ? "Excluindo..." : "Sim, excluir"}
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-600">
          Deseja realmente remover o serviço{" "}
          <strong className="text-slate-900">{serviceToDelete?.name}</strong>{" "}
          do catálogo? Serviços com agendamentos vinculados não podem ser
          excluídos.
        </p>
      </ModalSheet>
    </main>
  );
}
