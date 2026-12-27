import os
from decimal import Decimal
from pathlib import Path
import pyodbc
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


import struct
from decimal import Decimal

def _convert_sql_decimal(raw):
    if raw is None:
        return None
    if isinstance(raw, Decimal):
        return raw
    if isinstance(raw, (bytes, bytearray)):
        # Format ODBC SQL_NUMERIC_STRUCT (19 bytes):
        # precision (1B), scale (1B), sign (1B), val (16B little-endian)
        if len(raw) >= 19:
            _precision, scale, sign = raw[0], raw[1], raw[2]
            val_int = int.from_bytes(raw[3:19], byteorder="little", signed=False)
            sign_prefix = "-" if sign == 0 else ""
            if scale == 0:
                return Decimal(f"{sign_prefix}{val_int}")
            digits = str(val_int).zfill(scale + 1)
            return Decimal(f"{sign_prefix}{digits[:-scale]}.{digits[-scale:]}")
        # Fallback kalau ternyata string angka
        return Decimal(raw.decode("latin-1").strip())
    return Decimal(str(raw).strip())


def get_conn() -> pyodbc.Connection:
    conn_str = os.getenv("FRESHTRACK_SQL_CONN", "").strip()
    if not conn_str:
        raise RuntimeError(
            "FRESHTRACK_SQL_CONN belum diatur. Salin .env.example menjadi .env lalu isi koneksinya."
        )

    conn = pyodbc.connect(conn_str, autocommit=False)
    conn.add_output_converter(pyodbc.SQL_DECIMAL, _convert_sql_decimal)
    return conn


def get_ref_date() -> str:
    return os.getenv("SYSTEM_REF_DATE", "2026-12-20").strip()