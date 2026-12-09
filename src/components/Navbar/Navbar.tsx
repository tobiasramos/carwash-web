"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getToken } from "@/src/lib/api";

type UserRole = "ADMIN" | "CLIENT" | null;

function readUserName(role: UserRole): string {
  if (typeof window === "undefined") return "";

  const directName =
    localStorage.getItem("userName") || localStorage.getItem("name");
  if (directName && directName.trim()) {
    return directName.trim();
  }

  const rawUser =
    localStorage.getItem("user") || localStorage.getItem("carwash_user");
  if (rawUser) {
    try {
      const parsed = JSON.parse(rawUser) as { name?: string };
      if (parsed?.name && parsed.name.trim()) {
        return parsed.name.trim();
      }
    } catch (err) {
      console.warn("Não foi possível ler os dados do usuário no storage:", err);
    }
  }

  return role === "ADMIN" ? "Gerente Admin" : "Usuário";
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [role, setRole] = useState<UserRole>(null);
  const [userName, setUserName] = useState<string>("");

  const syncAuthState = useCallback(() => {
    if (typeof window === "undefined") return;
    const token = getToken();
    const storedRole = localStorage.getItem("role");

    const authenticated = Boolean(token);
    setIsAuthenticated(authenticated);

    if (!authenticated) {
      setRole(null);
      setUserName("");
      return;
    }

    const resolvedRole: UserRole =
      storedRole === "ADMIN" || storedRole === "CLIENT" ? storedRole : "CLIENT";

    setRole(resolvedRole);
    setUserName(readUserName(resolvedRole));
  }, []);

  useEffect(() => {
    syncAuthState();

    function handleAuthChange() {
      syncAuthState();
    }

    window.addEventListener("storage", handleAuthChange);
    window.addEventListener("carwash-auth-change", handleAuthChange);
    return () => {
      window.removeEventListener("storage", handleAuthChange);
      window.removeEventListener("carwash-auth-change", handleAuthChange);
    };
  }, [pathname, syncAuthState]);

  function clearStoredSession() {
    if (typeof window === "undefined") return;

    const authKeys = [
      "token",
      "role",
      "userName",
      "name",
      "email",
      "password",
      "user",
      "carwash_user",
    ];

    authKeys.forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
  }

  function handleLogout() {
    clearStoredSession();
    setIsAuthenticated(false);
    setRole(null);
    setUserName("");
    window.dispatchEvent(new Event("carwash-auth-change"));
    router.replace("/login");
  }

  function linkClass(href: string) {
    const active = pathname === href;
    return active
      ? "rounded-lg bg-zinc-100 px-3 py-1.5 text-sm font-semibold text-zinc-900"
      : "rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900";
  }

  return (
    <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link
          href="/"
          className="text-base font-bold tracking-tight text-zinc-900"
        >
          Lava-Rápido
        </Link>

        <nav
          aria-label="Navegação principal"
          className="flex flex-wrap items-center gap-2"
        >
          <Link href="/" className={linkClass("/")}>
            Serviços
          </Link>

          {!isAuthenticated ? (
            <>
              <Link href="/login" className={linkClass("/login")}>
                Entrar
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-zinc-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-zinc-800"
              >
                Cadastrar
              </Link>
            </>
          ) : (
            <>
              {role === "ADMIN" ? (
                <Link href="/admin" className={linkClass("/admin")}>
                  Painel Admin
                </Link>
              ) : (
                <Link href="/dashboard" className={linkClass("/dashboard")}>
                  Meu Painel
                </Link>
              )}

              {userName && (
                <span className="hidden rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 sm:inline-block">
                  {userName}
                </span>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg cursor-pointer border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
              >
                Sair
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
