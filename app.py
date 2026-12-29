import json
import os
from decimal import Decimal, InvalidOperation
from functools import wraps
from flask import Flask, jsonify, request, send_from_directory, session
import pyodbc
from werkzeug.security import check_password_hash, generate_password_hash
from db import get_conn, get_ref_date
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

app = Flask(__name__, static_folder=".", static_url_path="")
app.secret_key = os.getenv("FLASK_SECRET_KEY", "dev-secret-change-me")


def _serialize(val):
    if isinstance(val, Decimal):
        return str(val)
    if isinstance(val, (datetime, date)):
        return val.isoformat()
    return val


def _rows_to_dicts(cursor) -> list[dict]:
    cols = [c[0] for c in cursor.description]
    return [
        {k: _serialize(v) for k, v in zip(cols, row)}
        for row in cursor.fetchall()
    ]


def _to_decimal(val, field: str, places: str = "0.01", allow_zero: bool = True) -> Decimal:
    try:
        d = Decimal(str(val)).quantize(Decimal(places))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError(f"Format angka tidak valid pada field '{field}'.")
    if allow_zero and d < 0:
        raise ValueError(f"Field '{field}' tidak boleh negatif.")
    if not allow_zero and d <= 0:
        raise ValueError(f"Field '{field}' harus lebih besar dari 0.")
    return d


def _clean_sql_error(ex: pyodbc.Error) -> str:
    if len(ex.args) >= 2 and isinstance(ex.args[1], str):
        msg = ex.args[1]
        marker = "[SQL Server]"
        if marker in msg:
            msg = msg.split(marker)[-1].strip()
        return msg
    return str(ex)


def _norm_dt(val):
    if not val:
        return None
    s = str(val).strip().replace("T", " ")
    if s.endswith("Z"):
        s = s[:-1]
    if "+" in s[10:]:
        s = s[: s.rfind("+")]
    if len(s) == 16:  # YYYY-MM-DD HH:MM
        s += ":00"
    return s


def _fetch_last_row(cur):
    row = None
    while True:
        if cur.description is not None:
            fetched = cur.fetchone()
            if fetched is not None:
                row = fetched
        try:
            if not cur.nextset():
                break
        except pyodbc.ProgrammingError:
            break
    return row


