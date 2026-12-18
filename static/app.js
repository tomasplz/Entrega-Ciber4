let catalog, exampleData;
const paths = [
  "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  "M12 2l10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10M7 4.5l10 5",
  "M12 3L1.5 21h21zM12 9v5m0 3v.2",
  "M5 4h14v18H5zM9 2h6v4H9zM8 13l3 3 5-6",
  "M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6",
  "M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15",
  "M3 15v5h18v-5M12 3v13m-5-5 5 5 5-5",
  "M5 12h14M12 5v14",
  "M5 12h14m-6-6 6 6-6 6",
  "M9 6l6 6-6 6",
  "M5 5l14 14M19 5L5 19",
];
const icon = (i) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[i] +
  '"/></svg>';
const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;")
      .replaceAll(">", "&gt;");
const titles = [
    "Panel general",
    "Activos",
    "Riesgos",
    "Tratamientos",
    "Controles SoA",
    "Metodología",
    "Datos y exportación",
    "Plan DRP",
    "Incidentes",
  ],
  bands = ["Bajo", "Moderado", "Alto", "Extremo"],
  colors = ["#36b894", "#f3be41", "#fa893f", "#ec5364"],
  bg = ["#cff3e6", "#ffedb4", "#ffd8b7", "#ffc7cd"],
  fg = ["#09644e", "#795400", "#983c08", "#a21d32"],
  band = (n) => (n < 5 ? 0 : n < 10 ? 1 : n < 16 ? 2 : 3),
  style = (i) => "background:" + bg[i] + ";color:" + fg[i],
  tag = (n) =>
    '<span class=tag style="' +
    style(band(n)) +
    '">' +
    n +
    " · " +
    bands[band(n)] +
    "</span>",
  decision = [
    "Puede retenerlo el dueño del riesgo.",
    "Retener con seguimiento e informar al comité por medio del dueño.",
    "Debe tratarse. Solo gerencia general puede autorizar retención excepcional por escrito.",
    "Inaceptable. Tratamiento inmediato. Nadie puede aceptarlo.",
  ];
function blank() {
  return {
    org: "Mi organización",
    a: [],
    r: [],
    drp: [],
    incidents: [],
    c: catalog.map(([id, name]) => ({ id, name, status: "Sin evaluar" })),
  };
}
function demo() {
  return structuredClone(exampleData);
}
let version,
  historyRows = [],
  saved,
  busy = false;
let d,
  page = location.hash === "#datos" ? 6 : location.hash === "#incidentes" ? 8 : 0,
  filter = "",
  query = "",
  res = false;

const asset = (id) => d.a.find((a) => a.id === id),
  score = (r) => +r.p * r.c,
  left = (r) => +r.u * r.v,
  levels = (a) =>
    ["C", "I", "D"].map((k) =>
      Math.max(+a[k], ...a.deps.map((id) => +asset(id)[k])),
    );
