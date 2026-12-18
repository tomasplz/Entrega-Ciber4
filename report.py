"""Informe de la versión guardada del caso."""

from collections import Counter
from datetime import datetime, timezone
from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, Spacer, PageBreak

NAVY = "#203a56"
WIDTH = 500
BANDS = ["Bajo", "Moderado", "Alto", "Extremo"]


def band(n):
    return sum(n >= limit for limit in (5, 10, 16))


def level(n):
    return f"{n} · {BANDS[band(n)]}" if n else "Sin estimar"


def number(n):
    return f"{n:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def metrics(plan):
    for name, a, b, target in [
        ("Detección", "start", "detect", None),
        ("Reconocimiento", "detect", "declare", None),
        ("RPA", "backup", "start", "rpo"),
        ("RTA", "start", "restore", "rto"),
        ("WRT", "restore", "end", None),
        ("Interrupción total", "start", "end", "mtd"),
    ]:
        goal = float(plan[target]) if target else None
        result, status = "Pendiente", "—"
        if plan.get(a) and plan.get(b):
            diff = datetime.fromisoformat(plan[b]) - datetime.fromisoformat(plan[a])
            hours = diff.total_seconds() / 3600
            result = number(hours) + " h" if hours >= 1 else number(hours * 60) + " min"
            if target:
                status = (
                    "Cumple" if hours <= goal else "+" + number(hours - goal) + " h"
                )
        yield [
            name,
            result,
            target.upper() + " " + number(goal) + " h" if target else "—",
            status,
        ]


