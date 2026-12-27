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
    `;
  }

  return { render };
})();
