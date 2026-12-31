"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Info,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch, getToken } from "@/src/lib/api";
import {
  VEHICLE_TYPE_OPTIONS,
  formatVehicleType,
  formatVehicleTypeShort,
} from "@/src/lib/vehicleTypes";
import { VehicleIcon } from "@/src/components/VehicleIcon/VehicleIcon";
import {
  APPOINTMENT_STATUS_OPTIONS,
  StatusLabel,
  type AppointmentStatus,
} from "@/src/components/StatusBadge/StatusBadge";
import { ModalSheet } from "@/src/components/ModalSheet/ModalSheet";
import { getServiceIcon } from "@/src/lib/serviceIcons";
import {
  MAX_SHARED_CAPACITY,
  buildDayBoxTimeline,
  checkSlotAvailability,
  isExclusiveVehicleType,
  type OccupiedSlot,
} from "@/src/lib/scheduling";

interface Vehicle {
  id: string;
  plate: string;
  brand?: string;
  model: string;
  color?: string | null;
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

interface DateOption {
  key: string;
  weekdayShort: string;
  dayNumber: string;
  monthShort: string;
  label: string;
  date: Date;
}

const OPEN_HOUR = 8;
const CLOSE_HOUR = 17;
const MAX_DAYS_AHEAD = 7;
const ONE_WEEK_MS = MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000;
const ARRIVAL_TOLERANCE_MIN = 10;
const ARRIVAL_TOLERANCE_MS = ARRIVAL_TOLERANCE_MIN * 60 * 1000;

const FILTER_TABS: { key: "ALL" | AppointmentStatus; label: string }[] = [
  { key: "ALL", label: "Todos" },
  ...APPOINTMENT_STATUS_OPTIONS.map((opt) => ({
    key: opt.value,
    label: opt.pluralLabel,
  })),
];

function getAppointmentDateRaw(apt: Appointment): string | undefined {
  return apt.date ?? apt.scheduledAt;
}

function getDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildAvailableDateOptions(): DateOption[] {
  const options: DateOption[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let offset = 0; offset <= MAX_DAYS_AHEAD; offset += 1) {
    const candidate = new Date(today);
    candidate.setDate(today.getDate() + offset);
    if (candidate.getDay() === 0) continue;

    const weekdayShort = candidate
      .toLocaleDateString("pt-BR", { weekday: "short" })
      .replace(".", "");
    const dayNumber = String(candidate.getDate()).padStart(2, "0");
    const monthShort = candidate
      .toLocaleDateString("pt-BR", { month: "short" })
      .replace(".", "");

    const label =
      offset === 0
        ? "Hoje"
        : offset === 1
          ? "Amanhã"
          : `${weekdayShort}, ${dayNumber}/${String(candidate.getMonth() + 1).padStart(2, "0")}`;

    options.push({
      key: getDateKey(candidate),
      weekdayShort: offset === 0 ? "Hoje" : weekdayShort,
      dayNumber,
      monthShort,
      label,
      date: candidate,
    });
  }

  return options;
}

function buildTimeSlots(): string[] {
  const slots: string[] = [];
  for (let hour = OPEN_HOUR; hour < CLOSE_HOUR; hour += 1) {
    slots.push(`${String(hour).padStart(2, "0")}:00`);
    slots.push(`${String(hour).padStart(2, "0")}:30`);
  }
  return slots;
}

const TIME_SLOTS = buildTimeSlots();

function combineDateAndTime(dateKey: string, timeStr: string): Date | null {
  if (!dateKey || !timeStr) return null;
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  if (
    Number.isNaN(y) ||
    Number.isNaN(m) ||
    Number.isNaN(d) ||
    Number.isNaN(hh) ||
    Number.isNaN(mm)
  ) {
    return null;
  }
  return new Date(y, m - 1, d, hh, mm, 0, 0);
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

interface SlotEvaluation {
  disabled: boolean;
  reason: string | null;
  remainingSpots: number;
  maxCapacity: number;
  blockedByExclusive: boolean;
  unavailableKind: "past" | "closing" | "window" | "full" | "exclusive" | null;
}

function mapAppointmentsToOccupiedSlots(
  appointments: Appointment[],
): OccupiedSlot[] {
  return appointments
    .filter((apt) => apt.status !== "CANCELLED")
    .map((apt) => {
      const rawDate = getAppointmentDateRaw(apt);
      if (!rawDate) return null;
      const startMs = new Date(rawDate).getTime();
      if (Number.isNaN(startMs)) return null;
      const endIso =
        apt.endTime ??
        new Date(
          startMs + (apt.service?.durationMin ?? 30) * 60_000,
        ).toISOString();
      const isExclusive =
        isExclusiveVehicleType(apt.vehicle?.type) ||
        isExclusiveVehicleType(apt.service?.vehicleType);
      return {
        scheduledAt: rawDate,
        endTime: endIso,
        vehicleType: apt.vehicle?.type ?? apt.service?.vehicleType ?? "CAR_SEDAN",
        isExclusive,
      };
    })
    .filter((item): item is OccupiedSlot => item !== null);
}

function evaluateAppointmentSlot(
  parsed: Date | null,
  occupiedSlots: OccupiedSlot[],
  selectedService?: ServiceItem,
  vehicleType?: string,
): SlotEvaluation {
  const effectiveVehicleType =
    isExclusiveVehicleType(vehicleType) ||
    isExclusiveVehicleType(selectedService?.vehicleType)
      ? "HEAVY"
      : vehicleType ?? selectedService?.vehicleType ?? "CAR_SEDAN";
  const maxCapacity = isExclusiveVehicleType(effectiveVehicleType)
    ? 1
    : MAX_SHARED_CAPACITY;

  if (!parsed || Number.isNaN(parsed.getTime())) {
    return {
      disabled: true,
      reason: "Selecione uma data e um horário disponíveis.",
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: false,
      unavailableKind: "window",
    };
  }

  const now = new Date();
  if (parsed.getTime() < now.getTime()) {
    return {
      disabled: true,
      reason: "Este horário já passou.",
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: false,
      unavailableKind: "past",
    };
  }

  const maxAllowed = new Date(now.getTime() + ONE_WEEK_MS);
  if (parsed.getTime() > maxAllowed.getTime()) {
    return {
      disabled: true,
      reason: `Agendamentos permitidos com até ${MAX_DAYS_AHEAD} dias de antecedência.`,
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: false,
      unavailableKind: "window",
    };
  }

  if (parsed.getDay() === 0) {
    return {
      disabled: true,
      reason: "Atendimento de segunda a sábado.",
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: false,
      unavailableKind: "window",
    };
  }

  const totalMinutes = parsed.getHours() * 60 + parsed.getMinutes();
  const openMinutes = OPEN_HOUR * 60;
  const closeMinutes = CLOSE_HOUR * 60;

  if (totalMinutes < openMinutes || totalMinutes > closeMinutes) {
    return {
      disabled: true,
      reason: `Horário entre ${String(OPEN_HOUR).padStart(2, "0")}:00 e ${String(CLOSE_HOUR).padStart(2, "0")}:00.`,
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: false,
      unavailableKind: "window",
    };
  }

  const durationMin = selectedService?.durationMin ?? 30;
  if (totalMinutes + durationMin > closeMinutes) {
    return {
      disabled: true,
      reason: `Excede o fechamento às ${String(CLOSE_HOUR).padStart(2, "0")}:00.`,
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: false,
      unavailableKind: "closing",
    };
  }

  const startMs = parsed.getTime();
  const endMs = startMs + durationMin * 60_000;
  const availability = checkSlotAvailability(
    startMs,
    endMs,
    effectiveVehicleType,
    occupiedSlots,
  );

  return {
    disabled: !availability.available,
    reason: availability.reason,
    remainingSpots: availability.remainingSpots,
    maxCapacity: availability.maxCapacity,
    blockedByExclusive: availability.blockedByExclusive,
    unavailableKind: availability.available
      ? null
      : availability.blockedByExclusive
        ? "exclusive"
        : "full",
  };
}

export default function DashboardPage() {
  const router = useRouter();

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [occupiedSlots, setOccupiedSlots] = useState<OccupiedSlot[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<"ALL" | AppointmentStatus>(
    "ALL",
  );
  const [lastUpdatedId, setLastUpdatedId] = useState<string | null>(null);

  // Modals / Bottom Sheets
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] =
    useState<Appointment | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Vehicle form
  const [plate, setPlate] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [color, setColor] = useState("");
  const [vehicleType, setVehicleType] = useState("CAR_SEDAN");
  const [vehicleFormError, setVehicleFormError] = useState<string | null>(null);
  const [savingVehicle, setSavingVehicle] = useState(false);

  // Booking form with quick date/time picker
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [dateOptions, setDateOptions] = useState<DateOption[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  const [notes, setNotes] = useState("");
  const [savingAppointment, setSavingAppointment] = useState(false);

  const vehicleHints = useMemo(
    () => getVehicleFieldHints(vehicleType),
    [vehicleType],
  );

  const requestSeqRef = useRef(0);
  const availSeqRef = useRef(0);
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  const notifyAvailabilityUpdated = useCallback(() => {
    try {
      broadcastRef.current?.postMessage({ type: "availability-updated" });
    } catch {
      // Ignore BroadcastChannel errors in unsupported contexts
    }
  }, []);

  const refreshAvailability = useCallback(async () => {
    if (!getToken()) return;
    const seq = ++availSeqRef.current;
    try {
      const data = await apiFetch<OccupiedSlot[]>("/appointments/availability");
      if (seq === availSeqRef.current) {
        setOccupiedSlots(data);
      }
    } catch {
      // Keep existing slots on transient polling error
    }
  }, []);

  const loadAll = useCallback(async (silent = false) => {
    if (!getToken()) return;
    const seq = ++requestSeqRef.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const [vehiclesData, servicesData, appointmentsData, availabilityData] =
        await Promise.all([
          apiFetch<Vehicle[]>("/vehicles"),
          apiFetch<ServiceItem[]>("/services"),
          apiFetch<Appointment[]>("/appointments"),
          apiFetch<OccupiedSlot[]>("/appointments/availability").catch(
            () => null,
          ),
        ]);

      if (seq !== requestSeqRef.current) return;

      setVehicles(vehiclesData);
      setServices(servicesData);
      setAppointments(appointmentsData);
      if (availabilityData) {
        availSeqRef.current += 1;
        setOccupiedSlots(availabilityData);
      } else {
        setOccupiedSlots((prev) =>
          prev.length > 0
            ? prev
            : mapAppointmentsToOccupiedSlots(appointmentsData),
        );
      }

      if (vehiclesData.length > 0) {
        setSelectedVehicleId((prev) =>
          vehiclesData.some((v) => v.id === prev) ? prev : vehiclesData[0].id,
        );
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (!silent) {
        setError(
          err instanceof Error
            ? err.message
            : "Erro ao carregar dados do painel.",
        );
      }
    } finally {
      if (seq === requestSeqRef.current && !silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const initialDates = buildAvailableDateOptions();
    const frame = window.requestAnimationFrame(() => {
      setDateOptions(initialDates);
      if (initialDates.length > 0) {
        setSelectedDateKey((prev) => prev || initialDates[0].key);
      }
    });

    if (!getToken()) {
      router.replace("/login");
      return () => window.cancelAnimationFrame(frame);
    }

    const loadFrame = window.requestAnimationFrame(() => {
      void loadAll();
    });

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel("carwash-availability");
        broadcastRef.current = channel;
        channel.onmessage = () => {
          if (getToken()) {
            void refreshAvailability();
          }
        };
      } catch {
        channel = null;
      }
    }

    const handleAuthChange = () => {
      requestSeqRef.current += 1;
      availSeqRef.current += 1;
      setFeedback(null);
      setError(null);
      setLastUpdatedId(null);
      setSelectedAppointment(null);
      setConfirmCancelOpen(false);
      setVehicleModalOpen(false);
      setSelectedTime("");
      if (!getToken()) {
        setVehicles([]);
        setAppointments([]);
        setOccupiedSlots([]);
        setSelectedVehicleId("");
        return;
      }
      void loadAll();
    };

    const handleRefreshAvailability = () => {
      if (document.visibilityState === "hidden" || !getToken()) return;
      void refreshAvailability();
    };

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === "hidden" || !getToken()) return;
      void refreshAvailability();
    }, 4000);

    window.addEventListener("carwash-auth-change", handleAuthChange);
    window.addEventListener("storage", handleAuthChange);
    window.addEventListener("focus", handleRefreshAvailability);
    document.addEventListener("visibilitychange", handleRefreshAvailability);

    return () => {
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(loadFrame);
      window.clearInterval(pollInterval);
      if (channel) {
        channel.close();
        broadcastRef.current = null;
      }
      window.removeEventListener("carwash-auth-change", handleAuthChange);
      window.removeEventListener("storage", handleAuthChange);
      window.removeEventListener("focus", handleRefreshAvailability);
      document.removeEventListener(
        "visibilitychange",
        handleRefreshAvailability,
      );
    };
  }, [loadAll, refreshAvailability, router]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      setFeedback(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const compatibleServices = useMemo(() => {
    const chosenVehicle = vehicles.find((v) => v.id === selectedVehicleId);
    if (!chosenVehicle) return services;
    return services.filter(
      (s) => s.vehicleType === chosenVehicle.type || s.vehicleType === "ALL",
    );
  }, [vehicles, services, selectedVehicleId]);

  const resolvedServiceId = useMemo(() => {
    if (compatibleServices.length === 0) return "";
    return compatibleServices.some((s) => s.id === selectedServiceId)
      ? selectedServiceId
      : compatibleServices[0].id;
  }, [compatibleServices, selectedServiceId]);

  const chosenVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId),
    [vehicles, selectedVehicleId],
  );

