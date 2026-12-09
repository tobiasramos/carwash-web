"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getToken } from "@/src/lib/api";
import {
  VEHICLE_TYPE_OPTIONS,
  formatVehicleType,
} from "@/src/lib/vehicleTypes";

interface Vehicle {
  id: string;
  plate: string;
  brand?: string;
  model: string;
  color?: string;
  type: string;
}

interface ServiceItem {
  id: string;
  name: string;
  description: string | null;
  price: number | string;
  durationMin: number;
  vehicleType: string;
}

type AppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

interface Appointment {
  id: string;
  date?: string;
  scheduledAt?: string;
  endTime?: string;
  status: AppointmentStatus;
  notes?: string | null;
  vehicle: Vehicle;
  service: ServiceItem;
}

const OPEN_HOUR = 8;
const CLOSE_HOUR = 17;
const MAX_DAYS_AHEAD = 7;
const ONE_WEEK_MS = MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000;
const ARRIVAL_TOLERANCE_MIN = 10;
const ARRIVAL_TOLERANCE_MS = ARRIVAL_TOLERANCE_MIN * 60 * 1000;

const STATUS_LABELS: Record<
  AppointmentStatus,
  { label: string; style: string }
> = {
  PENDING: { label: "Pendente", style: "bg-amber-100 text-amber-800" },
  CONFIRMED: { label: "Confirmado", style: "bg-blue-100 text-blue-800" },
  IN_PROGRESS: { label: "Em lavagem", style: "bg-purple-100 text-purple-800" },
  COMPLETED: { label: "Concluído", style: "bg-emerald-100 text-emerald-800" },
  CANCELLED: { label: "Cancelado", style: "bg-zinc-200 text-zinc-700" },
};

const FILTER_TABS: { key: "ALL" | AppointmentStatus; label: string }[] = [
  { key: "ALL", label: "Todos" },
  { key: "PENDING", label: "Pendentes" },
  { key: "CONFIRMED", label: "Confirmados" },
  { key: "IN_PROGRESS", label: "Em lavagem" },
  { key: "COMPLETED", label: "Concluídos" },
  { key: "CANCELLED", label: "Cancelados" },
];

function getAppointmentDateRaw(apt: Appointment): string | undefined {
  return apt.date ?? apt.scheduledAt;
}

