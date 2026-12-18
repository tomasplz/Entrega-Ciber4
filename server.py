"""Aplicación local para el taller de gestión de riesgos."""

from pathlib import Path
import json
from datetime import datetime
import re
import sqlite3
from flask import Flask, request, abort, g, send_file

app = Flask(__name__)
app.config.update(
    MAX_CONTENT_LENGTH=4_000_000, TRUSTED_HOSTS=["localhost", "127.0.0.1"]
)
seed = json.loads(Path("seed.json").read_text())
tables = {
    "a": "activos",
    "r": "riesgos",
    "c": "controles",
    "drp": "planes",
    "incidents": "incidentes",
}


def db():
    if "connection" not in g:
        conn = g.connection = sqlite3.connect("/data/sgsi.sqlite3")
        conn.execute("PRAGMA foreign_keys=ON")
        conn.row_factory = sqlite3.Row
    return g.connection


@app.teardown_appcontext
def close(error):
    if "connection" in g:
        g.connection.close()


def check(ok):
    if not ok:
        abort(422)


def validate(data):
    check(type(data) is dict and set(data) == {"org", *tables})
    check(type(data["org"]) is str and data["org"].strip())
    for key in tables:
        rows = data[key]
        check(type(rows) is list)
        for row in rows:
            check(type(row) is dict and type(row.get("id")) is str)
            check(type(row.get("name")) is str and row["name"].strip())
            for k, v in row.items():
                if k in ("deps", "ids"):
                    check(type(v) is list and all(type(s) is str for s in v))
                    check(len(set(v)) == len(v))
                else:
                    check(type(v) in (str, int))
        check(len({r["id"] for r in rows}) == len(rows))
    check(
        [(x["id"], x["name"]) for x in data["c"]]
        == [(x["id"], x["name"]) for x in seed["c"]]
    )
    for x in data["c"]:
        check(
            x.get("status")
            in [
                "Sin evaluar",
                "No implementado",
                "Parcial",
                "Implementado",
                "No aplica",
            ]
        )
    primary = {x["id"] for x in data["a"] if x.get("type") == "Primario"}
    assets = {x["id"] for x in data["a"]}
    controls = {x["id"] for x in data["c"]}

    def level(v):
        return str(v) in ("1", "2", "3", "4", "5")

    for a in data["a"]:
        check(re.fullmatch(r"A[0-9]{1,12}", a["id"]))
        check(a.get("type") in ("Primario", "Soporte") and "deps" in a)
        check(not a["deps"] or a["type"] == "Soporte" and set(a["deps"]) <= primary)
        check(all(level(a.get(k)) for k in "CID"))
    for r in data["r"]:
        check(re.fullmatch(r"R[0-9]{1,12}", r["id"]))
        check(r.get("asset") in assets and "ids" in r and set(r["ids"]) <= controls)
        check(level(r.get("p")) and level(r.get("c")))
        check(
            (not r.get("u") and not r.get("v"))
            or (level(r.get("u")) and level(r.get("v")))
        )
        check(r.get("status") in ("Pendiente", "En curso", "Completado"))

    for plan in data["drp"]:
        check(re.fullmatch(r"D[0-9]{1,12}", plan["id"]))
        check(all(type(v) is str for v in plan.values()))
        check(plan.get("asset") in assets and plan.get("owner", "").strip())
        check(
            not plan.get("risk")
            or any(
                r["id"] == plan["risk"] and r["asset"] == plan["asset"]
                for r in data["r"]
            )
        )
        for i in range(3):
            check(not plan.get(f"ctrl{i}") or plan[f"ctrl{i}"] in controls)
        try:
            for key in ["rpo", "rto", "mtd"]:
                check(0 <= float(plan[key]) < 1e8)
            check(float(plan["mtd"]) >= float(plan["rto"]))
            dates = [
                plan.get(k)
                for k in ("backup", "start", "detect", "declare", "restore", "end")
            ]
            for value in dates:
                if value:
                    datetime.strptime(value, "%Y-%m-%dT%H:%M")
            check(sorted(filter(None, dates)) == list(filter(None, dates)))
            if plan.get("tests") or plan.get("passed"):
                check(0 <= int(plan["passed"]) <= int(plan["tests"]))
            if plan.get("period") or plan.get("outages"):
                period = float(plan["period"])
                outages = [
                    float(n.replace(",", "."))
                    for n in plan["outages"].split(";")
                    if n.strip()
                ]
                check(
                    0 < period < 1e8
                    and all(n > 0 for n in outages)
                    and sum(outages) <= period
                )
        except (KeyError, ValueError):
            abort(422)

    for incident in data["incidents"]:
        validate_incident(incident, assets, data["r"], data["drp"])


def validate_incident(item, assets, risks, plans):
    check(all(isinstance(v, str) for v in item.values()))
    check(re.fullmatch(r"INC-[0-9]{1,12}", item["id"]))
    check(item.get("owner", "").strip() and item.get("impact", "").strip())
    check(item.get("severity") in ("Baja", "Media", "Alta", "Crítica"))
    status = item.get("status")
    check(status in ("Registrado", "En análisis", "Contenido", "Recuperado", "Cerrado"))
    check(item.get("asset") in assets)
    for key, records in (("risk", risks), ("plan", plans)):
        if item.get(key):
            check(
                any(
                    r["id"] == item[key] and r["asset"] == item["asset"]
                    for r in records
                )
            )
    check(item.get("detect"))
    if status == "Contenido":
        check(item.get("contained"))
    if status in ("Recuperado", "Cerrado"):
        check(item.get("restored"))
    if status == "Cerrado":
        check(
            item.get("closed")
            and item.get("actions", "").strip()
            and item.get("lessons", "").strip()
        )
    else:
        check(not item.get("closed"))
    dates = [
        item[k]
        for k in ("start", "detect", "contained", "restored", "closed")
        if item.get(k)
    ]
    try:
        moments = [datetime.strptime(t, "%Y-%m-%dT%H:%M") for t in dates]
    except ValueError:
        abort(422)
    check(moments == sorted(moments))


