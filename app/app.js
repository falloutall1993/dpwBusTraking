// ─────────────────────────────────────────────
//  app.js  –  Logique partagée + modules
// ─────────────────────────────────────────────

// ── Constantes ──────────────────────────────
const BUS_ID       = "bus1";
const ZOOM_DEFAULT = 16;
const AUTO_TREAT_M = 50; // mètres pour auto-traitement demande

// Périmètre global DP World Dakar (extrait des bounds du fichier DPWORLD.osm)
// Les demandes sont acceptées si l'utilisateur est DANS la zone OU à ≤ 100m du bord
const DPW_BBOX = {
  minLat: 14.6819938,
  maxLat: 14.6968554,
  minLng: -17.4319553,
  maxLng: -17.4183941,
};
const DPW_BUFFER_M = 100; // mètres de tolérance autour du périmètre

// Polygone rectangulaire pour affichage sur la carte
const PERIMETER_POLYGON = [
  [DPW_BBOX.minLat, DPW_BBOX.minLng],
  [DPW_BBOX.maxLat, DPW_BBOX.minLng],
  [DPW_BBOX.maxLat, DPW_BBOX.maxLng],
  [DPW_BBOX.minLat, DPW_BBOX.maxLng],
];

// Centre du périmètre DP World
const CENTER_MAP = [14.6890, -17.4261];

// Bounds pour restreindre la vue carte
const MAP_BOUNDS = L.latLngBounds(
  L.latLng(14.6819, -17.4320),
  L.latLng(14.6969, -17.4184)
);

// ── Points de ramassage ──
const STOPS = [
  { id: "new_building",    name: "🏢 New Building",      lat: 14.6881594, lng: -17.425545  },
  { id: "entree",          name: "🚉 Entrée Principale", lat: 14.6903358, lng: -17.426732  },
  { id: "quai1",           name: "⚓ Quai 1",            lat: 14.688344,  lng: -17.427712  },
  { id: "quai2",           name: "⚓ Quai 2",            lat: 14.687856,  lng: -17.427455  },
  { id: "quai3",           name: "⚓ Quai 3",            lat: 14.686273,  lng: -17.426633  },
  { id: "quai4",           name: "⚓ Quai 4",            lat: 14.685220,  lng: -17.426082  },
  { id: "station_service", name: "⛽ Station Service",   lat: 14.689059,  lng: -17.426515  },
  { id: "gate",            name: "🚧 Gate",              lat: 14.693544,  lng: -17.425684  },
  { id: "pont_bascule",    name: "⚖️ Pont Bascule",      lat: 14.690232,  lng: -17.425070  },
];

// Ordre de l'itinéraire : Gate → Pont Bascule → Entrée → New Building → Station → Quais
const ROUTE_COORDS = [
  "gate", "pont_bascule", "entree", "new_building",
  "station_service", "quai1", "quai2", "quai3", "quai4"
].map(id => { const s = STOPS.find(s => s.id === id); return [s.lat, s.lng]; });

// ── Helpers ─────────────────────────────────
function formatTime(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleTimeString("fr-FR");
}

