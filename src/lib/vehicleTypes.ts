export const VEHICLE_TYPE_LABELS: Record<string, string> = {
  MOTO_LOW: "Moto (até 300cc)",
  MOTO_HIGH: "Moto (+300cc)",
  CAR_HATCH: "Carro Hatch",
  CAR_SEDAN: "Carro Sedan",
  CAR_SUV: "SUV / Caminhonete",
  HEAVY: "Pesado (Caminhão/Máquina)",
};

export const VEHICLE_TYPE_OPTIONS = Object.entries(VEHICLE_TYPE_LABELS).map(
  ([value, label]) => ({ value, label })
);

export function formatVehicleType(type?: string | null): string {
  if (!type) return "-";
  return VEHICLE_TYPE_LABELS[type] ?? type;
}