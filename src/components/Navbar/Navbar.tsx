"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Droplet,
  Droplets,
  LayoutDashboard,
  ListChecks,
  LogIn,
  LogOut,
  Shield,
  UserPlus,
} from "lucide-react";
import { getToken } from "@/src/lib/api";

type UserRole = "ADMIN" | "CLIENT" | null;
type HomeTab = "services" | "how";

function readAuthSnapshot(): {
  authenticated: boolean;
  role: UserRole;
  userName: string;
} {
  if (typeof window === "undefined") {
    return { authenticated: false, role: null, userName: "" };
  }

  const token = getToken();
  if (!token) {
    return { authenticated: false, role: null, userName: "" };
  }

  const storedRole = localStorage.getItem("role");
  const resolvedRole: UserRole =
    storedRole === "ADMIN" || storedRole === "CLIENT" ? storedRole : "CLIENT";

  let resolvedName =
    localStorage.getItem("userName")?.trim() ||
    localStorage.getItem("name")?.trim() ||
    "";

  if (!resolvedName) {
    const rawUser =
      localStorage.getItem("user") || localStorage.getItem("carwash_user");
    if (rawUser) {
      try {
        const parsed = JSON.parse(rawUser) as { name?: string };
        if (parsed?.name?.trim()) {
          resolvedName = parsed.name.trim();
        }
      } catch {
        resolvedName = "";
      }
    }
  }

  return {
    authenticated: true,
    role: resolvedRole,
    userName:
      resolvedName || (resolvedRole === "ADMIN" ? "Admin" : "Cliente"),
  };
}

