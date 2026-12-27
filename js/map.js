/* ============================================
   Life OS — Travel Map (Apple MapKit JS)
   ============================================ */

const TravelMap = (() => {
  let _map = null;
  let _overlays = [];
  let _annotations = [];
  let _countriesData = null;
  let _currentCategory = null;
  let _currentStatuses = [];
  let _mapkitReady = false;
  let _pendingRender = null;
  let _activeFilters = {
    Completed: true,
    Visited: true,
    Planned: true,
    "Want to Go": true,
  };
  const STATUS_COLORS = {
    Completed: "#98AA6D",
    Visited: "#98AA6D",
    Planned: "#93B2BB",
    "Want to Go": "#DDAB63",
  };

  const COUNTRIES_URL =
    "https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson";

  const COUNTRY_ALIASES = {
    "Republic of Serbia": "Serbia",
    "Czechia": "Czech Republic",
    "United Republic of Tanzania": "Tanzania",
  };

  function initMapKit() {
    _mapkitReady = true;
    if (_pendingRender) {
      const { containerId, items, category } = _pendingRender;
      _pendingRender = null;
      render(containerId, items, category);
    }
  }

  function render(containerId, items, category) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (!_mapkitReady) {
      _pendingRender = { containerId, items, category };
      container.innerHTML = '<div style="padding:var(--space-lg);text-align:center;color:var(--text-secondary)">Loading map…</div>';
      return;
    }

    const schema = (category && category.schema) || [];
    const statusField = schema.find((f) => f.key === "status");
    const statuses = statusField
      ? statusField.options
      : ["Completed", "Planned", "Want to Go"];

    statuses.forEach((s) => {
      if (_activeFilters[s] === undefined) _activeFilters[s] = true;
    });

    container.innerHTML = `
      <div id="travel-map" style="width:100%;height:400px;border-radius:var(--radius-md);overflow:hidden"></div>
      <div class="map-stats" id="map-stats"></div>
    `;

    _currentCategory = category;
    _currentStatuses = statuses;
    setTimeout(() => _initMap(items), 100);
  }

  function _initMap(items) {
    const mapEl = document.getElementById("travel-map");
    if (!mapEl) return;

    if (_map) {
      _map.destroy();
      _map = null;
    }

    _map = new mapkit.Map("travel-map", {
      center: new mapkit.Coordinate(35, 25),
      cameraDistance: 15000000,
      mapType: mapkit.Map.MapTypes.MutedStandard,
      showsCompass: mapkit.FeatureVisibility.Hidden,
      showsMapTypeControl: false,
      showsZoomControl: true,
      showsScale: mapkit.FeatureVisibility.Hidden,
      colorScheme: mapkit.Map.ColorSchemes.Light,
      padding: new mapkit.Padding(10, 10, 10, 10),
    });

    _loadCountries(items);
    _addAnnotations(items);
    _renderStats(items);
  }

  async function _loadCountries(items) {
    if (!_countriesData) {
      try {
        const resp = await fetch(COUNTRIES_URL);
        _countriesData = await resp.json();
      } catch (e) {
        console.error("Failed to load countries GeoJSON:", e);
        return;
      }
    }

    const visitedCountries = {};
    for (const item of items) {
      if (item.data.country && item.data.status) {
        const existing = visitedCountries[item.data.country];
        if (
          !existing ||
          _statusPriority(item.data.status) > _statusPriority(existing)
        ) {
          visitedCountries[item.data.country] = item.data.status;
        }
      }
    }

    _overlays.forEach((o) => _map.removeOverlay(o));
    _overlays = [];

    for (const feature of _countriesData.features) {
      const raw = feature.properties.ADMIN || feature.properties.name;
      const name = COUNTRY_ALIASES[raw] || raw;
      const status = visitedCountries[name];
      if (!status || !_activeFilters[status]) continue;

      const color = STATUS_COLORS[status];
      const polygons = _geoJsonToOverlays(feature.geometry, color);
      polygons.forEach((p) => {
        _map.addOverlay(p);
        _overlays.push(p);
      });
    }
  }

  function _geoJsonToOverlays(geometry, color) {
    const overlays = [];

    function coordsToPolygon(ring) {
      return ring.map(
        (c) => new mapkit.Coordinate(c[1], c[0])
      );
    }

    if (geometry.type === "Polygon") {
      const points = coordsToPolygon(geometry.coordinates[0]);
      const style = new mapkit.Style({
        fillColor: color,
        fillOpacity: 0.2,
        strokeColor: color,
        strokeOpacity: 0.5,
        lineWidth: 1,
      });
      const overlay = new mapkit.PolygonOverlay(points, { style });
      overlays.push(overlay);
    } else if (geometry.type === "MultiPolygon") {
      for (const polygon of geometry.coordinates) {
        const points = coordsToPolygon(polygon[0]);
        const style = new mapkit.Style({
          fillColor: color,
          fillOpacity: 0.2,
          strokeColor: color,
          strokeOpacity: 0.5,
          lineWidth: 1,
        });
        const overlay = new mapkit.PolygonOverlay(points, { style });
        overlays.push(overlay);
      }
    }

    return overlays;
  }

  function _statusPriority(status) {
    return { "Want to Go": 1, Planned: 2, Completed: 3 }[status] || 0;
  }

  function _addAnnotations(items) {
    _annotations.forEach((a) => _map.removeAnnotation(a));
    _annotations = [];

    const coords = [];

    for (const item of items) {
      const d = item.data;
      if (!d.latitude || !d.longitude) continue;
      if (!_activeFilters[d.status]) continue;

      const color = STATUS_COLORS[d.status] || "#98AA6D";
      const coord = new mapkit.Coordinate(
        parseFloat(d.latitude),
        parseFloat(d.longitude)
      );
      coords.push(coord);

      let annotation;

      if (d.photo) {
        annotation = new mapkit.Annotation(coord, (coordinate) => {
          const el = document.createElement("div");
          el.className = "map-photo-pin";
          el.style.borderColor = "#fff";
          el.innerHTML = `<img src="${d.photo}" alt="">`;
          return el;
        }, {
          title: d.destination || "Untitled",
          subtitle: d.country || "",
          anchorOffset: new DOMPoint(0, -20),
        });
      } else {
        annotation = new mapkit.MarkerAnnotation(coord, {
          color: color,
          title: d.destination || "Untitled",
          subtitle: d.country || "",
          glyphText: "✈",
        });
      }

      _map.addAnnotation(annotation);
      _annotations.push(annotation);
    }

    if (coords.length > 1) {
      const region = _boundingRegion(coords);
      _map.setRegionAnimated(region, true);
    } else if (coords.length === 1) {
      _map.setCenterAnimated(coords[0], true);
    }
  }

  function _boundingRegion(coords) {
    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
    for (const c of coords) {
      if (c.latitude < minLat) minLat = c.latitude;
      if (c.latitude > maxLat) maxLat = c.latitude;
      if (c.longitude < minLng) minLng = c.longitude;
      if (c.longitude > maxLng) maxLng = c.longitude;
    }
    const latSpan = (maxLat - minLat) * 1.4 || 10;
    const lngSpan = (maxLng - minLng) * 1.4 || 10;
    return new mapkit.CoordinateRegion(
      new mapkit.Coordinate((minLat + maxLat) / 2, (minLng + maxLng) / 2),
      new mapkit.CoordinateSpan(latSpan, lngSpan)
    );
  }

  const COUNTRY_ISO = {
    "Afghanistan":"AF","Albania":"AL","Algeria":"DZ","Andorra":"AD","Angola":"AO",
    "Argentina":"AR","Armenia":"AM","Australia":"AU","Austria":"AT","Azerbaijan":"AZ",
    "Bahamas":"BS","Bahrain":"BH","Bangladesh":"BD","Barbados":"BB","Belarus":"BY",
    "Belgium":"BE","Belize":"BZ","Benin":"BJ","Bhutan":"BT","Bolivia":"BO",
    "Bosnia and Herzegovina":"BA","Botswana":"BW","Brazil":"BR","Brunei":"BN","Bulgaria":"BG",
    "Burkina Faso":"BF","Burundi":"BI","Cambodia":"KH","Cameroon":"CM","Canada":"CA",
    "Cape Verde":"CV","Central African Republic":"CF","Chad":"TD","Chile":"CL","China":"CN",
    "Colombia":"CO","Comoros":"KM","Congo":"CG","Costa Rica":"CR","Croatia":"HR",
    "Cuba":"CU","Cyprus":"CY","Czech Republic":"CZ","Czechia":"CZ","Denmark":"DK",
    "Djibouti":"DJ","Dominican Republic":"DO","Ecuador":"EC","Egypt":"EG","El Salvador":"SV",
    "Estonia":"EE","Ethiopia":"ET","Fiji":"FJ","Finland":"FI","France":"FR",
    "Gabon":"GA","Gambia":"GM","Georgia":"GE","Germany":"DE","Ghana":"GH",
    "Greece":"GR","Guatemala":"GT","Guinea":"GN","Guyana":"GY","Haiti":"HT",
    "Honduras":"HN","Hungary":"HU","Iceland":"IS","India":"IN","Indonesia":"ID",
    "Iran":"IR","Iraq":"IQ","Ireland":"IE","Israel":"IL","Italy":"IT",
    "Jamaica":"JM","Japan":"JP","Jordan":"JO","Kazakhstan":"KZ","Kenya":"KE",
    "Kuwait":"KW","Kyrgyzstan":"KG","Laos":"LA","Latvia":"LV","Lebanon":"LB",
    "Libya":"LY","Liechtenstein":"LI","Lithuania":"LT","Luxembourg":"LU","Madagascar":"MG",
    "Malawi":"MW","Malaysia":"MY","Maldives":"MV","Mali":"ML","Malta":"MT",
    "Mauritania":"MR","Mauritius":"MU","Mexico":"MX","Moldova":"MD","Monaco":"MC",
    "Mongolia":"MN","Montenegro":"ME","Morocco":"MA","Mozambique":"MZ","Myanmar":"MM",
    "Namibia":"NA","Nepal":"NP","Netherlands":"NL","New Zealand":"NZ","Nicaragua":"NI",
    "Niger":"NE","Nigeria":"NG","North Macedonia":"MK","Norway":"NO","Oman":"OM",
    "Pakistan":"PK","Palestine":"PS","Panama":"PA","Paraguay":"PY","Peru":"PE",
    "Philippines":"PH","Poland":"PL","Portugal":"PT","Qatar":"QA","Romania":"RO",
    "Russia":"RU","Rwanda":"RW","Saudi Arabia":"SA","Senegal":"SN","Serbia":"RS",
    "Singapore":"SG","Slovakia":"SK","Slovenia":"SI","Somalia":"SO","South Africa":"ZA",
    "South Korea":"KR","Spain":"ES","Sri Lanka":"LK","Sudan":"SD","Sweden":"SE",
    "Switzerland":"CH","Syria":"SY","Taiwan":"TW","Tajikistan":"TJ","Tanzania":"TZ",
    "Thailand":"TH","Togo":"TG","Trinidad and Tobago":"TT","Tunisia":"TN","Turkey":"TR",
    "Turkmenistan":"TM","Uganda":"UG","Ukraine":"UA","United Arab Emirates":"AE",
    "United Kingdom":"GB","United States":"US","Uruguay":"UY","Uzbekistan":"UZ",
    "Vatican City":"VA","Venezuela":"VE","Vietnam":"VN","Yemen":"YE","Zambia":"ZM","Zimbabwe":"ZW",
    "Kosovo":"XK","North Korea":"KP","South Sudan":"SS","Eritrea":"ER",
    "Democratic Republic of the Congo":"CD","Ivory Coast":"CI","Eswatini":"SZ",
    "Papua New Guinea":"PG","Timor-Leste":"TL","Cabo Verde":"CV",
  };

  function _renderStats(items) {
    const statsEl = document.getElementById("map-stats");
    if (!statsEl) return;

    const visitedCountries = [...new Set(
      items
        .filter(i => i.data.country && (i.data.status === "Completed" || i.data.status === "Visited"))
        .map(i => i.data.country)
    )];

    const visited = items.filter(i => i.data.country && (i.data.status === "Completed" || i.data.status === "Visited"));
    const countryStats = {};
    for (const item of visited) {
      const c = item.data.country;
      if (!countryStats[c]) countryStats[c] = { trips: 0, cities: new Set(), days: 0 };
      countryStats[c].trips++;
      if (item.data.destination) countryStats[c].cities.add(item.data.destination);
      if (item.data.date_from) {
        const from = new Date(item.data.date_from);
        const to = item.data.date_to ? new Date(item.data.date_to) : from;
        countryStats[c].days += Math.max(1, Math.round((to - from) / 86400000) + 1);
      }
    }

    let html = `<div class="map-stat"><span class="map-stat-num">${visitedCountries.length}</span>Countries</div>`;
    if (visitedCountries.length) {
      html += `<div class="map-flags">${visitedCountries.map(c => {
        const iso = COUNTRY_ISO[c];
        if (!iso) return "";
        const s = countryStats[c] || { trips: 0, cities: new Set(), days: 0 };
        const tipLines = [
          `${c}`,
          `${s.trips} trip${s.trips !== 1 ? "s" : ""}`,
          `${s.cities.size} cit${s.cities.size !== 1 ? "ies" : "y"}`,
          `${s.days} day${s.days !== 1 ? "s" : ""}`,
        ];
        return `<div class="map-flag-wrap" onclick="TravelMap._showFlagTip(this)">
          <img class="map-flag" src="https://flagcdn.com/w80/${iso.toLowerCase()}.png" alt="${c}">
          <div class="flag-tooltip"><strong>${tipLines[0]}</strong><br>${tipLines[1]} · ${tipLines[2]} · ${tipLines[3]}</div>
        </div>`;
      }).join("")}</div>`;
    }
    statsEl.innerHTML = html;
  }

  function _showFlagTip(el) {
    const tip = el.querySelector(".flag-tooltip");
    if (!tip) return;
    const wasVisible = tip.classList.contains("visible");
    document.querySelectorAll(".flag-tooltip.visible").forEach(t => { t.classList.remove("visible"); t.style.left = ""; t.style.transform = ""; });
    if (!wasVisible) {
      tip.style.left = "50%";
      tip.style.transform = "translateX(-50%)";
      tip.style.right = "";
      tip.style.setProperty("--arrow-left", "50%");
      tip.classList.add("visible");
      const rect = tip.getBoundingClientRect();
      const flagRect = el.getBoundingClientRect();
      const flagCenter = flagRect.left + flagRect.width / 2;
      if (rect.left < 8) {
        tip.style.left = "0";
        tip.style.transform = "translateX(0)";
        tip.style.setProperty("--arrow-left", Math.max(12, flagCenter - rect.left) + "px");
      } else if (rect.right > window.innerWidth - 8) {
        const shift = rect.right - window.innerWidth + 8;
        tip.style.left = "50%";
        tip.style.transform = `translateX(calc(-50% - ${shift}px))`;
        const newRect = tip.getBoundingClientRect();
        tip.style.setProperty("--arrow-left", Math.min(newRect.width - 12, flagCenter - newRect.left) + "px");
      }
      setTimeout(() => {
        const close = (e) => { if (!el.contains(e.target)) { tip.classList.remove("visible"); tip.style.left = ""; tip.style.transform = ""; tip.style.right = ""; document.removeEventListener("click", close); } };
        document.addEventListener("click", close);
      }, 0);
    }
  }

  function toggleFilter(status, containerId) {
    _activeFilters[status] = !_activeFilters[status];
    if (_currentCategory) {
      const items = State.getCategoryItems(_currentCategory.id);
      render(containerId, items, _currentCategory);
    }
  }

  function flagUrl(country) {
    const iso = COUNTRY_ISO[country];
    return iso ? `https://flagcdn.com/w40/${iso.toLowerCase()}.png` : "";
  }

  if (typeof mapkit !== "undefined" && mapkit.loadedLibraries && mapkit.loadedLibraries.length) {
    setTimeout(initMapKit, 0);
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      if (typeof mapkit !== "undefined" && !_mapkitReady) {
        const check = setInterval(() => {
          if (mapkit.loadedLibraries && mapkit.loadedLibraries.length) {
            clearInterval(check);
            initMapKit();
          }
        }, 200);
      }
    });
  }

  return { render, toggleFilter, initMapKit, _showFlagTip, flagUrl };
})();