function applyState(result) {
  version = result.version;
  historyRows = result.history;
  d = result.data;
  saved = structuredClone(d);
}
async function load() {
  try {
    exampleData = await (await fetch("/api/example")).json();
    catalog = exampleData.c.map(({ id, name }) => [id, name]);
    let response = await fetch("/api/state");
    if (!response.ok) throw Error();
    applyState(await response.json());
    render();
  } catch {
    app.innerHTML =
      "<h2>Servidor no disponible</h2><p>Comprueba que Docker esté iniciado y vuelve a cargar la página.</p>";
  }
}
async function save() {
  if (busy) return;
  busy = true;
  document.body.inert = true;
  try {
    let response = await fetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version, data: d }),
    });
    if (!response.ok) throw Error(response.status);
    applyState(await response.json());
    dlg.close();
    go(page);
  } catch (e) {
    d = structuredClone(saved);
    alert(
      e.message === "409"
        ? "Otra pestaña modificó los datos. Copia tus cambios y recarga antes de editar nuevamente."
        : e.message === "422"
          ? "Datos inválidos. Revisa los nombres, campos y valores de la ficha."
          : "No se pudo confirmar el guardado. Comprueba la conexión y recarga.",
    );
  } finally {
    document.body.inert = false;
    busy = false;
  }
}
function go(i, f = "") {
  page = i;
  filter = f;
  query = "";
  render();
  window.scrollTo(0, 0);
}
function render() {
  nav.innerHTML =
    "<div class=brand>Gestión de activos y análisis de riesgos</div>" +
    [0, 1, 2, 3, 4, 8, 7, 5, 6]
      .map(
        (i) =>
          '<button class="' +
          (i === page ? "active" : "") +
          '" onclick="go(' +
          i +
          ')">' +
          icon(i) +
          titles[i] +
          "</button>",
      )
      .join("") +
    '<div style="flex:1"></div><div class=org>' +
    esc(d.org) +
    "<small>SGSI · SQLite · v" +
    version +
    "</small></div>";
  app.innerHTML =
    "<div class=row><div><h1>" +
    titles[page] +
    "</h1><p>" +
    [
      esc(d.org) + " · Seguridad de la información",
      "Inventario y valoración por dimensión",
      "Escenarios y evaluación del riesgo inherente",
      "Plan de acción y riesgo residual estimado",
      "Declaración de aplicabilidad · 93 controles",
      "Criterios del taller de Clínica Altovalle",
      "Base de datos SQLite · Servidor local",
      "Recuperación ante desastres · Actividad 6",
      "Registro, respuesta y cierre de incidentes",
    ][page] +
    "</p></div>" +
    (page < 3
      ? '<button class=primary onclick="edit(' +
        (page === 1 ? 1 : 2) +
        ')">' +
        icon(7) +
        (page === 1 ? "Nuevo activo" : "Nuevo riesgo") +
        "</button>"
      : "") +
    "</div><div id=view></div>";
  if (!page) dashboard();
  else if (page < 5) {
    let options =
      page === 1
        ? ["Primario", "Soporte"]
        : page === 4
          ? states
          : page === 3
            ? progress
            : bands;
    view.innerHTML =
      '<div class="row toolbar"><input placeholder="Buscar por nombre o identificador" oninput="query=this.value;list()"><select aria-label="Filtro" onchange="filter=this.value;list()">' +
      opts(
        [
          "",
          ...options,
          ...(filter && !options.includes(filter) ? [filter] : []),
        ],
        filter,
        "Todos",
      ) +
      "</select></div><section id=listing></section>";
    list();
  } else if (page === 7) showDRP();
  else if (page === 8) showIncidents();
  else info();
}
const states = [
    "Sin evaluar",
    "No implementado",
    "Parcial",
    "Implementado",
    "No aplica",
  ],
  progress = ["Pendiente", "En curso", "Completado"],
  nums = [1, 2, 3, 4, 5];
const opts = (arr, val, empty = "Seleccionar") =>
  arr
    .map((item) => {
      let [v, t] = Array.isArray(item) ? item : [item, item || empty];
      return (
        '<option value="' +
        esc(v) +
        '" ' +
        ([val].flat().map(String).includes(String(v)) ? "selected" : "") +
        ">" +
        esc(t) +
        "</option>"
      );
    })
    .join("");