function getHowItWorksMetrics() {
  const section = document.getElementById("como-funciona");
  if (!section) return null;

  const rect = section.getBoundingClientRect();
  const viewportHeight =
    window.innerHeight || document.documentElement.clientHeight;
  const scrollTop =
    window.scrollY ||
    document.documentElement.scrollTop ||
    document.body.scrollTop ||
    0;
  const scrollHeight = Math.max(
    document.documentElement.scrollHeight,
    document.body.scrollHeight,
  );
  const nearBottom = scrollTop + viewportHeight >= scrollHeight - 80;
  const inView =
    (nearBottom && rect.top < viewportHeight) ||
    (rect.top <= viewportHeight * 0.6 && rect.bottom >= 80);

  return { rect, viewportHeight, scrollTop, inView };
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [role, setRole] = useState<UserRole>(null);
  const [activeHomeTab, setActiveHomeTab] = useState<HomeTab>("services");

  const pendingScrollToHowRef = useRef(false);
  const pinnedHowRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const ignoreScrollUntilRef = useRef(0);

  const syncAuthState = useCallback(() => {
    const snapshot = readAuthSnapshot();
    setIsAuthenticated(snapshot.authenticated);
    setRole(snapshot.role);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(syncAuthState);
    const handleAuthChange = () => syncAuthState();

    window.addEventListener("storage", handleAuthChange);
    window.addEventListener("carwash-auth-change", handleAuthChange);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("storage", handleAuthChange);
      window.removeEventListener("carwash-auth-change", handleAuthChange);
    };
  }, [pathname, syncAuthState]);

  const scrollToHowItWorks = useCallback(() => {
    pinnedHowRef.current = true;
    ignoreScrollUntilRef.current = Date.now() + 900;
    setActiveHomeTab("how");

    const section = document.getElementById("como-funciona");
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  useEffect(() => {
    if (pathname !== "/") {
      pinnedHowRef.current = false;
      return;
    }

    lastScrollTopRef.current =
      window.scrollY || document.documentElement.scrollTop || 0;

    if (
      pendingScrollToHowRef.current ||
      window.location.hash === "#como-funciona"
    ) {
      pendingScrollToHowRef.current = false;
      const timer = window.setTimeout(() => {
        scrollToHowItWorks();
      }, 60);
      return () => window.clearTimeout(timer);
    }

    const handleScroll = () => {
      const metrics = getHowItWorksMetrics();
      if (!metrics) return;

      const currentScrollTop = metrics.scrollTop;
      const scrollingUp = currentScrollTop < lastScrollTopRef.current - 2;
      lastScrollTopRef.current = currentScrollTop;

      if (Date.now() < ignoreScrollUntilRef.current) {
        return;
      }

      if (pinnedHowRef.current) {
        if (scrollingUp && metrics.rect.top > metrics.viewportHeight * 0.78) {
          pinnedHowRef.current = false;
          setActiveHomeTab("services");
        }
        return;
      }

      setActiveHomeTab(metrics.inView ? "how" : "services");
    };

    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (href === "#como-funciona" || href === "/#como-funciona") {
        pinnedHowRef.current = true;
        ignoreScrollUntilRef.current = Date.now() + 900;
        setActiveHomeTab("how");
      }
    };

    const handleHashChange = () => {
      if (window.location.hash === "#como-funciona") {
        scrollToHowItWorks();
      } else {
        pinnedHowRef.current = false;
        const metrics = getHowItWorksMetrics();
        setActiveHomeTab(metrics?.inView ? "how" : "services");
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("scroll", handleScroll, {
      passive: true,
      capture: true,
    });
    window.addEventListener("hashchange", handleHashChange);
    document.addEventListener("click", handleDocumentClick);

    const frame = window.requestAnimationFrame(handleScroll);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", handleScroll);
      document.removeEventListener("scroll", handleScroll, { capture: true });
      window.removeEventListener("hashchange", handleHashChange);
      document.removeEventListener("click", handleDocumentClick);
    };
  }, [pathname, scrollToHowItWorks]);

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
    window.dispatchEvent(new Event("carwash-auth-change"));
    router.replace("/login");
  }

  function handleServicesClick() {
    pinnedHowRef.current = false;
    pendingScrollToHowRef.current = false;
    ignoreScrollUntilRef.current = Date.now() + 700;
    setActiveHomeTab("services");

    if (pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      router.push("/");
    }
  }

  function handleHowItWorksClick() {
    if (pathname === "/") {
      scrollToHowItWorks();
    } else {
      pendingScrollToHowRef.current = true;
      pinnedHowRef.current = true;
      setActiveHomeTab("how");
      router.push("/");
    }
  }

  const servicesActive = pathname === "/" && activeHomeTab === "services";
  const howItWorksActive = pathname === "/" && activeHomeTab === "how";

  function desktopLinkClass(active: boolean) {
    return active
      ? "inline-flex cursor-pointer items-center whitespace-nowrap shrink-0 border-b-2 border-[#0369a1] pb-1 text-sm font-semibold text-[#0369a1] transition-colors"
      : "inline-flex cursor-pointer items-center whitespace-nowrap shrink-0 border-b-2 border-transparent pb-1 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors";
  }

  function mobileTabClass(active: boolean) {
    return active
      ? "flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 border-t-2 border-[#0369a1] font-semibold text-[#0369a1] transition-colors"
      : "flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-slate-500 active:text-slate-900 transition-colors";
  }

  return (
    <>
      {/* Desktop Top Header matching reference screenshot */}
      <header className="sticky top-0 z-30 hidden border-b border-slate-200/70 bg-white/95 backdrop-blur-md md:block">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-8 px-6">
          {/* Zone 1: Circular blue droplet mark + wordmark */}
          <button
            type="button"
            onClick={handleServicesClick}
            className="inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0369a1]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0369a1] text-white">
              <Droplet className="h-4.5 w-4.5" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="font-display text-[17px] font-bold tracking-tight text-slate-900">
              Lava-Rápido Express
            </span>
          </button>

          {/* Zone 2: Clean underline-indicator text links */}
          <nav
            aria-label="Navegação principal"
            className="flex items-center gap-7"
          >
            <button
              type="button"
              onClick={handleServicesClick}
              aria-current={servicesActive ? "page" : undefined}
              className={desktopLinkClass(servicesActive)}
            >
              Serviços
            </button>
            <button
              type="button"
              onClick={handleHowItWorksClick}
              aria-current={howItWorksActive ? "location" : undefined}
              className={desktopLinkClass(howItWorksActive)}
            >
              Como funciona
            </button>
            {isAuthenticated ? (
              role === "ADMIN" ? (
                <Link
                  href="/admin"
                  aria-current={pathname === "/admin" ? "page" : undefined}
                  className={desktopLinkClass(pathname === "/admin")}
                >
                  Painel Admin
                </Link>
              ) : (
                <Link
                  href="/dashboard"
                  aria-current={pathname === "/dashboard" ? "page" : undefined}
                  className={desktopLinkClass(pathname === "/dashboard")}
                >
                  Meu Painel
                </Link>
              )
            ) : (
              <Link
                href="/login"
                aria-current={
                  pathname === "/login" || pathname === "/forgot-password"
                    ? "page"
                    : undefined
                }
                className={desktopLinkClass(
                  pathname === "/login" || pathname === "/forgot-password",
                )}
              >
                Entrar
              </Link>
            )}
          </nav>

          {/* Zone 3: Single primary action button */}
          <div className="flex shrink-0 items-center">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369a1]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sair
              </button>
            ) : (
              <Link
                href="/register"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0369a1] px-5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#075985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369a1]"
              >
                Agendar
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Compact Top Header (48px) */}
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-md md:hidden">
        <button
          type="button"
          onClick={handleServicesClick}
          className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0369a1] text-white">
            <Droplet className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <span className="font-display text-sm font-bold tracking-tight text-slate-900">
            Lava-Rápido Express
          </span>
        </button>

        {isAuthenticated ? (
          <Link
            href={role === "ADMIN" ? "/admin" : "/dashboard"}
            className="inline-flex min-h-[40px] items-center px-2 text-xs font-semibold text-[#0369a1] whitespace-nowrap shrink-0"
          >
            {role === "ADMIN" ? "Admin" : "Painel"}
          </Link>
        ) : (
          <Link
            href="/register"
            className="inline-flex min-h-[36px] items-center rounded-lg bg-[#0369a1] px-3 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            Agendar
          </Link>
        )}
      </header>

      {/* Mobile Fixed Bottom Navigation Bar (56px + safe-area) */}
      <nav
        aria-label="Navegação móvel"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur-md md:hidden"
      >
        <div className="grid h-14 grid-cols-4 items-center">
          <button
            type="button"
            onClick={handleServicesClick}
            aria-current={servicesActive ? "page" : undefined}
            className={mobileTabClass(servicesActive)}
          >
            <Droplets
              className="h-5 w-5"
              strokeWidth={servicesActive ? 2.25 : 1.75}
              aria-hidden="true"
            />
            <span className="text-[11px] leading-none tracking-tight">
              Serviços
            </span>
          </button>

          <button
            type="button"
            onClick={handleHowItWorksClick}
            aria-current={howItWorksActive ? "location" : undefined}
            className={mobileTabClass(howItWorksActive)}
          >
            <ListChecks
              className="h-5 w-5"
              strokeWidth={howItWorksActive ? 2.25 : 1.75}
              aria-hidden="true"
            />
            <span className="text-[11px] leading-none tracking-tight">
              Passos
            </span>
          </button>

          {!isAuthenticated ? (
            <>
              <Link
                href="/login"
                className={mobileTabClass(
                  pathname === "/login" || pathname === "/forgot-password",
                )}
              >
                <LogIn
                  className="h-5 w-5"
                  strokeWidth={
                    pathname === "/login" || pathname === "/forgot-password"
                      ? 2.25
                      : 1.75
                  }
                  aria-hidden="true"
                />
                <span className="text-[11px] leading-none tracking-tight">
                  Entrar
                </span>
              </Link>

              <Link
                href="/register"
                className={mobileTabClass(pathname === "/register")}
              >
                <UserPlus
                  className="h-5 w-5"
                  strokeWidth={pathname === "/register" ? 2.25 : 1.75}
                  aria-hidden="true"
                />
                <span className="text-[11px] leading-none tracking-tight">
                  Cadastrar
                </span>
              </Link>
            </>
          ) : (
            <>
              <Link
                href={role === "ADMIN" ? "/admin" : "/dashboard"}
                className={mobileTabClass(
                  pathname === "/admin" || pathname === "/dashboard",
                )}
              >
                {role === "ADMIN" ? (
                  <Shield
                    className="h-5 w-5"
                    strokeWidth={pathname === "/admin" ? 2.25 : 1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <LayoutDashboard
                    className="h-5 w-5"
                    strokeWidth={pathname === "/dashboard" ? 2.25 : 1.75}
                    aria-hidden="true"
                  />
                )}
                <span className="text-[11px] leading-none tracking-tight">
                  {role === "ADMIN" ? "Admin" : "Painel"}
                </span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-slate-500 transition-colors active:text-slate-900"
              >
                <LogOut
                  className="h-5 w-5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="text-[11px] leading-none tracking-tight">
                  Sair
                </span>
              </button>
            </>
          )}
        </div>
      </nav>
    </>
  );
}
