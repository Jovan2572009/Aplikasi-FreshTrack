const FreshTrack = {
  async api(path, options = {}) {
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    const headers = {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    };

    const opts = {
      credentials: "same-origin",
      ...options,
      headers,
    };

    const res = await fetch(path, opts);
    let payload = {};
    try {
      payload = await res.json();
    } catch (_) {
      payload = {};
    }

    if (res.status === 401 && !path.includes("/api/login")) {
      if (window.location.pathname !== "/login.html") {
        window.location.href = "/login.html";
      }
      return { user: null, error: payload.error || "Sesi berakhir, silakan login ulang." };
    }

    if (!res.ok) {
      throw new Error(payload.error || `Request gagal (${res.status}).`);
    }
    return payload;
  },

  async requireSession(allowedRoles = null) {
    let data;
    try {
      data = await this.api("/api/me");
    } catch (_) {
      window.location.href = "/login.html";
      return null;
    }

    if (!data?.user) {
      if (window.location.pathname !== "/login.html") {
        window.location.href = "/login.html";
      }
      return null;
    }
    if (allowedRoles && !allowedRoles.includes(data.user.role)) {
      alert(`Akses ditolak untuk role ${data.user.role}.`);
      window.location.href = "/dashboard.html";
      return null;
    }
    return data.user;
  },

  async logout() {
    try {
      await this.api("/api/logout", { method: "POST" });
    } finally {
      window.location.href = "/login.html";
    }
  },

  formatRupiah(val) {
    const num = Number(val ?? 0);
    const safe = Number.isFinite(num) ? num : 0;
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(safe);
  },

  formatQty(val, satuan = "") {
    const num = Number(val ?? 0);
    const safe = Number.isFinite(num) ? num : 0;
    const formatted = new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(safe);
    return satuan ? `${formatted} ${satuan}` : formatted;
  },
};
