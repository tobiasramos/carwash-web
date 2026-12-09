"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getToken } from "@/src/lib/api";
import {
  VEHICLE_TYPE_OPTIONS,
  formatVehicleType,
} from "@/src/lib/vehicleTypes";

type AppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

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
    color: string;
    type: string;
  };
  service: ServiceItem;
}

const STATUS_OPTIONS: {
  value: AppointmentStatus;
  label: string;
  style: string;
}[] = [
  { value: "PENDING", label: "Pendente", style: "bg-amber-100 text-amber-800" },
  {
    value: "CONFIRMED",
    label: "Confirmado",
    style: "bg-blue-100 text-blue-800",
  },
  {
    value: "IN_PROGRESS",
    label: "Em lavagem",
    style: "bg-purple-100 text-purple-800",
  },
  {
    value: "COMPLETED",
    label: "Concluído",
    style: "bg-emerald-100 text-emerald-800",
  },
  {
    value: "CANCELLED",
    label: "Cancelado",
    style: "bg-zinc-200 text-zinc-700",
  },
];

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
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [durationMin, setDurationMin] = useState("45");
  const [vehicleType, setVehicleType] = useState("CAR_SEDAN");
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

    loadData();
  }, [loadData, router]);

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
      setFeedback("Status do agendamento atualizado.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao atualizar status.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCreateService(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSavingService(true);

    try {
      await apiFetch("/services", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          price: Number(price),
          durationMin: Number(durationMin),
          vehicleType,
        }),
      });

      setName("");
      setDescription("");
      setPrice("");
      setDurationMin("45");
      setFeedback("Serviço cadastrado com sucesso!");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar serviço.");
    } finally {
      setSavingService(false);
    }
  }

  async function handleDeleteService(serviceId: string, serviceName: string) {
    const confirmed = window.confirm(
      `Deseja realmente excluir o serviço "${serviceName}"?`,
    );
    if (!confirmed) return;

    setError(null);
    setFeedback(null);

    try {
      await apiFetch(`/services/${serviceId}`, {
        method: "DELETE",
      });
      setFeedback("Serviço removido.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível excluir o serviço (verifique se há agendamentos vinculados).",
      );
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

  const filteredAppointments =
    statusFilter === "ALL"
      ? appointments
      : appointments.filter((apt) => apt.status === statusFilter);

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <span className="inline-block rounded bg-zinc-900 px-2 py-0.5 text-xs font-semibold text-white">
            ADMIN
          </span>
          <h1 className="mt-1 text-2xl font-bold text-zinc-900">
            Painel Operacional
          </h1>
          <p className="text-sm text-zinc-600">
            Controle de todos os agendamentos e catálogo de serviços do
            lava-rápido.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
        >
          Atualizar
        </button>
      </div>

      {error && (
        <div className="mb-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {feedback && (
        <div className="mb-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-zinc-500">Carregando dados do painel...</p>
      ) : (
        <div className="space-y-10">
          <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900">
                  Agenda Geral
                </h2>
                <p className="text-xs text-zinc-500">
                  Exibindo {filteredAppointments.length} de{" "}
                  {appointments.length} agendamento(s).
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setStatusFilter("ALL")}
                  className={
                    statusFilter === "ALL"
                      ? "rounded-full bg-zinc-900 px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                      : "rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                  }
                >
                  Todos ({appointments.length})
                </button>

                {STATUS_OPTIONS.map((opt) => {
                  const count = appointments.filter(
                    (a) => a.status === opt.value,
                  ).length;
                  const active = statusFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStatusFilter(opt.value)}
                      className={
                        active
                          ? "rounded-full bg-zinc-900 px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                          : "rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                      }
                    >
                      {opt.label} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredAppointments.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
                Nenhum agendamento encontrado para o filtro selecionado.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-xs uppercase text-zinc-500">
                      <th className="py-2 pr-4">Data / Hora</th>
                      <th className="py-2 pr-4">Cliente</th>
                      <th className="py-2 pr-4">Veículo</th>
                      <th className="py-2 pr-4">Serviço</th>
                      <th className="py-2 pr-4">Valor</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredAppointments.map((apt) => {
                      const currentBadge =
                        STATUS_OPTIONS.find((s) => s.value === apt.status) ??
                        STATUS_OPTIONS[0];
                      const isHighlighted = apt.id === lastUpdatedId;

                      return (
                        <tr
                          key={apt.id}
                          className={
                            isHighlighted ? "bg-emerald-50/50" : undefined
                          }
                        >
                          <td className="py-3 pr-4 font-medium text-zinc-900">
                            {formatDateTime(apt.scheduledAt)}
                          </td>
                          <td className="py-3 pr-4 text-zinc-700">
                            <div className="font-medium text-zinc-900">
                              {apt.user?.name ?? "Cliente"}
                            </div>
                            <div className="text-xs text-zinc-500">
                              {apt.user?.email}
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-zinc-700">
                            {apt.vehicle?.brand ? `${apt.vehicle.brand} ` : ""}
                            {apt.vehicle?.model} ({apt.vehicle?.color})
                            <div className="font-mono text-xs text-zinc-500">
                              {apt.vehicle?.plate} ·{" "}
                              {formatVehicleType(apt.vehicle?.type)}
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-zinc-700">
                            <div>{apt.service?.name}</div>
                            {apt.notes && (
                              <div className="text-xs italic text-zinc-500">
                                Obs: {apt.notes}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-zinc-700">
                            {apt.service
                              ? formatCurrency(apt.service.price)
                              : "-"}
                          </td>
                          <td className="py-3">
                            <select
                              aria-label={`Status do agendamento de ${apt.vehicle?.plate}`}
                              value={
                                pendingCancelId === apt.id
                                  ? "CANCELLED"
                                  : apt.status
                              }
                              disabled={updatingId === apt.id}
                              onChange={(e) =>
                                handleStatusChange(
                                  apt.id,
                                  e.target.value as AppointmentStatus,
                                )
                              }
                              className={`rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium ${currentBadge.style}`}
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option
                                  key={opt.value}
                                  value={opt.value}
                                  className="bg-white text-zinc-900"
                                >
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            {pendingCancelId === apt.id && (
                              <div className="mt-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs">
                                <span className="text-red-800">
                                  Cancelar este agendamento?
                                </span>
                                <button
                                  type="button"
                                  disabled={updatingId === apt.id}
                                  onClick={() =>
                                    handleStatusChange(
                                      apt.id,
                                      "CANCELLED",
                                      true,
                                    )
                                  }
                                  className="rounded bg-red-600 px-2 py-0.5 font-medium text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  Sim, cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingCancelId(null)}
                                  className="rounded border border-zinc-300 bg-white px-2 py-0.5 font-medium text-zinc-700 hover:bg-zinc-100"
                                >
                                  Voltar
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-zinc-900">
                Novo Serviço
              </h2>
              <p className="text-xs text-zinc-500">
                Adicione uma opção ao catálogo.
              </p>

              <form onSubmit={handleCreateService} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700">
                    Nome
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Lavagem Completa + Cera"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700">
                    Descrição
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Lavagem externa, aspiração e cera"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Preço (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      placeholder="75.00"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Duração (min)
                    </label>
                    <input
                      type="number"
                      min="5"
                      required
                      value={durationMin}
                      onChange={(e) => setDurationMin(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700">
                    Porte do Veículo
                  </label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    {VEHICLE_TYPE_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={savingService}
                  className="w-full rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {savingService ? "Cadastrando..." : "Cadastrar serviço"}
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm lg:col-span-2">
              <h2 className="text-lg font-semibold text-zinc-900">
                Serviços Cadastrados
              </h2>
              <p className="text-xs text-zinc-500">
                Gerencie os serviços disponíveis para agendamento.
              </p>

              {services.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
                  Nenhum serviço cadastrado.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 text-xs uppercase text-zinc-500">
                        <th className="py-2 pr-4">Serviço</th>
                        <th className="py-2 pr-4">Porte</th>
                        <th className="py-2 pr-4">Duração</th>
                        <th className="py-2 pr-4">Preço</th>
                        <th className="py-2 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {services.map((srv) => (
                        <tr key={srv.id}>
                          <td className="py-3 pr-4">
                            <div className="font-medium text-zinc-900">
                              {srv.name}
                            </div>
                            {srv.description && (
                              <div className="text-xs text-zinc-500">
                                {srv.description}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700">
                              {formatVehicleType(srv.vehicleType)}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-zinc-700">
                            {srv.durationMin} min
                          </td>
                          <td className="py-3 pr-4 font-medium text-zinc-900">
                            {formatCurrency(srv.price)}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteService(srv.id, srv.name)
                              }
                              className="text-xs font-medium text-red-600 hover:underline"
                            >
                              Excluir
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