def current(conn):
    data = {"org": conn.execute("SELECT nombre FROM organizacion").fetchone()[0]}
    for k, table in tables.items():
        data[k] = [
            json.loads(r[0])
            for r in conn.execute(f"SELECT ficha FROM {table} ORDER BY rowid")
        ]
    return data


def store(conn, data, previous=None):
    changes = []
    if not previous:
        changes.append("Carga inicial del caso")
    else:
        if data["org"] != previous["org"]:
            changes.append("Cambio de organización")
        for k, name in tables.items():
            old, new = ({x["id"]: x for x in source[k]} for source in (previous, data))
            for verb, ids in (
                ("Alta", new.keys() - old.keys()),
                ("Eliminación", old.keys() - new.keys()),
                ("Edición", [i for i in old.keys() & new.keys() if old[i] != new[i]]),
            ):
                if ids:
                    changes.append(f"{verb} de {name} · " + ", ".join(sorted(ids)))
    if not changes:
        return
    conn.execute("DELETE FROM organizacion")
    conn.execute("INSERT INTO organizacion VALUES (?)", (data["org"],))
    for table in reversed(tables.values()):
        conn.execute(f"DELETE FROM {table}")
    for k, table in tables.items():
        conn.executemany(
            f"INSERT INTO {table}(ficha) VALUES (?)",
            [(json.dumps(x, ensure_ascii=False),) for x in data[k]],
        )
    conn.execute("INSERT INTO historial(cambio) VALUES (?)", (" / ".join(changes),))


def revision(conn):
    return conn.execute("SELECT max(version) FROM historial").fetchone()[0]


with app.app_context(), db() as conn:
    first_incidents = not conn.execute(
        "SELECT 1 FROM sqlite_master WHERE name='incidentes'"
    ).fetchone()
    conn.executescript("""
    CREATE TABLE IF NOT EXISTS organizacion(nombre TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS activos(
        ficha TEXT NOT NULL, id TEXT AS (ficha->>'id') UNIQUE,
        nombre TEXT AS (ficha->>'name'), propietario TEXT AS (ficha->>'owner'));
    CREATE TABLE IF NOT EXISTS riesgos(
        ficha TEXT NOT NULL, id TEXT AS (ficha->>'id') UNIQUE,
        evento TEXT AS (ficha->>'name'),
        activo TEXT AS (ficha->>'asset') REFERENCES activos(id),
        inherente INTEGER AS ((ficha->>'p')*(ficha->>'c')),
        residual INTEGER AS (NULLIF(ficha->>'u','')*(ficha->>'v')));
    CREATE TABLE IF NOT EXISTS controles(
        ficha TEXT NOT NULL, id TEXT AS (ficha->>'id') UNIQUE,
        nombre TEXT AS (ficha->>'name'), estado TEXT AS (ficha->>'status'));
    CREATE TABLE IF NOT EXISTS planes(
        ficha TEXT NOT NULL, id TEXT AS (ficha->>'id') UNIQUE,
        nombre TEXT AS (ficha->>'name'), activo TEXT AS (ficha->>'asset') REFERENCES activos(id),
        riesgo TEXT AS (NULLIF(ficha->>'risk','')) REFERENCES riesgos(id));
    CREATE TABLE IF NOT EXISTS incidentes(
        ficha TEXT NOT NULL, id TEXT AS (ficha->>'id') UNIQUE,
        nombre TEXT AS (ficha->>'name'), estado TEXT AS (ficha->>'status'),
        activo TEXT AS (ficha->>'asset') REFERENCES activos(id),
        riesgo TEXT AS (NULLIF(ficha->>'risk','')) REFERENCES riesgos(id),
        plan TEXT AS (NULLIF(ficha->>'plan','')) REFERENCES planes(id));
    CREATE TABLE IF NOT EXISTS historial(
        version INTEGER PRIMARY KEY, fecha TEXT DEFAULT CURRENT_TIMESTAMP, cambio TEXT);
    """)
    conn.execute("BEGIN IMMEDIATE")
    if not revision(conn):
        validate(seed)
        store(conn, seed)
    elif first_incidents:
        # Solo completar el caso de clase si sigue intacto.
        old = current(conn)
        if old == dict(seed, incidents=[]):
            store(conn, seed, old)


@app.get("/api/example")
def example():
    return seed


@app.after_request
def headers(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.get("/")
def home():
    return send_file("index.html")


@app.route("/api/state", methods=["GET", "PUT"])
def state():
    with db() as conn:
        if request.method == "PUT":
            if (
                request.headers.get("Origin") != request.host_url.rstrip("/")
                or not request.is_json
            ):
                abort(403)
            body = request.get_json()
            check(type(body) is dict)
            validate(body.get("data"))
            conn.execute("BEGIN IMMEDIATE")
            if body.get("version") != revision(conn):
                abort(409)
            store(conn, body["data"], current(conn))
        else:
            conn.execute("BEGIN")
        history = conn.execute("SELECT * FROM historial ORDER BY version DESC LIMIT 50")
        return dict(
            version=revision(conn),
            data=current(conn),
            history=[dict(r) for r in history],
        )


@app.get("/informe.pdf")
def report():
    from report import generate

    with db() as conn:
        conn.execute("BEGIN")
        data, version = current(conn), revision(conn)
    return send_file(
        generate(data, version),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=f"Informe-SGSI-v{version}.pdf",
    )