def login_required(roles=None):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = session.get("user")
            if not user:
                return jsonify({"error": "Silakan login terlebih dahulu."}), 401
            if roles and user.get("role") not in roles:
                return jsonify({"error": "Akses ditolak untuk role ini."}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


# ---------------- HALAMAN STATIS ----------------
@app.get("/")
def root():
    return send_from_directory(".", "login.html")


@app.get("/<path:filename>")
def static_files(filename):
    if filename.startswith("api/"):
        return jsonify({"error": "Endpoint tidak ditemukan."}), 404
    return send_from_directory(".", filename)


# ---------------- AUTH ----------------
@app.post("/api/login")
def api_login():
    data = request.get_json(force=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not username or not password:
        return jsonify({"error": "Username dan password wajib diisi."}), 400

    with get_conn() as conn:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT id_pengguna, nama_pengguna, username, password, role
            FROM dbo.pengguna
            WHERE username = ?
            """,
            username,
        )
        row = cur.fetchone()
        if not row:
            return jsonify({"error": "Username atau password salah."}), 401

        id_pengguna, nama, uname, stored_pw, role = row
        if not isinstance(stored_pw, str) or not stored_pw:
            return jsonify({"error": "Username atau password salah."}), 401
        valid = False
        if stored_pw.startswith(("scrypt:", "pbkdf2:")):
            valid = check_password_hash(stored_pw, password)
        elif stored_pw.startswith("$2b$12$demo_hash_"):
            if password == "123456":
                valid = True
                new_hash = generate_password_hash(password)
                cur.execute(
                    "UPDATE dbo.pengguna SET password = ? WHERE id_pengguna = ?",
                    new_hash,
                    id_pengguna,
                )
                conn.commit()

        if not valid:
            return jsonify({"error": "Username atau password salah."}), 401

    user_obj = {
        "id_pengguna": id_pengguna,
        "nama_pengguna": nama,
        "username": uname,
        "role": role,
    }
    session["user"] = user_obj
    return jsonify({"user": user_obj})


@app.post("/api/logout")
def api_logout():
    session.pop("user", None)
    return jsonify({"ok": True})


@app.get("/api/me")
def api_me():
    return jsonify({"user": session.get("user")})


# ---------------- DASHBOARD & MASTER ----------------
@app.get("/api/dashboard")
@login_required()
def api_dashboard():
    with get_conn() as conn:
        cur = conn.cursor()

        cur.execute("SELECT * FROM dbo.vw_ringkasan_stok_produk ORDER BY nama_produk")
        stok_produk = _rows_to_dicts(cur)

        cur.execute("SELECT * FROM dbo.vw_alert_kedaluwarsa ORDER BY tanggal_kedaluwarsa ASC")
        alert_ed = _rows_to_dicts(cur)

        try:
            cur.execute("SELECT * FROM dbo.vw_ringkasan_penjualan_harian ORDER BY tanggal_penjualan DESC")
            penjualan_harian = _rows_to_dicts(cur)
        except pyodbc.Error:
            cur.execute("SELECT * FROM dbo.vw_ringkasan_penjualan_harian")
            penjualan_harian = _rows_to_dicts(cur)

        try:
            cur.execute("SELECT TOP 10 * FROM dbo.vw_riwayat_pembelian ORDER BY tanggal_pembelian DESC")
            pembelian_terbaru = _rows_to_dicts(cur)
        except pyodbc.Error:
            cur.execute("SELECT TOP 10 * FROM dbo.vw_riwayat_pembelian")
            pembelian_terbaru = _rows_to_dicts(cur)

    try:
        today_wib = datetime.now(ZoneInfo("Asia/Jakarta")).date().isoformat()
    except ZoneInfoNotFoundError:
        today_wib = datetime.now(timezone(timedelta(hours=7))).date().isoformat()

    return jsonify({
        "ref_date": get_ref_date(),
        "today_date": today_wib,
        "stok_produk": stok_produk,
        "alert_ed": alert_ed,
        "penjualan_harian": penjualan_harian,
        "pembelian_terbaru": pembelian_terbaru,
    })



MASTER_CONFIG = {
    "kategori": ("dbo.kategori_produk", "id_kategori", ["nama_kategori", "deskripsi"]),
    "produk": (
        "dbo.produk",
        "id_produk",
        ["id_kategori", "nama_produk", "bentuk_produk", "satuan_dasar", "harga_eceran", "harga_grosir", "min_qty_grosir"],
    ),
    "supplier": ("dbo.supplier", "id_supplier", ["nama_supplier", "no_telepon", "alamat"]),
    "pelanggan": ("dbo.pelanggan", "id_pelanggan", ["nama_pelanggan", "no_telepon", "alamat"]),
    "pengguna": ("dbo.pengguna", "id_pengguna", ["nama_pengguna", "username", "password", "role"]),
}


@app.get("/api/master/<entitas>")
@login_required()
def master_list(entitas):
    cfg = MASTER_CONFIG.get(entitas)
    if not cfg:
        return jsonify({"error": "Entitas master tidak dikenal."}), 404
    table, pk, _ = cfg
    select_cols = ", ".join(c for c in cfg[2] if c != "password") if entitas == "pengguna" else "*"
    with get_conn() as conn:
        cur = conn.cursor()
        cur.execute(
            f"SELECT {pk}, {select_cols} FROM {table} ORDER BY {pk} DESC"
            if select_cols != "*"
            else f"SELECT * FROM {table} ORDER BY {pk} DESC"
        )
        return jsonify(_rows_to_dicts(cur))


@app.post("/api/master/<entitas>")
@login_required(["ADMIN"])
def master_create(entitas):
    cfg = MASTER_CONFIG.get(entitas)
    if not cfg:
        return jsonify({"error": "Entitas master tidak dikenal."}), 404
    table, _, fields = cfg
    body = request.get_json(force=True) or {}

    values = []
    for f in fields:
        val = body.get(f)
        if f == "password":
            if not val:
                return jsonify({"error": "Password wajib diisi."}), 400
            val = generate_password_hash(str(val))
        elif f in ("harga_eceran", "harga_grosir"):
            val = _to_decimal(val, f, "0.01", allow_zero=True)
        elif f == "min_qty_grosir":
            val = _to_decimal(val, f, "0.01", allow_zero=False)
        elif f == "id_kategori":
            if val in (None, ""):
                return jsonify({"error": "Kategori wajib dipilih."}), 400
            val = int(val)
        values.append(val)

    placeholders = ", ".join("?" for _ in fields)
    col_list = ", ".join(fields)
    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(f"INSERT INTO {table} ({col_list}) VALUES ({placeholders})", values)
            conn.commit()
        return jsonify({"ok": True}), 201
    except (ValueError, pyodbc.Error) as ex:
        return jsonify({"error": _clean_sql_error(ex) if isinstance(ex, pyodbc.Error) else str(ex)}), 400


@app.put("/api/master/<entitas>/<int:item_id>")
@login_required(["ADMIN"])
def master_update(entitas, item_id):
    cfg = MASTER_CONFIG.get(entitas)
    if not cfg:
        return jsonify({"error": "Entitas master tidak dikenal."}), 404
    table, pk, fields = cfg
    body = request.get_json(force=True) or {}

    assignments = []
    values = []

    for f in fields:
        val = body.get(f)
        if f == "password":
            # Kosongkan password saat edit jika tidak ingin mengganti hash lama
            if val is None or str(val).strip() == "":
                continue
            val = generate_password_hash(str(val))
        elif f in ("harga_eceran", "harga_grosir"):
            val = _to_decimal(val, f, "0.01", allow_zero=True)
        elif f == "min_qty_grosir":
            val = _to_decimal(val, f, "0.01", allow_zero=False)
        elif f == "id_kategori":
            val = int(val)
        elif isinstance(val, str):
            val = val.strip()

        assignments.append(f"{f} = ?")
        values.append(val)

    if not assignments:
        return jsonify({"error": "Tidak ada field yang diperbarui."}), 400

    values.append(item_id)
    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(
                f"UPDATE {table} SET {', '.join(assignments)} WHERE {pk} = ?",
                values,
            )
            if cur.rowcount == 0:
                return jsonify({"error": "Data tidak ditemukan."}), 404
            conn.commit()
        return jsonify({"ok": True})
    except (ValueError, KeyError, TypeError, pyodbc.Error) as ex:
        msg = _clean_sql_error(ex) if isinstance(ex, pyodbc.Error) else str(ex)
        return jsonify({"error": msg}), 400


@app.delete("/api/master/<entitas>/<int:item_id>")
@login_required(["ADMIN"])
def master_delete(entitas, item_id):
    cfg = MASTER_CONFIG.get(entitas)
    if not cfg:
        return jsonify({"error": "Entitas master tidak dikenal."}), 404
    table, pk, _ = cfg

    if entitas == "pengguna" and int(session["user"]["id_pengguna"]) == item_id:
        return jsonify({"error": "Akun yang sedang login tidak dapat dihapus."}), 400

    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(f"DELETE FROM {table} WHERE {pk} = ?", item_id)
            if cur.rowcount == 0:
                return jsonify({"error": "Data tidak ditemukan."}), 404
            conn.commit()
        return jsonify({"ok": True})
    except pyodbc.Error as ex:
        raw = _clean_sql_error(ex)
        if "REFERENCE constraint" in raw or "FOREIGN KEY" in raw or "547" in raw:
            return jsonify({
                "error": "Data tidak dapat dihapus karena sudah direferensikan oleh batch/riwayat transaksi (FK)."
            }), 409
        return jsonify({"error": raw}), 400


# ---------------- GUDANG ----------------
@app.get("/api/stok-produk")
@login_required()
def api_stok_produk():
    with get_conn() as conn:
        cur = conn.cursor()
        cur.execute("SELECT * FROM dbo.vw_ringkasan_stok_produk ORDER BY nama_produk")
        return jsonify(_rows_to_dicts(cur))


@app.get("/api/batch")
@login_required()
def api_batch():
    with get_conn() as conn:
        cur = conn.cursor()
        cur.execute("""
            SELECT bs.id_batch, bs.kode_batch, bs.id_produk, p.nama_produk,
                   p.bentuk_produk, p.satuan_dasar, bs.tanggal_masuk,
                   bs.tanggal_kedaluwarsa, bs.harga_beli_unit, bs.stok_awal,
                   bs.sisa_stok, bs.status_batch
            FROM dbo.batch_stok AS bs
            INNER JOIN dbo.produk AS p ON p.id_produk = bs.id_produk
            ORDER BY bs.tanggal_kedaluwarsa ASC, bs.id_batch ASC
        """)
        return jsonify(_rows_to_dicts(cur))


@app.get("/api/gudang/batch")
@login_required()
def api_gudang_batch_alias():
    return api_batch()


@app.post("/api/pembelian")
@login_required(["ADMIN", "GUDANG"])
def api_pembelian():
    data = request.get_json(force=True) or {}
    user = session["user"]
    items = data.get("items") or []
    if not items:
        return jsonify({"error": "Minimal 1 item pembelian wajib diisi."}), 400

    try:
        id_supplier = int(data["id_supplier"])
        normalized_items = [
            {
                "id_produk": int(it["id_produk"]),
                "satuan_besar": str(it["satuan_besar"]).upper(),
                "qty_besar": str(_to_decimal(it["qty_besar"], "qty_besar", "0.01", False)),
                "qty_kecil": str(_to_decimal(it["qty_kecil"], "qty_kecil", "0.01", False)),
                "harga_beli_unit": str(_to_decimal(it["harga_beli_unit"], "harga_beli_unit", "0.01", True)),
                "kode_batch": str(it["kode_batch"]).strip(),
                "tanggal_kedaluwarsa": str(it["tanggal_kedaluwarsa"]),
            }
            for it in items
        ]
    except (ValueError, KeyError, TypeError) as ex:
        return jsonify({"error": f"Payload pembelian tidak valid: {ex}"}), 400

    sql = """
    DECLARE @items dbo.TVP_DetailPembelian;
    INSERT INTO @items (
        id_produk, satuan_besar, qty_besar, qty_kecil,
        harga_beli_unit, kode_batch, tanggal_kedaluwarsa
    )
    SELECT
        id_produk, satuan_besar, qty_besar, qty_kecil,
        harga_beli_unit, kode_batch, CAST(tanggal_kedaluwarsa AS DATE)
    FROM OPENJSON(?)
    WITH (
        id_produk INT '$.id_produk',
        satuan_besar VARCHAR(20) '$.satuan_besar',
        qty_besar DECIMAL(10,2) '$.qty_besar',
        qty_kecil DECIMAL(10,2) '$.qty_kecil',
        harga_beli_unit DECIMAL(12,2) '$.harga_beli_unit',
        kode_batch VARCHAR(50) '$.kode_batch',
        tanggal_kedaluwarsa VARCHAR(20) '$.tanggal_kedaluwarsa'
    );
    EXEC dbo.sp_input_pembelian
        @id_supplier = ?,
        @id_pengguna = ?,
        @tanggal_pembelian = ?,
        @items = @items;
    """
    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(
                sql,
                json.dumps(normalized_items),
                id_supplier,
                int(user["id_pengguna"]),
                _norm_dt(data.get("tanggal_pembelian")),
            )
            row = _fetch_last_row(cur)
            conn.commit()
        if not row:
            return jsonify({"ok": True}), 201
        return jsonify({"id_pembelian": row[0], "total_pembelian": str(row[1])}), 201
    except (ValueError, KeyError, pyodbc.Error) as ex:
        return jsonify({"error": _clean_sql_error(ex) if isinstance(ex, pyodbc.Error) else str(ex)}), 400


@app.post("/api/gudang/pembelian")
@login_required(["ADMIN", "GUDANG"])
def api_gudang_pembelian_alias():
    return api_pembelian()


@app.post("/api/parcel")
@login_required(["ADMIN", "GUDANG"])
def api_parcel():
    data = request.get_json(force=True) or {}
    user = session["user"]
    bahan = data.get("bahan") or []
    if not bahan:
        return jsonify({"error": "Komposisi bahan baku wajib diisi."}), 400

    try:
        id_produk_parcel = int(data["id_produk_parcel"])
        kode_batch_hasil = str(data["kode_batch_hasil"]).strip()
        tanggal_ed_hasil = str(data["tanggal_ed_hasil"]).strip()
        if not kode_batch_hasil or not tanggal_ed_hasil:
            return jsonify({"error": "Kode batch hasil dan tanggal ED hasil wajib diisi."}), 400
        jumlah_parcel = _to_decimal(data["jumlah_parcel"], "jumlah_parcel", "0.01", False)
        jumlah_per_batch = {}
        for item in bahan:
            id_batch_bahan = int(item["id_batch_bahan"])
            jumlah_diambil = _to_decimal(
                item["jumlah_diambil"], "jumlah_diambil", "0.01", False
            )
            jumlah_per_batch[id_batch_bahan] = (
                jumlah_per_batch.get(id_batch_bahan, Decimal("0.00")) + jumlah_diambil
            )
        normalized_bahan = [
            {
                "id_batch_bahan": id_batch_bahan,
                "jumlah_diambil": str(jumlah_diambil),
            }
            for id_batch_bahan, jumlah_diambil in jumlah_per_batch.items()
        ]
    except (ValueError, KeyError, TypeError) as ex:
        return jsonify({"error": f"Payload perakitan parcel tidak valid: {ex}"}), 400

    sql = """
    DECLARE @bahan dbo.TVP_BahanRakit;
    INSERT INTO @bahan (id_batch_bahan, jumlah_diambil)
    SELECT id_batch_bahan, jumlah_diambil
    FROM OPENJSON(?)
    WITH (
        id_batch_bahan INT '$.id_batch_bahan',
        jumlah_diambil DECIMAL(10,2) '$.jumlah_diambil'
    );
    EXEC dbo.sp_rakit_parcel_kupas
        @id_produk_parcel = ?,
        @id_pengguna = ?,
        @kode_batch_hasil = ?,
        @tanggal_rakit = ?,
        @tanggal_ed_hasil = ?,
        @jumlah_parcel = ?,
        @bahan = @bahan;
    """
    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(
                sql,
                json.dumps(normalized_bahan),
                id_produk_parcel,
                int(user["id_pengguna"]),
                kode_batch_hasil,
                _norm_dt(data.get("tanggal_rakit")),
                tanggal_ed_hasil,
                str(jumlah_parcel),
            )
            row = _fetch_last_row(cur)
            conn.commit()
        if not row:
            return jsonify({"ok": True}), 201
        return jsonify({"id_perakitan": row[0], "id_batch_hasil": row[1]}), 201
    except (ValueError, KeyError, pyodbc.Error) as ex:
        return jsonify({"error": _clean_sql_error(ex) if isinstance(ex, pyodbc.Error) else str(ex)}), 400


@app.post("/api/gudang/rakit-parcel")
@login_required(["ADMIN", "GUDANG"])
def api_gudang_parcel_alias():
    return api_parcel()


@app.post("/api/diskon")
@login_required(["ADMIN", "GUDANG"])
def api_diskon():
    data = request.get_json(force=True) or {}
    try:
        id_batch = int(data["id_batch"])
        nama_diskon = str(data.get("nama_diskon") or "").strip()
        if not nama_diskon:
            return jsonify({"error": "Nama diskon wajib diisi."}), 400

        persen_diskon = _to_decimal(data["persen_diskon"], "persen_diskon", "0.01", False)
        if persen_diskon > Decimal("100.00"):
            return jsonify({"error": "Persentase diskon tidak boleh melebihi 100%."}), 400

        tgl_mulai = _parse_iso_date(data.get("tanggal_mulai"), "tanggal_mulai")
        tgl_selesai = _parse_iso_date(data.get("tanggal_selesai"), "tanggal_selesai")
        if tgl_selesai < tgl_mulai:
            return jsonify({"error": "Tanggal selesai tidak boleh lebih awal dari tanggal mulai."}), 400

        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(
                "EXEC dbo.sp_tambah_aturan_diskon ?, ?, ?, ?, ?",
                id_batch,
                nama_diskon,
                persen_diskon,
                tgl_mulai.isoformat(),
                tgl_selesai.isoformat(),
            )
            row = cur.fetchone()
            conn.commit()
        return jsonify({"id_diskon_baru": row[0] if row else None}), 201
    except (ValueError, KeyError, TypeError, pyodbc.Error) as ex:
        msg = _clean_sql_error(ex) if isinstance(ex, pyodbc.Error) else str(ex)
        status = 409 if ("50140" in msg or "tumpang tindih" in msg.lower()) else 400
        return jsonify({"error": msg}), status


@app.post("/api/gudang/diskon")
@login_required(["ADMIN", "GUDANG"])
def api_gudang_diskon_alias():
    return api_diskon()


@app.get("/api/gudang/diskon")
@login_required(["ADMIN", "GUDANG"])
def api_gudang_diskon_list():
    with get_conn() as conn:
        cur = conn.cursor()
        try:
            cur.execute("SELECT * FROM dbo.vw_aturan_diskon_batch ORDER BY tanggal_selesai ASC, id_diskon DESC")
            return jsonify(_rows_to_dicts(cur))
        except pyodbc.Error:
            cur.execute("""
                SELECT ad.id_diskon, ad.id_batch, bs.kode_batch, p.nama_produk,
                       ad.nama_diskon, ad.persen_diskon, ad.tanggal_mulai, ad.tanggal_selesai,
                       CASE
                           WHEN CAST(SYSDATETIME() AS DATE) < ad.tanggal_mulai THEN 'BELUM_MULAI'
                           WHEN CAST(SYSDATETIME() AS DATE) > ad.tanggal_selesai THEN 'KEDALUWARSA'
                           WHEN bs.status_batch <> 'AKTIF' OR bs.sisa_stok <= 0 THEN 'NON_AKTIF'
                           ELSE 'BERLAKU'
                       END AS status_diskon
                FROM dbo.aturan_diskon AS ad
                INNER JOIN dbo.batch_stok AS bs ON bs.id_batch = ad.id_batch
                INNER JOIN dbo.produk AS p ON p.id_produk = bs.id_produk
                ORDER BY ad.tanggal_selesai ASC, ad.id_diskon DESC
            """)
            return jsonify(_rows_to_dicts(cur))


@app.post("/api/pemusnahan")
@login_required(["ADMIN", "GUDANG"])
def api_pemusnahan():
    data = request.get_json(force=True) or {}
    user = session["user"]
    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(
                "EXEC dbo.sp_musnahkan_stok ?, ?, ?, ?, ?",
                int(data["id_batch"]),
                int(user["id_pengguna"]),
                _to_decimal(data["jumlah_musnah"], "jumlah_musnah", "0.01", False),
                str(data["alasan"]).strip(),
                _norm_dt(data.get("tanggal_musnah")),
            )
            row = _fetch_last_row(cur)
            conn.commit()
        if not row:
            return jsonify({"ok": True}), 201
        return jsonify({
            "id_batch": row[0],
            "sisa_stok_baru": str(row[1]),
            "status_batch_akhir": row[2],
        }), 201
    except (ValueError, KeyError, pyodbc.Error) as ex:
        return jsonify({"error": _clean_sql_error(ex) if isinstance(ex, pyodbc.Error) else str(ex)}), 400


@app.post("/api/gudang/pemusnahan")
@login_required(["ADMIN", "GUDANG"])
def api_gudang_pemusnahan_alias():
    return api_pemusnahan()


@app.post("/api/gudang/sinkronkan-kedaluwarsa")
@login_required(["ADMIN", "GUDANG"])
def api_sinkronkan_kedaluwarsa():
    data = request.get_json(silent=True) or {}
    raw_tgl = data.get("tanggal_acuan")
    tanggal_acuan = None
    if raw_tgl not in (None, ""):
        try:
            tanggal_acuan = _parse_iso_date(raw_tgl, "tanggal_acuan").isoformat()
        except ValueError as ex:
            return jsonify({"error": str(ex)}), 400

    try:
        with get_conn() as conn:
            cur = conn.cursor()
            if tanggal_acuan:
                cur.execute(
                    "EXEC dbo.sp_sinkronkan_status_kedaluwarsa @tanggal_acuan = ?;",
                    (tanggal_acuan,),
                )
            else:
                cur.execute("EXEC dbo.sp_sinkronkan_status_kedaluwarsa;")
            conn.commit()
        return jsonify({"ok": True, "tanggal_acuan": tanggal_acuan})
    except pyodbc.Error as ex:
        return jsonify({"error": _clean_sql_error(ex)}), 400


@app.get("/api/gudang/pembelian/<int:id_pembelian>")
@login_required(["ADMIN", "GUDANG"])
def api_detail_pembelian(id_pembelian):
    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(
                """
                SELECT *
                FROM dbo.vw_detail_pembelian
                WHERE id_pembelian = ?
                ORDER BY id_detail_pembelian
                """,
                id_pembelian,
            )
            return jsonify(_rows_to_dicts(cur))
    except pyodbc.Error as ex:
        return jsonify({"error": _clean_sql_error(ex)}), 400


def _parse_iso_date(val, field: str) -> date:
    if not val:
        raise ValueError(f"Field '{field}' wajib diisi.")
    raw = str(val).strip()[:10]
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise ValueError(f"Format tanggal tidak valid pada field '{field}' (gunakan YYYY-MM-DD).")


@app.put("/api/gudang/diskon/<int:id_diskon>")
@login_required(["ADMIN", "GUDANG"])
def api_gudang_diskon_update(id_diskon):
    data = request.get_json(force=True) or {}
    conn = None
    try:
        nama_diskon = str(data.get("nama_diskon") or "").strip()
        if not nama_diskon:
            return jsonify({"error": "Nama diskon wajib diisi."}), 400

        persen_diskon = _to_decimal(data["persen_diskon"], "persen_diskon", "0.01", False)
        if persen_diskon > Decimal("100.00"):
            return jsonify({"error": "Persentase diskon tidak boleh melebihi 100%."}), 400

        tgl_mulai = _parse_iso_date(data.get("tanggal_mulai"), "tanggal_mulai")
        tgl_selesai = _parse_iso_date(data.get("tanggal_selesai"), "tanggal_selesai")
        if tgl_selesai < tgl_mulai:
            return jsonify({"error": "Tanggal selesai tidak boleh lebih awal dari tanggal mulai."}), 400

        conn = get_conn()
        cur = conn.cursor()

        cur.execute(
            "SELECT id_batch FROM dbo.aturan_diskon WHERE id_diskon = ?",
            id_diskon,
        )
        existing = cur.fetchone()
        if not existing:
            return jsonify({"error": "Aturan diskon tidak ditemukan."}), 404

        id_batch_lama = int(existing[0])
        id_batch_baru = int(data.get("id_batch") or id_batch_lama)

        cur.execute(
            """
            UPDATE dbo.aturan_diskon
            SET id_batch = ?,
                nama_diskon = ?,
                persen_diskon = ?,
                tanggal_mulai = ?,
                tanggal_selesai = ?
            WHERE id_diskon = ?
            """,
            id_batch_baru,
            nama_diskon,
            persen_diskon,
            tgl_mulai,
            tgl_selesai,
            id_diskon,
        )
        conn.commit()
        return jsonify({"ok": True, "id_diskon": id_diskon})
    except pyodbc.Error as ex:
        if conn is not None:
            try:
                conn.rollback()
            except pyodbc.Error:
                pass
        msg = _clean_sql_error(ex)
        status = 409 if ("50140" in msg or "tumpang tindih" in msg.lower()) else 400
        return jsonify({"error": msg}), status
    except (ValueError, KeyError, TypeError) as ex:
        if conn is not None:
            try:
                conn.rollback()
            except pyodbc.Error:
                pass
        return jsonify({"error": str(ex)}), 400
    finally:
        if conn is not None:
            conn.close()


@app.delete("/api/gudang/diskon/<int:id_diskon>")
@login_required(["ADMIN", "GUDANG"])
def api_gudang_diskon_delete(id_diskon):
    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute("DELETE FROM dbo.aturan_diskon WHERE id_diskon = ?", id_diskon)
            if cur.rowcount == 0:
                return jsonify({"error": "Aturan diskon tidak ditemukan."}), 404
            conn.commit()
        return jsonify({"ok": True, "id_diskon": id_diskon})
    except pyodbc.Error as ex:
        raw = _clean_sql_error(ex)
        if "REFERENCE constraint" in raw or "FOREIGN KEY" in raw or "547" in raw:
            return jsonify({
                "error": "Aturan diskon tidak dapat dihapus karena sudah direferensikan oleh data lain."
            }), 409
        return jsonify({"error": raw}), 400



# ---------------- KASIR POS ----------------
@app.get("/api/kasir/preview-fefo")
@login_required(["ADMIN", "KASIR"])
def api_preview_fefo():
    id_produk = request.args.get("id_produk", type=int)
    kuantitas_raw = request.args.get("kuantitas", "")
    raw_tgl = request.args.get("tanggal_acuan")
    if not id_produk:
        return jsonify({"error": "id_produk wajib diisi."}), 400
    try:
        kuantitas = _to_decimal(kuantitas_raw, "kuantitas", "0.01", False)
        tanggal_acuan = _parse_iso_date(raw_tgl, "tanggal_acuan").isoformat() if raw_tgl else get_ref_date()
    except ValueError as ex:
        return jsonify({"error": str(ex)}), 400

    with get_conn() as conn:
        cur = conn.cursor()
        cur.execute(
            "SELECT * FROM dbo.fn_preview_alokasi_fefo(?, ?, ?)",
            id_produk,
            kuantitas,
            tanggal_acuan,
        )
        return jsonify(_rows_to_dicts(cur))


@app.post("/api/checkout")
@login_required(["ADMIN", "KASIR"])
def api_checkout():
    data = request.get_json(force=True) or {}
    user = session["user"]
    items = data.get("items") or []
    if not items:
        return jsonify({"error": "Keranjang penjualan kosong."}), 400

    try:
        normalized_items = [
            {
                "id_produk": int(it["id_produk"]),
                "kuantitas": str(_to_decimal(it["kuantitas"], "kuantitas", "0.01", False)),
            }
            for it in items
        ]
        total_bayar = _to_decimal(data["total_bayar"], "total_bayar", "0.01", True)
        metode_pembayaran = str(data["metode_pembayaran"]).strip().upper()
        if not metode_pembayaran:
            return jsonify({"error": "Metode pembayaran wajib diisi."}), 400
    except (ValueError, KeyError, TypeError) as ex:
        return jsonify({"error": f"Payload checkout tidak valid: {ex}"}), 400

    sql = """
    DECLARE @items dbo.TVP_ItemPenjualan;
    INSERT INTO @items (id_produk, kuantitas)
    SELECT id_produk, kuantitas
    FROM OPENJSON(?)
    WITH (
        id_produk INT '$.id_produk',
        kuantitas DECIMAL(10,2) '$.kuantitas'
    );
    EXEC dbo.sp_checkout_penjualan
        @id_pengguna = ?,
        @id_pelanggan = ?,
        @metode_pembayaran = ?,
        @total_bayar = ?,
        @tanggal_penjualan = ?,
        @items = @items;
    """
    id_pelanggan = data.get("id_pelanggan")
    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(
                sql,
                json.dumps(normalized_items),
                int(user["id_pengguna"]),
                int(id_pelanggan) if id_pelanggan not in (None, "", "null") else None,
                metode_pembayaran,
                str(total_bayar),
                _norm_dt(data.get("tanggal_penjualan")),
            )
            row = _fetch_last_row(cur)
            conn.commit()
        if not row:
            return jsonify({"ok": True}), 201
        return jsonify({
            "id_penjualan": row[0],
            "total_penjualan": str(row[1]),
            "total_bayar": str(row[2]),
            "kembalian": str(row[3]),
        }), 201
    except (ValueError, KeyError, pyodbc.Error) as ex:
        return jsonify({"error": _clean_sql_error(ex) if isinstance(ex, pyodbc.Error) else str(ex)}), 400


@app.get("/api/kasir/riwayat-penjualan")
@login_required(["ADMIN", "KASIR"])
def api_riwayat_penjualan():
    with get_conn() as conn:
        cur = conn.cursor()
        cur.execute("""
            SELECT
                pj.id_penjualan,
                pj.tanggal_penjualan,
                ISNULL(pl.nama_pelanggan, 'Umum') AS nama_pelanggan,
                pg.nama_pengguna AS nama_kasir,
                pg.username,
                pj.metode_pembayaran,
                pj.total_penjualan,
                pj.total_bayar,
                pj.kembalian
            FROM dbo.penjualan AS pj
            INNER JOIN dbo.pengguna AS pg
                ON pg.id_pengguna = pj.id_pengguna
            LEFT JOIN dbo.pelanggan AS pl
                ON pl.id_pelanggan = pj.id_pelanggan
            ORDER BY pj.tanggal_penjualan DESC, pj.id_penjualan DESC
        """)
        return jsonify(_rows_to_dicts(cur))


# ---------------- LAPORAN ----------------
VIEW_MAP = {
    "stok-fefo": "dbo.vw_stok_fefo_aktif",
    "alert-ed": "dbo.vw_alert_kedaluwarsa",
    "aturan-diskon": "dbo.vw_aturan_diskon_batch",
    "pembelian": "dbo.vw_riwayat_pembelian",
    "perakitan": "dbo.vw_riwayat_perakitan_parcel",
    "penjualan-harian": "dbo.vw_ringkasan_penjualan_harian",
    "struk-penjualan": "dbo.vw_detail_struk_penjualan",
    "pemusnahan": "dbo.vw_laporan_pemusnahan",
}


@app.get("/api/laporan/<jenis>")
@login_required()
def api_laporan(jenis):
    view_name = VIEW_MAP.get(jenis)
    if not view_name:
        return jsonify({"error": "Jenis laporan tidak dikenal."}), 404
    try:
        with get_conn() as conn:
            cur = conn.cursor()
            cur.execute(f"SELECT * FROM {view_name}")
            return jsonify(_rows_to_dicts(cur))
    except pyodbc.Error as ex:
        return jsonify({"error": _clean_sql_error(ex)}), 400


if __name__ == "__main__":
    port = int(os.getenv("FLASK_PORT", "5000"))
    debug = os.getenv("FLASK_DEBUG", "1") == "1"
    app.run(debug=debug, port=port)