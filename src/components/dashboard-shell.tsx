"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardCheck, LayoutDashboard, ListFilter, ScanLine, ShieldCheck, Wrench } from "lucide-react";

const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/incidents", label: "Incidents", icon: ListFilter },
  { href: "/work-orders", label: "Work Orders", icon: Wrench },
  { href: "/verification", label: "Verification", icon: ShieldCheck },
  { href: "/intelligence", label: "Intelligence", icon: ScanLine },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
        <Link href="/dashboard" className="flex h-20 items-center gap-3 px-6">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#142B45] text-white">
            <ClipboardCheck className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-[#142B45]">ProofOps</span>
            <span className="block text-xs font-medium text-[#16A6A0]">AI</span>
          </span>
        </Link>
        <nav className="grid gap-1 px-3 py-4">
          {navigation.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${
                  active ? "bg-[#EDF7F6] text-[#142B45]" : "text-slate-600 hover:bg-slate-50 hover:text-[#142B45]"
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-slate-100 p-5">
          <p className="text-xs font-semibold text-slate-700">Demo Supervisor</p>
          <p className="mt-1 text-xs text-slate-400">Seeded session</p>
        </div>
      </aside>
      <main className="md:pl-64">
        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">{children}</div>
      </main>
    </div>
  );
}
