"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/src/lib/api";
import {
  VEHICLE_TYPE_OPTIONS,
  formatVehicleType,
} from "@/src/lib/vehicleTypes";

export interface ServiceItem {
  id: string;
  name: string;
  description: string | null;
  price: number | string;
  durationMin: number;
  vehicleType: string;
}

export function ServicesCatalog() {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [vehicleType, setVehicleType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-zinc-900">
            Catálogo de Serviços
          </h2>
          <p className="text-sm text-zinc-600">
            Escolha o porte para filtrar as opções disponíveis.
          </p>
        </div>

        <select
          aria-label="Filtrar por tipo de veículo"
          value={vehicleType}
          onChange={(e) => setVehicleType(e.target.value)}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
        >
          <option value="">Todos os portes</option>
          {VEHICLE_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <p className="text-sm text-zinc-500">Carregando serviços...</p>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {!loading && !error && services.length === 0 && (
        <p className="rounded-lg border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
          Nenhum serviço encontrado para esse filtro.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((service) => (
          <article
            key={service.id}
            className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
          >
            <div>
              <span className="inline-block rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                {formatVehicleType(service.vehicleType)}
              </span>
              <h3 className="mt-3 text-base font-semibold text-zinc-900">
                {service.name}
              </h3>
              {service.description && (
                <p className="mt-1 text-sm text-zinc-600">
                  {service.description}
                </p>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-sm">
              <span className="font-semibold text-zinc-900">
                {formatPrice(service.price)}
              </span>
              <span className="text-zinc-500">~{service.durationMin} min</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
