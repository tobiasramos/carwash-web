"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Lock, Mail, X } from "lucide-react";
import { apiFetch } from "@/src/lib/api";

interface LoginResponse {
  token: string;
  name?: string;
  user?: {
    id: string;
    name: string;
    email: string;
    role: "ADMIN" | "CLIENT";
  };
  role?: "ADMIN" | "CLIENT";
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const registered = searchParams.get("registered") === "1";
  const reset = searchParams.get("reset") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dismissedNotice, setDismissedNotice] = useState(false);

  useEffect(() => {
    if (!registered && !reset) return;
    const resetFrame = window.requestAnimationFrame(() =>
      setDismissedNotice(false),
    );
    const timer = window.setTimeout(() => {
      setDismissedNotice(true);
      router.replace("/login");
    }, 5000);
    return () => {
      window.cancelAnimationFrame(resetFrame);
      window.clearTimeout(timer);
    };
  }, [registered, reset, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const data = await apiFetch<LoginResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const role = data.user?.role ?? data.role ?? "CLIENT";
      const resolvedName = data.user?.name?.trim() || data.name?.trim() || "";

      localStorage.setItem("token", data.token);
      localStorage.setItem("role", role);

      if (resolvedName) {
        localStorage.setItem("userName", resolvedName);
      } else {
        localStorage.removeItem("userName");
      }

      if (data.user) {
        localStorage.setItem("user", JSON.stringify(data.user));
      }

      window.dispatchEvent(new Event("carwash-auth-change"));
      router.push(role === "ADMIN" ? "/admin" : "/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao fazer login.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
        Entrar na sua conta
      </h1>
      <p className="mt-1.5 text-sm text-slate-600">
        Acesse seu painel para agendar lavagens ou gerenciar a operação.
      </p>

      {!dismissedNotice && registered && (
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>Conta criada com sucesso! Faça login para continuar.</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDismissedNotice(true);
              router.replace("/login");
            }}
            aria-label="Fechar mensagem"
            className="shrink-0 cursor-pointer rounded-lg p-0.5 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {!dismissedNotice && reset && (
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>Senha redefinida! Entre com sua nova senha.</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDismissedNotice(true);
              router.replace("/login");
            }}
            aria-label="Fechar mensagem"
            className="shrink-0 cursor-pointer rounded-lg p-0.5 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="email"
            className="block text-xs font-semibold text-slate-700"
          >
            E-mail
          </label>
          <div className="relative mt-1.5">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="cliente@exemplo.com"
              className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="password"
              className="block text-xs font-semibold text-slate-700"
            >
              Senha
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-[#0369a1] hover:text-sky-800 hover:underline"
            >
              Esqueci minha senha
            </Link>
          </div>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-11 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#0369a1] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#075985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369a1] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Entrando..." : "Entrar"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Ainda não tem conta?{" "}
        <Link
          href="/register"
          className="font-semibold text-[#0369a1] hover:text-sky-800 hover:underline"
        >
          Cadastre-se
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-8 sm:py-12">
      <Suspense
        fallback={<p className="text-center text-sm text-slate-500">Carregando...</p>}
      >
        <LoginForm />
      </Suspense>
    </main>
  );
}
