/* ============================================
   Life OS — Today View (Apple-style)
   ============================================ */

const Today = (() => {
  const DAYS = [
    "Sunday", "Monday", "Tuesday", "Wednesday",
    "Thursday", "Friday", "Saturday",
  ];
  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  function render() {
    const now = new Date();
    const day = now.getDate();
    const monthStr = MONTHS[now.getMonth()];
    const dayName = DAYS[now.getDay()];

    const categories = State.get("categories");
    const allItems = State.get("items");
    const today = State.today();
    const habitLogs = State.get("habitLogs");

    let tasksDone = 0, tasksTotal = 0;
    let habitsDone = 0, habitsTotal = 0;
    let todaySpend = 0;
    let alerts = [];
    let todayEvents = [];

    for (const cat of categories) {
      const items = allItems[cat.id] || [];

      if (cat.name === "Tasks") {
        tasksTotal = items.filter(i => !i.data.done).length;
        tasksDone = items.filter(i => i.data.done).length;
        const todayTasks = items.filter(
          i => !i.data.done && (i.data.deadline === today || i.data.deadline < today),
        );
        todayTasks.forEach(t => {
          if (t.data.deadline < today) {
            alerts.push({
              text: `Overdue: "${t.data.title}"`,
            });
          }
          todayEvents.push({
            title: t.data.title,
            time: t.data.deadline < today ? "Overdue" : "",
            type: t.data.deadline < today ? "overdue" : "today",
            priority: t.data.priority,
          });
        });
      }

      if (cat.name === "Habits") {
        habitsTotal = items.length;
        items.forEach(item => {
          const logs = habitLogs[item.id] || {};
          if (logs[today]?.done) habitsDone++;
        });
      }

      if (cat.name === "Expenses") {
        items.forEach(i => {
          if (i.data.date === today) {
            todaySpend += parseFloat(i.data.amount) || 0;
          }
        });
      }

      if (cat.name === "Subscriptions") {
        items.forEach(i => {
          if (i.data.status === "Free Trial" && i.data.trial_end) {
            const days = State.daysUntil(i.data.trial_end);
            if (days >= 0 && days <= 3) {
              alerts.push({
                text: `${i.data.service} trial ends in ${days}d`,
              });
            }
          }
        });
      }

      if (cat.name === "Contacts") {
        items.forEach(i => {
          if (i.data.birthday) {
            const bday = i.data.birthday.slice(5);
            const todayMD = today.slice(5);
            if (bday === todayMD) {
              alerts.push({
                text: `${i.data.name}'s birthday today`,
              });
            }
          }
        });
      }
    }

    const hour = now.getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

    const summaryParts = [];
    if (tasksTotal > 0) summaryParts.push(`${tasksTotal} task${tasksTotal > 1 ? "s" : ""} remaining`);
    if (habitsTotal > 0) summaryParts.push(`${habitsDone} of ${habitsTotal} habits done`);
    const summaryText = summaryParts.length ? summaryParts.join(", ") : "Nothing planned today.";

    return `
      <div class="header">
        <div class="header-date">${dayName}, ${monthStr} ${day}</div>
        <div class="header-greeting-row">
          <div class="header-avatar-wrap">
            <img class="header-avatar" src="https://raw.githubusercontent.com/polfot/imgs/refs/heads/main/prfl/face_emoji.png" alt="">
          </div>
          <div>
            <div class="header-greeting">${greeting},</div>
            <div class="header-greeting">Foivos! <span class="wave-emoji">\u{1F44B}</span></div>
            <div class="header-summary">${summaryText}</div>
          </div>
        </div>
      </div>


      ${alerts.length ? `
        <div class="alert-banner">
          <span>⚠</span>
          <span>${alerts.map(a => a.text).join(" · ")}</span>
        </div>
      ` : ""}

      ${todayEvents.length ? `
        <div style="margin:8px 16px 4px">
          <div class="grouped-card" style="margin:0">
            ${todayEvents.map(ev => `
              <div class="list-item">
                <div class="timeline-dot" style="background:var(--priority-${ev.priority === "High" ? "high" : ev.priority === "Low" ? "low" : "medium"})"></div>
                <div class="list-content">
                  <div class="list-title">${ev.title}</div>
                </div>
                ${ev.time ? `<span class="deadline-tag ${ev.type === "overdue" ? "urgent" : "soon"}">${ev.time}</span>` : ""}
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}

      ${_renderMiniCal(categories, allItems, today)}
    `;
  }

  let _miniCalMonth = null;

  const CAT_COLORS = {
    Tasks:"#FF3B30", Habits:"#34C759", Expenses:"#FF9500",
    Journal:"#5856D6", Subscriptions:"#007AFF", Contacts:"#FF2D55",
    Goals:"#AF52DE", Projects:"#5AC8FA", Travel:"#30B0C7",
    Stadiums:"#FFD60A", "Work Leave":"#007AFF", Books:"#A2845E", Movies:"#FF6482",
  };
  const DATE_KEYS = ["date","deadline","renewal_date"];

  function _renderMiniCal(categories, allItems, today) {
    const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
    const viewMonth = _miniCalMonth || currentMonth;
    const [year, month] = viewMonth.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const prevMonthDays = new Date(year, month - 1, 0).getDate();

    let startDow = new Date(year, month - 1, 1).getDay() - 1;
    if (startDow < 0) startDow = 6;

    const EXCLUDE = new Set(["Expenses", "Work Leave"]);
    const dayEntries = {};
    for (const cat of categories) {
      if (EXCLUDE.has(cat.name)) continue;
      const items = allItems[cat.id] || [];
      const color = cat.color || CAT_COLORS[cat.name] || "#98989e";
      for (const item of items) {
        for (const key of DATE_KEYS) {
          const d = item.data[key];
          if (d && d.startsWith(viewMonth)) {
            (dayEntries[d] = dayEntries[d] || []).push({ cat: cat.name, color });
            break;
          }
        }
      }
    }

    const usedCats = {};
    for (const entries of Object.values(dayEntries)) {
      for (const e of entries) usedCats[e.cat] = e.color;
    }

    let html = `<div id="mini-cal-container" style="margin:8px 16px 4px"><div class="grouped-card" style="margin:0"><div class="work-calendar">`;
    html += `<div class="work-cal-header">
      <span class="work-cal-title">${MONTHS[month - 1]} <span style="font-weight:400;color:var(--text-secondary)">${year}</span></span>
      <div class="work-cal-arrows">
        <button class="work-cal-nav" onclick="event.stopPropagation();Today.miniCalNav(-1)">\u2039</button>
        <button class="work-cal-nav" onclick="event.stopPropagation();Today.miniCalNav(1)">\u203A</button>
      </div>
    </div>`;

    html += '<div class="work-cal-grid mini-cal-grid">';
    const DOW = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
    for (const d of DOW) html += `<div class="work-cal-dow">${d}</div>`;

    for (let i = startDow - 1; i >= 0; i--) {
      html += `<div class="work-cal-day prev-month"><span class="work-cal-num">${prevMonthDays - i}</span></div>`;
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
      const entries = dayEntries[dateStr] || [];
      const isToday = dateStr === today;
      const dots = entries.slice(0, 3);

      html += `<div class="work-cal-day${isToday ? " today" : ""}${entries.length ? " has-entry" : ""}">`;
      html += `<span class="work-cal-num">${d}</span>`;
      if (dots.length) {
        html += `<div class="mini-cal-dots">`;
        for (const e of dots) html += `<div class="mini-cal-dot" style="background:${e.color}"></div>`;
        html += `</div>`;
      }
      html += `</div>`;
    }

    const totalCells = startDow + daysInMonth;
    const remaining = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
    for (let i = 1; i <= remaining; i++) {
      html += `<div class="work-cal-day next-month"><span class="work-cal-num">${i}</span></div>`;
    }

    html += '</div>';

    if (Object.keys(usedCats).length) {
      html += '<div class="work-cal-legend">';
      for (const [name, color] of Object.entries(usedCats)) {
        html += `<div class="work-cal-legend-item"><div class="work-cal-legend-dot" style="background:${color}"></div><span>${name}</span></div>`;
      }
      html += '</div>';
    }

    html += '</div></div></div>';
    return html;
  }

  function miniCalNav(delta) {
    const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
    const vm = _miniCalMonth || currentMonth;
    const [y, m] = vm.split("-").map(Number);
    const nd = new Date(y, m - 1 + delta, 1);
    _miniCalMonth = `${nd.getFullYear()}-${String(nd.getMonth() + 1).padStart(2, "0")}`;

    const container = document.getElementById("mini-cal-container");
    if (container) {
      const categories = State.get("categories");
      const allItems = State.get("items");
      const today = State.today();
      const wrapper = document.createElement("div");
      wrapper.innerHTML = _renderMiniCal(categories, allItems, today);
      container.replaceWith(wrapper.firstElementChild);
    }
  }

  return { render, miniCalNav };
})();
