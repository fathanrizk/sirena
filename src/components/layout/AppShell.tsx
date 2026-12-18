"use client";

import { useState, useEffect, type ReactNode, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Landmark,
  LayoutGrid,
  Mail,
  ClipboardList,
  FolderOpen,
  Settings,
  Search,
  Plus,
  LogOut,
  Menu,
  X,
  KeyRound,
  Loader2,
  CheckCircle2,
  AlertCircle,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { Role } from "@prisma/client";
import { cn, ROLE_LABELS } from "@/lib/utils";

export interface AppUser {
  id: string;
  username: string;
  fullName: string;
  position: string | null;
  role: Role;
}

interface AppShellProps {
  user: AppUser;
  pendingLettersCount?: number;
  children: ReactNode;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppShell({
  user,
  pendingLettersCount = 0,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedYear, setSelectedYear] = useState<string>(
    String(new Date().getFullYear())
  );

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("sirena_sidebar_collapsed");
      if (saved === "1") setSidebarCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  function toggleSidebarCollapsed() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("sirena_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  // Modal Ganti Password Mandiri
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);

  const isReadOnly = user.role === "PIMPINAN";
  const isDashboard = pathname === "/";
  const showPendingBadge =
    (user.role === "ADMIN" || user.role === "KATIMJA") && pendingLettersCount > 0;

  const pageTitle = pathname.startsWith("/surat")
    ? "Arsip Surat Masuk & Keluar"
    : pathname.startsWith("/tugas")
      ? "Disposisi & Monitoring Tugas"
      : pathname.startsWith("/bank-data")
        ? "Bank Data (Knowledge Base)"
        : pathname.startsWith("/pengaturan")
          ? "Pengguna & Pengaturan"
          : pathname.startsWith("/pencarian")
            ? "Pencarian Global"
            : "Dashboard";

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutGrid },
    {
      href: "/surat",
      label: "Arsip Surat",
      icon: Mail,
      badge: showPendingBadge ? pendingLettersCount : undefined,
      badgeTitle: showPendingBadge
        ? `${pendingLettersCount} surat masuk menunggu disposisi`
        : undefined,
    },
    { href: "/tugas", label: "Disposisi & Tugas", icon: ClipboardList },
    { href: "/bank-data", label: "Bank Data", icon: FolderOpen },
  ];

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function handleGlobalSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    router.push(`/pencarian?q=${encodeURIComponent(q)}&year=${selectedYear}`);
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(null);
    setPwdLoading(true);

    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwdError(data.error || "Gagal mengubah password.");
      } else {
        setPwdSuccess("Password berhasil diperbarui.");
        setCurrentPassword("");
        setNewPassword("");
      }
    } catch {
      setPwdError("Terjadi kesalahan jaringan.");
    } finally {
      setPwdLoading(false);
    }
  }

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-200">
      {/* Brand Header */}
      <div
        className={cn(
          "flex items-center border-b border-slate-800/80 py-5",
          collapsed ? "justify-center px-2" : "justify-between px-5"
        )}
      >
        <Link
          href="/"
          title="SIRENA — Sub Perencanaan Balitbangda"
          className="flex items-center gap-3 min-w-0"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-600/30">
            <Landmark className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight text-white leading-tight">
                SIRENA
              </div>
              <div className="text-[11px] text-slate-400 leading-tight truncate">
                Sub Perencanaan · Balitbangda
              </div>
            </div>
          )}
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Main Nav */}
      <nav
        className={cn(
          "flex-1 space-y-1 py-4 overflow-y-auto",
          collapsed ? "px-2" : "px-3"
        )}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              title={
                item.badgeTitle
                  ? `${item.label} (${item.badgeTitle})`
                  : item.label
              }
              className={cn(
                "relative flex items-center rounded-xl py-2.5 text-sm font-medium transition-colors",
                collapsed ? "justify-center px-2" : "justify-between px-3.5",
                isActive
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              )}
            >
              <span className="flex items-center gap-3">
                <span className="relative flex items-center justify-center">
                  <Icon className="h-4 w-4 shrink-0" />
                  {collapsed && item.badge !== undefined && (
                    <span
                      title={item.badgeTitle}
                      className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-slate-900"
                    />
                  )}
                </span>
                {!collapsed && item.label}
              </span>
              {!collapsed && item.badge !== undefined && (
                <span
                  title={item.badgeTitle}
                  className={cn(
                    "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold",
                    isActive
                      ? "bg-amber-300/25 text-amber-100 border border-amber-300/40"
                      : "bg-amber-400/20 text-amber-300 border border-amber-400/30"
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}

        {/* Divider & Settings */}
        {(user.role === "ADMIN" || user.role === "KATIMJA") && (
          <>
            <div className="my-3 border-t border-slate-800" />
            <Link
              href="/pengaturan"
              onClick={() => setMobileMenuOpen(false)}
              title="Pengguna & Pengaturan"
              className={cn(
                "flex items-center rounded-xl py-2.5 text-sm font-medium transition-colors",
                collapsed ? "justify-center px-2" : "gap-3 px-3.5",
                pathname.startsWith("/pengaturan")
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              )}
            >
              <Settings className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Pengguna &amp; Pengaturan</span>}
            </Link>
          </>
        )}
      </nav>

      {/* Bottom Profile Card */}
      <div className={cn("border-t border-slate-800", collapsed ? "p-2" : "p-3")}>
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPwdError(null);
                setPwdSuccess(null);
                setPwdModalOpen(true);
              }}
              title={`${user.fullName} (${ROLE_LABELS[user.role]}) — Klik untuk ganti password`}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white hover:bg-blue-500 transition"
            >
              {getInitials(user.fullName)}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Keluar"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-800/70 p-2.5">
            <button
              type="button"
              onClick={() => {
                setPwdError(null);
                setPwdSuccess(null);
                setPwdModalOpen(true);
              }}
              title="Klik untuk ganti password"
              className="flex flex-1 items-center gap-2.5 text-left min-w-0 group"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                {getInitials(user.fullName)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-white group-hover:text-blue-300 transition">
                  {user.fullName}
                </div>
                <div className="mt-0.5 inline-flex items-center rounded-md bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-300">
                  {ROLE_LABELS[user.role]}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Keluar"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-700 hover:text-white transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block transition-all duration-200",
          sidebarCollapsed ? "lg:w-[72px]" : "lg:w-[260px]"
        )}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-[260px] max-w-[80vw] h-full shadow-2xl">
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={cn(
          "flex-1 flex flex-col min-w-0 pb-16 lg:pb-0 transition-all duration-200",
          sidebarCollapsed ? "lg:pl-[72px]" : "lg:pl-[260px]"
        )}
      >
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 flex h-14 sm:h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-2.5 flex-1 max-w-xl min-w-0">
            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop Mini Sidebar Toggle */}
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? "Tampilkan sidebar penuh" : "Ciutkan sidebar (mode mini)"}
              aria-label={sidebarCollapsed ? "Tampilkan sidebar" : "Sembunyikan sidebar"}
              className="hidden lg:inline-flex rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            {isDashboard ? (
              <form onSubmit={handleGlobalSearch} className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari surat, tugas, atau dokumen bank data..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
                />
              </form>
            ) : (
              <span className="text-sm font-semibold text-slate-700 truncate">
                {pageTitle}
              </span>
            )}
          </div>

          {isDashboard ? (
            <div className="flex items-center gap-2.5">
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                aria-label="Pilih Tahun"
                className="hidden sm:block rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:border-blue-500 focus:outline-none"
              >
                <option value="2027">Tahun 2027</option>
                <option value="2026">Tahun 2026</option>
                <option value="2025">Tahun 2025</option>
                <option value="2024">Tahun 2024</option>
              </select>

              {!isReadOnly && (
                <Link
                  href="/tugas?new=1"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Buat Disposisi</span>
                  <span className="sm:hidden">Tugas</span>
                </Link>
              )}
            </div>
          ) : (
            <Link
              href="/pencarian"
              title="Pencarian Global Lintas Modul"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-600 transition shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cari Global</span>
            </Link>
          )}
        </header>

        {/* Page Content */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white lg:hidden">
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition",
                  isActive ? "text-blue-600" : "text-slate-500"
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate">{item.label.split(" ")[0]}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Modal Ganti Password Mandiri */}
      {pwdModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Ganti Password Mandiri
                  </h3>
                  <p className="text-xs text-slate-500">
                    @{user.username} · {user.fullName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPwdModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {pwdError && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{pwdError}</span>
              </div>
            )}

            {pwdSuccess && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{pwdSuccess}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password Lama
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password Baru (minimal 6 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwdModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={pwdLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {pwdLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
