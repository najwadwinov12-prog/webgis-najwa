/* =========================================================
   WebGIS Persebaran Fasilitas Pendidikan & Kesehatan
   Kecamatan Blora, Kabupaten Blora, Jawa Tengah
   ========================================================= */

// ---------- KONFIGURASI ----------
const MAP_CENTER = [-6.9700, 111.4200];
const MAP_ZOOM = 13;

// Palet warna per jenis
const COLOR_PENDIDIKAN = {
  "SD": "#2980b9",
  "SMP": "#27ae60",
  "SMA/SMK": "#8e44ad",
  "Perguruan Tinggi": "#d35400",
  "Lainnya": "#7f8c8d"
};
const COLOR_KESEHATAN = {
  "Rumah Sakit": "#e74c3c",
  "Puskesmas": "#c0392b",
  "Klinik": "#e67e22",
  "Apotek": "#16a085",
  "Lainnya": "#7f8c8d"
};

// ---------- STATE ----------
const state = {
  map: null,
  markersPendidikan: [],
  markersKesehatan: [],
  clusterGroupPendidikan: null,
  clusterGroupKesehatan: null,
  layerGroupBatas: null,
  useCluster: true,
  filterPendidikan: new Set(),
  filterKesehatan: new Set(),
  chart: null
};

// ---------- UTIL ----------
function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function makeIcon(color, symbol) {
  return L.divIcon({
    className: "custom-marker",
    html: `<div style="
      width:30px;height:30px;border-radius:50% 50% 50% 0;
      background:${color};transform:rotate(-45deg);
      display:flex;align-items:center;justify-content:center;
      border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);
    "><span style="transform:rotate(45deg);color:#fff;font-size:14px;">${symbol}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -28]
  });
}

const iconPendidikan = makeIcon("#2980b9", "🎓");
const iconKesehatan = makeIcon("#e74c3c", "🏥");

// ---------- INISIALISASI PETA ----------
function initMap() {
  state.map = L.map("map", {
    center: MAP_CENTER,
    zoom: MAP_ZOOM,
    zoomControl: true
  });

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(state.map);

  // Koordinat mouse
  state.map.on("mousemove", (e) => {
    document.getElementById("coordinate-info").textContent =
      `Lat: ${e.latlng.lat.toFixed(6)}, Lng: ${e.latlng.lng.toFixed(6)}`;
  });

  // Layer batas kecamatan
  state.layerGroupBatas = L.geoJSON(batasKecamatan, {
    style: {
      color: "#1e6f5c",
      weight: 3,
      opacity: 0.9,
      fillColor: "#1e6f5c",
      fillOpacity: 0.08,
      dashArray: "6 4"
    },
    onEachFeature: (feature, layer) => {
      const p = feature.properties || {};
      layer.bindPopup(`
        <div class="popup-title">${escapeHtml(p.WADMKC || "Kecamatan Blora")}</div>
        <div class="popup-row"><b>Kabupaten:</b> ${escapeHtml(p.WADMKK || "-")}</div>
        <div class="popup-row"><b>Provinsi:</b> ${escapeHtml(p.WADMPR || "-")}</div>
        <div class="popup-row"><b>Kode:</b> ${escapeHtml(p.KDCPUM || "-")}</div>
      `);
      layer.on("mouseover", () => layer.setStyle({ fillOpacity: 0.25 }));
      layer.on("mouseout", () => layer.setStyle({ fillOpacity: 0.08 }));
    }
  }).addTo(state.map);
}

// ---------- MEMBUAT MARKER DARI GEOJSON ----------
function buildMarkers(geojson, kind) {
  const markers = [];
  const colorMap = kind === "pendidikan" ? COLOR_PENDIDIKAN : COLOR_KESEHATAN;
  const icon = kind === "pendidikan" ? iconPendidikan : iconKesehatan;

  L.geoJSON(geojson, {
    pointToLayer: (feature, latlng) => L.marker(latlng, { icon }),
    onEachFeature: (feature, layer) => {
      const p = feature.properties || {};
      const jenis = p.jenis || "Lainnya";
      const color = colorMap[jenis] || "#7f8c8d";
      layer._kind = kind;
      layer._jenis = jenis;
      layer._nama = p.nama || "Tanpa Nama";

      layer.bindPopup(`
        <div class="popup-title">${escapeHtml(p.nama)}</div>
        <span class="popup-type ${kind}">${escapeHtml(jenis)}</span>
        <div class="popup-row"><b>Alamat:</b> ${escapeHtml(p.alamat || "-")}</div>
        <div class="popup-row"><b>Kelurahan:</b> ${escapeHtml(p.kelurahan || "-")}</div>
        <div class="popup-row"><b>Kecamatan:</b> ${escapeHtml(p.kecamatan || "Blora")}</div>
        ${p.keterangan ? `<div class="popup-row"><b>Ket:</b> ${escapeHtml(p.keterangan)}</div>` : ""}
      `);
      markers.push(layer);
    }
  });
  return markers;
}

// ---------- LAYER CLUSTER ----------
function createCluster(markers, colorFn) {
  const cg = L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: 50,
    iconCreateFunction: (cluster) => {
      const count = cluster.getChildCount();
      return L.divIcon({
        html: `<div style="
          width:38px;height:38px;border-radius:50%;
          background:${colorFn};color:#fff;font-weight:700;
          display:flex;align-items:center;justify-content:center;
          border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);
          font-size:13px;">${count}</div>`,
        className: "cluster-icon",
        iconSize: [38, 38]
      });
    }
  });
  cg.addLayers(markers);
  return cg;
}

