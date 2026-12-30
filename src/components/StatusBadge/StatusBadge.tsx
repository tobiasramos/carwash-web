"use client";

import {
  BadgeCheck,
  CheckCircle2,
  Clock,
  Droplets,
  XCircle,
  type LucideIcon,
} from "lucide-react";

export type AppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export interface StatusMeta {
  value: AppointmentStatus;
  label: string;
  pluralLabel: string;
  textClass: string;
  iconClass: string;
  surfaceClass: string;
  Icon: LucideIcon;
}

export const STATUS_META: Record<AppointmentStatus, StatusMeta> = {
  PENDING: {
    value: "PENDING",
    label: "Pendente",
    pluralLabel: "Pendentes",
    textClass: "text-amber-800",
    iconClass: "text-amber-600",
    surfaceClass: "bg-amber-50 border-amber-200",
    Icon: Clock,
  },
  CONFIRMED: {
    value: "CONFIRMED",
    label: "Confirmado",
    pluralLabel: "Confirmados",
    textClass: "text-sky-800",
    iconClass: "text-sky-600",
    surfaceClass: "bg-sky-50 border-sky-200",
    Icon: CheckCircle2,
  },
  IN_PROGRESS: {
    value: "IN_PROGRESS",
    label: "Em lavagem",
    pluralLabel: "Em lavagem",
    textClass: "text-indigo-800",
    iconClass: "text-indigo-600",
    surfaceClass: "bg-indigo-50 border-indigo-200",
    Icon: Droplets,
  },
  COMPLETED: {
    value: "COMPLETED",
    label: "Concluído",
    pluralLabel: "Concluídos",
    textClass: "text-emerald-800",
    iconClass: "text-emerald-600",
    surfaceClass: "bg-emerald-50 border-emerald-200",
    Icon: BadgeCheck,
  },
  CANCELLED: {
    value: "CANCELLED",
    label: "Cancelado",
    pluralLabel: "Cancelados",
    textClass: "text-slate-600",
    iconClass: "text-slate-500",
    surfaceClass: "bg-slate-100 border-slate-200",
    Icon: XCircle,
  },
};

export const APPOINTMENT_STATUS_OPTIONS: StatusMeta[] = [
  STATUS_META.PENDING,
  STATUS_META.CONFIRMED,
  STATUS_META.IN_PROGRESS,
  STATUS_META.COMPLETED,
  STATUS_META.CANCELLED,
];

interface StatusLabelProps {
  status: AppointmentStatus;
  className?: string;
}

export function StatusLabel({ status, className = "" }: StatusLabelProps) {
  const meta = STATUS_META[status] ?? {
    label: status,
    textClass: "text-slate-700",
    iconClass: "text-slate-500",
    Icon: Clock,
  };
  const { Icon } = meta;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${meta.textClass} ${className}`}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${meta.iconClass}`} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
