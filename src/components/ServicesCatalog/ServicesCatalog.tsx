"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, Info, LayoutGrid } from "lucide-react";
import { apiFetch } from "@/src/lib/api";
import {
  VEHICLE_TYPE_OPTIONS,
  formatVehicleType,
} from "@/src/lib/vehicleTypes";
import { VehicleIcon } from "@/src/components/VehicleIcon/VehicleIcon";
import { ModalSheet } from "@/src/components/ModalSheet/ModalSheet";
import { getServiceIcon } from "@/src/lib/serviceIcons";

export interface ServiceItem {
  id: string;
  name: string;
  description: string | null;
  price: number | string;
  durationMin: number;
  vehicleType: string;
}

interface ServicesCatalogProps {
  bookHref?: string;
}

export function ServicesCatalog({ bookHref = "/login" }: ServicesCatalogProps) {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [vehicleType, setVehicleType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(
    null,
  );

  useEffect(() => {
    let active = true;

    async function loadServices() {
      setLoading(true);
      setError(null);
      try {
        const query = vehicleType
          ? `?vehicleType=${encodeURIComponent(vehicleType)}`
          : "";
        const data = await apiFetch<ServiceItem[]>(`/services${query}`);
        if (active) setServices(data);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Erro ao carregar serviços.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadServices();
    return () => {
      active = false;
    };
  }, [vehicleType]);

  function formatPrice(price: number | string) {
    const numeric = Number(price);
    if (Number.isNaN(numeric)) return String(price);
    return numeric.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  }

  return (
    <section id="servicos" className="scroll-mt-24 space-y-5">
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Catálogo de Serviços
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Selecione o porte do veículo para ver opções, preços e duração.
          </p>
        </div>

        <p className="text-xs font-medium text-slate-500 tabular-nums">
          {!loading && !error
            ? `${services.length} serviço${services.length === 1 ? "" : "s"} disponíve${services.length === 1 ? "l" : "is"}`
            : ""}
        </p>
      </div>

      {/* Vehicle Type Filter Bar matching reference screenshot */}
      <div
        role="group"
        aria-label="Filtrar por porte de veículo"
        className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      >
        <button
          type="button"
          onClick={() => setVehicleType("")}
          className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369a1] ${
            vehicleType === ""
              ? "border-[#0369a1] bg-[#0369a1] text-white"
              : "border-slate-200 bg-white text-[#0369a1] hover:border-sky-300 hover:bg-sky-50/50"
          }`}
        >
          <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span
            className={vehicleType === "" ? "text-white" : "text-slate-700"}
          >
            Todos
          </span>
        </button>

        {VEHICLE_TYPE_OPTIONS.map((opt) => {
          const active = vehicleType === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setVehicleType(opt.value)}
              className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369a1] ${
                active
                  ? "border-[#0369a1] bg-[#0369a1] text-white"
                  : "border-slate-200 bg-white text-[#0369a1] hover:border-sky-300 hover:bg-sky-50/50"
              }`}
            >
              <VehicleIcon type={opt.value} className="h-4 w-5 shrink-0" />
              <span className={active ? "text-white" : "text-slate-700"}>
                {opt.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-52 animate-pulse rounded-2xl border border-slate-200/80 bg-white p-6"
            />
          ))}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {!loading && !error && services.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            Nenhum serviço encontrado para esse porte.
          </p>
          <button
            type="button"
            onClick={() => setVehicleType("")}
            className="mt-3 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Mostrar todos os portes
          </button>
        </div>
      )}

      {!loading && !error && services.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => {
            const ServiceIcon = getServiceIcon(
              service.name,
              service.vehicleType,
            );

            return (
              <button
                key={service.id}
                type="button"
                onClick={() => setSelectedService(service)}
                className="group flex h-full cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-5 text-left transition-all duration-150 hover:border-sky-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369a1] active:scale-[0.99] sm:p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0369a1]">
                      <VehicleIcon
                        type={service.vehicleType}
                        className="h-5 w-7"
                      />
                    </span>

                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500">
                      <ServiceIcon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>

                  <p className="mt-4 text-xs font-medium text-slate-500">
                    {formatVehicleType(service.vehicleType)}
                  </p>

                  <h3 className="mt-1 font-display text-base font-bold tracking-tight text-slate-900">
                    {service.name}
                  </h3>

                  {service.description && (
                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
                      {service.description}
                    </p>
                  )}
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {formatPrice(service.price)}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 tabular-nums">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{service.durationMin} min</span>
                    </span>
                  </div>

                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-[#0369a1] transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Service Details Bottom Sheet / Modal */}
      <ModalSheet
        open={Boolean(selectedService)}
        onClose={() => setSelectedService(null)}
        title={selectedService?.name ?? "Detalhes do serviço"}
        subtitle={
          selectedService
            ? formatVehicleType(selectedService.vehicleType)
            : undefined
        }
        footer={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedService(null)}
              className="inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Fechar
            </button>
            <Link
              href={bookHref}
              onClick={() => setSelectedService(null)}
              className="inline-flex min-h-[46px] flex-[1.5] items-center justify-center gap-2 rounded-xl bg-[#0369a1] px-4 text-sm font-semibold text-white hover:bg-[#075985]"
            >
              Agendar agora
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        }
      >
        {selectedService && (
          <div className="space-y-5">
            <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0369a1]">
                <VehicleIcon
                  type={selectedService.vehicleType}
                  className="h-7 w-9"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  Porte compatível
                </p>
                <p className="text-sm font-semibold text-slate-900">
                  {formatVehicleType(selectedService.vehicleType)}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500">
                O que está incluso
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                {selectedService.description || "Lavagem completa padrão."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
              <div>
                <p className="text-xs font-medium text-slate-500">Valor</p>
                <p className="mt-0.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatPrice(selectedService.price)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Duração estimada
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  {selectedService.durationMin} min
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <span>
                Chegue com pelo menos <strong>10 minutos de antecedência</strong>{" "}
                para confirmar o atendimento. Funcionamento de segunda a sábado,
                das 08:00 às 17:00.
              </span>
            </div>
          </div>
        )}
      </ModalSheet>
    </section>
  );
}