  const chosenService = useMemo(
    () => compatibleServices.find((s) => s.id === resolvedServiceId),
    [compatibleServices, resolvedServiceId],
  );

  const isExclusiveBooking = useMemo(
    () =>
      isExclusiveVehicleType(chosenVehicle?.type) ||
      isExclusiveVehicleType(chosenService?.vehicleType),
    [chosenVehicle, chosenService],
  );

  const dayOccupancySegments = useMemo(
    () => buildDayBoxTimeline(selectedDateKey, occupiedSlots),
    [selectedDateKey, occupiedSlots],
  );

  const slotStatuses = useMemo(() => {
    if (!selectedDateKey) return [];
    return TIME_SLOTS.map((time) => {
      const parsed = combineDateAndTime(selectedDateKey, time);
      const evaluation = evaluateAppointmentSlot(
        parsed,
        occupiedSlots,
        chosenService,
        chosenVehicle?.type,
      );
      return {
        time,
        ...evaluation,
      };
    });
  }, [selectedDateKey, occupiedSlots, chosenService, chosenVehicle]);

  const activeTime = useMemo(() => {
    const found = slotStatuses.find((s) => s.time === selectedTime);
    if (found && !found.disabled) return selectedTime;
    return "";
  }, [slotStatuses, selectedTime]);