function distanceMeters(lat1, lng1, lat2, lng2) {
  const R    = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function distanceKm(lat1, lng1, lat2, lng2) {
  return (distanceMeters(lat1, lng1, lat2, lng2) / 1000).toFixed(2);
}

function getStopById(id) {
  return STOPS.find(s => s.id === id) || null;
}

// ── Vérification périmètre DP World ─────────
// Retourne true si le point est dans la zone OU à ≤ DPW_BUFFER_M du bord
function isInsideDPWorld(lat, lng) {
  const { minLat, maxLat, minLng, maxLng } = DPW_BBOX;

  // Strictement à l'intérieur → OK direct
  if (lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng) return true;

  // Sinon : distance au point le plus proche sur le bord du rectangle
  const nearestLat = Math.max(minLat, Math.min(maxLat, lat));
  const nearestLng = Math.max(minLng, Math.min(maxLng, lng));
  const dist = distanceMeters(lat, lng, nearestLat, nearestLng);

  return dist <= DPW_BUFFER_M;
}

// ── Trouve l'arrêt le plus proche ───────────
function nearestStop(lat, lng) {
  let best = null, bestDist = Infinity;
  STOPS.forEach(stop => {
    const d = distanceMeters(lat, lng, stop.lat, stop.lng);
    if (d < bestDist) { bestDist = d; best = stop; }
  });
  return { stop: best, meters: bestDist };
}

// ── Icônes Leaflet ───────────────────────────
function makeBusIcon() {
  return L.divIcon({
    className: "",
    html: `<div style="font-size:28px;line-height:1;filter:drop-shadow(0 2px 4px rgba(0,0,0,.4))">🚌</div>`,
    iconAnchor: [14, 14],
  });
}

function makeStopIcon(emoji) {
  return L.divIcon({
    className: "",
    html: `
      <div style="
        background:white;width:34px;height:34px;border-radius:50%;
        display:flex;align-items:center;justify-content:center;
        font-size:1.1rem;border:3px solid #003366;
        box-shadow:0 2px 6px rgba(0,0,0,.35);
      ">${emoji}</div>`,
    iconAnchor: [17, 17],
    popupAnchor: [0, -20],
  });
}

// Extrait le premier emoji d'une chaîne
function extractEmoji(str) {
  const m = str.match(/\p{Emoji}/u);
  return m ? m[0] : "📍";
}

function makeRequestIcon() {
  return L.divIcon({
    className: "",
    html: `<div style="font-size:22px;line-height:1;filter:drop-shadow(0 2px 4px rgba(0,0,0,.4))">🙋</div>`,
    iconAnchor: [11, 11],
    popupAnchor: [0, -14],
  });
}

// ── Crée et initialise une carte Leaflet ─────
function createMap(elementId) {
  const map = L.map(elementId, {
    center: CENTER_MAP,
    zoom: ZOOM_DEFAULT,
    maxBounds: MAP_BOUNDS,
    maxBoundsViscosity: 1.0,
    minZoom: 14,
  });

  // Fond de carte OSM
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors",
    maxZoom: 19,
  }).addTo(map);

  // Charger et afficher le fichier OSM DP World
  fetch("DPWORLD.osm")
    .then(r => r.text())
    .then(osmXml => {
      const parser  = new DOMParser();
      const osmDoc  = parser.parseFromString(osmXml, "application/xml");
      const geojson = osmtogeojson(osmDoc);
      L.geoJSON(geojson, {
        style: feature => {
          const props = feature.properties || {};
          if (props.landuse === "industrial") return { color: "#003366", weight: 1, fillColor: "#e8f0fe", fillOpacity: 0.25 };
          if (props.highway)                  return { color: "#888", weight: 2 };
          return { color: "#aaa", weight: 1 };
        },
        pointToLayer: () => null, // ne pas afficher les nœuds seuls
        onEachFeature: (feature, layer) => {
          if (feature.properties?.name) layer.bindTooltip(feature.properties.name, { permanent: false });
        }
      }).addTo(map);
    })
    .catch(err => console.warn("OSM load failed:", err));

  // Dessiner le périmètre DP World en rouge (zone + buffer 100m)
  L.polygon(PERIMETER_POLYGON, {
    color: "#dc3545",
    weight: 3,
    fillColor: "#dc3545",
    fillOpacity: 0.05,
    dashArray: "10, 6",
  }).addTo(map).bindTooltip("🔴 Périmètre DP World", { sticky: true });

  // Arrêts + itinéraire
  L.polyline(ROUTE_COORDS, {
    color: "#003366", weight: 4, opacity: 0.7, dashArray: "10, 6",
  }).addTo(map);

  STOPS.forEach((stop) => {
    L.marker([stop.lat, stop.lng], { icon: makeStopIcon(extractEmoji(stop.name)) })
      .addTo(map)
      .bindPopup(`
        <div style="text-align:center;min-width:150px">
          <strong style="color:#003366">${stop.name}</strong>
        </div>
      `);
  });


  return map;
}

