"use client";

import { useState, type FormEvent } from "react";
import {
  UserPlus,
  Search,
  Pencil,
  KeyRound,
  Eye,
  Cloud,
  Plus,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Tag,
} from "lucide-react";
import type { Role, CategoryScope } from "@prisma/client";
import { cn, ROLE_LABELS, ROLE_BADGE_STYLES } from "@/lib/utils";

interface UserRow {
  id: string;
  username: string;
  fullName: string;
  position: string | null;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

interface CategoryRow {
  id: string;
  name: string;
  scope: CategoryScope;
  isActive: boolean;
  createdAt: string;
}

interface SettingsClientProps {
  currentUserId: string;
  isAdmin: boolean;
  initialUsers: UserRow[];
  initialCategories: CategoryRow[];
  initialSettings: {
    pimpinanRoleEnabled: boolean;
    unitName: string;
    googleDriveConfigured: boolean;
  };
}

const SCOPE_LABELS: Record<CategoryScope, string> = {
  SURAT: "Arsip Surat",
  TUGAS: "Disposisi & Tugas",
  BANK_DATA: "Bank Data",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function SettingsClient({
  currentUserId,
  isAdmin,
  initialUsers,
  initialCategories,
  initialSettings,
}: SettingsClientProps) {
  const [activeTab, setActiveTab] = useState<"users" | "categories" | "system">("users");
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [categories, setCategories] = useState<CategoryRow[]>(initialCategories);
  const [pimpinanEnabled, setPimpinanEnabled] = useState(
    initialSettings.pimpinanRoleEnabled
  );
  const [unitName, setUnitName] = useState(initialSettings.unitName);
  const [searchUser, setSearchUser] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Modal Tambah/Edit User
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [formUsername, setFormUsername] = useState("");
  const [formFullName, setFormFullName] = useState("");
  const [formPosition, setFormPosition] = useState("");
  const [formRole, setFormRole] = useState<Role>("STAF");
  const [formPassword, setFormPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Form Kategori Baru
  const [newCatName, setNewCatName] = useState("");
  const [newCatScope, setNewCatScope] = useState<CategoryScope>("SURAT");
  const [catSubmitting, setCatSubmitting] = useState(false);

  function showToast(type: "success" | "error", text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  function openCreateUser() {
    setEditingUser(null);
    setFormUsername("");
    setFormFullName("");
    setFormPosition("");
    setFormRole("STAF");
    setFormPassword("");
    setUserModalOpen(true);
  }

  function openEditUser(u: UserRow) {
    setEditingUser(u);
    setFormUsername(u.username);
    setFormFullName(u.fullName);
    setFormPosition(u.position || "");
    setFormRole(u.role);
    setFormPassword("");
    setUserModalOpen(true);
  }

  async function handleSaveUser(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (editingUser) {
        const res = await fetch(`/api/users/${editingUser.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: formFullName,
            position: formPosition,
            role: formRole,
            newPassword: formPassword || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast("error", data.error || "Gagal memperbarui pengguna.");
        } else {
          setUsers((prev) =>
            prev.map((item) => (item.id === editingUser.id ? data.user : item))
          );
          setUserModalOpen(false);
          showToast("success", `Data ${data.user.fullName} berhasil diperbarui.`);
        }
      } else {
        const res = await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: formUsername,
            fullName: formFullName,
            position: formPosition,
            role: formRole,
            password: formPassword,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast("error", data.error || "Gagal menambah pengguna.");
        } else {
          setUsers((prev) => [...prev, data.user]);
          setUserModalOpen(false);
          showToast("success", `Pengguna @${data.user.username} berhasil dibuat.`);
        }
      }
    } catch {
      showToast("error", "Gagal terhubung ke server.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleUserActive(u: UserRow) {
    if (!isAdmin) return;
    const nextState = !u.isActive;
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: nextState }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast("error", data.error || "Gagal mengubah status pengguna.");
      return;
    }
    setUsers((prev) => prev.map((item) => (item.id === u.id ? data.user : item)));
    showToast(
      "success",
      `Akun ${u.fullName} ${nextState ? "diaktifkan" : "dinonaktifkan"}.`
    );
  }

  async function handleTogglePimpinan() {
    if (!isAdmin) return;
    const nextVal = !pimpinanEnabled;
    setPimpinanEnabled(nextVal);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pimpinan_role_enabled: nextVal }),
    });
    if (!res.ok) {
      setPimpinanEnabled(!nextVal);
      showToast("error", "Gagal mengubah pengaturan Role Pimpinan.");
    } else {
      showToast(
        "success",
        `Akses Role Pimpinan (Read-Only) ${nextVal ? "diaktifkan" : "dinonaktifkan"}.`
      );
    }
  }

  async function handleSaveUnitName(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unit_name: unitName }),
    });
    if (res.ok) {
      showToast("success", "Nama unit kerja berhasil disimpan.");
    } else {
      showToast("error", "Gagal menyimpan nama unit kerja.");
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setCatSubmitting(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCatName.trim(), scope: newCatScope }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error || "Gagal menambah kategori.");
      } else {
        setCategories((prev) => [...prev, data.category]);
        setNewCatName("");
        showToast("success", `Kategori "${data.category.name}" ditambahkan.`);
      }
    } finally {
      setCatSubmitting(false);
    }
  }

  async function handleToggleCategory(cat: CategoryRow) {
    const res = await fetch(`/api/categories/${cat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !cat.isActive }),
    });
    const data = await res.json();
    if (res.ok) {
      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? data.category : c))
      );
    }
  }

