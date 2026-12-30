export const VEHICLE_TYPE_LABELS: Record<string, string> = {
  MOTO_LOW: "Moto (até 300cc)",
  MOTO_HIGH: "Moto (+300cc)",
  CAR_HATCH: "Carro Hatch",
  CAR_SEDAN: "Carro Sedan",
  CAR_SUV: "SUV / Caminhonete",
  HEAVY: "Pesado (Caminhão/Máquina)",
};

export const VEHICLE_TYPE_SHORT_LABELS: Record<string, string> = {
  MOTO_LOW: "Moto até 300cc",
  MOTO_HIGH: "Moto +300cc",
  CAR_HATCH: "Hatch",
  CAR_SEDAN: "Sedan",
  CAR_SUV: "SUV / Picape",
  HEAVY: "Pesado",
};

export const VEHICLE_TYPE_OPTIONS = Object.entries(VEHICLE_TYPE_LABELS).map(
  ([value, label]) => ({
    value,
    label,
    shortLabel: VEHICLE_TYPE_SHORT_LABELS[value] ?? label,
  }),
);

export function formatVehicleType(type?: string | null): string {
  if (!type) return "-";
  return VEHICLE_TYPE_LABELS[type] ?? type;
}

export function formatVehicleTypeShort(type?: string | null): string {
  if (!type) return "-";
  return VEHICLE_TYPE_SHORT_LABELS[type] ?? type;
}