// ═══════════════════════════════════════════
//  MODULE : USER (user.html)
// ═══════════════════════════════════════════
function initUserPage() {
  if (!document.getElementById("map")) return;

  const map = createMap("map");

  let busMarker    = null;
  let userMarker   = null;
  let busPos       = null;
  let detectedStop = null;

  const statusDot    = document.getElementById("status-dot");
  const statusText   = document.getElementById("status-text");
  const distBadge    = document.getElementById("distance-badge");
  const distVal      = document.getElementById("distance-val");
  const stopDetected = document.getElementById("stop-detected");
  const reqBtn       = document.getElementById("btn-request");
  const reqStatus    = document.getElementById("req-status");

  // ── Géolocalisation & détection arrêt ──
  function onUserPosition(pos) {
    const { latitude: lat, longitude: lng } = pos.coords;

    // Vérifier périmètre
    if (!isInsideDPWorld(lat, lng)) {
      stopDetected.innerHTML = `⛔ Vous êtes hors du périmètre DP World`;
      stopDetected.style.borderLeftColor = "#dc3545";
      stopDetected.style.color = "#dc3545";
      reqBtn.disabled = true;
      reqStatus.textContent = "❌ Demande rejetée : vous êtes hors du périmètre DP World (plus de 100m du bord).";
      reqStatus.style.color = "#dc3545";
      return;
    }

    // Réinitialiser styles si l'utilisateur était hors périmètre
    stopDetected.style.borderLeftColor = "#003366";
    stopDetected.style.color = "#003366";
    reqStatus.style.color = "#28a745";

    // Arrêt le plus proche
    const { stop, meters } = nearestStop(lat, lng);
    detectedStop = stop;
    stopDetected.innerHTML = `
      <span style="font-size:0.78rem;color:#888;font-weight:400">Arrêt le plus proche (${Math.round(meters)} m)</span><br>
      ${stop.name}
    `;
    reqBtn.disabled = false;

    // Placer le marqueur utilisateur sur l'arrêt (pas sur le GPS brut)
    if (!userMarker) {
      userMarker = L.marker([stop.lat, stop.lng], {
        icon: L.divIcon({
          className: "",
          html: `<div style="font-size:24px;line-height:1;filter:drop-shadow(0 2px 4px rgba(0,0,0,.4))">📍</div>`,
          iconAnchor: [12, 12],
        })
      }).addTo(map).bindPopup(`📍 Vous êtes ici — ${stop.name}`);
    } else {
      userMarker.setLatLng([stop.lat, stop.lng]);
      userMarker.setPopupContent(`📍 Vous êtes ici — ${stop.name}`);
    }

    if (busPos) {
      const km = distanceKm(busPos.lat, busPos.lng, stop.lat, stop.lng);
      distBadge.style.display = "inline-flex";
      distVal.textContent     = `${km} km`;
    }
  }

  if (navigator.geolocation) {
    navigator.geolocation.watchPosition(onUserPosition,
      () => { stopDetected.textContent = "⚠️ Géolocalisation refusée."; },
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
  } else {
    stopDetected.textContent = "⚠️ Géolocalisation non supportée.";
  }

  // ── Bus en temps réel ──
  db.ref(`bus/${BUS_ID}`).on("value", snap => {
    const data = snap.val();
    if (!data || !data.lat) {
      statusDot.className     = "status-dot offline";
      statusText.textContent  = "Bus hors ligne";
      distBadge.style.display = "none";
      busPos = null;
      return;
    }

    const { lat, lng, updatedAt } = data;
    busPos = { lat, lng };

    const isStale = Date.now() - (updatedAt || 0) > 30_000;
    statusDot.className    = isStale ? "status-dot warning" : "status-dot online";
    statusText.textContent = isStale
      ? `Dernière position : ${formatTime(updatedAt)}`
      : `Bus en ligne · ${formatTime(updatedAt)}`;

    if (!busMarker) {
      busMarker = L.marker([lat, lng], { icon: makeBusIcon() })
        .addTo(map).bindPopup("🚌 Bus DP World");
    } else {
      busMarker.setLatLng([lat, lng]);
    }

    if (detectedStop) {
      const km = distanceKm(lat, lng, detectedStop.lat, detectedStop.lng);
      const m  = distanceMeters(lat, lng, detectedStop.lat, detectedStop.lng);
      distBadge.style.display = "inline-flex";
      distVal.textContent     = `${km} km`;
      if (m < AUTO_TREAT_M) {
        statusText.textContent = `🚍 Bus en approche de ${detectedStop.name} !`;
      }
    }
  });

  // ── Demande de bus ──
  reqBtn.addEventListener("click", () => {
    if (!detectedStop) {
      reqStatus.textContent = "⚠️ Position non encore détectée, patientez.";
      return;
    }
    db.ref("requests").push({
      stopId:    detectedStop.id,
      stopName:  detectedStop.name,
      lat:       detectedStop.lat,
      lng:       detectedStop.lng,
      timestamp: Date.now(),
    }).then(() => {
      reqStatus.textContent = `✅ Demande envoyée — ${detectedStop.name}`;
      reqBtn.disabled = true;
      setTimeout(() => { reqStatus.textContent = ""; reqBtn.disabled = false; }, 10_000);
    }).catch(err => { reqStatus.textContent = "❌ Erreur : " + err.message; });
  });
}

// ═══════════════════════════════════════════
//  MODULE : DRIVER (driver.html)
// ═══════════════════════════════════════════
function initDriverPage() {
  if (!document.getElementById("driver-map")) return;

  const map = createMap("driver-map");

  let driverMarker = null;
  let watchId      = null;
  const reqMarkers = {};
  let pendingReqs  = {};

  const startBtn   = document.getElementById("btn-start");
  const stopBtn    = document.getElementById("btn-stop");
  const trackDot   = document.getElementById("track-dot");
  const trackText  = document.getElementById("track-text");
  const reqList    = document.getElementById("req-list");
  const reqCount   = document.getElementById("req-count");
  const autoBanner = document.getElementById("auto-treated-banner");

  function showAutoTreatedBanner(stopName) {
    autoBanner.textContent   = `✅ Arrêt desservi : ${stopName} — demandes traitées automatiquement`;
    autoBanner.style.display = "block";
    clearTimeout(autoBanner._timer);
    autoBanner._timer = setTimeout(() => { autoBanner.style.display = "none"; }, 5000);
  }

  function checkAutoTreat(busLat, busLng) {
    if (!Object.keys(pendingReqs).length) return;
    const byStop = {};
    Object.entries(pendingReqs).forEach(([id, req]) => {
      if (!byStop[req.stopId]) byStop[req.stopId] = [];
      byStop[req.stopId].push(id);
    });
    Object.entries(byStop).forEach(([stopId, ids]) => {
      const stop = getStopById(stopId);
      if (!stop) return;
      if (distanceMeters(busLat, busLng, stop.lat, stop.lng) <= AUTO_TREAT_M) {
        const updates = {};
        ids.forEach(id => { updates[id] = null; });
        db.ref("requests").update(updates);
        showAutoTreatedBanner(stop.name);
      }
    });
  }

  function sendPosition(pos) {
    const { latitude: lat, longitude: lng } = pos.coords;
    db.ref(`bus/${BUS_ID}`).set({ lat, lng, updatedAt: Date.now() });
    if (!driverMarker) {
      driverMarker = L.marker([lat, lng], { icon: makeBusIcon() })
        .addTo(map).bindPopup("🚌 Votre position");
      map.setView([lat, lng], ZOOM_DEFAULT);
    } else {
      driverMarker.setLatLng([lat, lng]);
    }
    checkAutoTreat(lat, lng);
  }

  startBtn.addEventListener("click", () => {
    if (!navigator.geolocation) { alert("Géolocalisation non supportée."); return; }
    startBtn.disabled     = true;
    stopBtn.disabled      = false;
    trackDot.className    = "status-dot online";
    trackText.textContent = "Tracking actif";
    watchId = navigator.geolocation.watchPosition(sendPosition,
      err => console.error("GPS:", err),
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  });

  stopBtn.addEventListener("click", () => {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    startBtn.disabled     = false;
    stopBtn.disabled      = true;
    trackDot.className    = "status-dot offline";
    trackText.textContent = "Tracking arrêté";
    db.ref(`bus/${BUS_ID}`).update({ updatedAt: 0 });
  });

  db.ref("requests").on("value", snap => {
    const data  = snap.val() || {};
    pendingReqs = data;
    reqList.innerHTML = "";
    const entries = Object.entries(data);
    reqCount.textContent = entries.length;

    // Supprimer marqueurs des arrêts qui n'ont plus de demandes
    Object.keys(reqMarkers).forEach(stopId => {
      const stillHas = entries.some(([, req]) => req.stopId === stopId);
      if (!stillHas) { map.removeLayer(reqMarkers[stopId]); delete reqMarkers[stopId]; }
    });

    if (!entries.length) {
      reqList.innerHTML = `<li class="empty-state">Aucune demande en cours</li>`;
      return;
    }

    // Grouper par arrêt
    const byStop = {};
    entries.forEach(([id, req]) => {
      if (!byStop[req.stopId]) {
        byStop[req.stopId] = { stopName: req.stopName, lat: req.lat, lng: req.lng, ids: [], oldest: req.timestamp };
      }
      byStop[req.stopId].ids.push(id);
      if (req.timestamp < byStop[req.stopId].oldest) byStop[req.stopId].oldest = req.timestamp;
    });

    Object.entries(byStop).forEach(([stopId, group]) => {
      // Un seul marqueur par arrêt
      if (!reqMarkers[stopId]) {
        reqMarkers[stopId] = L.marker([group.lat, group.lng], { icon: makeRequestIcon() })
          .addTo(map)
          .bindPopup(`
            <strong style="color:#003366">${group.stopName}</strong><br/>
            <span style="font-size:0.78rem;color:#888">${group.ids.length} demande(s)</span>
          `);
      } else {
        reqMarkers[stopId].getPopup()?.setContent(`
          <strong style="color:#003366">${group.stopName}</strong><br/>
          <span style="font-size:0.78rem;color:#888">${group.ids.length} demande(s)</span>
        `);
      }

      // Item liste groupé
      const li = document.createElement("li");
      li.className = "request-item";
      li.innerHTML = `
        <strong>${group.stopName}</strong>
        <span class="meta">👥 ${group.ids.length} personne${group.ids.length > 1 ? "s" : ""} en attente</span>
        <span class="meta">🕐 Depuis ${formatTime(group.oldest)}</span>
        <button class="btn btn-success"
          style="margin-top:8px;padding:7px 14px;font-size:0.82rem"
          onclick="treatStop('${stopId}', '${group.stopName}')">
          ✓ Traité — ${group.stopName}
        </button>
      `;
      reqList.appendChild(li);
    });
  });
}

// ── Traiter toutes les demandes d'un arrêt (appelé depuis HTML) ──
function treatStop(stopId, stopName) {
  db.ref("requests").once("value").then(snap => {
    const data = snap.val() || {};
    const updates = {};
    Object.entries(data).forEach(([id, req]) => {
      if (req.stopId === stopId) updates[id] = null;
    });
    db.ref("requests").update(updates).then(() => {
      console.log(`Arrêt "${stopName}" traité — ${Object.keys(updates).length} demande(s) supprimée(s)`);
    });
  });
}

// ── Auto-init selon la page ──
document.addEventListener("DOMContentLoaded", () => {
  initUserPage();
  initDriverPage();
});