  const filteredUsers = users.filter((u) => {
    const q = searchUser.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.position && u.position.toLowerCase().includes(q))
    );
  });

  return (
    <>
      <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Pengguna &amp; Pengaturan
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Kelola akun tim Sub Perencanaan, hak akses, master kategori, dan integrasi Google Drive.
        </p>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-xs",
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          )}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1">
        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={cn(
            "rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition",
            activeTab === "users"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          )}
        >
          Manajemen Pengguna ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("categories")}
          className={cn(
            "rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition",
            activeTab === "categories"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          )}
        >
          Master Kategori ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("system")}
          className={cn(
            "rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition",
            activeTab === "system"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          )}
        >
          Pengaturan Sistem
        </button>
      </div>

      {/* TAB 1: MANAJEMEN PENGGUNA */}
      {activeTab === "users" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 p-5">
              <h2 className="text-base font-bold text-slate-900">
                Daftar Pengguna Tim
              </h2>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchUser}
                    onChange={(e) => setSearchUser(e.target.value)}
                    placeholder="Cari nama atau username..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs sm:text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openCreateUser}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition"
                  >
                    <UserPlus className="h-4 w-4" />
                    + Tambah Pengguna
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Nama &amp; Jabatan</th>
                    <th className="px-5 py-3">Username</th>
                    <th className="px-5 py-3">Role</th>
                    <th className="px-5 py-3">Status</th>
                    {isAdmin && <th className="px-5 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/60 transition">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                            {getInitials(u.fullName)}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">
                              {u.fullName}
                            </div>
                            <div className="text-xs text-slate-500">
                              {u.position || "-"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                        {u.username}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                            ROLE_BADGE_STYLES[u.role]
                          )}
                        >
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          disabled={!isAdmin || u.id === currentUserId}
                          onClick={() => handleToggleUserActive(u)}
                          className={cn(
                            "inline-flex items-center gap-2 text-xs font-semibold disabled:opacity-60",
                            u.isActive ? "text-emerald-700" : "text-slate-400"
                          )}
                        >
                          <span
                            className={cn(
                              "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                              u.isActive ? "bg-emerald-500" : "bg-slate-300"
                            )}
                          >
                            <span
                              className={cn(
                                "inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform",
                                u.isActive ? "translate-x-4.5" : "translate-x-1"
                              )}
                            />
                          </span>
                          {u.isActive ? "Aktif" : "Nonaktif"}
                        </button>
                      </td>
                      {isAdmin && (
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditUser(u)}
                              title="Edit / Reset Password"
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditUser(u)}
                              title="Reset Password"
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-amber-600 transition"
                            >
                              <KeyRound className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Quick System Cards (matching Stitch #7) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Toggle Role Pimpinan */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Eye className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Aktifkan Akses Role Pimpinan (Read-Only)
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Izinkan Sekretaris / Kepala Badan memantau dashboard &amp; arsip tanpa
                    mengubah data.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!isAdmin}
                onClick={handleTogglePimpinan}
                aria-label="Toggle akses Role Pimpinan"
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
                  pimpinanEnabled ? "bg-blue-600" : "bg-slate-300"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                    pimpinanEnabled ? "translate-x-6" : "translate-x-1"
                  )}
                />
              </button>
            </div>

            {/* Integrasi Google Drive Status */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Cloud className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Integrasi Google Drive
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Penyimpanan arsip surat, laporan final &amp; Bank Data (15 GB gratis)
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold",
                    initialSettings.googleDriveConfigured
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  )}
                >
                  {initialSettings.googleDriveConfigured
                    ? "Terhubung"
                    : "Belum Dikonfigurasi"}
                </span>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                {initialSettings.googleDriveConfigured
                  ? "Kredensial OAuth2 Google Drive aktif. Upload file langsung ke folder SIRENA_ARCHIVE."
                  : "Akan dihubungkan pada Fase 2 melalui variabel lingkungan Google Drive API."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MASTER KATEGORI */}
      {activeTab === "categories" && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddCategory}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col sm:flex-row gap-3"
          >
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Nama kategori baru (misal: Usulan DAK, Rakor Provinsi...)"
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
            <select
              value={newCatScope}
              onChange={(e) => setNewCatScope(e.target.value as CategoryScope)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700"
            >
              <option value="SURAT">Arsip Surat</option>
              <option value="TUGAS">Disposisi &amp; Tugas</option>
              <option value="BANK_DATA">Bank Data</option>
            </select>
            <button
              type="submit"
              disabled={catSubmitting}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {catSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Tambah Kategori
            </button>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {(["SURAT", "TUGAS", "BANK_DATA"] as CategoryScope[]).map((scope) => {
              const items = categories.filter((c) => c.scope === scope);
              return (
                <div
                  key={scope}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center gap-2 mb-4">
                    <Tag className="h-4 w-4 text-blue-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      {SCOPE_LABELS[scope]} ({items.length})
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {items.map((cat) => (
                      <div
                        key={cat.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                      >
                        <span
                          className={cn(
                            "font-medium",
                            cat.isActive ? "text-slate-800" : "text-slate-400 line-through"
                          )}
                        >
                          {cat.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleCategory(cat)}
                          className={cn(
                            "rounded-md px-2 py-0.5 text-[11px] font-semibold",
                            cat.isActive
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-200 text-slate-600"
                          )}
                        >
                          {cat.isActive ? "Aktif" : "Nonaktif"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: PENGATURAN SISTEM */}
      {activeTab === "system" && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm max-w-2xl space-y-6">
          <form onSubmit={handleSaveUnitName} className="space-y-3">
            <label className="block text-sm font-bold text-slate-900">
              Nama Unit Kerja / Instansi
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
            />
            {isAdmin && (
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Simpan Pengaturan
              </button>
            )}
          </form>
        </div>
      )}

      </div>

      {/* Modal Tambah / Edit Pengguna */}
      {userModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? `Edit Pengguna — ${editingUser.fullName}` : "Tambah Pengguna Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-3.5">
              {!editingUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="contoh: rina.oktavia"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  placeholder="contoh: Rina Oktavia, S.Kom."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jabatan (Opsional)
                </label>
                <input
                  type="text"
                  value={formPosition}
                  onChange={(e) => setFormPosition(e.target.value)}
                  placeholder="contoh: Perencana Ahli Muda"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Role / Hak Akses
                </label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as Role)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="STAF">Staf</option>
                  <option value="KATIMJA">Katimja</option>
                  <option value="ADMIN">Admin</option>
                  <option value="PIMPINAN">Pimpinan (Read-Only)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingUser
                    ? "Reset Password Baru (kosongkan jika tidak diubah)"
                    : "Password Awal (minimal 6 karakter)"}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={editingUser ? undefined : 6}
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder={editingUser ? "Biarkan kosong jika tetap" : "Minimal 6 karakter"}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingUser ? "Simpan Perubahan" : "Buat Pengguna"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