def generate(data, version):
    stream = BytesIO()
    doc = SimpleDocTemplate(
        stream,
        pagesize=A4,
        leftMargin=41,
        rightMargin=41,
        topMargin=60,
        bottomMargin=59,
        title="Informe de gestión de riesgos",
        author="SGSI",
    )
    story = []
    stamp = datetime.now(timezone.utc).strftime("%d/%m/%Y · %H:%M UTC")

    def frame(c, doc):
        c.setFillColor(colors.HexColor(NAVY))
        c.setFont("Helvetica-Bold", 10)
        c.drawString(48, 804, "SGSI   /   Seguridad de la información")
        c.setFont("Helvetica", 9)
        c.drawRightString(547, 804, f"Versión {version}   ·   {stamp}")
        c.setStrokeColor(colors.HexColor("#bccbd8"))
        c.line(48, 795, 547, 795)
        c.line(48, 46, 547, 46)
        c.drawString(48, 30, "Uso académico   /   Datos de simulación")
        c.drawRightString(547, 30, f"Página {doc.page}")

    def para(text, size=10, bold=False, color=NAVY):
        style = ParagraphStyle(
            "cell",
            fontName="Helvetica-Bold" if bold else "Helvetica",
            fontSize=size,
            leading=size * 1.3,
            textColor=colors.HexColor(color),
        )
        return Paragraph(
            escape(str(text if text not in ("", None) else "—")).replace("\n", "<br/>"),
            style,
        )

    def line(text, size=10, bold=False):
        story.extend([para(text, size, bold), Spacer(1, 9)])

    def heading(title):
        if story:
            story.append(PageBreak())
        line(title, 21, True)
        line(data["org"], 12, True)

    def grid(cols, rows, widths, extra=()):
        if not rows:
            line("Sin registros.")
            return
        cells = [[para(t, 9, True, "#ffffff") for t in cols]]
        cells.extend([[para(v, 9) for v in row] for row in rows])
        style = [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(NAVY)),
            (
                "ROWBACKGROUNDS",
                (0, 1),
                (-1, -1),
                [colors.HexColor("#edf3f8"), colors.white],
            ),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            *extra,
        ]
        story.extend(
            [
                Table(
                    cells,
                    colWidths=[WIDTH * w / sum(widths) for w in widths],
                    repeatRows=1,
                    splitInRow=1,
                    style=style,
                ),
                Spacer(1, 13),
            ]
        )

    assets = {a["id"]: a for a in data["a"]}
    score = lambda r: int(r["p"]) * int(r["c"])
    risks = sorted(data["r"], key=score, reverse=True)
    cases = data["incidents"]
    controls = data["c"]
    counts = Counter((int(r["p"]), int(r["c"])) for r in risks)
    heading("Informe de gestión de riesgos")
    grid(
        ["Activos", "Riesgos", "Incidentes sin cerrar", "Planes DRP"],
        [
            [
                len(assets),
                len(risks),
                sum(x["status"] != "Cerrado" for x in cases),
                len(data["drp"]),
            ]
        ],
        [1, 1, 1.6, 1],
    )
    line("Matriz de riesgo inherente", 14, True)
    line(
        "Cada celda indica la cantidad de escenarios. La probabilidad se lee por filas y la consecuencia por columnas."
    )
    paint = []
    matrix = []
    for p in range(5, 0, -1):
        matrix.append([f"P = {p}"] + [counts[p, c] or "—" for c in range(1, 6)])
        for c in range(1, 6):
            tone = ["#d4efe5", "#fff0bc", "#ffdbbd", "#ffcdd0"][band(p * c)]
            paint.append(("BACKGROUND", (c, 6 - p), (c, 6 - p), colors.HexColor(tone)))
    grid(["P × C", "C = 1", "C = 2", "C = 3", "C = 4", "C = 5"], matrix, [1] * 6, paint)
    line("Bajo 1–4     /     Moderado 5–9     /     Alto 10–15     /     Extremo 16–25")
    line("Escenarios con mayor puntaje", 14, True)
    grid(
        ["ID", "Escenario", "Nivel", "Responsable"],
        [[r["id"], r["name"], level(score(r)), r.get("owner")] for r in risks[:5]],
        [42, 208, 98, 152],
    )
    line(
        f"Riesgos sin fuente externa registrada: {sum(not r.get('reference') for r in risks)} de {len(risks)}."
    )
    line("Alcance y limitaciones", 13, True)
    line(
        "Aplicación local para ejercicios con datos ficticios. No incluye autenticación, permisos por rol, cifrado de la base ni respaldos automáticos. No debe usarse con datos reales o confidenciales."
    )

    heading("Inventario de activos")
    line(
        "C = confidencialidad, I = integridad y D = disponibilidad. Cada dimensión toma el mayor valor entre el activo y los primarios que sostiene."
    )
    rows = []
    for a in assets.values():
        values = [
            max([int(a[k])] + [int(assets[i][k]) for i in a["deps"]]) for k in "CID"
        ]
        rows.append(
            [
                a["id"],
                a["name"],
                a["type"],
                a.get("owner"),
                *values,
                ", ".join(a["deps"]),
            ]
        )
    grid(
        ["ID", "Activo", "Tipo", "Dueño", "C", "I", "D", "Sostiene"],
        rows,
        [36, 140, 65, 110, 26, 26, 26, 71],
    )

    heading("Riesgos y tratamientos")
    line(
        "El riesgo residual se calcula solo cuando se han registrado ambas estimaciones posteriores al tratamiento."
    )
    grid(
        ["ID", "Activo", "Escenario", "P × C", "Inherente", "Residual", "Estado"],
        [
            [
                r["id"],
                r["asset"],
                r["name"],
                f"{r['p']} × {r['c']}",
                level(score(r)),
                level(int(r.get("u") or 0) * int(r.get("v") or 0)),
                r["status"],
            ]
            for r in risks
        ],
        [34, 42, 124, 42, 85, 85, 88],
    )
    line("Acciones registradas", 14, True)
    grid(
        ["ID", "Controles", "Acción", "Plazo"],
        [
            [r["id"], ", ".join(r["ids"]), r.get("plan"), r.get("date")]
            for r in risks
            if r.get("plan") or r["ids"] or r.get("date")
        ],
        [38, 90, 290, 82],
    )

    heading("Controles e incidentes")
    tally = Counter(c["status"] for c in controls)
    line("Declaración de aplicabilidad (SoA)", 14, True)
    states = ["Implementado", "Parcial", "No implementado", "No aplica", "Sin evaluar"]
    grid(states, [[tally[k] for k in states]], [1, 0.7, 1.3, 0.8, 1])
    line("Controles vinculados a riesgos o evaluados en la SoA", 12, True)
    rows = []
    for c in controls:
        linked = [r["id"] for r in risks if c["id"] in r["ids"]]
        if linked or c["status"] != "Sin evaluar":
            rows.append([c["id"], c["name"], ", ".join(linked), c["status"]])
    grid(["ID", "Control", "Riesgos", "Estado"], rows, [46, 248, 92, 114])
    line("Registro de incidentes", 14, True)
    grid(
        ["ID", "Incidente", "Activo", "Detección", "Severidad", "Estado", "DRP"],
        [
            [
                x["id"],
                x["name"],
                x["asset"],
                x["detect"].replace("T", " "),
                x["severity"],
                x["status"],
                x.get("plan"),
            ]
            for x in cases
        ],
        [58, 136, 45, 82, 62, 77, 40],
    )

    if not data["drp"]:
        line("No se han registrado planes de recuperación.")
    for plan in data["drp"]:
        heading("Plan de recuperación · " + plan["id"])
        line(plan["name"], 14, True)
        line(f"Activo {plan['asset']}   /   Responsable: {plan['owner']}")
        grid(
            ["Indicador", "Tiempo real", "Objetivo", "Cumplimiento o exceso"],
            list(metrics(plan)),
            [143, 95, 105, 157],
        )
        line("Cronología del ejercicio", 12, True)
        grid(
            ["Copia restaurada", "Inicio", "Restauración técnica", "Operación normal"],
            [
                [
                    plan.get(k, "").replace("T", " ")
                    for k in ["backup", "start", "restore", "end"]
                ]
            ],
            [1] * 4,
        )
        line("Continuidad mínima (MBCO)", 12, True)
        line(plan.get("mbco"))
        line(plan.get("facts"))
        if plan.get("period"):
            period = float(plan["period"])
            outages = [
                float(v.replace(",", "."))
                for v in plan["outages"].split(";")
                if v.strip()
            ]
            up = period - sum(outages)
            line("Disponibilidad · " + plan.get("link", ""), 12, True)
            mean = lambda n: (
                number(n / len(outages)) + " h" if outages else "Sin fallas"
            )
            grid(
                ["Período", "Fallas", "MTTR", "MTBF", "Disponibilidad"],
                [
                    [
                        number(period) + " h",
                        len(outages),
                        mean(sum(outages)),
                        mean(up),
                        number(100 * up / period) + " %",
                    ]
                ],
                [1] * 5,
            )
    doc.build(story, onFirstPage=frame, onLaterPages=frame)
    stream.seek(0)
    return stream