  const filteredAppointments = useMemo(() => {
    if (statusFilter === "ALL") return appointments;
    return appointments.filter((apt) => apt.status === statusFilter);
  }, [appointments, statusFilter]);

  const activeCount = useMemo(
    () =>
      appointments.filter(
        (apt) =>
          apt.status === "PENDING" ||
          apt.status === "CONFIRMED" ||
          apt.status === "IN_PROGRESS",
      ).length,
    [appointments],
  );

  async function handleCreateVehicle(e: FormEvent) {
    e.preventDefault();
    setVehicleFormError(null);
    setFeedback(null);

    const normalizedPlate = plate.toUpperCase().trim();
    if (normalizedPlate.length < 7 || normalizedPlate.length > 8) {
      setVehicleFormError("A placa deve ter entre 7 e 8 caracteres.");
      return;
    }

    if (!brand.trim() || !model.trim()) {
      setVehicleFormError("Informe a marca e o modelo do veículo.");
      return;
    }

    setSavingVehicle(true);
    try {
      const payload: Record<string, string> = {
        plate: normalizedPlate,
        brand: brand.trim(),
        model: model.trim(),
        type: vehicleType,
      };
      if (color.trim()) {
        payload.color = color.trim();
      }

      const created = await apiFetch<Vehicle>("/vehicles", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setPlate("");
      setBrand("");
      setModel("");
      setColor("");
      setSelectedVehicleId(created.id);
      setVehicleModalOpen(false);
      setFeedback("Veículo cadastrado com sucesso!");
      await loadAll();
    } catch (err) {
      setVehicleFormError(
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

    if (!selectedVehicleId || !resolvedServiceId) {
      setError("Selecione o veículo e o serviço.");
      return;
    }

    const scheduledDate = combineDateAndTime(selectedDateKey, activeTime);
    const slotEval = evaluateAppointmentSlot(
      scheduledDate,
      occupiedSlots,
      chosenService,
      chosenVehicle?.type,
    );
    if (slotEval.disabled || !scheduledDate) {
      setError(slotEval.reason || "Selecione um dia e um horário disponíveis.");
      return;
    }

    setSavingAppointment(true);
    try {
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
          serviceId: resolvedServiceId,
          scheduledAt: isoDate,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      });

      setSelectedTime("");
      setNotes("");
      setFeedback(
        `Agendamento solicitado! Chegue até às ${arrivalDeadline} (${ARRIVAL_TOLERANCE_MIN} min antes) para confirmar.`,
      );
      notifyAvailabilityUpdated();
      await loadAll(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erro ao criar agendamento.";
      if (/conflit|ocupad|indispon|lotad|exclusiv|já existe|agendad/i.test(message)) {
        setError(message);
        setSelectedTime("");
        await refreshAvailability();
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
      setConfirmCancelOpen(false);
      setSelectedAppointment(null);
      setLastUpdatedId(id);
      setFeedback("Agendamento cancelado com sucesso.");
      notifyAvailabilityUpdated();
      await loadAll(true);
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
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      {/* Page Header */}
      <div className="mb-6 flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Meu Painel
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Gerencie seus veículos, reserve horários e acompanhe suas lavagens.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadAll()}
            aria-label="Atualizar dados"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setVehicleFormError(null);
              setVehicleModalOpen(true);
            }}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 sm:flex-none"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo veículo</span>
          </button>
        </div>
      </div>

      {/* Feedback & Error Alerts */}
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
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : (
        <div className="space-y-8">
          {/* Compact 2-column summary strip */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:max-w-md">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Veículos</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {vehicles.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">
                Reservas ativas
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {activeCount}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Column: Meus Veículos */}
            <section className="space-y-4 lg:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
                    Meus Veículos
                  </h2>
                  <p className="text-xs text-slate-500">
                    Toque para selecionar o veículo do agendamento.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVehicleFormError(null);
                    setVehicleModalOpen(true);
                  }}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#0369a1] hover:bg-sky-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Adicionar
                </button>
              </div>

              {vehicles.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    Nenhum veículo cadastrado ainda.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Cadastre um veículo para liberar os serviços compatíveis.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setVehicleFormError(null);
                      setVehicleModalOpen(true);
                    }}
                    className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0369a1] px-4 text-sm font-semibold text-white hover:bg-[#075985]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Cadastrar veículo
                  </button>
                </div>
              ) : (
                <div className="grid gap-3">
                  {vehicles.map((v) => {
                    const selected = v.id === selectedVehicleId;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVehicleId(v.id)}
                        className={`flex min-h-[68px] w-full cursor-pointer items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                          selected
                            ? "border-[#0369a1] bg-sky-50/60 ring-1 ring-[#0369a1]"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                            selected
                              ? "bg-[#0369a1] text-white"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          <VehicleIcon type={v.type} className="h-6 w-8" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {v.brand ? `${v.brand} ` : ""}
                            {v.model}
                            {v.color ? (
                              <span className="font-normal text-slate-500">
                                {" "}
                                · {v.color}
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            <span className="font-mono font-medium text-slate-700">
                              {v.plate}
                            </span>{" "}
                            · {formatVehicleType(v.type)}
                          </p>
                        </div>

                        {selected && (
                          <CheckCircle2
                            className="h-5 w-5 shrink-0 text-sky-600"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right Column: Quick Booking with Date/Time Selectors */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 lg:col-span-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
                    Novo Agendamento
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Seg a Sáb · 08:00 às 17:00
                  </p>
                </div>
                <CalendarClock
                  className="h-5 w-5 shrink-0 text-sky-600"
                  aria-hidden="true"
                />
              </div>

              <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <span>
                  O agendamento só é confirmado ao chegar com pelo menos{" "}
                  <strong>
                    {ARRIVAL_TOLERANCE_MIN} minutos de antecedência
                  </strong>
                  .
                </span>
              </div>

              {vehicles.length === 0 ? (
                <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
                  Cadastre um veículo primeiro para escolher serviço e horário.
                </p>
              ) : (
                <form
                  onSubmit={handleCreateAppointment}
                  className="mt-5 space-y-5"
                >
                  {/* Service Selector */}
                  <div>
                    <label
                      htmlFor="booking-service"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Serviço compatível
                    </label>
                    {compatibleServices.length === 0 ? (
                      <p className="mt-1.5 rounded-xl border border-dashed border-slate-300 p-3.5 text-xs text-slate-500">
                        Nenhum serviço cadastrado para este porte de veículo.
                      </p>
                    ) : (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {compatibleServices.map((srv) => {
                          const ServiceIcon = getServiceIcon(
                            srv.name,
                            srv.vehicleType,
                          );
                          const active = srv.id === resolvedServiceId;
                          return (
                            <button
                              key={srv.id}
                              type="button"
                              onClick={() => setSelectedServiceId(srv.id)}
                              className={`flex min-h-[60px] cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                                active
                                  ? "border-[#0369a1] bg-sky-50/70 ring-1 ring-[#0369a1]"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                  active
                                    ? "bg-[#0369a1] text-white"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                <ServiceIcon
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-slate-900">
                                  {srv.name}
                                </p>
                                <p className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
                                  {formatCurrency(srv.price)} · {srv.durationMin}{" "}
                                  min
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Quick Horizontal Date Selector */}
                  <div>
                    <p className="text-xs font-semibold text-slate-700">
                      Escolha o dia
                    </p>
                    <div
                      role="group"
                      aria-label="Selecionar data"
                      className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0"
                    >
                      {dateOptions.map((opt) => {
                        const active = opt.key === selectedDateKey;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              setSelectedDateKey(opt.key);
                              setSelectedTime("");
                              setError(null);
                              void refreshAvailability();
                            }}
                            className={`flex min-h-[64px] min-w-[66px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-xl border px-3 py-2 transition-colors ${
                              active
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                            }`}
                          >
                            <span
                              className={`text-[11px] font-medium capitalize ${
                                active ? "text-slate-300" : "text-slate-500"
                              }`}
                            >
                              {opt.weekdayShort}
                            </span>
                            <span className="mt-0.5 font-mono text-base font-bold tabular-nums">
                              {opt.dayNumber}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Shared Box Occupancy Timeline (identical for all clients) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-slate-700">
                        Ocupação real dos 2 boxes neste dia
                      </p>
                      <span className="text-[11px] text-slate-500">
                        Igual para todos os clientes
                      </span>
                    </div>

                    {dayOccupancySegments.length === 0 ? (
                      <p className="mt-1.5 text-xs text-slate-600">
                        Todos os horários estão com os 2 boxes livres.
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {dayOccupancySegments.map((seg) => (
                          <span
                            key={`${seg.startMs}-${seg.endMs}`}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums ${
                              seg.usedBoxes >= MAX_SHARED_CAPACITY
                                ? "border-red-200 bg-red-50 text-red-700"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }`}
                          >
                            <span>
                              {seg.startLabel}–{seg.endLabel}
                            </span>
                            <span className="font-sans font-medium">
                              {seg.isExclusive
                                ? "2/2 pesado"
                                : seg.usedBoxes >= MAX_SHARED_CAPACITY
                                  ? "2/2 lotado"
                                  : "1/2 ocupado"}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick Time Slot Grid */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-700">
                          Escolha o horário
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {isExclusiveBooking
                            ? "Veículo pesado ocupa os 2 boxes durante toda a lavagem."
                            : "Calculado para a duração do seu serviço nos 2 boxes."}
                        </p>
                      </div>
                      {chosenService && (
                        <span className="text-xs font-medium text-slate-600 tabular-nums">
                          {chosenVehicle
                            ? `${formatVehicleTypeShort(chosenVehicle.type)} · `
                            : ""}
                          {chosenService.durationMin} min
                        </span>
                      )}
                    </div>

                    <div
                      role="group"
                      aria-label="Selecionar horário"
                      className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-6"
                    >
                      {slotStatuses.map((slot) => {
                        const active = slot.time === activeTime;
                        const isPartial =
                          !slot.disabled &&
                          slot.maxCapacity > 1 &&
                          slot.remainingSpots === 1;
                        const slotStart = combineDateAndTime(
                          selectedDateKey,
                          slot.time,
                        );
                        const slotEndStr =
                          slotStart && chosenService
                            ? new Date(
                                slotStart.getTime() +
                                  chosenService.durationMin * 60_000,
                              ).toLocaleTimeString("pt-BR", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : null;
                        const rangeLabel = slotEndStr
                          ? ` (${slot.time}–${slotEndStr})`
                          : "";
                        const tooltip = slot.disabled
                          ? (slot.reason ?? "Horário indisponível")
                          : isPartial
                            ? `1 box livre no período${rangeLabel}`
                            : slot.maxCapacity > 1
                              ? `2 boxes livres no período${rangeLabel}`
                              : `2 boxes livres para pesado${rangeLabel}`;

                        const subLabel = slot.disabled
                          ? slot.unavailableKind === "full"
                            ? "Lotado"
                            : slot.unavailableKind === "exclusive"
                              ? "Exclusivo"
                              : slot.unavailableKind === "closing"
                                ? `Fecha ${CLOSE_HOUR}h`
                                : slot.unavailableKind === "past"
                                  ? "Passou"
                                  : null
                          : isPartial
                            ? "1 livre"
                            : "2 livres";

                        return (
                          <button
                            key={slot.time}
                            type="button"
                            disabled={slot.disabled}
                            title={tooltip}
                            onClick={() => {
                              if (slot.disabled) return;
                              setSelectedTime(slot.time);
                              setError(null);
                            }}
                            className={`inline-flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-0.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors ${
                              slot.disabled
                                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                                : active
                                  ? "cursor-pointer border-[#0369a1] bg-[#0369a1] text-white"
                                  : isPartial
                                    ? "cursor-pointer border-amber-300 bg-amber-50/80 text-amber-900 hover:border-amber-400 hover:bg-amber-50"
                                    : "cursor-pointer border-slate-200 bg-white text-slate-800 hover:border-sky-400 hover:bg-sky-50"
                            }`}
                          >
                            <span className={slot.disabled ? "line-through" : ""}>
                              {slot.time}
                            </span>
                            {subLabel && (
                              <span
                                className={`font-sans text-[10px] font-medium leading-tight ${
                                  slot.disabled
                                    ? "text-slate-500"
                                    : active
                                      ? "text-sky-100"
                                      : isPartial
                                        ? "text-amber-700"
                                        : "text-emerald-700"
                                }`}
                              >
                                {subLabel}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm border border-slate-300 bg-white" />
                        2 livres
                      </span>
                      {!isExclusiveBooking && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm border border-amber-300 bg-amber-50" />
                          1 livre
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm border border-slate-200 bg-slate-100" />
                        Indisponível
                      </span>
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <label
                      htmlFor="booking-notes"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Observações (opcional)
                    </label>
                    <input
                      id="booking-notes"
                      type="text"
                      placeholder="Ex: Cuidado extra nos bancos ou corrente"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={
                      savingAppointment ||
                      compatibleServices.length === 0 ||
                      !activeTime
                    }
                    className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#0369a1] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#075985] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {savingAppointment
                      ? "Agendando..."
                      : activeTime
                        ? (() => {
                            const start = combineDateAndTime(
                              selectedDateKey,
                              activeTime,
                            );
                            if (!start) return `Confirmar horário às ${activeTime}`;
                            const end = new Date(
                              start.getTime() +
                                (chosenService?.durationMin ?? 30) * 60_000,
                            );
                            const endStr = end.toLocaleTimeString("pt-BR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            });
                            return `Confirmar · ${activeTime} às ${endStr}`;
                          })()
                        : "Selecione um horário acima"}
                  </button>
                </form>
              )}
            </section>
          </div>

          {/* Appointment History */}
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
                  Histórico de Agendamentos
                </h2>
                <p className="text-xs text-slate-500">
                  Toque em um agendamento para ver detalhes ou cancelar.
                </p>
              </div>
            </div>

            {/* Filter tabs */}
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {FILTER_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                const count =
                  tab.key === "ALL"
                    ? appointments.length
                    : appointments.filter((a) => a.status === tab.key).length;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span>{tab.label}</span>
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
                    const deadline = formatArrivalDeadline(apt);
                    const isHighlighted = apt.id === lastUpdatedId;

                    return (
                      <button
                        key={apt.id}
                        type="button"
                        onClick={() => {
                          setConfirmCancelOpen(false);
                          setSelectedAppointment(apt);
                        }}
                        className={`flex w-full cursor-pointer flex-col gap-3 rounded-2xl border p-4 text-left transition-colors active:scale-[0.99] ${
                          isHighlighted
                            ? "border-emerald-300 bg-emerald-50/40"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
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
                              {apt.service?.name}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {apt.vehicle?.brand ? `${apt.vehicle.brand} ` : ""}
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

                        <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-600 tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                            <Clock
                              className="h-3.5 w-3.5 text-slate-400"
                              aria-hidden="true"
                            />
                            {formatDateTime(apt)}
                          </span>
                          {deadline && apt.status === "PENDING" && (
                            <span className="font-medium text-amber-700">
                              Chegar até {deadline}
                            </span>
                          )}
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
                        <th className="px-4 py-3">Veículo</th>
                        <th className="px-4 py-3">Serviço</th>
                        <th className="px-4 py-3">Valor</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Detalhes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAppointments.map((apt) => {
                        const deadline = formatArrivalDeadline(apt);
                        const isHighlighted = apt.id === lastUpdatedId;

                        return (
                          <tr
                            key={apt.id}
                            className={`transition-colors hover:bg-slate-50/80 ${
                              isHighlighted ? "bg-emerald-50/40" : ""
                            }`}
                          >
                            <td className="px-5 py-3.5 tabular-nums">
                              <div className="font-medium text-slate-900">
                                {formatDateTime(apt)}
                              </div>
                              {deadline && apt.status === "PENDING" && (
                                <div className="text-xs text-amber-700">
                                  Chegar até {deadline}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <VehicleIcon
                                  type={apt.vehicle?.type}
                                  className="h-5 w-7 shrink-0 text-slate-400"
                                />
                                <div>
                                  <div className="font-medium text-slate-900">
                                    {apt.vehicle?.brand
                                      ? `${apt.vehicle.brand} `
                                      : ""}
                                    {apt.vehicle?.model}
                                  </div>
                                  <div className="font-mono text-xs text-slate-500">
                                    {apt.vehicle?.plate}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-slate-700">
                              {apt.service?.name}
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
                                  setConfirmCancelOpen(false);
                                  setSelectedAppointment(apt);
                                }}
                                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#0369a1] hover:bg-sky-50"
                              >
                                Abrir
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
        </div>
      )}

      {/* Register Vehicle ModalSheet */}
      <ModalSheet
        open={vehicleModalOpen}
        onClose={() => setVehicleModalOpen(false)}
        title="Cadastrar veículo"
        subtitle="Placa de 7 a 8 caracteres. Cor opcional."
      >
        <form onSubmit={handleCreateVehicle} className="space-y-4">
          <div>
            <p className="text-xs font-semibold text-slate-700">Porte</p>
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="vehicle-plate"
                className="block text-xs font-semibold text-slate-700"
              >
                Placa (7–8 caract.)
              </label>
              <input
                id="vehicle-plate"
                type="text"
                required
                minLength={7}
                maxLength={8}
                placeholder="ABC1D23"
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm uppercase text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
              />
            </div>

            <div>
              <label
                htmlFor="vehicle-color"
                className="block text-xs font-semibold text-slate-700"
              >
                Cor (opcional)
              </label>
              <input
                id="vehicle-color"
                type="text"
                placeholder={vehicleHints.colorPlaceholder}
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="vehicle-brand"
                className="block text-xs font-semibold text-slate-700"
              >
                Marca
              </label>
              <input
                id="vehicle-brand"
                type="text"
                required
                placeholder={vehicleHints.brandPlaceholder}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
              />
            </div>

            <div>
              <label
                htmlFor="vehicle-model"
                className="block text-xs font-semibold text-slate-700"
              >
                Modelo
              </label>
              <input
                id="vehicle-model"
                type="text"
                required
                placeholder={vehicleHints.modelPlaceholder}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
              />
            </div>
          </div>

          {vehicleFormError && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {vehicleFormError}
            </p>
          )}

          <button
            type="submit"
            disabled={savingVehicle}
            className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#0369a1] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#075985] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingVehicle ? "Salvando..." : "Salvar veículo"}
          </button>
        </form>
      </ModalSheet>

      {/* Appointment Details ModalSheet */}
      <ModalSheet
        open={Boolean(selectedAppointment)}
        onClose={() => {
          setConfirmCancelOpen(false);
          setSelectedAppointment(null);
        }}
        title={selectedAppointment?.service?.name ?? "Detalhes do agendamento"}
        subtitle={
          selectedAppointment ? formatDateTime(selectedAppointment) : undefined
        }
        footer={
          selectedAppointment &&
          (selectedAppointment.status === "PENDING" ||
            selectedAppointment.status === "CONFIRMED") ? (
            confirmCancelOpen ? (
              <div className="space-y-2.5">
                <p className="text-center text-xs font-medium text-red-700">
                  Deseja realmente cancelar este agendamento?
                </p>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    disabled={cancellingId === selectedAppointment.id}
                    onClick={() => setConfirmCancelOpen(false)}
                    className="min-h-[46px] flex-1 cursor-pointer rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Manter
                  </button>
                  <button
                    type="button"
                    disabled={cancellingId === selectedAppointment.id}
                    onClick={() => handleConfirmCancel(selectedAppointment.id)}
                    className="inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {cancellingId === selectedAppointment.id
                      ? "Cancelando..."
                      : "Confirmar"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedAppointment(null)}
                  className="min-h-[46px] flex-1 cursor-pointer rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancelOpen(true)}
                  className="min-h-[46px] flex-1 cursor-pointer rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 hover:bg-red-100"
                >
                  Cancelar reserva
                </button>
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={() => setSelectedAppointment(null)}
              className="min-h-[46px] w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Fechar
            </button>
          )
        }
      >
        {selectedAppointment && (
          <div className="space-y-4">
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
                <p className="text-xs text-slate-500">Veículo</p>
                <p className="text-sm font-semibold text-slate-900">
                  {selectedAppointment.vehicle?.brand
                    ? `${selectedAppointment.vehicle.brand} `
                    : ""}
                  {selectedAppointment.vehicle?.model}
                  {selectedAppointment.vehicle?.color
                    ? ` · ${selectedAppointment.vehicle.color}`
                    : ""}
                </p>
                <p className="font-mono text-xs text-slate-500">
                  {selectedAppointment.vehicle?.plate} ·{" "}
                  {formatVehicleType(selectedAppointment.vehicle?.type)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Duração</p>
                <p className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                  {selectedAppointment.service?.durationMin ?? 30} min
                </p>
              </div>
              {formatArrivalDeadline(selectedAppointment) &&
                selectedAppointment.status === "PENDING" && (
                  <div>
                    <p className="text-xs text-slate-500">Chegar até</p>
                    <p className="mt-0.5 font-mono font-semibold text-amber-700 tabular-nums">
                      {formatArrivalDeadline(selectedAppointment)}
                    </p>
                  </div>
                )}
            </div>

            {selectedAppointment.notes && (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs text-slate-500">Observações</p>
                <p className="mt-1 text-sm text-slate-700">
                  {selectedAppointment.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </ModalSheet>
    </main>
  );
}
