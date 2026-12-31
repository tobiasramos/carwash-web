"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  X,
} from "lucide-react";
import { apiFetch } from "@/src/lib/api";

interface ForgotPasswordResponse {
  message?: string;
  token?: string;
  code?: string;
}

interface ResetPasswordResponse {
  message?: string;
}

export default function ForgotPasswordPage() {
  const router = useRouter();

  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      setFeedback(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function handleRequestReset(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setLoading(true);

    try {
      const data = await apiFetch<ForgotPasswordResponse>(
        "/auth/forgot-password",
        {
          method: "POST",
          body: JSON.stringify({ email: email.trim() }),
        },
      );

      const receivedCode = data.token ?? data.code ?? null;
      setPreviewCode(receivedCode);
      setFeedback(
        data.message ||
          "Solicitação enviada! Verifique seu e-mail e informe o código para redefinir sua senha.",
      );
      setStep("reset");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível solicitar a recuperação de senha.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (newPassword.length < 6) {
      setError("A nova senha deve ter no mínimo 6 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch<ResetPasswordResponse>(
        "/auth/reset-password",
        {
          method: "POST",
          body: JSON.stringify({
            email: email.trim(),
            token: token.trim(),
            code: token.trim(),
            newPassword,
            password: newPassword,
          }),
        },
      );

      setFeedback(data.message || "Senha redefinida com sucesso!");
      router.push("/login?reset=1");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível redefinir a senha.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-8 sm:py-12">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar para login
        </Link>

        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900">
          {step === "request" ? "Recuperar senha" : "Definir nova senha"}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {step === "request"
            ? "Informe o e-mail da sua conta para solicitar o código de redefinição."
            : "Digite o código recebido e escolha sua nova senha."}
        </p>

        {feedback && (
          <div className="mt-4 flex items-start justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
            <div className="flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>{feedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Fechar mensagem"
              className="shrink-0 cursor-pointer rounded-lg p-0.5 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-800"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {step === "reset" && previewCode && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
            <span>
              Código gerado:{" "}
              <strong className="font-mono text-sm tabular-nums">
                {previewCode}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setToken(previewCode)}
              className="min-h-[36px] shrink-0 cursor-pointer rounded-lg bg-white px-2.5 font-semibold text-[#0369a1] hover:bg-sky-100"
            >
              Preencher
            </button>
          </div>
        )}

        {step === "request" ? (
          <form onSubmit={handleRequestReset} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-xs font-semibold text-slate-700"
              >
                E-mail cadastrado
              </label>
              <div className="relative mt-1.5">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="forgot-email"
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
              className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#0369a1] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#075985] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Enviando..." : "Enviar código"}
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setFeedback(null);
                setStep("reset");
              }}
              className="w-full cursor-pointer py-2 text-center text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              Já tenho um código de redefinição
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="reset-email"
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
                  id="reset-email"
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
              <label
                htmlFor="reset-token"
                className="block text-xs font-semibold text-slate-700"
              >
                Código / Token
              </label>
              <div className="relative mt-1.5">
                <KeyRound
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="reset-token"
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Ex: 123456"
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reset-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Nova senha
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="reset-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo de 6 caracteres"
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

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Confirmar nova senha
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="reset-confirm-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] focus:outline-none focus:ring-2 focus:ring-[#0369a1]/15"
                />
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
              className="min-h-[48px] w-full cursor-pointer rounded-xl bg-[#0369a1] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#075985] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Salvando..." : "Redefinir senha"}
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep("request");
              }}
              className="w-full cursor-pointer py-2 text-center text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              Reenviar código para outro e-mail
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