// ---------- RENDER MARKER KE PETA ----------
function renderMarkers() {
  // bersihkan
  if (state.clusterGroupPendidikan) state.map.removeLayer(state.clusterGroupPendidikan);
  if (state.clusterGroupKesehatan) state.map.removeLayer(state.clusterGroupKesehatan);
  state.markersPendidikan.forEach(m => { if (state.map.hasLayer(m)) state.map.removeLayer(m); });
  state.markersKesehatan.forEach(m => { if (state.map.hasLayer(m)) state.map.removeLayer(m); });

  const aktifPendidikan = state.markersPendidikan.filter(m =>
    state.filterPendidikan.size === 0 || state.filterPendidikan.has(m._jenis));
  const aktifKesehatan = state.markersKesehatan.filter(m =>
    state.filterKesehatan.size === 0 || state.filterKesehatan.has(m._jenis));

  if (state.useCluster) {
    state.clusterGroupPendidikan = createCluster(aktifPendidikan, COLOR_PENDIDIKAN["SD"]);
    state.clusterGroupKesehatan = createCluster(aktifKesehatan, COLOR_KESEHATAN["Puskesmas"]);
    if (document.getElementById("layer-pendidikan").checked)
      state.clusterGroupPendidikan.addTo(state.map);
    if (document.getElementById("layer-kesehatan").checked)
      state.clusterGroupKesehatan.addTo(state.map);
  } else {
    aktifPendidikan.forEach(m => { if (document.getElementById("layer-pendidikan").checked) m.addTo(state.map); });
    aktifKesehatan.forEach(m => { if (document.getElementById("layer-kesehatan").checked) m.addTo(state.map); });
  }

  updateStatistics(aktifPendidikan.length, aktifKesehatan.length);
  updateChart(aktifPendidikan, aktifKesehatan);
}

// ---------- STATISTIK ----------
function updateStatistics(pend, kes) {
  document.getElementById("stat-total").textContent = pend + kes;
  document.getElementById("stat-pendidikan").textContent = pend;
  document.getElementById("stat-kesehatan").textContent = kes;
}

// ---------- CHART ----------
function updateChart(pend, kes) {
  const labels = [];
  const data = [];
  const colors = [];

  const countPend = {}, countKes = {};
  pend.forEach(m => countPend[m._jenis] = (countPend[m._jenis] || 0) + 1);
  kes.forEach(m => countKes[m._jenis] = (countKes[m._jenis] || 0) + 1);

  Object.keys(countPend).forEach(k => {
    labels.push(k); data.push(countPend[k]);
    colors.push(COLOR_PENDIDIKAN[k] || "#7f8c8d");
  });
  Object.keys(countKes).forEach(k => {
    labels.push(k); data.push(countKes[k]);
    colors.push(COLOR_KESEHATAN[k] || "#7f8c8d");
  });

  if (state.chart) state.chart.destroy();
  const ctx = document.getElementById("chart-jenis").getContext("2d");
  state.chart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [{ label: "Jumlah", data, backgroundColor: colors, borderRadius: 4 }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { font: { size: 9 } } },
        y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 9 } } }
      }
    }
  });
}

