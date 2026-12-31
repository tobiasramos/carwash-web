import { NextRequest, NextResponse } from "next/server";
import {
  checkSlotAvailability,
  isExclusiveVehicleType,
  type OccupiedSlot,
} from "@/src/lib/scheduling";

type Role = "ADMIN" | "CLIENT";
type AppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

interface MockUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  role: Role;
}

interface MockService {
  id: string;
  name: string;
  description: string;
  price: number;
  durationMin: number;
  vehicleType: string;
}

interface MockVehicle {
  id: string;
  userId: string;
  plate: string;
  brand: string;
  model: string;
  color: string | null;
  type: string;
}

interface MockAppointment {
  id: string;
  userId: string;
  vehicleId: string;
  serviceId: string;
  scheduledAt: string;
  endTime: string;
  status: AppointmentStatus;
  notes: string | null;
}

interface MockResetToken {
  email: string;
  code: string;
  expiresAt: number;
}

interface MockStore {
  users: MockUser[];
  services: MockService[];
  vehicles: MockVehicle[];
  appointments: MockAppointment[];
  resetTokens: MockResetToken[];
}

const globalStore = globalThis as typeof globalThis & {
  __carwashMockStore?: MockStore;
};

function getStore(): MockStore {
  if (!globalStore.__carwashMockStore) {
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    if (tomorrow.getUTCDay() === 0) tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    // 13:00 UTC = 10:00 BRT (inside 08:00-17:00 in both UTC and Brazil timezones)
    tomorrow.setUTCHours(13, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrow.getTime() + 45 * 60_000);

    globalStore.__carwashMockStore = {
      users: [
        {
          id: "usr-admin-1",
          name: "Gerente Admin",
          email: "admin@carwash.local",
          phone: "(11) 99999-0001",
          password: "admin123",
          role: "ADMIN",
        },
        {
          id: "usr-client-1",
          name: "Carlos Silva",
          email: "cliente@carwash.local",
          phone: "(11) 99999-0002",
          password: "cliente123",
          role: "CLIENT",
        },
      ],
      services: [
        {
          id: "srv-moto-low",
          name: "Lavagem Simples Moto",
          description: "Lavagem externa completa, secagem e acabamento nos pneus.",
          price: 30,
          durationMin: 25,
          vehicleType: "MOTO_LOW",
        },
        {
          id: "srv-moto-high",
          name: "Lavagem Detalhada Moto +300cc",
          description:
            "Limpeza técnica detalhada, desengraxe da corrente e proteção de plásticos.",
          price: 50,
          durationMin: 35,
          vehicleType: "MOTO_HIGH",
        },
        {
          id: "srv-hatch",
          name: "Lavagem Completa Hatch",
          description: "Lavagem externa, aspiração interna, vidros e cera líquida.",
          price: 60,
          durationMin: 40,
          vehicleType: "CAR_HATCH",
        },
        {
          id: "srv-sedan",
          name: "Lavagem Completa + Cera",
          description: "Lavagem externa com espuma ativa, aspiração interna, vidros e cera.",
          price: 75,
          durationMin: 45,
          vehicleType: "CAR_SEDAN",
        },
        {
          id: "srv-suv",
          name: "Lavagem Premium SUV / Caminhonete",
          description:
            "Lavagem externa detalhada, limpeza interna e hidratação de painéis.",
          price: 110,
          durationMin: 60,
          vehicleType: "CAR_SUV",
        },
        {
          id: "srv-heavy",
          name: "Lavagem Pesados",
          description: "Lavagem externa sob alta pressão para caminhões e máquinas.",
          price: 220,
          durationMin: 90,
          vehicleType: "HEAVY",
        },
      ],
      vehicles: [
        {
          id: "veh-1",
          userId: "usr-client-1",
          plate: "ABC1D23",
          brand: "Honda",
          model: "Civic",
          color: "Preto",
          type: "CAR_SEDAN",
        },
      ],
      appointments: [
        {
          id: "apt-1",
          userId: "usr-client-1",
          vehicleId: "veh-1",
          serviceId: "srv-sedan",
          scheduledAt: tomorrow.toISOString(),
          endTime: tomorrowEnd.toISOString(),
          status: "PENDING",
          notes: "Cuidado extra nos bancos.",
        },
      ],
      resetTokens: [],
    };
  }
  return globalStore.__carwashMockStore;
}

function getAuthenticatedUser(request: NextRequest, store: MockStore): MockUser | null {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  const prefix = "mock-token:";
  if (!token.startsWith(prefix)) return null;
  const userId = token.slice(prefix.length);
  return store.users.find((u) => u.id === userId) ?? null;
}

