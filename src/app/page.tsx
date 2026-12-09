"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getToken } from "@/src/lib/api";
import { ServicesCatalog } from "@/src/components/ServicesCatalog/ServicesCatalog";

type UserRole = "ADMIN" | "CLIENT" | null;

export default function HomePage() {
  const pathname = usePathname();

  const [mounted, setMounted] = useState(false);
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

    if (storedRole === "ADMIN" || storedRole === "CLIENT") {
      setRole(storedRole);
    } else {
      setRole("CLIENT");
    }
  }, []);

  useEffect(() => {
    syncSession();
    setMounted(true);

    function handleAuthChange() {
      syncSession();
    }

    window.addEventListener("storage", handleAuthChange);
    window.addEventListener("carwash-auth-change", handleAuthChange);
    return () => {
      window.removeEventListener("storage", handleAuthChange);
      window.removeEventListener("carwash-auth-change", handleAuthChange);
    };
  }, [pathname, syncSession]);

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-10">
      <header className="mb-10 flex items-center justify-between border-b border-zinc-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">
            Lava-Rápido Express
          </h1>
          <p className="text-sm text-zinc-600">
            Agendamento rápido e sem filas
          </p>
        </div>

        {mounted && (
          <>
            {!isAuthenticated ? (
              <Link
                href="/login"
                className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
              >
                Agendar Lavagem
              </Link>
            ) : role === "ADMIN" ? (
              <Link
                href="/admin"
                className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
              >
                Ir para o Painel Admin
              </Link>
            ) : (
              <Link
                href="/dashboard"
                className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
              >
                Agendar Lavagem
              </Link>
            )}
          </>
        )}
      </header>

      <ServicesCatalog />
    </main>
  );
}
