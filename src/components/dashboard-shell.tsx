"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Boxes,
  ClipboardCheck,
  FlaskConical,
  LayoutDashboard,
  ListFilter,
  LogIn,
  MapPin,
  Menu,
  PlugZap,
  ScanLine,
  Settings,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";

const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/incidents", label: "Incidents", icon: ListFilter },
  { href: "/work-orders", label: "Work Orders", icon: Wrench },
  { href: "/dispatch", label: "Dispatch & GPS", icon: MapPin },
  { href: "/verification", label: "Verification", icon: ShieldCheck },
  { href: "/intelligence", label: "Intelligence", icon: ScanLine },
  { href: "/assets", label: "Assets", icon: Boxes },
  { href: "/integrations", label: "Integrations", icon: PlugZap },
  { href: "/evaluation", label: "10-Scenario Test", icon: FlaskConical },
  { href: "/settings", label: "Settings", icon: Settings },
];

type SessionInfo = {
  mode: "authenticated" | "demo";
  fullName: string;
  role: "manager" | "supervisor" | "technician";
  email: string | null;
};

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [session, setSession] = useState<SessionInfo>({
    mode: "demo",
    fullName: "Demo Supervisor",
    role: "supervisor",
    email: null,
  });
  const [switchingRole, setSwitchingRole] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/role")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.session) {
          setSession(data.session);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  async function handleRoleChange(role: "manager" | "supervisor" | "technician") {
    setSwitchingRole(true);
    try {
      const res = await fetch("/api/auth/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        setSession((prev) => ({
          ...prev,
          role,
          fullName:
            role === "manager"
              ? "Demo Manager"
              : role === "technician"
                ? "Demo Technician"
                : "Demo Supervisor",
        }));
        router.refresh();
      }
    } finally {
      setSwitchingRole(false);
    }
  }

  const sidebarContent = (
    <>
      <Link
        href="/dashboard"
        onClick={() => setMobileOpen(false)}
        className="flex h-20 items-center gap-3 px-6"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#142B45] text-white">
          <ClipboardCheck className="h-5 w-5" />
        </span>
        <span>
          <span className="block text-sm font-semibold text-[#142B45]">ProofOps AI</span>
          <span className="block text-[11px] font-medium text-[#16A6A0]">
            Every Task Needs Proof
          </span>
        </span>
      </Link>

      <nav className="grid gap-1 px-3 py-2" aria-label="Main navigation">
        {navigation.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                active
                  ? "bg-[#142B45] text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#142B45]"
              }`}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-slate-100 p-4">
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-semibold text-[#142B45]">{session.fullName}</p>
            <span className="rounded-full bg-[#16A6A0]/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#142B45]">
              {session.role}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {session.mode === "authenticated"
              ? session.email ?? "Authenticated"
              : "Demo workspace session"}
          </p>

          {session.mode === "demo" && (
            <label className="mt-3 block text-[11px] font-medium text-slate-600">
              Active demo role
              <select
                value={session.role}
                disabled={switchingRole}
                onChange={(e) =>
                  handleRoleChange(e.target.value as "manager" | "supervisor" | "technician")
                }
                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
              >
                <option value="supervisor">Supervisor (can verify)</option>
                <option value="technician">Technician (executes work)</option>
                <option value="manager">Manager (oversight & verify)</option>
              </select>
            </label>
          )}

          <Link
            href="/login"
            onClick={() => setMobileOpen(false)}
            className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#16A6A0] hover:underline"
          >
            <LogIn className="h-3.5 w-3.5" />
            {session.mode === "authenticated" ? "Account & sign out" : "Sign in with Supabase Auth"}
          </Link>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#142B45] text-white">
            <ClipboardCheck className="h-4 w-4" />
          </span>
          <span className="text-sm font-semibold text-[#142B45]">ProofOps AI</span>
        </Link>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold capitalize text-[#142B45]">
            {session.role}
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label="Toggle navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
        {sidebarContent}
      </aside>

      <main className="md:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">{children}</div>
      </main>
    </div>
  );
}
