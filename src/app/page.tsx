"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  CarFront,
  CheckCircle2,
  Clock,
  Droplets,
  ShieldCheck,
  Timer,
  UserPlus,
} from "lucide-react";
import { getToken } from "@/src/lib/api";
import { ServicesCatalog } from "@/src/components/ServicesCatalog/ServicesCatalog";
import heroImage from "@/src/assets/images/carwash_hero_studio_1798636600215.jpg";

type UserRole = "ADMIN" | "CLIENT" | null;

const BENEFITS = [
  {
    title: "Agenda de 7 dias",
    description: "Marque horários de segunda a sábado sem conflito de box.",
    Icon: Calendar,
    iconBg: "bg-sky-50 text-[#0284c7]",
  },
  {
    title: "Tolerância de 10 minutos",
    description: "Chegue com 10 min de antecedência para confirmar a lavagem.",
    Icon: Timer,
    iconBg: "bg-amber-50 text-amber-600",
  },
  {
    title: "Todos os portes",
    description: "Motos, hatch, sedan, SUV, picapes e veículos pesados.",
    Icon: ShieldCheck,
    iconBg: "bg-emerald-50 text-emerald-600",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    number: "01",
    title: "01. Crie sua conta",
    description:
      "Faça seu cadastro com nome, e-mail, telefone e senha para acessar sua área.",
    Icon: UserPlus,
  },
  {
    number: "02",
    title: "02. Cadastre seu veículo",
    description:
      "Informe placa, modelo, cor e porte para liberar os serviços compatíveis.",
    Icon: CarFront,
  },
  {
    number: "03",
    title: "03. Escolha serviço e horário",
    description:
      "Selecione o dia na régua rápida, veja os valores e reserve sem fila.",
    Icon: Droplets,
  },
  {
    number: "04",
    title: "04. Acompanhe o status",
    description:
      "Veja em tempo real quando estiver confirmado, em lavagem e concluído.",
    Icon: CheckCircle2,
  },
];

export default function HomePage() {
  const pathname = usePathname();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [role, setRole] = useState<UserRole>(null);

  const syncSession = useCallback(() => {
    if (typeof window === "undefined") return;
    const token = getToken();
    const storedRole = localStorage.getItem("role");

    setIsAuthenticated(Boolean(token));
    if (!token) {
      setRole(null);
      return;
    }
    setRole(
      storedRole === "ADMIN" || storedRole === "CLIENT" ? storedRole : "CLIENT",
    );
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(syncSession);
    const handleAuthChange = () => syncSession();

    window.addEventListener("storage", handleAuthChange);
    window.addEventListener("carwash-auth-change", handleAuthChange);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("storage", handleAuthChange);
      window.removeEventListener("carwash-auth-change", handleAuthChange);
    };
  }, [pathname, syncSession]);

  const primaryHref = !isAuthenticated
    ? "/login"
    : role === "ADMIN"
      ? "/admin"
      : "/dashboard";
  const primaryLabel =
    isAuthenticated && role === "ADMIN"
      ? "Abrir Painel Admin"
      : "Agendar lavagem";

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Full-bleed dark photo hero card matching reference screenshot */}
      <section className="relative overflow-hidden rounded-3xl bg-slate-900 shadow-sm">
        <img
          src={heroImage.src}
          alt="Veículo em lavagem dentro de estúdio automotivo moderno"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#091526]/95 via-[#091526]/75 to-[#091526]/20"
          aria-hidden="true"
        />

        <div className="relative z-10 flex min-h-[340px] flex-col justify-center px-6 py-10 sm:min-h-[390px] sm:px-12 sm:py-14 lg:px-14">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85 sm:text-sm">
            <Clock className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
            <span>Seg a Sáb · 08:00 às 17:00</span>
          </p>

          <h1 className="mt-3 max-w-xl font-display text-[clamp(2rem,4.3vw,3.15rem)] leading-[1.08] font-bold tracking-tight text-balance text-white">
            Seu veículo limpo no horário marcado.
          </h1>

          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/85 sm:text-base">
            Escolha o porte, agende pelo celular em segundos e acompanhe cada
            etapa da lavagem sem pegar fila.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href={primaryHref}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0ea5e9] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0284c7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 active:scale-[0.99]"
            >
              {primaryLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <a
              href="#servicos"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/25 bg-white/10 px-6 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              Ver tabela de serviços
            </a>
          </div>
        </div>
      </section>

      {/* 3-Column Benefit Strip matching reference screenshot */}
      <section className="my-10 border-y border-slate-200/80 py-7">
        <div className="grid gap-6 md:grid-cols-3 md:gap-8">
          {BENEFITS.map(({ title, description, Icon, iconBg }) => (
            <div key={title} className="flex items-start gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900">
                  {title}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Catalog Section */}
      <ServicesCatalog bookHref={primaryHref} />

      {/* "Como funciona o agendamento" Rounded Container Card matching reference screenshot */}
      <section
        id="como-funciona"
        className="mt-14 scroll-mt-24 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs sm:mt-16 sm:p-10"
      >
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Como funciona o agendamento
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Fluxo pensado para resolver tudo pelo celular em menos de um minuto.
          </p>
        </div>

        <ol className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS_STEPS.map(({ number, title, description, Icon }) => (
            <li key={number} className="flex flex-col">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 text-[#0369a1]">
                <Icon className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-sm font-bold tracking-tight text-slate-900">
                {title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                {description}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Quiet Footer */}
      <footer className="mt-12 border-t border-slate-200/80 py-7 text-xs text-slate-500">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-medium text-slate-700">Lava-Rápido Express</p>
          <p>Atendimento de segunda a sábado · 08:00 às 17:00</p>
        </div>
      </footer>
    </main>
  );
}
