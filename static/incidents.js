const incidentStates = [
  "Registrado",
  "En análisis",
  "Contenido",
  "Recuperado",
  "Cerrado",
];
const severities = ["Baja", "Media", "Alta", "Crítica"];
const timeline = [
  ["start", "Inicio estimado"],
  ["detect", "Detección"],
  ["contained", "Contención"],
  ["restored", "Retorno a la operación"],
  ["closed", "Cierre formal"],
];

function showIncidents() {
  view.innerHTML = `<div class="incident-filters">
 <input id="incidentSearch" type="search" placeholder="Buscar por incidente, activo o responsable" aria-label="Buscar incidente">
 <select aria-label="Estado" id="incidentState">${opts(["", ...incidentStates], "", "Todos los estados")}</select>
 <button class="primary" id="createIncident">Registrar incidente</button></div>
 <section id="incidentList"></section>`;
  $("#createIncident").onclick = () => editIncident();
  $("#incidentSearch").oninput = listIncidents;
  $("#incidentState").onchange = listIncidents;
  listIncidents();
}

function listIncidents() {
  const state = $("#incidentState").value;
  const term = $("#incidentSearch").value.trim().toLowerCase();
  const records = d.incidents
    .filter((item) => {
      const content = [
        item.id,
        item.name,
        item.owner,
        asset(item.asset).name,
      ].join(" ");
      return (
        (!state || item.status === state) &&
        content.toLowerCase().includes(term)
      );
    })
    .sort((a, b) => b.detect.localeCompare(a.detect));
  const pending = d.incidents.filter(
    (item) => item.status !== "Cerrado",
  ).length;
  const rows = records
    .map(
      (item) => `<tr>
 <td><button class="link" data-incident="${item.id}">${item.id}</button><br>${esc(item.name)}</td>
 <td>${esc(item.detect.replace("T", " "))}</td>
 <td>${esc(asset(item.asset).name)}<small>${esc(item.risk)}</small></td>
 <td><span class="tag" style="${style(severities.indexOf(item.severity))}">${esc(item.severity)}</span></td>
 <td>${esc(item.owner)}</td><td>${esc(item.status)}</td>
 <td>${item.plan ? `<button class="link" data-plan="${item.plan}">Ver DRP</button>` : "—"}</td>
 </tr>`,
    )
    .join("");
  const list = $("#incidentList");
  list.innerHTML = `<div class="row"><h2>Registro de incidentes</h2><p>${pending} sin cerrar de ${d.incidents.length} en total</p></div>
 ${records.length ? `<div class="scroll"><table><thead><tr><th>Incidente</th><th>Detección</th><th>Activo y riesgo</th><th>Severidad</th><th>Responsable</th><th>Estado</th><th>Plan</th></tr></thead><tbody>${rows}</tbody></table></div>` : "<p>No hay incidentes para mostrar.</p>"}`;
  list.querySelectorAll("tbody tr").forEach((row, i) => {
    row.onclick = (event) => {
      if (event.target.closest("[data-plan]")) {
        selectedPlan = records[i].plan;
        go(7);
      } else editIncident(records[i]);
    };
  });
}

function editIncident(item = {}) {
  if (!d.a.length) {
    alert("Registra primero el activo afectado.");
    go(1);
    return;
  }
  const select = (key, label, values) =>
    `<label>${label}<select name="${key}">${opts(values, item[key])}</select></label>`;
  const textField = (key, label, required = false) =>
    `<label class="full">${label}${required ? " *" : ""}<textarea name="${key}" ${required ? "required" : ""}>${esc(item[key])}</textarea></label>`;
  dlg.innerHTML = `<div class="row"><h2>${item.id || "Registrar incidente"}</h2><button class="link" onclick="dlg.close()">Cancelar</button></div>
 <form><div class="form">
 <label class="full">Incidente *<input required name="name" value="${esc(item.name)}"></label>
 ${select(
   "asset",
   "Activo afectado",
   d.a.map((a) => [a.id, a.name]),
 )}
 <label>Responsable *<input required name="owner" value="${esc(item.owner)}"></label>
 ${select("risk", "Riesgo asociado", [])}${select("plan", "Plan de recuperación", [])}
 ${select("severity", "Severidad", severities)}${select("status", "Estado", incidentStates)}
 ${textField("impact", "Descripción e impacto", true)}
 <h2 class="full">Cronología</h2>
 <p class="full">Usa la hora local del incidente. Deja en blanco los hitos que no puedas confirmar.</p>
 ${timeline.map(([key, label]) => `<label>${label}${key === "detect" ? " *" : ""}<input type="datetime-local" name="${key}" value="${esc(item[key])}" ${key === "detect" ? "required" : ""}></label>`).join("")}
 ${textField("actions", "Medidas de contención y recuperación")}
 ${textField("evidence", "Referencias a evidencias")}
 ${textField("lessons", "Lecciones y acciones de seguimiento")}
 <small class="full">Para cerrar, registra el retorno a la operación, el cierre formal, las medidas tomadas y las lecciones.</small></div>
 <div class="row">${item.id ? '<button class="danger" type="button" id="deleteIncident">Eliminar</button>' : ""}<button class="primary">Guardar incidente</button></div></form>`;
  const form = dlg.querySelector("form");
  function updateLinks() {
    for (const [key, rows] of [
      ["risk", d.r],
      ["plan", d.drp],
    ]) {
      const options = rows
        .filter((x) => x.asset === form.elements.asset.value)
        .map((x) => [x.id, x.id + " · " + x.name]);
      form.elements[key].innerHTML = opts(
        ["", ...options],
        item[key],
        "Sin vincular",
      );
    }
  }
  updateLinks();
  form.elements.asset.onchange = updateLinks;
  if (item.id)
    $("#deleteIncident").onclick = () => {
      if (confirm("¿Eliminar el incidente " + item.id + "?")) {
        d.incidents = d.incidents.filter((x) => x.id !== item.id);
        save();
      }
    };
  form.onsubmit = (event) => {
    event.preventDefault();
    const record = Object.fromEntries(new FormData(form));
    const dates = timeline.map(([key]) => record[key]).filter(Boolean);
    if (dates.some((date, i) => i && date < dates[i - 1]))
      return alert("Revisa el orden de los hitos del incidente.");
    if (record.status === "Contenido" && !record.contained)
      return alert("Indica la fecha y hora de contención.");
    if (["Recuperado", "Cerrado"].includes(record.status) && !record.restored)
      return alert("Indica cuándo se recuperó la operación.");
    if (record.status === "Cerrado") {
      if (!record.closed || !record.actions.trim() || !record.lessons.trim())
        return alert("Completa el cierre formal, las medidas y las lecciones.");
    } else if (record.closed)
      return alert("Selecciona Cerrado o borra la fecha de cierre formal.");
    if (item.id) Object.assign(item, record);
    else {
      const next =
        Math.max(version, ...d.incidents.map((x) => Number(x.id.slice(4)))) + 1;
      record.id = "INC-" + String(next).padStart(3, "0");
      d.incidents.push(record);
    }
    save();
  };
  dlg.showModal();
  dlg.scrollTop = 0;
}
