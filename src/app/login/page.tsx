"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSignIn(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        setError(authError.message);
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Supabase Auth is not configured in this environment.");
      setLoading(false);
    }
  }

  async function handleSignOut() {
    setLoading(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setMessage("Signed out. Returned to demo workspace session.");
      router.refresh();
    } catch {
      setError("Could not sign out.");
    } finally {
      setLoading(false);
    }
  }

  async function enterDemo(role: "supervisor" | "technician" | "manager") {
    setLoading(true);
    await fetch("/api/auth/role", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#142B45] text-white">
            <ClipboardCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold text-[#142B45]">ProofOps AI</h1>
            <p className="text-xs font-medium text-[#16A6A0]">Every Task Needs Proof</p>
          </div>
        </div>

        <p className="mt-5 text-sm text-slate-600">
          Sign in with your Supabase Auth account, or enter the seeded Demo Workspace with server-enforced role permissions.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            {error}
          </div>
        )}
        {message && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
            {message}
          </div>
        )}

        <form onSubmit={handleSignIn} className="mt-5 grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="supervisor@facility.com"
              className="h-11 rounded-xl border border-slate-300 px-3 text-sm font-normal"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 rounded-xl border border-slate-300 px-3 text-sm font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="h-11 rounded-xl bg-[#142B45] text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Quick Demo Roles (Seeded Org)
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => enterDemo("supervisor")}
              className="h-9 rounded-lg border border-slate-200 text-xs font-semibold text-[#142B45] hover:bg-slate-50"
            >
              Supervisor
            </button>
            <button
              type="button"
              onClick={() => enterDemo("technician")}
              className="h-9 rounded-lg border border-slate-200 text-xs font-semibold text-[#142B45] hover:bg-slate-50"
            >
              Technician
            </button>
            <button
              type="button"
              onClick={() => enterDemo("manager")}
              className="h-9 rounded-lg border border-slate-200 text-xs font-semibold text-[#142B45] hover:bg-slate-50"
            >
              Manager
            </button>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <button type="button" onClick={handleSignOut} className="hover:underline">
              Sign out Supabase session
            </button>
            <Link href="/dashboard" className="font-medium text-[#16A6A0] hover:underline">
              Back to dashboard
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