function toPublicUser(user: MockUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function hydrateAppointment(apt: MockAppointment, store: MockStore) {
  const user = store.users.find((u) => u.id === apt.userId);
  const vehicle = store.vehicles.find((v) => v.id === apt.vehicleId);
  const service = store.services.find((s) => s.id === apt.serviceId);

  return {
    id: apt.id,
    date: apt.scheduledAt,
    scheduledAt: apt.scheduledAt,
    endTime: apt.endTime,
    status: apt.status,
    notes: apt.notes,
    user: user ? { id: user.id, name: user.name, email: user.email } : undefined,
    vehicle: vehicle ?? {
      id: apt.vehicleId,
      plate: "-",
      model: "Veículo removido",
      color: null,
      type: "CAR_SEDAN",
    },
    service: service ?? {
      id: apt.serviceId,
      name: "Serviço removido",
      description: "Serviço não disponível",
      price: 0,
      durationMin: 30,
      vehicleType: "CAR_SEDAN",
    },
  };
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function getOccupiedSlots(store: MockStore): OccupiedSlot[] {
  return store.appointments
    .filter((apt) => apt.status !== "CANCELLED")
    .map((apt) => {
      const vehicle = store.vehicles.find((v) => v.id === apt.vehicleId);
      const service = store.services.find((s) => s.id === apt.serviceId);
      const vehicleType = vehicle?.type ?? service?.vehicleType ?? "CAR_SEDAN";
      const isExclusive =
        isExclusiveVehicleType(vehicle?.type) ||
        isExclusiveVehicleType(service?.vehicleType);
      return {
        scheduledAt: apt.scheduledAt,
        endTime: apt.endTime,
        vehicleType,
        isExclusive,
      };
    });
}

const VALID_STATUSES: AppointmentStatus[] = [
  "PENDING",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
];

const ARRIVAL_TOLERANCE_MS = 10 * 60 * 1000;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const route = `/${path.join("/")}`;
  const store = getStore();

  if (route === "/services") {
    const vehicleType = request.nextUrl.searchParams.get("vehicleType");
    const list = vehicleType
      ? store.services.filter((s) => s.vehicleType === vehicleType)
      : store.services;
    return NextResponse.json(list);
  }

  const user = getAuthenticatedUser(request, store);
  if (!user) {
    return NextResponse.json({ message: "Não autorizado." }, { status: 401 });
  }

  if (route === "/vehicles") {
    const list = store.vehicles.filter((v) => v.userId === user.id);
    return NextResponse.json(list);
  }

  if (route === "/appointments/availability") {
    const fromParam = request.nextUrl.searchParams.get("from");
    const toParam = request.nextUrl.searchParams.get("to");
    const fromMs = fromParam ? new Date(fromParam).getTime() : NaN;
    const toMs = toParam ? new Date(toParam).getTime() : NaN;

    const slots = getOccupiedSlots(store).filter((slot) => {
      const slotStart = new Date(slot.scheduledAt).getTime();
      const slotEnd = new Date(slot.endTime).getTime();
      if (!Number.isNaN(fromMs) && slotEnd <= fromMs) return false;
      if (!Number.isNaN(toMs) && slotStart >= toMs) return false;
      return true;
    });

    return NextResponse.json(slots, { headers: NO_STORE_HEADERS });
  }

  if (route === "/appointments") {
    const list =
      user.role === "ADMIN"
        ? store.appointments
        : store.appointments.filter((a) => a.userId === user.id);
    const hydrated = [...list]
      .sort(
        (a, b) =>
          new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime(),
      )
      .map((apt) => hydrateAppointment(apt, store));
    return NextResponse.json(hydrated, { headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ message: "Rota não encontrada." }, { status: 404 });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const route = `/${path.join("/")}`;
  const store = getStore();
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  if (route === "/auth/login") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const found = store.users.find(
      (u) => u.email.toLowerCase() === email && u.password === password,
    );

    if (!found) {
      return NextResponse.json(
        { message: "E-mail ou senha inválidos." },
        { status: 401 },
      );
    }

    const publicUser = toPublicUser(found);
    return NextResponse.json({
      token: `mock-token:${found.id}`,
      name: found.name,
      role: found.role,
      user: publicUser,
    });
  }

  if (route === "/auth/register") {
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim();
    const password = String(body.password ?? "");

    if (!name || !email || !password) {
      return NextResponse.json(
        { message: "Preencha nome, e-mail e senha." },
        { status: 400 },
      );
    }

    if (store.users.some((u) => u.email.toLowerCase() === email)) {
      return NextResponse.json(
        { message: "Já existe uma conta cadastrada com este e-mail." },
        { status: 409 },
      );
    }

    const newUser: MockUser = {
      id: `usr-${crypto.randomUUID()}`,
      name,
      email,
      phone,
      password,
      role: "CLIENT",
    };
    store.users.push(newUser);

    return NextResponse.json(
      {
        message: "Conta criada com sucesso!",
        user: toPublicUser(newUser),
      },
      { status: 201 },
    );
  }

  if (route === "/auth/forgot-password") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { message: "Informe um e-mail válido." },
        { status: 400 },
      );
    }

    const found = store.users.find((u) => u.email.toLowerCase() === email);
    if (!found) {
      return NextResponse.json(
        {
          message:
            "Se este e-mail estiver cadastrado, enviaremos um código de recuperação.",
        },
        { status: 200 },
      );
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    store.resetTokens = store.resetTokens.filter((t) => t.email !== email);
    store.resetTokens.push({
      email,
      code,
      expiresAt: Date.now() + 15 * 60_000,
    });

    return NextResponse.json({
      message: "Código de recuperação gerado com sucesso. Informe-o abaixo para redefinir sua senha.",
      token: code,
    });
  }

  if (route === "/auth/reset-password") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const token = String(body.token ?? body.code ?? "").trim();
    const newPassword = String(body.newPassword ?? body.password ?? "");

    if (!token) {
      return NextResponse.json(
        { message: "Informe o código de verificação." },
        { status: 400 },
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { message: "A nova senha deve ter no mínimo 6 caracteres." },
        { status: 400 },
      );
    }

    const recordIndex = store.resetTokens.findIndex(
      (t) =>
        t.code === token &&
        (!email || t.email === email) &&
        t.expiresAt > Date.now(),
    );

    if (recordIndex === -1) {
      return NextResponse.json(
        { message: "Código inválido ou expirado." },
        { status: 400 },
      );
    }

    const record = store.resetTokens[recordIndex];
    const targetUser = store.users.find(
      (u) => u.email.toLowerCase() === record.email,
    );

    if (!targetUser) {
      return NextResponse.json(
        { message: "Conta não encontrada." },
        { status: 404 },
      );
    }

    targetUser.password = newPassword;
    store.resetTokens.splice(recordIndex, 1);

    return NextResponse.json({
      message: "Senha redefinida com sucesso! Faça login com a nova senha.",
    });
  }

  const user = getAuthenticatedUser(request, store);
  if (!user) {
    return NextResponse.json({ message: "Não autorizado." }, { status: 401 });
  }

  if (route === "/services") {
    if (user.role !== "ADMIN") {
      return NextResponse.json({ message: "Acesso negado." }, { status: 403 });
    }

    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();
    const price = Number(body.price);
    const durationMin = Number(body.durationMin);
    const vehicleType = String(body.vehicleType ?? "CAR_SEDAN");

    if (!name) {
      return NextResponse.json(
        { message: "Informe o nome do serviço." },
        { status: 400 },
      );
    }

    if (description.length < 5) {
      return NextResponse.json(
        { message: "A descrição do serviço é obrigatória (mínimo de 5 caracteres)." },
        { status: 400 },
      );
    }

    if (Number.isNaN(price) || price <= 0 || Number.isNaN(durationMin) || durationMin < 5) {
      return NextResponse.json(
        { message: "Preço ou duração inválidos." },
        { status: 400 },
      );
    }

    const created: MockService = {
      id: `srv-${crypto.randomUUID()}`,
      name,
      description,
      price,
      durationMin,
      vehicleType,
    };
    store.services.push(created);
    return NextResponse.json(created, { status: 201 });
  }

  if (route === "/vehicles") {
    const plate = String(body.plate ?? "").trim().toUpperCase();
    const brand = String(body.brand ?? "").trim();
    const model = String(body.model ?? "").trim();
    const rawColor = body.color !== undefined && body.color !== null ? String(body.color).trim() : "";
    const color = rawColor || null;
    const type = String(body.type ?? "CAR_SEDAN");

    if (plate.length < 7 || plate.length > 8) {
      return NextResponse.json(
        { message: "A placa deve ter entre 7 e 8 caracteres." },
        { status: 400 },
      );
    }

    if (!brand || !model) {
      return NextResponse.json(
        { message: "Informe marca e modelo do veículo." },
        { status: 400 },
      );
    }

    const created: MockVehicle = {
      id: `veh-${crypto.randomUUID()}`,
      userId: user.id,
      plate,
      brand,
      model,
      color,
      type,
    };
    store.vehicles.push(created);
    return NextResponse.json(created, { status: 201 });
  }

  if (route === "/appointments") {
    const vehicleId = String(body.vehicleId ?? "");
    const serviceId = String(body.serviceId ?? "");
    const scheduledAt = String(body.scheduledAt ?? "");
    const notes = body.notes ? String(body.notes).trim() : null;

    const vehicle = store.vehicles.find(
      (v) => v.id === vehicleId && v.userId === user.id,
    );
    const service = store.services.find((s) => s.id === serviceId);
    const startMs = new Date(scheduledAt).getTime();

    if (!vehicle || !service || Number.isNaN(startMs)) {
      return NextResponse.json(
        { message: "Veículo, serviço ou horário inválido." },
        { status: 400 },
      );
    }

    const endMs = startMs + service.durationMin * 60_000;
    const effectiveVehicleType =
      isExclusiveVehicleType(vehicle.type) ||
      isExclusiveVehicleType(service.vehicleType)
        ? "HEAVY"
        : vehicle.type;

    const availability = checkSlotAvailability(
      startMs,
      endMs,
      effectiveVehicleType,
      getOccupiedSlots(store),
    );

    if (!availability.available) {
      return NextResponse.json(
        { message: availability.reason ?? "Esse horário não está disponível." },
        { status: 409 },
      );
    }

    const created: MockAppointment = {
      id: `apt-${crypto.randomUUID()}`,
      userId: user.id,
      vehicleId: vehicle.id,
      serviceId: service.id,
      scheduledAt: new Date(startMs).toISOString(),
      endTime: new Date(endMs).toISOString(),
      status: "PENDING",
      notes,
    };
    store.appointments.push(created);
    return NextResponse.json(hydrateAppointment(created, store), { status: 201 });
  }

  return NextResponse.json({ message: "Rota não encontrada." }, { status: 404 });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const store = getStore();
  const user = getAuthenticatedUser(request, store);
  if (!user) {
    return NextResponse.json({ message: "Não autorizado." }, { status: 401 });
  }

  if (path.length === 3 && path[0] === "appointments" && path[2] === "status") {
    const id = path[1];
    const body = (await request.json().catch(() => ({}))) as { status?: string };
    const nextStatus = body.status as AppointmentStatus | undefined;

    if (!nextStatus || !VALID_STATUSES.includes(nextStatus)) {
      return NextResponse.json({ message: "Status inválido." }, { status: 400 });
    }

    const appointment = store.appointments.find((a) => a.id === id);
    if (!appointment) {
      return NextResponse.json(
        { message: "Agendamento não encontrado." },
        { status: 404 },
      );
    }

    if (user.role !== "ADMIN" && appointment.userId !== user.id) {
      return NextResponse.json({ message: "Acesso negado." }, { status: 403 });
    }

    if (user.role !== "ADMIN" && nextStatus !== "CANCELLED") {
      return NextResponse.json(
        { message: "Apenas administradores podem alterar para este status." },
        { status: 403 },
      );
    }

    if (
      user.role === "ADMIN" &&
      appointment.status === "PENDING" &&
      nextStatus === "CONFIRMED"
    ) {
      const scheduledMs = new Date(appointment.scheduledAt).getTime();
      if (scheduledMs - Date.now() < ARRIVAL_TOLERANCE_MS) {
        appointment.status = "CANCELLED";
        return NextResponse.json(
          {
            message:
              "Tolerância de 10 minutos excedida. O agendamento foi cancelado automaticamente.",
          },
          { status: 400 },
        );
      }
    }

    appointment.status = nextStatus;
    return NextResponse.json(hydrateAppointment(appointment, store));
  }

  return NextResponse.json({ message: "Rota não encontrada." }, { status: 404 });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const store = getStore();
  const user = getAuthenticatedUser(request, store);
  if (!user) {
    return NextResponse.json({ message: "Não autorizado." }, { status: 401 });
  }

  if (path.length === 2 && path[0] === "services") {
    if (user.role !== "ADMIN") {
      return NextResponse.json({ message: "Acesso negado." }, { status: 403 });
    }

    const id = path[1];
    const hasAppointments = store.appointments.some((a) => a.serviceId === id);
    if (hasAppointments) {
      return NextResponse.json(
        {
          message:
            "Não foi possível excluir o serviço (há agendamentos vinculados).",
        },
        { status: 409 },
      );
    }

    const idx = store.services.findIndex((s) => s.id === id);
    if (idx === -1) {
      return NextResponse.json(
        { message: "Serviço não encontrado." },
        { status: 404 },
      );
    }

    store.services.splice(idx, 1);
    return NextResponse.json({ message: "Serviço removido." });
  }

  return NextResponse.json({ message: "Rota não encontrada." }, { status: 404 });
}
