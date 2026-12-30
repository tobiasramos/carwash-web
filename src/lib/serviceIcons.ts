import {
  Droplets,
  ShieldCheck,
  Sparkles,
  Truck,
  Waves,
  Wind,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export function getServiceIcon(
  serviceName: string,
  vehicleType?: string,
): LucideIcon {
  const lower = serviceName.toLowerCase();

  if (
    lower.includes("higieni") ||
    lower.includes("intern") ||
    lower.includes("aspira")
  ) {
    return Wind;
  }
  if (lower.includes("cera") || lower.includes("poliment")) {
    return Sparkles;
  }
  if (lower.includes("proteç") || lower.includes("premium")) {
    return ShieldCheck;
  }
  if (
    vehicleType === "HEAVY" ||
    lower.includes("pesad") ||
    lower.includes("caminh")
  ) {
    return Truck;
  }
  if (lower.includes("press") || lower.includes("chassi")) {
    return Waves;
  }
  if (lower.includes("motor") || lower.includes("corrente")) {
    return Wrench;
  }
  return Droplets;
}