const sorted = () => [...d.r].sort((a, b) => score(b) - score(a));
function dashboard() {
  let rs = res ? d.r.filter(left) : d.r,
    n = rs.length,
    metric = res ? left : score,
    start = 0,
    legend = "",
    segments = [];
  for (let i of [3, 2, 1, 0]) {
    let count = rs.filter((r) => band(metric(r)) === i).length,
      end = start + (count / (n || 1)) * 100;
    segments.push(colors[i] + " " + start + "% " + end + "%");
    start = end;
    legend +=
      "<button class=row onclick=\"go(2,'" +
      (res ? "Residual · " : "") +
      bands[i] +
      '\')"><span><i class=dot style="background:' +
      colors[i] +
      '"></i>' +
      bands[i] +
      "</span><b>" +
      count +
      "</b></button>";
  }
  let grid = "<div class=vertical>Probabilidad</div>";
  for (let p of [...nums].reverse()) {
    grid += "<div>" + p + "</div>";
    for (let c of nums) {
      let count = rs.filter(
        (r) => +(res ? r.u : r.p) === p && +(res ? r.v : r.c) === c,
      ).length;
      grid +=
        '<button style="' +
        style(band(p * c)) +
        '" title="P ' +
        p +
        " × C " +
        c +
        " = " +
        p * c +
        " · " +
        count +
        ' riesgos" onclick="go(2,\'' +
        (res ? "Residual · " : "") +
        "P" +
        p +
        " × C" +
        c +
        "')\">" +
        (count || "") +
        "</button>";
    }
  }
  view.innerHTML =
    "<div class=cards>" +
    [
      ["Activos registrados", d.a.length, 1, "#e5f0ff", "#2868c9"],
      ["Riesgos evaluados", d.r.length, 2, "#f0ebff", "#7650cb"],
      [
        "Riesgos extremos",
        d.r.filter((r) => score(r) >= 16).length,
        2,
        "#ffe8eb",
        "#d83950",
      ],
      [
        "En tratamiento",
        d.r.filter((r) => r.status === "En curso").length,
        3,
        "#dbf6ef",
        "#078372",
      ],
    ]
      .map(
        ([t, v, i, b, f], j) =>
          '<section class=stat><span class=square style="background:' +
          b +
          ";color:" +
          f +
          '">' +
          icon(i) +
          "</span><div>" +
          t +
          "<b>" +
          v +
          "</b></div></section>",
      )
      .join("") +
    '</div><div class=pair><section><div class=row><h2>Matriz de riesgos</h2><select aria-label="Tipo de riesgo" style="font-size:12px;padding:6px" onchange="res=!!this.selectedIndex;dashboard()">' +
    opts(["Inherente", "Residual"], res ? "Residual" : "Inherente") +
    "</select></div><div class=matrix>" +
    grid +
    '<div style="grid-column:span 2"></div>' +
    nums.map((i) => "<div>" + i + "</div>").join("") +
    '<div style="grid-column:3/8">Consecuencia</div></div></section><section><h2>Distribución por nivel</h2><div class=ring style="background:' +
    (n ? "conic-gradient(" + segments + ")" : "#eee") +
    '"><div class=center><b>' +
    n +
    "</b><small>" +
    (res ? "Residuales" : "Riesgos") +
    "</small></div></div><div class=legend>" +
    legend +
    '</div></section></div><section><div class=row><h2>Riesgos prioritarios</h2><button class=link onclick="go(2)">Ver todos ' +
    icon(8) +
    "</button></div>" +
    table(2, sorted().slice(0, 5)) +
    "</section>";
}
function list() {
  let rows = (page === 1 ? d.a : page === 4 ? d.c : sorted()).filter((x) => {
    let a = asset(x.asset),
      r = filter.startsWith("Residual"),
      m = r ? left(x) : score(x),
      f = filter.replace("Residual · ", "");
    return (
      [x.id, x.name, a?.name, x.owner]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!f ||
        (page === 2
          ? m &&
            (bands[band(m)] === f ||
              "P" + (r ? x.u : x.p) + " × C" + (r ? x.v : x.c) === f)
          : f === (page === 1 ? x.type : x.status)))
    );
  });
  listing.innerHTML =
    "<h2>" + rows.length + " registros</h2>" + table(page, rows);
}
function table(i, rows) {
  if (!rows.length)
    return '<p style="margin-top:12px">Sin registros. Revisa los filtros o añade datos al inventario.</p>';
  let heads = [
    "",
    "Activo|Tipo|Dueño|C|I|D|Sostiene",
    "Escenario|Activo|P × C|Nivel inherente|Tratamiento",
    "Escenario|Responsable|Inherente|Residual|Plazo|Estado",
    "Control|Tema|Riesgos vinculados|Estado",
  ][i];
  return (
    "<div class=scroll><table><thead><tr>" +
    heads
      .split("|")
      .map((h) => "<th>" + h + "</th>")
      .join("") +
    "<th></th></tr></thead><tbody>" +
    rows
      .map((x) => {
        let status = "<span class=tag>" + esc(x.status) + "</span>",
          cells =
            i === 1
              ? [
                  esc(x.type),
                  esc(x.owner),
                  ...levels(x),
                  esc(x.deps.join(", ")) || "—",
                ]
              : i === 2
                ? [
                    esc(asset(x.asset).name),
                    x.p + " × " + x.c,
                    tag(score(x)),
                    status,
                  ]
                : i === 3
                  ? [
                      esc(x.owner),
                      tag(score(x)),
                      left(x) ? tag(left(x)) : "Sin estimar",
                      esc(x.date) || "—",
                      status,
                    ]
                  : [
                      ["Organizacional", "Personas", "Físico", "Tecnológico"][
                        +x.id[0] - 5
                      ],
                      d.r
                        .filter((r) => r.ids.includes(x.id))
                        .map((r) => r.id)
                        .join(", ") || "—",
                      status,
                    ];
        return (
          '<tr onclick="edit(' +
          i +
          ",'" +
          x.id +
          "')\"><td><b>" +
          esc(x.name) +
          "</b><small>" +
          x.id +
          (i === 2 && !x.reference ? " · Fuente pendiente" : "") +
          "</small></td>" +
          cells.map((t) => "<td>" + t + "</td>").join("") +
          '<td><button class=link aria-label="Editar ' +
          x.id +
          '">' +
          icon(9) +
          "</button></td></tr>"
        );
      })
      .join("") +
    "</tbody></table></div>"
  );
}
const collection = (i) => (i === 1 ? d.a : i === 4 ? d.c : d.r);
function edit(i, id) {
  if (i === 2 && !d.a.length) {
    alert("Primero registra el activo que quieres evaluar.");
    go(1);
    edit(1);
    return;
  }
  let arr = collection(i),
    x = arr.find((a) => a.id === id) || {},
    a = i === 1,
    k = i === 4;
  function field(n, t, kind = "", req = false, wide = false) {
    let val = x[n] ?? "",
      attrs = ' name="' + n + '" ' + (req ? "required" : "");
    return (
      '<label class="' +
      (wide ? "full" : "") +
      '">' +
      t +
      (req ? " *" : "") +
      (Array.isArray(kind)
        ? "<select " +
          attrs +
          (["deps", "ids"].includes(n) ? " multiple" : "") +
          ">" +
          opts(kind, val) +
          "</select>"
        : kind === "area"
          ? "<textarea " + attrs + ">" + esc(val) + "</textarea>"
          : "<input " +
            attrs +
            ' type="' +
            (kind || "text") +
            '" value="' +
            esc(val) +
            '">') +
      "</label>"
    );
  }
  let f = field,
    why = f(
      "why",
      "Justificación" +
        (a
          ? " de C, I y D"
          : k
            ? " de inclusión o exclusión"
            : " de P y C y fuente externa"),
      "area",
      true,
      true,
    ),
    owner = f("owner", a ? "Dueño del activo" : "Responsable", "", !k);
  let content = k
    ? '<div class="note full">' +
      id +
      " · " +
      esc(x.name) +
      "</div>" +
      f("status", "Implementación", states) +
      owner +
      why +
      f("proof", "Evidencia o referencia", "area", false, true)
    : a
      ? f("name", "Nombre", "", true) +
        f("type", "Tipo", ["Primario", "Soporte"]) +
        owner +
        f("custodian", "Custodio") +
        f("location", "Ubicación") +
        f("classification", "Clasificación", [
          "",
          "Pública",
          "Interna",
          "Confidencial",
          "Restringida",
        ]) +
        f("description", "Descripción") +
        f("legal", "Requisitos legales asociados") +
        f("review", "Última revisión", "date") +
        f("C", "Confidencialidad", nums) +
        f("I", "Integridad", nums) +
        f("D", "Disponibilidad", nums) +
        f(
          "deps",
          "Primarios que sostiene · Ctrl o ⌘ para seleccionar varios",
          d.a
            .filter((y) => y.type === "Primario" && y.id !== id)
            .map((y) => [y.id, y.id + " · " + y.name]),
          false,
          true,
        ) +
        '<div class="note full" id=calc></div>' +
        why
      : f("name", "Evento o escenario", "", true) +
        f(
          "asset",
          "Activo afectado",
          d.a.map((y) => [y.id, y.name]),
          true,
        ) +
        f("focus", "Enfoque", ["Activos", "Eventos"]) +
        owner +
        f("source", "Fuente de amenaza", "", true) +
        f("weak", "Vulnerabilidad", "", true) +
        f(
          "effect",
          "Consecuencia y activo primario afectado",
          "area",
          true,
          true,
        ) +
        f("p", "Probabilidad", nums, true) +
        f("c", "Consecuencia máxima", nums, true) +
        f(
          "reference",
          "Fuente externa de probabilidad (referencia o enlace)",
          "text",
          false,
          true,
        ) +
        '<div class="note full" id=calc></div>' +
        why +
        "<h2 class=full>Tratamiento</h2>" +
        f("strategy", "Estrategia", [
          "Modificar",
          "Evitar",
          "Compartir",
          "Retener",
        ]) +
        f("status", "Estado", progress) +
        f(
          "ids",
          "Controles · Ctrl o ⌘ para seleccionar varios",
          catalog.map(([v, t]) => [v, v + " · " + t]),
          false,
          true,
        ) +
        f(
          "plan",
          "Acciones y efecto de cada control sobre P, C y las dimensiones",
          "area",
          false,
          true,
        ) +
        f("date", "Plazo", "date") +
        f("approver", "Decisión y quién la toma") +
        f("u", "Probabilidad residual", ["", ...nums]) +
        f("v", "Consecuencia residual", ["", ...nums]) +
        '<div class="note full" id=remaining></div>';
  dlg.innerHTML =
    "<div class=row><h2>" +
    (id ? "Editar " + id : a ? "Nuevo activo" : "Nuevo riesgo") +
    '</h2><button class=link onclick="dlg.close()" aria-label=Cerrar>' +
    icon(10) +
    "</button></div><form><div class=form>" +
    content +
    "</div><div class=row>" +
    (id && !k
      ? "<button type=button class=danger id=del>Eliminar</button>"
      : "") +
    '<button type=button onclick="dlg.close()">Cancelar</button><button class=primary>Guardar</button></div></form>';
  let form = $("form"),
    data = () => {
      let fd = new FormData(form),
        z = Object.fromEntries(fd);
      if (!k) for (let n of a ? ["deps"] : ["ids"]) z[n] = fd.getAll(n);
      return z;
    };
  form.oninput = () => {
    let z = data();
    if (a) {
      let support = z.type === "Soporte";
      form.elements.deps.parentNode.hidden = !support;
      if (!support) z.deps = [];
      calc.innerHTML = "Valor efectivo C / I / D · " + levels(z).join(" / ");
    } else if (!k) {
      calc.innerHTML = "Riesgo inherente · " + tag(score(z));
      remaining.innerHTML = left(z)
        ? tag(left(z)) + " " + decision[band(left(z))]
        : "Completa ambos valores para estimar el riesgo residual.";
    }
  };
  form.oninput();
  let used = () => a && d.a.some((y) => y.deps.includes(id));
  if ($("#del"))
    del.onclick = () => {
      if (d.incidents.some((t) => t.asset === id || t.risk === id))
        return alert("Desvincula el incidente antes de eliminar.");
      if (d.drp.some((t) => t.asset === id || t.risk === id))
        return alert("Reasigna el plan DRP vinculado antes de eliminar.");
      if (used() || (a && d.r.some((y) => y.asset === id)))
        return alert(
          "Reasigna primero las dependencias y riesgos de este activo.",
        );
      if (confirm("¿Eliminar " + id + "?")) {
        arr.splice(arr.indexOf(x), 1);
        save();
      }
    };
  form.onsubmit = (e) => {
    e.preventDefault();
    let z = data();
    if (a && z.type === "Primario") z.deps = [];
    if (
      i === 2 &&
      [...d.incidents, ...d.drp].some(
        (t) => t.risk === id && t.asset !== z.asset,
      )
    )
      return alert(
        "Desvincula primero el riesgo de los incidentes y planes antes de cambiar de activo.",
      );
    if (used() && z.type === "Soporte")
      return alert("Desvincula primero los soportes de este activo.");
    if (!a && !k && !!z.u !== !!z.v)
      return alert("Completa los dos valores residuales.");
    if (!id) {
      x = {};
      x.id =
        (a ? "A" : "R") + (1 + Math.max(0, ...arr.map((y) => +y.id.slice(1))));
      arr.push(x);
    }
    Object.assign(x, z);
    save();
  };
  dlg.showModal();
  dlg.scrollTop = i === 3 ? form.scrollHeight : 0;
}
function info() {
  view.innerHTML =
    '<section style="margin-top:24px"><article>' +
    (page === 5
      ? `
<div id="scope" tabindex="-1" class="note"><h2>Alcance y limitaciones</h2>Esta aplicación se diseñó para practicar la gestión de riesgos en un equipo local. Usa solo datos ficticios. Quien tenga acceso al servicio puede consultar y modificar los registros. La aplicación no incluye inicio de sesión, permisos por rol, cifrado de la base de datos ni respaldos automáticos. No la uses en producción ni ingreses información personal, sensible o confidencial.</div><h2>1. Inventariar y valorar</h2>
<p>Una ficha clínica es un activo primario. El servidor que la almacena es un activo de soporte. Si la ficha tiene confidencialidad 5 y el servidor tiene 3, el valor efectivo del servidor será 5. La misma regla se aplica por separado a la integridad y la disponibilidad.</p>
<p>De 1 a 5, en orden creciente de impacto</p>
<p><b>Confidencialidad</b> · Pública, molestia interna, pocos datos personales, pocos datos sensibles, datos sensibles masivos.</p>
<p><b>Integridad</b> · Sin efecto, corrección simple, decisión equivocada, afecta al paciente sin daño físico, posible daño al paciente.</p>
<p><b>Disponibilidad</b> · Se tolera más de una semana, una semana, 24 h, 4 h o menos de 1 h.</p>
<h2>2. Evaluar cada escenario</h2>
<p>Describe qué podría ocurrir, qué lo facilitaría y a quién afectaría. Por ejemplo, si falla el único enlace de fibra, la clínica no puede emitir bonos electrónicos. Para justificar la probabilidad, cita una fuente externa.</p>
<p><b>Probabilidad</b> · 1 rara (menos de una vez en diez años), 2 improbable (cada cinco a diez años), 3 posible (cada uno a cinco años), 4 probable (anual), 5 casi segura (varias veces al año).</p>
<p><b>Consecuencia</b> · Elige el peor efecto financiero, operacional, sobre pacientes o legal del anexo A. Por ejemplo, un retraso sin daño vale 3, daño reversible vale 4 y daño grave vale 5.</p>
<p>Multiplica probabilidad por consecuencia. Cada celda de la matriz muestra cuántos escenarios tienen esa combinación. Pulsa una celda para verlos. La vista residual incluye solo riesgos con ambas estimaciones. Los indicadores superiores y la lista prioritaria usan el riesgo inherente.</p>
<h2>3. Tratar y volver a evaluar</h2>
<p>En Tratamientos, indica qué cambiaría con cada control. Por ejemplo, una copia aislada puede reducir el tiempo de interrupción aunque el incidente siga siendo igual de probable. Ajusta los valores residuales y registra en Controles SoA qué medidas ya se implementaron.</p>
` +
        bands
          .map(
            (b, i) =>
              "<p><b>" +
              b +
              " · " +
              ["1–4", "5–9", "10–15", "16–25"][i] +
              "</b> " +
              decision[i] +
              "</p>",
          )
          .join("") +
        `
<hr><small>Fuentes del curso · Guía de estudio del SGSI, secciones 5–7, taller práctico de Clínica Altovalle, anexo A, y catálogo de la hoja SoA. </small>`
      : `
<h2>Informe consolidado</h2>
<p>Incluye activos, riesgos, tratamientos, controles, incidentes y recuperación. Se usan todos los datos guardados, sin filtros.</p>
<a class="report" href="/informe.pdf" download>Descargar informe PDF</a>
<hr><h2>Organización</h2><p>Todos los navegadores de este equipo comparten los datos. Usa información ficticia.</p>
<div class=row><input aria-label="Organización" id=org value="${esc(d.org)}"><button onclick="if(org.value.trim()){d.org=org.value.trim();save()}">Guardar nombre</button></div>
<hr><h2>Copia de seguridad</h2><p>El JSON guarda el caso sin el historial. Al importarlo se reemplazan los registros actuales.</p>
<div class=row><button class=primary onclick="download('sgsi.json',JSON.stringify(d,null,2))">Descargar JSON</button><button onclick="file.click()">Importar JSON</button></div>
<hr><h2>Tablas para Excel</h2><p>Los códigos de activo y control relacionan las tres tablas.</p>
<div class=row>${["Activos", "Riesgos y tratamientos", "Controles"].map((t, i) => '<button onclick="csv(' + i + ')">' + t + " · CSV</button>").join("")}</div>
<hr><h2>Vaciado de datos</h2>
<p>El vaciado elimina los registros del caso y deja los 93 controles sin evaluar. El historial se conserva.</p>
<div class=row><button class="danger" onclick="confirmReset()">Vaciar datos</button><button onclick="restoreExample()">Restaurar Clínica Altovalle</button></div>
<hr><h2>Historial de cambios</h2><p>Últimos 50 registros del servidor, incluidos los cambios de caso.</p>
<div class=scroll><table><thead><tr><th>Versión</th><th>Fecha (UTC)</th><th>Cambio</th></tr></thead><tbody>${historyRows.map((h) => "<tr><td>" + h.version + "</td><td>" + esc(h.fecha) + "</td><td>" + esc(h.cambio) + "</td></tr>").join("")}</tbody></table></div>`) +
    "</article></section>";
}
function confirmReset() {
  dlg.innerHTML = `<form>
    <h2>¿Vaciar los datos de ${esc(d.org)}?</h2>
    <p>Este cambio afecta a todos los navegadores conectados al servidor.</p>
    <ul>
      <li>${d.a.length} activos</li>
      <li>${d.r.length} riesgos y sus tratamientos</li>
      <li>${d.incidents.length} incidentes</li>
      <li>${d.drp.length} planes DRP</li>
    </ul>
    <p>Se eliminarán las evaluaciones y evidencias de los controles. Se conservarán el catálogo y el historial. Para recuperar los registros necesitarás un respaldo.</p>
    <button type="button" id="backupCase">Descargar respaldo JSON</button>
    <div class="form">
      <label class="full">Nueva organización<input name="organization" value="Mi organización" required></label>
      <label class="full">Escribe VACIAR para confirmar<input name="confirmation" autocomplete="off" required pattern="VACIAR"></label>
    </div>
    <div class="row"><button type="button" onclick="dlg.close()">Cancelar</button>
    <button type="submit" class="danger" disabled>Confirmar vaciado</button></div>
  </form>`;
  const form = dlg.querySelector("form");
  const {organization, confirmation} = form.elements;
  dlg.querySelector("#backupCase").onclick = () =>
    download("respaldo-sgsi-v" + version + ".json", JSON.stringify(d, null, 2));
  form.oninput = () => {
    form.querySelector('[type="submit"]').disabled =
      confirmation.value !== "VACIAR" || !organization.value.trim();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    if (confirmation.value !== "VACIAR" || !organization.value.trim()) return;
    d = blank();
    d.org = organization.value.trim();
    res = false;
    selectedPlan = "";
    page = 0;
    save();
  };
  dlg.showModal();
  dlg.scrollTop = 0;
}

