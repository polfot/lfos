/* ============================================
   Life OS — Widget Renderer (Apple-style)
   ============================================ */

const Widgets = (() => {
  const EXPENSE_COLORS = {
    Food: "#DDAB63",
    Transport: "#93B2BB",
    Entertainment: "#D1745D",
    Bills: "#455546",
    Shopping: "#98AA6D",
    Other: "#E5DECF",
  };

  const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const MONTHS_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];

  const WORK_COLORS = {
    "Leave": "#007AFF",
    "Telework": "#34C759",
    "Telework from Abroad": "#5856D6",
    "Sick Leave (Doctor)": "#FF9500",
    "Sick Leave (No Doctor)": "#FF3B30",
  };

  let _workViewMonth = null;

  function renderWidget(category, items) {
    const cat = category;
    const widgetId = `widget-${cat.id}`;
    const collapsed = _getCollapsedState()[cat.id] ? " collapsed" : "";

    const html = `
      <div class="widget${collapsed}" id="${widgetId}" data-cat-id="${cat.id}" draggable="true">
        <div class="section-header" onclick="Widgets.toggleCollapse('${widgetId}')" ondblclick="Schema.openCategoryEditor(State.getCategory('${cat.id}'))">
          <div>
            <span class="section-title">${cat.name}</span>
            <span class="section-badge">${items.length}</span>
          </div>
          <div class="widget-controls">
            <button class="wctl-btn" onclick="event.stopPropagation();Widgets.toggleCollapse('${widgetId}')" title="Minimize"><span class="wctl-chevron ${collapsed ? "collapsed" : ""}">\u276F</span></button>
            <button class="wctl-btn" onclick="event.stopPropagation();Widgets.moveWidget('${cat.id}',-1)" title="Move up">\u25B2</button>
            <button class="wctl-btn" onclick="event.stopPropagation();Widgets.moveWidget('${cat.id}',1)" title="Move down">\u25BC</button>
            <button class="wctl-btn" onclick="event.stopPropagation();Widgets.addItem('${cat.id}')" title="Add">+</button>
            <button class="wctl-btn" onclick="event.stopPropagation();Widgets.hideWidget('${cat.id}')" title="Hide">\u2715</button>
          </div>
        </div>
        <div class="widget-body">
          ${_renderCategoryBody(cat, items)}
        </div>
      </div>
    `;
    return html;
  }

  function _renderCategoryBody(cat, items) {
    switch (cat.name) {
      case "Tasks": return _renderTasks(cat, items);
      case "Habits": return _renderHabits(cat, items);
      case "Expenses": return _renderExpenses(cat, items);
      case "Journal": return _renderJournal(cat, items);
      case "Subscriptions": return _renderSubscriptions(cat, items);
      case "Travel": return _renderTravel(cat, items);
      case "Stadiums": return _renderTravel(cat, items);
      case "Work Leave": return _renderWork(cat, items);
      default: return _renderGeneric(cat, items);
    }
  }

  // ---- Tasks (Apple Reminders style) ----
  function _renderTasks(cat, items) {
    const active = items
      .filter(i => !i.data.done)
      .sort((a, b) => {
        const po = { High: 0, Medium: 1, Low: 2 };
        const pDiff = (po[a.data.priority] || 1) - (po[b.data.priority] || 1);
        if (pDiff !== 0) return pDiff;
        return (a.data.deadline || "9999").localeCompare(b.data.deadline || "9999");
      });
    const done = items.filter(i => i.data.done);

    if (!active.length && !done.length) return _emptyState("No tasks yet");

    let html = '<div class="grouped-card" style="margin:0 0 2px">';

    for (const item of active.slice(0, 5)) {
      const d = item.data;
      const deadlineTag = d.deadline ? _deadlineTag(d.deadline) : "";
      html += `
        <div class="list-item" onclick="Widgets.editItem('${cat.id}','${item.id}')">
          <div class="task-check ${d.done ? "done" : ""}" onclick="event.stopPropagation();Widgets.toggleTaskDone('${cat.id}','${item.id}',${!d.done})"></div>
          <div class="list-content">
            <div class="list-title">${_esc(d.title || "Untitled")}</div>
            ${d.notes ? `<div class="list-subtitle">${_esc(d.notes).substring(0, 50)}</div>` : ""}
          </div>
          ${deadlineTag}
        </div>
      `;
    }

    if (done.length) {
      html += `
        <div class="list-item" style="justify-content:center">
          <button class="section-action" onclick="Widgets.showCompleted('${cat.id}')" style="font-size:var(--font-sm)">${done.length} completed — tap to view</button>
        </div>
      `;
    }

    html += "</div>";
    return html;
  }

  // ---- Habits (compact dots) ----
  function _renderHabits(cat, items) {
    if (!items.length) return _emptyState("Add a habit to get started");

    const today = State.today();
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return d.toISOString().slice(0, 10);
    });

    let html = '<div class="grouped-card" style="margin:0 0 2px">';

    for (const item of items) {
      const d = item.data;
      const logs = State.get("habitLogs")[item.id] || {};
      const isToday = logs[today]?.done;

      html += `
        <div class="list-item" onclick="Widgets.toggleHabit('${item.id}','${today}','${cat.id}')">
          <div class="list-content">
            <div class="list-title" style="${isToday ? "" : "color:var(--text-primary)"}">${_esc(d.name)}</div>
          </div>
          <div class="habit-dots">
            ${last7.map(day => {
              const done = logs[day]?.done;
              return `<div class="habit-dot ${done ? "active" : ""}"></div>`;
            }).join("")}
          </div>
        </div>
      `;
    }

    html += "</div>";
    return html;
  }

  // ---- Expenses (donut chart) ----
  function _renderExpenses(cat, items) {
    const today = State.today();
    const month = today.slice(0, 7);
    const monthItems = items.filter(i => (i.data.date || "").slice(0, 7) === month);
    const total = monthItems.reduce((s, i) => s + (parseFloat(i.data.amount) || 0), 0);

    const byCat = {};
    monthItems.forEach(i => {
      const c = i.data.category || "Other";
      byCat[c] = (byCat[c] || 0) + (parseFloat(i.data.amount) || 0);
    });

    if (!monthItems.length) {
      return _emptyState("No expenses this month") + `
        <div style="padding:8px 0 0">
          <div class="grouped-card" style="margin:0 0 2px">
            <div class="list-item" style="justify-content:center">
              <button class="section-action" onclick="Widgets.showAllExpenses('${cat.id}')" style="font-size:var(--font-sm)">View all expenses</button>
            </div>
          </div>
        </div>`;
    }

    const circumference = 2 * Math.PI * 38;
    let offset = 0;
    const segments = Object.entries(byCat).map(([c, v]) => {
      const pct = total > 0 ? v / total : 0;
      const dash = pct * circumference;
      const seg = { color: EXPENSE_COLORS[c] || "#98989e", dash, offset: -offset, label: c, value: v };
      offset += dash;
      return seg;
    });

    let html = `
      <div class="grouped-card" style="margin:0 0 2px">
        <div class="expense-row">
          <div class="donut-wrap">
            <svg viewBox="0 0 100 100" style="width:100%;height:100%;transform:rotate(-90deg)">
              <circle cx="50" cy="50" r="38" fill="none" stroke="var(--border-subtle)" stroke-width="7"/>
              ${segments.map(s => `<circle cx="50" cy="50" r="38" fill="none" stroke="${s.color}" stroke-width="7" stroke-dasharray="${s.dash.toFixed(1)} ${(circumference - s.dash).toFixed(1)}" stroke-dashoffset="${s.offset.toFixed(1)}" stroke-linecap="round"/>`).join("")}
            </svg>
            <div class="donut-center">
              <div class="donut-amount">&euro;${Math.round(total)}</div>
              <div class="donut-label">Total</div>
            </div>
          </div>
          <div class="legend">
            ${segments.map(s => `
              <div class="legend-row">
                <div class="legend-dot" style="background:${s.color}"></div>
                ${s.label}
                <span class="legend-val">&euro;${s.value.toFixed(0)}</span>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;

    if (items.length) {
      html += `
        <div style="padding:8px 0 0">
          <div class="grouped-card" style="margin:0 0 2px">
            <div class="list-item" style="justify-content:center">
              <button class="section-action" onclick="Widgets.showAllExpenses('${cat.id}')" style="font-size:var(--font-sm)">View all expenses</button>
            </div>
          </div>
        </div>
      `;
    }

    return html;
  }

  // ---- Journal (mood week) ----
  function _renderJournal(cat, items) {
    const sorted = [...items].sort((a, b) => (b.data.date || "").localeCompare(a.data.date || ""));
    const recent = sorted.slice(0, 5);

    if (!recent.length) return _emptyState("Start your journal");

    const today = State.today();
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return d.toISOString().slice(0, 10);
    });
    const DAYS_SHORT = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    const moodMap = {};
    items.forEach(i => { if (i.data.date && i.data.mood) moodMap[i.data.date] = i.data.mood; });
    const moodEmoji = { bad: "\u{1F614}", ok: "\u{1F610}", good: "\u{1F604}" };

    let html = `
      <div class="grouped-card" style="margin:0 0 2px">
        <div class="mood-week">
          ${last7.map(day => {
            const isToday = day === today;
            const mood = moodMap[day];
            const dayName = DAYS_SHORT[new Date(day).getDay()];
            return `
              <div class="mood-day ${isToday ? "today" : ""}">
                <span class="emoji">${mood ? moodEmoji[mood] || "\u00B7" : "\u00B7"}</span>
                ${dayName}
              </div>
            `;
          }).join("")}
        </div>
    `;

    for (const item of recent) {
      const d = item.data;
      html += `
        <div class="list-item" onclick="Widgets.editItem('${cat.id}','${item.id}')">
          <div class="list-content">
            <div class="list-title">${_esc((d.text || "").substring(0, 60))}${(d.text || "").length > 60 ? "..." : ""}</div>
            <div class="list-subtitle">${d.date || ""}</div>
          </div>
        </div>
      `;
    }

    html += "</div>";
    return html;
  }

  // ---- Subscriptions ----
  function _renderSubscriptions(cat, items) {
    if (!items.length) return _emptyState("Add your subscriptions");

    const active = items.filter(i => i.data.status === "\u03B5\u03BD\u03B5\u03C1\u03B3\u03CC" || i.data.status === "free trial");
    const monthlyTotal = active.reduce((s, i) => {
      const cost = parseFloat(i.data.cost) || 0;
      return s + (i.data.cycle === "\u03B5\u03C4\u03AE\u03C3\u03B9\u03BF" ? cost / 12 : cost);
    }, 0);

    let html = `
      <div class="grouped-card" style="margin:0 0 2px">
        <div class="list-item" style="justify-content:center;flex-direction:column;padding:16px">
          <span style="font-size:11px;font-weight:500;color:var(--text-secondary);text-transform:uppercase">Monthly</span>
          <span style="font-size:24px;font-weight:700;letter-spacing:-0.5px">&euro;${monthlyTotal.toFixed(2)}</span>
        </div>
    `;

    for (const item of items) {
      const d = item.data;
      const isTrial = d.status === "free trial";
      const trialTag = isTrial && d.trial_end ? _deadlineTag(d.trial_end) : "";

      html += `
        <div class="list-item" onclick="Widgets.editItem('${cat.id}','${item.id}')">
          <div class="list-content">
            <div class="list-title">${_esc(d.service)}</div>
            <div class="list-subtitle">${isTrial ? "Free trial" : d.cycle || ""}</div>
          </div>
          ${trialTag}
          <span style="font-weight:600;font-size:var(--font-md)">${d.status === "\u03B1\u03BA\u03C5\u03C1\u03C9\u03BC\u03AD\u03BD\u03BF" ? "\u2014" : `&euro;${parseFloat(d.cost || 0).toFixed(2)}`}</span>
          <span style="font-size:var(--font-xs);color:var(--text-secondary)">/${d.cycle === "\u03B5\u03C4\u03AE\u03C3\u03B9\u03BF" ? "yr" : "mo"}</span>
        </div>
      `;
    }

    html += "</div>";
    return html;
  }

  // ---- Travel (horizontal cards + map toggle) ----
  function _renderTravel(cat, items) {
    if (!items.length) return _emptyState("Add your first travel destination");

    const mapContainerId = `travel-map-${cat.id}`;

    let html = `
      <div class="segmented-control">
        <button class="seg-btn active" onclick="Widgets._toggleTravelView('${cat.id}','cards',this)">Cards</button>
        <button class="seg-btn" onclick="Widgets._toggleTravelView('${cat.id}','map',this)">Map</button>
      </div>
      <div id="travel-cards-${cat.id}">
        ${_renderTravelCards(cat, items)}
      </div>
      <div id="${mapContainerId}" style="display:none"></div>
    `;

    return html;
  }

  function _renderTravelCards(cat, items) {
    items = [...items].sort((a, b) =>
      (b.data.date_from || b.data.date || "").localeCompare(a.data.date_from || a.data.date || ""),
    );

    const isStadium = cat.name === "Stadiums";
    let html = '<div class="cards-scroll">';
    for (const item of items) {
      const d = item.data;
      const dest = isStadium ? (d.stadium || d.name || d.title || "") : (d.destination || d.title || "");
      const flagSrc = d.country && typeof TravelMap !== "undefined" ? TravelMap.flagUrl(d.country) : "";

      html += `
        <div class="travel-card" onclick="Widgets.editItem('${cat.id}','${item.id}')">
          <div class="travel-card-img-wrap">
            ${d.photo
              ? `<img class="travel-card-img" src="${d.photo}" alt="${_esc(dest)}">`
              : `<div class="travel-card-img" style="background:var(--bg-input);display:flex;align-items:center;justify-content:center;font-size:32px">\u2708\uFE0F</div>`
            }
            ${flagSrc ? `<div class="travel-card-flag-wrap"><img class="travel-card-flag" src="${flagSrc}" alt="${_esc(d.country)}"></div>` : ""}
          </div>
          <div class="travel-card-title">${_esc(dest)}</div>
          <div class="travel-card-meta">${_esc(d.country || "")}</div>
          ${isStadium ? "" : `<div class="travel-card-date">${_formatTravelDate(d)}</div>`}
        </div>
      `;
    }
    html += "</div>";
    return html;
  }

  function _formatTravelDate(d) {
    if (!d.date_from && !d.date) return d.status || "";

    const from = d.date_from || d.date;
    const to = d.date_to;

    if (!to || from === to) {
      return _shortDate(from);
    }
    const fromDate = new Date(from);
    const toDate = new Date(to);
    if (fromDate.getFullYear() === toDate.getFullYear()) {
      return `${fromDate.getDate()} ${MONTHS_SHORT[fromDate.getMonth()]} - ${toDate.getDate()} ${MONTHS_SHORT[toDate.getMonth()]} ${toDate.getFullYear()}`;
    }
    return `${_shortDate(from)} - ${_shortDate(to)}`;
  }

  function _shortDate(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
  }

  function _toggleTravelView(catId, view, btn) {
    const cardsEl = document.getElementById(`travel-cards-${catId}`);
    const mapEl = document.getElementById(`travel-map-${catId}`);
    if (!cardsEl || !mapEl) return;

    btn.parentElement.querySelectorAll(".seg-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");

    if (view === "map") {
      cardsEl.style.display = "none";
      mapEl.style.display = "block";
      const items = State.getCategoryItems(catId);
      const cat = State.getCategory(catId);
      TravelMap.render(`travel-map-${catId}`, items, cat);
    } else {
      cardsEl.style.display = "block";
      mapEl.style.display = "none";
    }
  }

  // ---- Work (calendar view) ----
  function _renderWork(cat, items) {
    const today = State.today();
    const viewMonth = _workViewMonth || today.slice(0, 7);
    const [year, month] = viewMonth.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const prevMonthDays = new Date(year, month - 1, 0).getDate();

    let startDow = new Date(year, month - 1, 1).getDay() - 1;
    if (startDow < 0) startDow = 6;

    const dayTypes = {};
    for (const item of items) {
      const d = item.data.date;
      if (d && d.startsWith(viewMonth)) dayTypes[d] = item.data.type;
    }

    let html = `<div class="grouped-card" style="margin:0 0 8px"><div class="work-calendar">`;

    html += `
      <div class="work-cal-header">
        <span class="work-cal-title">${MONTHS_FULL[month - 1]} <span style="font-weight:400;color:var(--text-secondary)">${year}</span></span>
        <div class="work-cal-arrows">
          <button class="work-cal-nav" onclick="event.stopPropagation();Widgets._workNav('${cat.id}',-1)">\u2039</button>
          <button class="work-cal-nav" onclick="event.stopPropagation();Widgets._workNav('${cat.id}',1)">\u203A</button>
        </div>
      </div>
    `;

    html += '<div class="work-cal-grid">';
    const DOW = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
    for (const d of DOW) html += `<div class="work-cal-dow">${d}</div>`;

    for (let i = startDow - 1; i >= 0; i--) {
      html += `<div class="work-cal-day prev-month"><span class="work-cal-num">${prevMonthDays - i}</span></div>`;
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
      const type = dayTypes[dateStr];
      const color = type ? WORK_COLORS[type] || "#98989e" : null;
      const isToday = dateStr === today;
      const numStyle = color ? ` style="background:${color};color:#fff"` : "";

      html += `<div class="work-cal-day${isToday ? " today" : ""}${color ? " has-entry" : ""}" onclick="event.stopPropagation();Widgets._workDayClick('${cat.id}','${dateStr}')"><span class="work-cal-num"${numStyle}>${d}</span></div>`;
    }

    const totalCells = startDow + daysInMonth;
    const remaining = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
    for (let i = 1; i <= remaining; i++) {
      html += `<div class="work-cal-day next-month"><span class="work-cal-num">${i}</span></div>`;
    }

    html += '</div>';

    html += '<div class="work-cal-legend">';
    for (const [type, color] of Object.entries(WORK_COLORS)) {
      html += `<div class="work-cal-legend-item"><div class="work-cal-legend-dot" style="background:${color}"></div><span>${type}</span></div>`;
    }
    html += '</div></div></div>';


    const yearItems = items.filter(i => (i.data.date || "").startsWith(String(year)));
    html += `<div class="grouped-card" style="margin:0 0 2px"><div class="work-cal-summary"><div class="work-cal-summary-title">${year} Total</div>`;
    for (const [type, color] of Object.entries(WORK_COLORS)) {
      const typeItems = yearItems.filter(i => i.data.type === type).sort((a, b) => (a.data.date || "").localeCompare(b.data.date || ""));
      html += `<div class="work-summary-group">`;
      if (typeItems.length) {
        html += `<div class="work-cal-summary-row" onclick="event.stopPropagation();Widgets._toggleSummary(this)"><span><span class="work-cal-legend-dot" style="background:${color};display:inline-block;vertical-align:middle;margin-right:6px"></span>${type}</span><span style="font-weight:600"><span class="work-summary-chevron">\u203A</span>${typeItems.length} day${typeItems.length !== 1 ? "s" : ""}</span></div>`;
        html += `<div class="work-summary-detail" style="display:none">`;
        const byMonth = {};
        for (const it of typeItems) {
          const m = parseInt(it.data.date.slice(5, 7), 10);
          (byMonth[m] = byMonth[m] || []).push(it);
        }
        for (const [mNum, mItems] of Object.entries(byMonth)) {
          html += `<div class="work-summary-month">${MONTHS_FULL[parseInt(mNum, 10) - 1]}</div>`;
          for (const it of mItems) {
            const dayNum = parseInt(it.data.date.slice(8, 10), 10);
            const dateObj = new Date(it.data.date + "T12:00:00");
            const dayNames = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
            html += `<div class="work-summary-day" onclick="Widgets.editItem('${cat.id}','${it.id}')"><span>${dayNames[dateObj.getDay()]} ${dayNum}</span>${it.data.notes ? `<span class="work-summary-note">${_esc(it.data.notes)}</span>` : ""}</div>`;
          }
        }
        html += `</div>`;
      } else {
        html += `<div class="work-cal-summary-row"><span><span class="work-cal-legend-dot" style="background:${color};display:inline-block;vertical-align:middle;margin-right:6px"></span>${type}</span><span style="font-weight:600;color:var(--text-tertiary)">0 days</span></div>`;
      }
      html += `</div>`;
    }
    html += '</div></div>';

    return html;
  }

  function _toggleSummary(row) {
    const group = row.closest(".work-summary-group");
    const detail = group.querySelector(".work-summary-detail");
    const chevron = row.querySelector(".work-summary-chevron");
    const open = detail.style.display !== "none";
    detail.style.display = open ? "none" : "block";
    chevron.classList.toggle("open", !open);
  }

  function _workNav(catId, delta) {
    const current = _workViewMonth || State.today().slice(0, 7);
    const [y, m] = current.split("-").map(Number);
    const nd = new Date(y, m - 1 + delta, 1);
    _workViewMonth = `${nd.getFullYear()}-${String(nd.getMonth() + 1).padStart(2, "0")}`;

    const cat = State.getCategory(catId);
    const items = State.getCategoryItems(catId);

    const widget = document.getElementById(`widget-${catId}`);
    if (widget) {
      const body = widget.querySelector(".widget-body");
      if (body) body.innerHTML = _renderWork(cat, items);
    }

    const detailView = document.querySelector(".category-detail-view");
    if (detailView) detailView.innerHTML = _renderCategoryBody(cat, items);
  }

  function _workDayClick(catId, dateStr) {
    const items = State.getCategoryItems(catId);
    const existing = items.find(i => i.data.date === dateStr);
    if (existing) {
      editItem(catId, existing.id);
    } else {
      _addWorkDay(catId, dateStr);
    }
  }

  function _addWorkDay(catId, dateStr) {
    const cat = State.getCategory(catId);
    if (!cat) return;
    const schema = _enrichSchema(cat);
    const prefilled = { date: dateStr };
    const formHtml = Modal.buildForm(schema, prefilled);
    Modal.open({
      title: `New: ${cat.name}`,
      body: formHtml,
      footer: `
        <div style="flex:1"></div>
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-primary" onclick="Widgets._saveNewItem('${catId}')">Save</button>
      `,
    });
  }

  // ---- Generic (card-based or list) ----
  function _renderGeneric(cat, items) {
    if (!items.length) return _emptyState("Empty category");

    const schema = cat.schema || [];
    const titleField = schema.find(f => f.type === "text") || schema[0];
    const isCards = cat.view_type === "cards";
    const imageField = schema.find(f => f.type === "image");

    if (isCards && imageField) {
      return _renderCards(cat, items, schema, titleField, imageField);
    }

    let html = '<div class="grouped-card" style="margin:0 0 2px">';
    for (const item of items) {
      const d = item.data;
      const title = titleField ? d[titleField.key] || "Untitled" : "Item";
      const subtitle = schema.slice(1, 3).map(f => {
        const v = d[f.key];
        if (!v) return null;
        if (f.type === "rating") return "\u2605".repeat(v);
        if (f.type === "checkbox") return v ? "\u2713" : "";
        if (f.type === "tags") return (Array.isArray(v) ? v : []).join(", ");
        if (f.type === "mood") return v === "bad" ? "\u{1F614}" : v === "ok" ? "\u{1F610}" : "\u{1F604}";
        return v;
      }).filter(Boolean).join(" \u00B7 ");

      const numberField = schema.find(f => f.type === "number" && f.label && f.label.includes("\u03C6\u03BF\u03C1"));
      const hasCounter = numberField && d[numberField.key] !== undefined;

      const dateField = schema.find(f => f.type === "date" && f.key !== "date");
      const deadlineTag = dateField && d[dateField.key] ? _deadlineTag(d[dateField.key]) : "";

      html += `
        <div class="list-item" onclick="Widgets.editItem('${cat.id}','${item.id}')">
          <div class="list-content">
            <div class="list-title">${_esc(title)}</div>
            ${subtitle ? `<div class="list-subtitle">${subtitle}</div>` : ""}
          </div>
          ${hasCounter ? `
            <div class="counter-controls">
              <button class="counter-btn" onclick="event.stopPropagation();Widgets.adjustCounter('${cat.id}','${item.id}','${numberField.key}',-1)">\u2212</button>
              <span class="counter-value">${d[numberField.key] || 0}</span>
              <button class="counter-btn" onclick="event.stopPropagation();Widgets.adjustCounter('${cat.id}','${item.id}','${numberField.key}',1)">+</button>
            </div>
          ` : ""}
          ${deadlineTag}
        </div>
      `;
    }
    html += "</div>";
    return html;
  }

  // ---- Image Cards (Movies etc) ----
  function _renderCards(cat, items, schema, titleField, imageField) {
    const ratingField = schema.find(f => f.type === "rating");
    const statusField = schema.find(f => f.type === "dropdown" && f.key.includes("status"));

    let html = '<div class="cards-scroll">';
    for (const item of items) {
      const d = item.data;
      const title = titleField ? d[titleField.key] || "" : "";
      const img = d[imageField.key] || "";
      const rating = ratingField ? d[ratingField.key] : 0;
      const status = statusField ? d[statusField.key] || "" : "";

      const isContact = cat.name === "Contacts";
      html += `
        <div class="image-card${isContact ? " contact-card" : ""}" onclick="Widgets.editItem('${cat.id}','${item.id}')">
          ${img
            ? `<img class="image-card-img" src="${img}" alt="${_esc(title)}">`
            : `<div class="image-card-img" style="display:flex;align-items:center;justify-content:center;font-size:32px;background:var(--bg-input)">${cat.icon}</div>`
          }
          <div class="image-card-title">${_esc(title)}</div>
          <div class="image-card-meta">${status}${rating ? ` \u00B7 <span style="color:var(--accent-orange)">\u2605${rating}</span>` : ""}</div>
        </div>
      `;
    }
    html += "</div>";
    return html;
  }

  // ---- Helpers ----
  function _deadlineTag(dateStr) {
    const days = State.daysUntil(dateStr);
    let cls, text;
    if (days < 0) { cls = "urgent"; text = `${Math.abs(days)}d overdue`; }
    else if (days === 0) { cls = "urgent"; text = "Today"; }
    else if (days <= 3) { cls = "soon"; text = `${days}d`; }
    else { cls = "ok"; text = `${days}d`; }
    return `<span class="deadline-tag ${cls}">${text}</span>`;
  }

  function _emptyState(text) {
    return `<div class="empty-state"><p>${text}</p></div>`;
  }

  // ---- Actions ----
  function _enrichSchema(cat) {
    const schema = cat.schema || [];
    const templates = Schema.getBuiltinTemplates();
    const tmpl = templates.find(t => t.name === cat.name);
    if (!tmpl) return schema;
    return schema.map(f => {
      if (f.type === "text" && !f.options) {
        const tmplField = tmpl.schema.find(tf => tf.key === f.key);
        if (tmplField && tmplField.type === "dropdown" && tmplField.options) {
          return { ...f, type: "dropdown", options: tmplField.options };
        }
      }
      if (f.type === "dropdown" && (!f.options || !f.options.length)) {
        const tmplField = tmpl.schema.find(tf => tf.key === f.key);
        if (tmplField && tmplField.options) {
          return { ...f, options: tmplField.options };
        }
      }
      return f;
    });
  }

  function addItem(categoryId) {
    const cat = State.getCategory(categoryId);
    if (!cat) {
      console.error("Category not found in state:", categoryId);
      App.loadCategories().then(() => {
        const retry = State.getCategory(categoryId);
        if (retry) addItem(categoryId);
        else alert("Category not found. Try refreshing.");
      });
      return;
    }

    const schema = _enrichSchema(cat);
    const formHtml = Modal.buildForm(schema);
    Modal.open({
      title: `New: ${cat.name}`,
      body: formHtml,
      footer: `
        <div style="flex:1"></div>
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-primary" onclick="Widgets._saveNewItem('${categoryId}')">Save</button>
      `,
    });
  }

  async function _saveNewItem(categoryId) {
    const cat = State.getCategory(categoryId);
    if (!cat) { alert("Category not found. Try refreshing."); Modal.close(); return; }
    const data = Modal.collectFormData(cat.schema || []);

    Modal.setLoading(true);
    try {
      await DB.createItem(categoryId, data);
      Modal.close();
      await App.loadCategoryItems(categoryId);
      App.renderDashboard();
    } catch (err) {
      Modal.setLoading(false);
      console.error("Save item error:", err);
      alert("Error: " + err.message);
    }
  }

  function editItem(categoryId, itemId) {
    const cat = State.getCategory(categoryId);
    if (!cat) { alert("Category not found. Try refreshing."); return; }
    const items = State.getCategoryItems(categoryId);
    const item = items.find(i => i.id === itemId);
    if (!item) { alert("Item not found."); return; }

    const schema = _enrichSchema(cat);
    const formHtml = Modal.buildForm(schema, item.data);
    Modal.open({
      title: `Edit ${cat.name}`,
      body: formHtml,
      footer: `
        <button class="btn btn-danger" onclick="Widgets.deleteItem('${categoryId}','${itemId}')">Delete</button>
        <div style="flex:1"></div>
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-primary" onclick="Widgets._saveEditItem('${categoryId}','${itemId}')">Save</button>
      `,
    });
  }

  async function _saveEditItem(categoryId, itemId) {
    const cat = State.getCategory(categoryId);
    if (!cat) { alert("Category not found."); Modal.close(); return; }
    const data = Modal.collectFormData(cat.schema || []);

    Modal.setLoading(true);
    try {
      await DB.updateItem(itemId, data);
      Modal.close();
      await App.loadCategoryItems(categoryId);
      App.renderDashboard();
    } catch (err) {
      Modal.setLoading(false);
      console.error("Update item error:", err);
      alert("Error: " + err.message);
    }
  }

  function deleteItem(categoryId, itemId) {
    Modal.confirm({
      message: "Are you sure you want to delete this item?",
      onConfirm: async () => {
        Modal.setLoading(true);
        try {
          await DB.deleteItem(itemId);
          Modal.close();
          await App.loadCategoryItems(categoryId);
          App.renderDashboard();
        } catch (err) {
          Modal.setLoading(false);
          console.error("Delete error:", err);
        }
      },
    });
  }

  async function toggleTaskDone(categoryId, itemId, done) {
    const items = State.getCategoryItems(categoryId);
    const item = items.find(i => i.id === itemId);
    if (!item) return;

    item.data.done = done;
    try {
      await DB.updateItem(itemId, item.data);
      await App.loadCategoryItems(categoryId);
      App.renderDashboard();
    } catch (err) {
      console.error("Toggle error:", err);
    }
  }

  async function toggleHabit(itemId, date, categoryId) {
    try {
      await DB.toggleHabitLog(itemId, date);
      const logs = State.get("habitLogs");
      if (!logs[itemId]) logs[itemId] = {};
      const current = logs[itemId][date]?.done || false;
      logs[itemId][date] = { done: !current };
      State.set("habitLogs", logs);
      App.renderDashboard();
    } catch (err) {
      console.error("Toggle habit error:", err);
    }
  }

  async function adjustCounter(categoryId, itemId, fieldKey, delta) {
    const items = State.getCategoryItems(categoryId);
    const item = items.find(i => i.id === itemId);
    if (!item) return;

    const current = parseInt(item.data[fieldKey]) || 0;
    item.data[fieldKey] = Math.max(0, current + delta);

    try {
      await DB.updateItem(itemId, item.data);
      await App.loadCategoryItems(categoryId);
      App.renderDashboard();
    } catch (err) {
      console.error("Counter error:", err);
    }
  }

  async function moveWidget(catId, direction) {
    const cats = State.get("categories");
    const idx = cats.findIndex(c => c.id === catId);
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= cats.length) return;
    [cats[idx], cats[newIdx]] = [cats[newIdx], cats[idx]];
    cats.forEach((c, i) => (c.sort_order = i));
    State.set("categories", [...cats]);
    App.renderDashboard();
    try { await DB.reorderCategories(cats.map(c => c.id)); } catch (e) { console.error(e); }
  }

  async function hideWidget(catId) {
    try {
      await DB.updateCategory(catId, { visible: false });
      const cats = State.get("categories");
      const cat = cats.find(c => c.id === catId);
      if (cat) cat.visible = false;
      State.set("categories", [...cats]);
      App.renderDashboard();
    } catch (e) { console.error(e); }
  }

  function showCompleted(categoryId) {
    const cat = State.getCategory(categoryId);
    const items = State.getCategoryItems(categoryId);
    const done = items.filter(i => i.data.done);
    let html = "";
    for (const item of done) {
      const d = item.data;
      html += `
        <div class="list-item">
          <div class="task-check done" onclick="Widgets.toggleTaskDone('${categoryId}','${item.id}',false)"></div>
          <div class="list-content">
            <div class="list-title" style="text-decoration:line-through;color:var(--text-tertiary)">${_esc(d.title || "Untitled")}</div>
          </div>
          <button class="btn-icon" style="width:24px;height:24px;font-size:12px" onclick="Widgets.deleteItem('${categoryId}','${item.id}')">\u2715</button>
        </div>`;
    }
    Modal.open({
      title: "Completed Tasks",
      body: html || '<div class="empty-state"><p>No completed tasks</p></div>',
    });
  }

  function showAllExpenses(categoryId) {
    const cat = State.getCategory(categoryId);
    const items = State.getCategoryItems(categoryId);

    const months = {};
    for (const item of items) {
      const m = (item.data.date || "No date").slice(0, 7);
      if (!months[m]) months[m] = [];
      months[m].push(item);
    }

    const sortedMonths = Object.keys(months).sort((a, b) => b.localeCompare(a));

    let html = "";
    for (const month of sortedMonths) {
      const monthItems = months[month];
      const total = monthItems.reduce((s, i) => s + (parseFloat(i.data.amount) || 0), 0);

      html += `
        <div style="margin-bottom:var(--space-lg)">
          <div style="display:flex;justify-content:space-between;padding:var(--space-sm) 0;margin-bottom:var(--space-sm)">
            <span style="font-weight:700">${month}</span>
            <span style="font-weight:800">&euro;${total.toFixed(2)}</span>
          </div>`;

      for (const item of monthItems.sort((a, b) => (b.data.date || "").localeCompare(a.data.date || ""))) {
        const d = item.data;
        html += `
          <div class="list-item" onclick="Widgets.editItem('${categoryId}','${item.id}')">
            <div class="legend-dot" style="background:${EXPENSE_COLORS[d.category] || "#98989e"}"></div>
            <div class="list-content">
              <div class="list-title">${_esc(d.description || d.category)}</div>
              <div class="list-subtitle">${d.date || ""}</div>
            </div>
            <span style="font-weight:700">&euro;${parseFloat(d.amount || 0).toFixed(2)}</span>
          </div>`;
      }
      html += "</div>";
    }

    const grandTotal = items.reduce((s, i) => s + (parseFloat(i.data.amount) || 0), 0);
    Modal.open({
      title: "All Expenses",
      body: `<div style="text-align:center;margin-bottom:var(--space-lg);padding:var(--space-md);background:var(--bg-input);border-radius:var(--radius-sm)"><div style="font-size:11px;color:var(--text-secondary);text-transform:uppercase">All Time</div><div style="font-size:24px;font-weight:700">&euro;${grandTotal.toFixed(2)}</div></div>` + html,
    });
  }

  function _getCollapsedState() {
    try { return JSON.parse(localStorage.getItem("lifeos_collapsed") || "{}"); } catch { return {}; }
  }

  function toggleCollapse(widgetId) {
    const widget = document.getElementById(widgetId);
    if (!widget) return;
    widget.classList.toggle("collapsed");
    const isCollapsed = widget.classList.contains("collapsed");
    const chevron = widget.querySelector(".wctl-chevron");
    if (chevron) chevron.classList.toggle("collapsed", isCollapsed);
    const catId = widget.dataset.catId;
    if (catId) {
      const state = _getCollapsedState();
      state[catId] = isCollapsed;
      localStorage.setItem("lifeos_collapsed", JSON.stringify(state));
    }
  }

  // ---- Drag & drop ----
  let _draggedWidget = null;

  function initDragDrop(container) {
    container.addEventListener("dragstart", e => {
      const widget = e.target.closest(".widget");
      if (!widget) return;
      _draggedWidget = widget;
      widget.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
    });

    container.addEventListener("dragend", () => {
      if (_draggedWidget) _draggedWidget.classList.remove("dragging");
      document.querySelectorAll(".widget.drag-over").forEach(w => w.classList.remove("drag-over"));
      _draggedWidget = null;
      _saveOrder(container);
    });

    container.addEventListener("dragover", e => {
      e.preventDefault();
      const widget = e.target.closest(".widget");
      if (!widget || widget === _draggedWidget) return;
      document.querySelectorAll(".widget.drag-over").forEach(w => w.classList.remove("drag-over"));
      widget.classList.add("drag-over");
      const rect = widget.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (e.clientY < midY) widget.parentNode.insertBefore(_draggedWidget, widget);
      else widget.parentNode.insertBefore(_draggedWidget, widget.nextSibling);
    });

    let _touchWidget = null;
    let _longPressTimer = null;

    container.addEventListener("touchstart", e => {
      const header = e.target.closest(".section-header");
      if (!header) return;
      const widget = header.closest(".widget");
      _longPressTimer = setTimeout(() => {
        _touchWidget = widget;
        widget.style.opacity = "0.5";
        navigator.vibrate?.(50);
      }, 500);
    }, { passive: true });

    container.addEventListener("touchmove", e => {
      if (_longPressTimer) { clearTimeout(_longPressTimer); _longPressTimer = null; }
      if (!_touchWidget) return;
      const touch = e.touches[0];
      const target = document.elementFromPoint(touch.clientX, touch.clientY);
      const overWidget = target?.closest(".widget");
      if (overWidget && overWidget !== _touchWidget) {
        const rect = overWidget.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (touch.clientY < midY) overWidget.parentNode.insertBefore(_touchWidget, overWidget);
        else overWidget.parentNode.insertBefore(_touchWidget, overWidget.nextSibling);
      }
    }, { passive: true });

    container.addEventListener("touchend", () => {
      if (_longPressTimer) { clearTimeout(_longPressTimer); _longPressTimer = null; }
      if (_touchWidget) {
        _touchWidget.style.opacity = "1";
        _saveOrder(container);
        _touchWidget = null;
      }
    });
  }

  async function _saveOrder(container) {
    const widgets = container.querySelectorAll(".widget[data-cat-id]");
    const orderedIds = Array.from(widgets).map(w => w.dataset.catId);
    try {
      await DB.reorderCategories(orderedIds);
      const cats = State.get("categories");
      orderedIds.forEach((id, i) => {
        const c = cats.find(c => c.id === id);
        if (c) c.sort_order = i;
      });
      State.set("categories", [...cats].sort((a, b) => a.sort_order - b.sort_order));
    } catch (err) { console.error("Reorder error:", err); }
  }

  return {
    renderWidget, renderCategoryBody: _renderCategoryBody,
    addItem, editItem, deleteItem,
    toggleTaskDone, toggleHabit, adjustCounter,
    showAllExpenses, toggleCollapse, moveWidget,
    hideWidget, showCompleted, _toggleTravelView,
    _workNav, _workDayClick, _toggleSummary,
    initDragDrop, _saveNewItem, _saveEditItem,
  };
})();
