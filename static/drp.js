const milestones = {
  backup: "Última copia íntegra restaurada",
  start: "Inicio real de la interrupción",
  detect: "Detección",
  declare: "Declaración del desastre",
  restore: "Restauración técnica",
  end: "Retorno a operación normal",
};
const hours = (n) =>
  n == null
    ? "Pendiente"
    : n.toLocaleString("es-CL", { maximumFractionDigits: 3 }) + " h";
const drpMetrics = [
  ["Detección", "start", "detect"],
  ["Reconocimiento", "detect", "declare"],
  ["RPA · Antigüedad de los datos", "backup", "start", "rpo"],
  ["RTA · Recuperación técnica", "start", "restore", "rto"],
  ["WRT · Puesta a punto", "restore", "end"],
  ["Interrupción total", "start", "end", "mtd"],
];
function measures(x) {
  return drpMetrics.map(([label, a, b, k]) => {
    const n =
      x[a] && x[b]
        ? (Date.parse(x[b] + "Z") - Date.parse(x[a] + "Z")) / 3600000
        : null;
    const goal = k ? k.toUpperCase() + " · " + hours(+x[k]) : "Sin objetivo";
    const result = !k
      ? "—"
      : n == null
        ? "Pendiente"
        : n <= +x[k]
          ? "Cumple"
          : "Exceso de " + hours(n - x[k]);
    const date = (t) => (x[t] ? x[t].replace("T", " ") : milestones[t]);
    return [
      label,
      date(a) + " → " + date(b),
      n != null && n > 0 && n < 1 ? Math.round(n * 60) + " min" : hours(n),
      goal,
      result,
    ];
  });
}
function availability(x) {
  if (!x.period) return [];
  const n = +x.period,
    items = (x.outages || "")
      .split(";")
      .filter((t) => t.trim())
      .map((t) => Number(t.replace(",", "."))),
    count = items.length;
  const down = +items.reduce((a, b) => a + b, 0).toFixed(9),
    up = n - down;
  return [
    [
      "MTTR",
      count ? "(" + items.join(" + ") + ") / " + count : "Sin fallas",
      count ? hours(down / count) : "No aplica",
    ],
    [
      "MTBF",
      count ? "(" + n + " − " + down + ") / " + count : "Sin fallas",
      count ? hours(up / count) : "No estimable",
    ],
    [
      "Disponibilidad",
      "(" + n + " − " + down + ") / " + n + " × 100",
      ((up / n) * 100).toFixed(2).replace(".", ",") + " %",
    ],
  ];
}
function reportTable(head, rows) {
  return (
    '<div class=scroll style="margin:10px 0"><table><thead><tr>' +
    head.map((t) => "<th>" + esc(t) + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          '<tr style="cursor:default">' +
          row.map((t) => "<td>" + esc(t) + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
let selectedPlan = "";
function showDRP() {
  let x = d.drp.find((t) => t.id === selectedPlan) || d.drp[0];
  view.innerHTML =
    '<div class="row toolbar"><select aria-label="Plan" style="max-width:100%" onchange="selectedPlan=this.value;showDRP()">' +
    opts(
      d.drp.map((t) => [t.id, t.name]),
      x?.id,
    ) +
    '</select><button class=primary onclick="editDRP()">Nuevo plan</button></div>';
  if (!x) {
    view.innerHTML +=
      "<section>Registra un activo y crea su plan de recuperación. Puedes añadir la cronología cuando realices un ejercicio o registres un incidente.</section>";
    return;
  }
  selectedPlan = x.id;
  const text = (t, v) =>
    v
      ? '<p style="margin:12px 0;white-space:pre-wrap;overflow-wrap:anywhere"><b>' +
        t +
        "</b> · " +
        esc(v) +
        "</p>"
      : "";
  let tests = +x.tests
    ? x.passed +
      " / " +
      x.tests +
      " × 100 = " +
      ((100 * x.passed) / x.tests).toFixed(1).replace(".", ",") +
      " %"
    : "Sin pruebas documentadas. La tasa de éxito no se puede estimar.";
  let rows = measures(x);
  view.innerHTML +=
    "<section><div class=row><h2>" +
    esc(x.name) +
    '</h2><div><button onclick="window.print()">Imprimir</button> <button class=primary onclick="editDRP(selectedPlan)">Editar plan</button></div></div>' +
    text("Activo", asset(x.asset).name) +
    text("Riesgo", d.r.find((r) => r.id === x.risk)?.name) +
    text("Responsable", x.owner) +
    "<hr><h2>Objetivos del análisis de impacto (BIA)</h2>" +
    text("Continuidad mínima (MBCO)", x.mbco) +
    text("Capacidad instalada", x.capacity) +
    text("Pruebas exitosas", tests) +
    "<hr><h2>Recuperación y cumplimiento</h2>" +
    reportTable(
      ["Métrica", "Hitos de cálculo", "Resultado", "Objetivo", "Evaluación"],
      rows,
    ) +
    "<small>Horas locales del ejercicio, sin cambios de huso. Interrupción total = RTA + WRT. La antigüedad se mide desde la copia recuperada hasta el inicio real.</small>" +
    text("Evidencia y continuidad observada", x.facts) +
    "<hr><h2>Brechas y controles</h2>" +
    reportTable(
      ["Objetivo", "Resultado", "Control", "Causa y acción propuesta"],
      [2, 3, 5].map((j, i) => [
        rows[j][3],
        rows[j][4],
        catalog.find((c) => c[0] === x["ctrl" + i])?.join(" · ") || "Pendiente",
        x["action" + i] || "—",
      ]),
    ) +
    "<hr><h2>Disponibilidad y proveedores</h2>" +
    text("Servicio", x.link) +
    (x.period
      ? reportTable(
          ["Indicador", "Cálculo en horas", "Resultado"],
          availability(x),
        )
      : "<p>Sin período evaluado.</p>") +
    text("Compromisos SLA / OLA", x.sla) +
    "<hr><h2>Procedimiento y decisiones de crisis</h2>" +
    text("Recuperación y criterios de salida", x.steps) +
    text("Respaldos 3-2-1-1-0", x.copies) +
    text("Próximo simulacro", x.next) +
    "</section>";
}
function editDRP(id) {
  if (!d.a.length) {
    alert("Registra primero un activo.");
    go(1);
    return;
  }
  const x = d.drp.find((t) => t.id === id) || {};
  const field = (n, label, type = "text", required = false, wide = false) => {
    let attr = ' name="' + n + '" ' + (required ? "required" : "");
    let value = esc(x[n]);
    return (
      '<label class="' +
      (wide ? "full" : "") +
      '">' +
      label +
      (required ? " *" : "") +
      (Array.isArray(type)
        ? "<select" + attr + ">" + opts(type, x[n]) + "</select>"
        : type === "area"
          ? "<textarea" + attr + ">" + value + "</textarea>"
          : "<input" +
            attr +
            ' type="' +
            type +
            '" value="' +
            value +
            '" min="0" step="' +
            (type === "datetime-local"
              ? 60
              : ["tests", "passed"].includes(n)
                ? 1
                : "any") +
            '">') +
      "</label>"
    );
  };
  const area = (n, t) => field(n, t, "area", false, true),
    title = (t) => "<h2 class=full>" + t + "</h2>";
  dlg.innerHTML =
    "<div class=row><h2>" +
    (id ? "Editar plan" : "Nuevo plan") +
    '</h2><button class=link onclick="dlg.close()">Cerrar</button></div><form><div class=form>' +
    field("name", "Nombre del plan", "text", true) +
    field("owner", "Responsable", "text", true) +
    field(
      "asset",
      "Activo",
      d.a.map((a) => [a.id, a.name]),
      true,
    ) +
    field("risk", "Riesgo vinculado", []) +
    title("Objetivos del BIA") +
    field("rpo", "RPO · Pérdida máxima (h)", "number", true) +
    field("rto", "RTO · Recuperación técnica (h)", "number", true) +
    field("mtd", "MTD · Interrupción máxima (h)", "number", true) +
    field("next", "Próximo simulacro", "date") +
    area("mbco", "MBCO · Operación mínima") +
    area("capacity", "Capacidad instalada y evidencia") +
    field("tests", "Pruebas realizadas", "number") +
    field("passed", "Pruebas exitosas", "number") +
    title("Cronología del incidente o simulacro") +
    Object.entries(milestones)
      .map(([n, t]) => field(n, t, "datetime-local"))
      .join("") +
    area("facts", "Evidencia y cumplimiento del MBCO") +
    title("Brechas y controles") +
    ["RPO", "RTO", "MTD"]
      .map(
        (t, i) =>
          field("ctrl" + i, "Control asociado al " + t, [
            "",
            ...catalog.map((c) => [c[0], c.join(" · ")]),
          ]) + field("action" + i, "Causa y acción propuesta", "area"),
      )
      .join("") +
    title("Disponibilidad y proveedores") +
    field("link", "Servicio evaluado") +
    field("period", "Período en horas", "number") +
    field(
      "outages",
      "Horas por falla separadas por punto y coma (ej. 2;5;5). Vacío equivale a cero fallas.",
      "text",
      false,
      true,
    ) +
    area("sla", "Compromisos SLA / OLA") +
    title("Procedimiento y decisiones de crisis") +
    area(
      "steps",
      "Activación, responsables, recuperación y criterios de salida",
    ) +
    area(
      "copies",
      "3 copias, 2 medios, 1 externa, 1 aislada o inmutable y 0 errores verificados",
    ) +
    "</div><div class=row>" +
    (id
      ? "<button type=button class=danger id=removeDRP>Eliminar plan</button>"
      : "") +
    '<button type=button onclick="dlg.close()">Cancelar</button><button class=primary>Guardar plan</button></div></form>';
  const form = $("form"),
    fields = form.elements;
  function risks() {
    fields.risk.innerHTML = opts(
      [
        "",
        ...d.r
          .filter((r) => r.asset === fields.asset.value)
          .map((r) => [r.id, r.name]),
      ],
      x.risk,
      "Sin vincular",
    );
  }
  fields.asset.onchange = risks;
  risks();
  if (id)
    $("#removeDRP").onclick = () => {
      if (d.incidents.some((t) => t.plan === id))
        return alert("Desvincula el incidente antes de eliminar el plan.");
      if (confirm("¿Eliminar este plan?")) {
        d.drp = d.drp.filter((t) => t.id !== id);
        save();
      }
    };
  form.onsubmit = (e) => {
    e.preventDefault();
    let z = Object.fromEntries(new FormData(form)),
      times = Object.keys(milestones)
        .map((k) => z[k])
        .filter(Boolean);
    if (times.some((t, i) => i && t < times[i - 1]))
      return alert(
        "Revisa el orden de las fechas desde la copia hasta el retorno a operación normal.",
      );
    if (+z.rto > +z.mtd) return alert("El RTO no puede superar el MTD.");
    if (!!z.tests !== !!z.passed || +z.passed > +z.tests)
      return alert("Revisa ambas cantidades de pruebas.");
    let items = z.outages
      .split(";")
      .filter((t) => t.trim())
      .map((t) => Number(t.replace(",", ".")));
    if (
      (z.period && +z.period <= 0) ||
      items.some((v) => !(v > 0)) ||
      items.reduce((a, b) => a + b, 0) > +z.period
    )
      return alert("Revisa el período y las duraciones de las fallas.");
    z.id = id || "D" + (1 + Math.max(0, ...d.drp.map((t) => +t.id.slice(1))));
    if (d.incidents.some((t) => t.plan === id && t.asset !== z.asset))
      return alert(
        "Desvincula primero el incidente antes de cambiar de activo.",
      );
    if (id) Object.assign(x, z);
    else d.drp.push(z);
    selectedPlan = z.id;
    save();
  };
  dlg.showModal();
  dlg.scrollTop = 0;
}