function restoreExample() {
  if (
    confirm(
      "¿Reemplazar todos los datos actuales? Guarda antes una copia JSON si los necesitas.",
    )
  ) {
    d = demo();
    res = false;
    page = 0;
    save();
  }
}
function download(name, content) {
  let link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([content], {
      type: name.endsWith("json")
        ? "application/json"
        : "text/csv;charset=utf-8",
    }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
function csv(i) {
  let keys = [
      "id name type owner custodian location classification description legal review C I D deps why",
      "id name asset focus owner source weak effect p c why reference strategy status ids plan date approver u v",
      "id name status owner why proof",
    ][i].split(" "),
    head = [
      "ID;Activo;Tipo;Dueño;Custodio;Ubicación;Clasificación;Descripción;Requisitos;Revisión;C;I;D;Primarios;Justificación;C efectiva;I efectiva;D efectiva",
      "ID;Evento;Activo;Enfoque;Responsable;Fuente;Vulnerabilidad;Consecuencia;P;C;Justificación;Fuente externa;Estrategia;Estado;Controles;Acciones;Plazo;Decisión;P residual;C residual;Nivel;Banda;Residual;Banda residual",
      "Control;Nombre;Estado;Responsable;Justificación;Evidencia",
    ][i];
  let rows = [d.a, d.r, d.c][i].map((x) =>
    keys
      .map((k) => x[k])
      .concat(
        !i
          ? levels(x)
          : i === 1
            ? [
                score(x),
                bands[band(score(x))],
                left(x) || "",
                left(x) ? bands[band(left(x))] : "",
              ]
            : [],
      )
      .map(
        (v) =>
          '"' +
          String(v ?? "")
            .replace(/^\s*[=+@-]/, "'$&")
            .replaceAll('"', '""') +
          '"',
      )
      .join(";"),
  );
  download(
    ["activos", "riesgos", "controles"][i] + ".csv",
    "\uFEFF" + [head, ...rows].join("\r\n"),
  );
}
file.onchange = async () => {
  try {
    let y = JSON.parse(await file.files[0].text()),
      ok = (b) => {
        if (!b) throw Error();
      },
      valid = (v) => /^[1-5]$/.test(v);
    y.incidents ??= [];
    y.drp ??= [];
    ok(Array.isArray(y.drp));
    ok(typeof y.org === "string" && y.c.length === catalog.length);
    for (let arr of [y.a, y.r, y.c]) {
      ok(
        Array.isArray(arr) && new Set(arr.map((x) => x.id)).size === arr.length,
      );
      for (let x of arr) {
        ok(typeof x.name === "string" && typeof x.id === "string");
        for (let [k, v] of Object.entries(x))
          ok(
            ["deps", "ids"].includes(k)
              ? Array.isArray(v)
              : ["number", "string"].includes(typeof v),
          );
      }
    }
    y.c.forEach((x, i) =>
      ok(x.id === catalog[i][0] && states.includes(x.status)),
    );
    for (let a of y.a)
      ok(
        /^A\d{1,12}$/.test(a.id) &&
          [a.C, a.I, a.D].every(valid) &&
          a.deps.every(
            (id) =>
              a.type === "Soporte" &&
              y.a.some((z) => z.id === id && z.type === "Primario"),
          ),
      );
    for (let r of y.r)
      ok(
        /^R\d{1,12}$/.test(r.id) &&
          [r.p, r.c].every(valid) &&
          ((!r.u && !r.v) || [r.u, r.v].every(valid)) &&
          y.a.some((a) => a.id === r.asset) &&
          r.ids.every((id) => y.c.some((z) => z.id === id)) &&
          progress.includes(r.status),
      );
    if (
      confirm(
        "¿Reemplazar el espacio por " +
          y.org +
          " con " +
          y.a.length +
          " activos y " +
          y.r.length +
          " riesgos?",
      )
    ) {
      d = y;
      page = 0;
      res = false;
      save();
    }
  } catch {
    alert("No se pudo importar. Selecciona una copia JSON válida del SGSI.");
  }
  file.value = "";
};
load();