function toDateTimeLocalValue(date: Date): string {
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function getVehicleFieldHints(type: string) {
  if (type === "MOTO_LOW" || type === "MOTO_HIGH") {
    return {
      brandPlaceholder: "Ex: Honda / Yamaha",
      modelPlaceholder:
        type === "MOTO_HIGH" ? "Ex: CB 500X / MT-07" : "Ex: CG 160 / Fazer 250",
      colorPlaceholder: "Ex: Vermelha",
    };
  }

  if (type === "HEAVY") {
    return {
      brandPlaceholder: "Ex: Volvo / Scania",
      modelPlaceholder: "Ex: FH 540 / Escavadeira",
      colorPlaceholder: "Ex: Branco",
    };
  }

  return {
    brandPlaceholder: "Ex: Honda / Toyota",
    modelPlaceholder: "Ex: Civic / Corolla",
    colorPlaceholder: "Ex: Preto",
  };
}

function validateAppointmentSlot(
  dateTimeLocal: string,
  appointments: Appointment[],
  selectedService?: ServiceItem,
): string | null {
  if (!dateTimeLocal) {
    return "Selecione a data e o horário do agendamento.";
  }

  const parsed = new Date(dateTimeLocal);
  if (Number.isNaN(parsed.getTime())) {
    return "Data e hora inválidas.";
  }

  const now = new Date();
  if (parsed.getTime() < now.getTime()) {
    return "Não é permitido agendar em datas ou horários que já passaram.";
  }

  const maxAllowed = new Date(now.getTime() + ONE_WEEK_MS);
  if (parsed.getTime() > maxAllowed.getTime()) {
    return `Você só pode agendar com até ${MAX_DAYS_AHEAD} dias de antecedência (máximo: ${maxAllowed.toLocaleString(
      "pt-BR",
      { dateStyle: "short", timeStyle: "short" },
    )}).`;
  }

  const dayOfWeek = parsed.getDay();
  if (dayOfWeek === 0) {
    return "O atendimento funciona de segunda a sábado.";
  }

  const hours = parsed.getHours();
  const minutes = parsed.getMinutes();
  const totalMinutes = hours * 60 + minutes;
  const openMinutes = OPEN_HOUR * 60;
  const closeMinutes = CLOSE_HOUR * 60;

  if (totalMinutes < openMinutes || totalMinutes > closeMinutes) {
    return `Só é possível selecionar horário das ${String(OPEN_HOUR).padStart(
      2,
      "0",
    )}:00 às ${String(CLOSE_HOUR).padStart(2, "0")}:00 (segunda a sábado).`;
  }

  const durationMin = selectedService?.durationMin ?? 30;
  if (totalMinutes + durationMin > closeMinutes) {
    return `Esse serviço tem duração de ${durationMin} min e ultrapassaria o encerramento às ${String(
      CLOSE_HOUR,
    ).padStart(2, "0")}:00.`;
  }

  const startMs = parsed.getTime();
  const endMs = startMs + durationMin * 60_000;

  const hasConflict = appointments.some((apt) => {
    if (apt.status === "CANCELLED") return false;
    const rawDate = getAppointmentDateRaw(apt);
    if (!rawDate) return false;
    const aptStart = new Date(rawDate).getTime();
    if (Number.isNaN(aptStart)) return false;

    const aptEnd = apt.endTime
      ? new Date(apt.endTime).getTime()
      : aptStart + (apt.service?.durationMin ?? 30) * 60_000;

    return startMs < aptEnd && endMs > aptStart;
  });

  if (hasConflict) {
    return "Esse horário já tem agendamento. Escolha outra data ou horário disponível.";
  }

  return null;
}

export default function DashboardPage() {
  const router = useRouter();

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<"ALL" | AppointmentStatus>(
    "ALL",
  );
  const [lastUpdatedId, setLastUpdatedId] = useState<string | null>(null);

  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [plate, setPlate] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [color, setColor] = useState("");
  const [vehicleType, setVehicleType] = useState("CAR_SEDAN");
  const [savingVehicle, setSavingVehicle] = useState(false);

  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [notes, setNotes] = useState("");
  const [savingAppointment, setSavingAppointment] = useState(false);

  const [dateBounds, setDateBounds] = useState<{ min: string; max: string }>({
    min: "",
    max: "",
  });

  const refreshDateBounds = useCallback(() => {
    const current = new Date();
    setDateBounds({
      min: toDateTimeLocalValue(current),
      max: toDateTimeLocalValue(new Date(current.getTime() + ONE_WEEK_MS)),
    });
  }, []);

  useEffect(() => {
    refreshDateBounds();
    const interval = window.setInterval(refreshDateBounds, 60_000);
    return () => window.clearInterval(interval);
  }, [refreshDateBounds]);

  const vehicleHints = useMemo(
    () => getVehicleFieldHints(vehicleType),
    [vehicleType],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [vehiclesData, servicesData, appointmentsData] = await Promise.all([
        apiFetch<Vehicle[]>("/vehicles"),
        apiFetch<ServiceItem[]>("/services"),
        apiFetch<Appointment[]>("/appointments"),
      ]);

      setVehicles(vehiclesData);
      setServices(servicesData);
      setAppointments(appointmentsData);

      if (vehiclesData.length > 0) {
        setSelectedVehicleId((prev) => prev || vehiclesData[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao carregar dados do painel.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadAll();
  }, [loadAll, router]);

  const compatibleServices = useMemo(() => {
    const chosenVehicle = vehicles.find((v) => v.id === selectedVehicleId);
    if (!chosenVehicle) return services;
    return services.filter(
      (s) => s.vehicleType === chosenVehicle.type || s.vehicleType === "ALL",
    );
  }, [vehicles, services, selectedVehicleId]);

  const chosenService = useMemo(
    () => compatibleServices.find((s) => s.id === selectedServiceId),
    [compatibleServices, selectedServiceId],
  );

  useEffect(() => {
    if (compatibleServices.length > 0) {
      const stillValid = compatibleServices.some(
        (s) => s.id === selectedServiceId,
      );
      if (!stillValid) {
        setSelectedServiceId(compatibleServices[0].id);
      }
    } else {
      setSelectedServiceId("");
    }
  }, [compatibleServices, selectedServiceId]);

  useEffect(() => {
    if (!appointmentDate) return;
    setError(
      validateAppointmentSlot(appointmentDate, appointments, chosenService),
    );
  }, [appointmentDate, appointments, chosenService]);

  const filteredAppointments = useMemo(() => {
    if (statusFilter === "ALL") return appointments;
    return appointments.filter((apt) => apt.status === statusFilter);
  }, [appointments, statusFilter]);

  async function handleCreateVehicle(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSavingVehicle(true);

    try {
      const created = await apiFetch<Vehicle>("/vehicles", {
        method: "POST",
        body: JSON.stringify({
          plate: plate.toUpperCase().trim(),
          brand: brand.trim(),
          model: model.trim(),
          color: color.trim(),
          type: vehicleType,
        }),
      });

      setPlate("");
      setBrand("");
      setModel("");
      setColor("");
      setSelectedVehicleId(created.id);
      setFeedback("Veículo cadastrado com sucesso!");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao cadastrar veículo.",
      );
    } finally {
      setSavingVehicle(false);
    }
  }

  async function handleCreateAppointment(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!selectedVehicleId || !selectedServiceId) {
      setError("Selecione o veículo e o serviço.");
      return;
    }

    const slotError = validateAppointmentSlot(
      appointmentDate,
      appointments,
      chosenService,
    );
    if (slotError) {
      setError(slotError);
      return;
    }

    setSavingAppointment(true);
    try {
      const scheduledDate = new Date(appointmentDate);
      const isoDate = scheduledDate.toISOString();
      const arrivalDeadline = new Date(
        scheduledDate.getTime() - ARRIVAL_TOLERANCE_MS,
      ).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });

      await apiFetch("/appointments", {
        method: "POST",
        body: JSON.stringify({
          vehicleId: selectedVehicleId,
          serviceId: selectedServiceId,
          scheduledAt: isoDate,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      });

      setAppointmentDate("");
      setNotes("");
      setFeedback(
        `Agendamento registrado! Atenção: ele só será confirmado quando você chegar ao lava-rápido até às ${arrivalDeadline} (${ARRIVAL_TOLERANCE_MIN} minutos antes do horário da lavagem).`,
      );
      await loadAll();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erro ao criar agendamento.";
      if (/conflit|ocupad|indispon|já existe|agendad/i.test(message)) {
        setError(
          "Esse horário já tem agendamento. Escolha outra data ou horário disponível.",
        );
      } else {
        setError(message);
      }
    } finally {
      setSavingAppointment(false);
    }
  }

  async function handleConfirmCancel(id: string) {
    setError(null);
    setFeedback(null);
    setCancellingId(id);

    try {
      await apiFetch(`/appointments/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      setConfirmCancelId(null);
      setLastUpdatedId(id);
      setFeedback("Agendamento cancelado com sucesso.");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível cancelar o agendamento.",
      );
    } finally {
      setCancellingId(null);
    }
  }

  function formatCurrency(value: number | string) {
    const num = Number(value);
    return Number.isNaN(num)
      ? String(value)
      : num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function formatDateTime(apt: Appointment) {
    const iso = getAppointmentDateRaw(apt);
    if (!iso) return "Data não informada";
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "Data inválida";
    return parsed.toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  }

  function formatArrivalDeadline(apt: Appointment) {
    const iso = getAppointmentDateRaw(apt);
    if (!iso) return null;
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return null;
    const deadline = new Date(parsed.getTime() - ARRIVAL_TOLERANCE_MS);
    return deadline.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-10">
      <div className="mb-8 border-b border-zinc-200 pb-5">
        <h1 className="text-2xl font-bold text-zinc-900">
          Minha Área — Lava-Rápido
        </h1>
        <p className="text-sm text-zinc-600">
          Gerencie seus veículos, agende lavagens e acompanhe seu histórico.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {feedback && (
        <div className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-zinc-500">Carregando seus dados...</p>
      ) : (
        <div className="space-y-10">
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-zinc-900">
                Meus Veículos
              </h2>
              <p className="text-xs text-zinc-500">
                Cadastre um veículo para liberar os serviços compatíveis.
              </p>

              {vehicles.length > 0 && (
                <ul className="mt-4 divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                  {vehicles.map((v) => (
                    <li
                      key={v.id}
                      className="flex items-center justify-between px-3 py-2 text-sm"
                    >
                      <div>
                        <span className="font-semibold text-zinc-900">
                          {v.brand ? `${v.brand} ` : ""}
                          {v.model}
                        </span>{" "}
                        {v.color && (
                          <span className="text-zinc-500">({v.color})</span>
                        )}
                      </div>
                      <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-700">
                        {v.plate} · {formatVehicleType(v.type)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={handleCreateVehicle} className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Placa
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="ABC1D23"
                      value={plate}
                      onChange={(e) => setPlate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Porte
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
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Marca
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={vehicleHints.brandPlaceholder}
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Modelo
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={vehicleHints.modelPlaceholder}
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700">
                    Cor
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={vehicleHints.colorPlaceholder}
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingVehicle}
                  className="w-full cursor-pointer rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingVehicle ? "Salvando..." : "Adicionar veículo"}
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-zinc-900">
                Novo Agendamento
              </h2>
              <p className="text-xs text-zinc-500">
                Seg a Sáb · 08:00 às 17:00 · Até 7 dias à frente.
              </p>

              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <strong>Importante:</strong> Seu agendamento só será{" "}
                <strong>confirmado</strong> quando você chegar ao lava-rápido
                com pelo menos{" "}
                <strong>{ARRIVAL_TOLERANCE_MIN} minutos de antecedência</strong>{" "}
                do horário marcado. Caso chegue faltando menos de{" "}
                {ARRIVAL_TOLERANCE_MIN} minutos, o agendamento será cancelado.
              </div>

              {vehicles.length === 0 ? (
                <p className="mt-6 rounded-lg border border-dashed border-zinc-300 p-4 text-sm text-zinc-500">
                  Cadastre pelo menos um veículo ao lado para fazer seu primeiro
                  agendamento.
                </p>
              ) : (
                <form
                  onSubmit={handleCreateAppointment}
                  className="mt-4 space-y-3"
                >
                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Veículo
                    </label>
                    <select
                      value={selectedVehicleId}
                      onChange={(e) => setSelectedVehicleId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                    >
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.brand ? `${v.brand} ` : ""}
                          {v.model} ({v.plate}) — {formatVehicleType(v.type)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Serviço
                    </label>
                    <select
                      value={selectedServiceId}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                      disabled={compatibleServices.length === 0}
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                    >
                      {compatibleServices.length === 0 ? (
                        <option value="">
                          Nenhum serviço cadastrado para este porte
                        </option>
                      ) : (
                        compatibleServices.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} — {formatCurrency(s.price)} (
                            {s.durationMin} min)
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Data e Hora (Seg a Sáb · 08:00 às 17:00)
                    </label>
                    <input
                      type="datetime-local"
                      required
                      min={dateBounds.min || undefined}
                      max={dateBounds.max || undefined}
                      value={appointmentDate}
                      onFocus={refreshDateBounds}
                      onChange={(e) => {
                        const nextValue = e.target.value;
                        setAppointmentDate(nextValue);
                        if (!nextValue) {
                          setError(null);
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700">
                      Observações (opcional)
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Cuidado extra nos bancos ou corrente"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={
                      savingAppointment || compatibleServices.length === 0
                    }
                    className="w-full cursor-pointer rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {savingAppointment
                      ? "Agendando..."
                      : "Solicitar agendamento"}
                  </button>
                </form>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-zinc-900">
              Histórico de Agendamentos
            </h2>
            <p className="text-xs text-zinc-500">
              Acompanhe seus horários marcados e lavagens anteriores.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {FILTER_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={
                      active
                        ? "cursor-pointer rounded-full bg-zinc-900 px-3 py-1 text-xs font-semibold text-white"
                        : "cursor-pointer rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                    }
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {filteredAppointments.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
                Nenhum agendamento encontrado para o filtro selecionado.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-xs uppercase text-zinc-500">
                      <th className="py-2 pr-4">Data / Hora</th>
                      <th className="py-2 pr-4">Veículo</th>
                      <th className="py-2 pr-4">Serviço</th>
                      <th className="py-2 pr-4">Valor</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredAppointments.map((apt) => {
                      const badge = STATUS_LABELS[apt.status] ?? {
                        label: apt.status,
                        style: "bg-zinc-100 text-zinc-700",
                      };
                      const deadline = formatArrivalDeadline(apt);
                      const isHighlighted = apt.id === lastUpdatedId;

                      return (
                        <tr
                          key={apt.id}
                          className={
                            isHighlighted ? "bg-emerald-50/50" : undefined
                          }
                        >
                          <td className="py-3 pr-4">
                            <div className="font-medium text-zinc-900">
                              {formatDateTime(apt)}
                            </div>
                            {deadline && apt.status === "PENDING" && (
                              <div className="text-xs text-amber-700">
                                Chegar até {deadline} ({ARRIVAL_TOLERANCE_MIN}{" "}
                                min antes)
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-zinc-700">
                            {apt.vehicle?.brand ? `${apt.vehicle.brand} ` : ""}
                            {apt.vehicle?.model} ({apt.vehicle?.plate})
                          </td>
                          <td className="py-3 pr-4 text-zinc-700">
                            {apt.service?.name}
                          </td>
                          <td className="py-3 pr-4 text-zinc-700">
                            {apt.service
                              ? formatCurrency(apt.service.price)
                              : "-"}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.style}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            {(apt.status === "PENDING" ||
                              apt.status === "CONFIRMED") &&
                              (confirmCancelId === apt.id ? (
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    disabled={cancellingId === apt.id}
                                    onClick={() => handleConfirmCancel(apt.id)}
                                    className="cursor-pointer rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {cancellingId === apt.id
                                      ? "Cancelando..."
                                      : "Confirmar"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={cancellingId === apt.id}
                                    onClick={() => setConfirmCancelId(null)}
                                    className="cursor-pointer rounded border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                                  >
                                    Manter
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(apt.id)}
                                  className="cursor-pointer text-xs font-medium text-red-600 hover:underline"
                                >
                                  Cancelar
                                </button>
                              ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