// ---------- FILTER CHIP ----------
function buildChips() {
  const pendSet = new Set(), kesSet = new Set();
  state.markersPendidikan.forEach(m => pendSet.add(m._jenis));
  state.markersKesehatan.forEach(m => kesSet.add(m._jenis));

  const build = (containerId, values, cls) => {
    const container = document.getElementById(containerId);
    container.innerHTML = "";
    values.forEach(v => {
      const chip = document.createElement("button");
      chip.className = `chip ${cls}`;
      chip.textContent = v;
      chip.dataset.value = v;
      chip.addEventListener("click", () => {
        const set = cls === "pendidikan" ? state.filterPendidikan : state.filterKesehatan;
        if (set.has(v)) { set.delete(v); chip.classList.remove("active"); }
        else { set.add(v); chip.classList.add("active"); }
        renderMarkers();
      });
      container.appendChild(chip);
    });
  };

  build("filter-pendidikan", [...pendSet].sort(), "pendidikan");
  build("filter-kesehatan", [...kesSet].sort(), "kesehatan");
}

// ---------- PENCARIAN ----------
function initSearch() {
  const input = document.getElementById("search-input");
  const results = document.getElementById("search-results");
  const all = [...state.markersPendidikan, ...state.markersKesehatan];

  input.addEventListener("input", () => {
    const q = input.value.toLowerCase().trim();
    results.innerHTML = "";
    if (!q) return;
    const found = all.filter(m => (m._nama || "").toLowerCase().includes(q)).slice(0, 15);
    found.forEach(m => {
      const li = document.createElement("li");
      li.innerHTML = `
        <span class="badge ${m._kind}">${m._kind === "pendidikan" ? "P" : "K"}</span>
        <span>${escapeHtml(m._nama)}</span>
      `;
      li.addEventListener("click", () => {
        // pastikan marker terlihat
        const grp = m._kind === "pendidikan" ? state.clusterGroupPendidikan : state.clusterGroupKesehatan;
        if (state.useCluster && grp) {
          grp.zoomToShowLayer(m, () => m.openPopup());
        } else {
          state.map.setView(m.getLatLng(), 17);
          m.openPopup();
        }
        results.innerHTML = "";
        input.value = "";
        // tutup sidebar di mobile
        document.getElementById("sidebar").classList.remove("open");
      });
      results.appendChild(li);
    });
  });
}

// ---------- LAYER CONTROL ----------
function initLayerControls() {
  document.getElementById("layer-batas").addEventListener("change", (e) => {
    if (e.target.checked) state.layerGroupBatas.addTo(state.map);
    else state.map.removeLayer(state.layerGroupBatas);
  });
  document.getElementById("layer-pendidikan").addEventListener("change", () => renderMarkers());
  document.getElementById("layer-kesehatan").addEventListener("change", () => renderMarkers());
  document.getElementById("layer-cluster").addEventListener("change", (e) => {
    state.useCluster = e.target.checked;
    renderMarkers();
  });
}

// ---------- SIDEBAR TOGGLE (MOBILE) ----------
function initSidebarToggle() {
  const btn = document.getElementById("btn-toggle-sidebar");
  const sidebar = document.getElementById("sidebar");
  btn.addEventListener("click", () => sidebar.classList.toggle("open"));
}

// ---------- MAIN ----------
document.addEventListener("DOMContentLoaded", () => {
  initMap();

  // Bangun marker
  state.markersPendidikan = buildMarkers(dataPendidikan, "pendidikan");
  state.markersKesehatan = buildMarkers(dataKesehatan, "kesehatan");

  // Inisialisasi
  initLayerControls();
  initSidebarToggle();
  buildChips();
  initSearch();
  renderMarkers();

  // Sinkronisasi checkbox awal
  document.getElementById("layer-pendidikan").checked = true;
  document.getElementById("layer-kesehatan").checked = true;
  document.getElementById("layer-batas").checked = true;
  document.getElementById("layer-cluster").checked = true;
});