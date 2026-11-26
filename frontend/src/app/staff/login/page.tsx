"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { loginStaff, getStaffAuth } from "@/lib/api";

export default function StaffLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // If already logged in, redirect accordingly
    const auth = getStaffAuth();
    if (auth?.token && auth?.role) {
      if (auth.role === "admin") {
        router.push("/admin");
      } else {
        router.push("/counter");
      }
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const authData = await loginStaff({
        username: username.trim(),
        password,
      });

      if (authData.role === "admin") {
        router.push("/admin");
      } else {
        router.push("/counter");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Invalid username or password";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickFill = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError(null);
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-surface-elevated border border-border rounded-xl shadow-xs p-8 sm:p-10">
        <div className="text-center mb-8">
          <span className="text-xs font-semibold tracking-wider uppercase text-accent bg-accent/10 px-3 py-1 rounded-full">
            Staff Portal
          </span>
          <h1 className="font-display text-3xl font-semibold text-ink mt-3">
            Saffron &amp; Stone
          </h1>
          <p className="text-sm text-ink-muted mt-2">
            Sign in to manage kitchen orders, counter operations, and reservations.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="username"
              className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. counter"
              className="w-full px-4 py-2.5 rounded-lg border border-border bg-white text-ink text-sm focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent transition-all"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-lg border border-border bg-white text-ink text-sm focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent transition-all"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 px-4 bg-accent hover:bg-accent-hover text-white font-medium text-sm rounded-lg transition-colors shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? "Signing in..." : "Sign In to Station"}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-border/80">
          <p className="text-xs font-medium text-ink-muted mb-2 text-center">
            Quick fill demo accounts:
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleQuickFill("counter", "counter123")}
              className="px-2.5 py-1.5 rounded-md border border-border bg-surface hover:bg-stone-100 text-ink text-left transition-colors"
            >
              <div className="font-semibold text-accent">Counterman</div>
              <div className="text-ink-muted">counter / counter123</div>
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill("admin", "admin123")}
              className="px-2.5 py-1.5 rounded-md border border-border bg-surface hover:bg-stone-100 text-ink text-left transition-colors"
            >
              <div className="font-semibold text-ink">Admin</div>
              <div className="text-ink-muted">admin / admin123</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
