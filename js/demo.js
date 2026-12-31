/* ============================================
   Life OS — Demo Mode (fake data, no Supabase)
   Activate by adding ?demo to the URL
   ============================================ */

const Demo = (() => {
  function isActive() {
    return new URLSearchParams(window.location.search).has("demo");
  }

  function init() {
    if (!isActive()) return false;

    // Patch DB methods to work with State instead of Supabase
    Object.assign(DB, {
      init() {},
      onAuthChange(cb) { cb("SIGNED_IN", { user: { email: "demo@lifeos.app" } }); },
      signIn() {}, signUp() {}, signOut() {},
      getCategories() { return State.get("categories") || []; },
      getItems(catId) { return (State.get("items") || {})[catId] || []; },
      getHabitLogs() { return []; },
      createCategory(c) { c.id = c.id || _id(); return c; },
      updateCategory() {},
      deleteCategory() {},
      createItem(catId, data) { return { id: _id(), category_id: catId, data, created_at: new Date().toISOString() }; },
      updateItem(itemId, data) {
        const allItems = State.get("items") || {};
        for (const catId of Object.keys(allItems)) {
          const item = allItems[catId].find(i => i.id === itemId);
          if (item) { item.data = data; break; }
        }
        State.set("items", allItems);
      },
      deleteItem(itemId) {
        const allItems = State.get("items") || {};
        for (const catId of Object.keys(allItems)) {
          allItems[catId] = allItems[catId].filter(i => i.id !== itemId);
        }
        State.set("items", allItems);
      },
      logHabit() {},
      reorderCategories() {},
      toggleHabitLog(itemId, date, done) {
        const logs = State.get("habitLogs") || {};
        if (!logs[itemId]) logs[itemId] = {};
        logs[itemId][date] = { done };
        State.set("habitLogs", logs);
      },
    });

    return true;
  }

  function seed() {
    const templates = Schema.getBuiltinTemplates();
    const categories = templates.map((t, i) => ({
      ...t,
      id: "cat_" + i,
      sort_order: i,
      visible: true,
    }));

    State.set("categories", categories);

    const items = {};
    for (const cat of categories) items[cat.id] = [];

    const today = State.today();
    const yesterday = _daysAgo(1);
    const twoDaysAgo = _daysAgo(2);

    // Tasks
    const taskId = "cat_0";
    items[taskId] = [
      _item(taskId, { title: "Buy groceries", priority: "High", deadline: today, done: false }),
      _item(taskId, { title: "Review pull request", priority: "Medium", deadline: today, done: false }),
      _item(taskId, { title: "Call dentist", priority: "Low", deadline: yesterday, done: false }),
      _item(taskId, { title: "Finish presentation", priority: "High", deadline: twoDaysAgo, done: true }),
      _item(taskId, { title: "Pay electricity bill", priority: "Medium", deadline: _daysAgo(-2), done: false }),
    ];

    // Habits
    const habitId = "cat_1";
    items[habitId] = [
      _item(habitId, { name: "Drink water", type: "Build", frequency: "Daily" }),
      _item(habitId, { name: "Exercise", type: "Build", frequency: "Daily" }),
      _item(habitId, { name: "Read 30 min", type: "Build", frequency: "Daily" }),
      _item(habitId, { name: "No social media", type: "Quit", frequency: "Daily" }),
    ];
    const habitLogs = {};
    items[habitId].forEach((h, hi) => {
      habitLogs[h.id] = {};
      for (let d = 0; d < 7; d++) {
        const date = _daysAgo(d);
        if (hi === 0) habitLogs[h.id][date] = true;
        if (hi === 1 && d % 2 === 0) habitLogs[h.id][date] = true;
        if (hi === 2 && d < 5) habitLogs[h.id][date] = true;
        if (hi === 3 && d > 1) habitLogs[h.id][date] = true;
      }
    });
    State.set("habitLogs", habitLogs);

    // Expenses
    const expId = "cat_2";
    items[expId] = [
      _item(expId, { amount: 42.50, description: "Supermarket", category: "Food", date: today }),
      _item(expId, { amount: 15, description: "Metro pass", category: "Transport", date: today }),
      _item(expId, { amount: 89, description: "Electricity", category: "Bills", date: yesterday }),
      _item(expId, { amount: 12.90, description: "Coffee & lunch", category: "Food", date: yesterday }),
      _item(expId, { amount: 25, description: "Cinema tickets", category: "Entertainment", date: twoDaysAgo }),
      _item(expId, { amount: 65, description: "New headphones", category: "Shopping", date: _daysAgo(3) }),
      _item(expId, { amount: 38, description: "Dinner out", category: "Food", date: _daysAgo(5) }),
    ];

    // Journal
    const jrnId = "cat_3";
    items[jrnId] = [
      _item(jrnId, { mood: "happy", energy: 4, text: "Had a great day working on the app. Made lots of progress.", gratitude: "Good weather today", date: today }),
      _item(jrnId, { mood: "neutral", energy: 3, text: "Normal day, nothing special.", gratitude: "Coffee was good", date: yesterday }),
      _item(jrnId, { mood: "happy", energy: 5, text: "Amazing workout session and productive afternoon.", gratitude: "My health", date: twoDaysAgo }),
    ];

    // Books
    const bookId = "cat_4";
    items[bookId] = [
      _item(bookId, { title: "Atomic Habits", author: "James Clear", status: "Finished", rating: 5, cover: "https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=200&h=300&fit=crop" }),
      _item(bookId, { title: "Sapiens", author: "Yuval Noah Harari", status: "Reading", rating: 4, cover: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=200&h=300&fit=crop" }),
      _item(bookId, { title: "The Alchemist", author: "Paulo Coelho", status: "Want to Read", rating: 0, cover: "https://images.unsplash.com/photo-1543002588-bfa74002ed7e?w=200&h=300&fit=crop" }),
    ];

    // Movies
    const movId = "cat_5";
    items[movId] = [
      _item(movId, { title: "The Sopranos", type: "Series", status: "Want to Watch", rating: 4, poster: "https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=200&h=300&fit=crop" }),
      _item(movId, { title: "Interstellar", type: "Movie", status: "Watched", rating: 5, poster: "https://images.unsplash.com/photo-1534447677768-be436bb09401?w=200&h=300&fit=crop" }),
      _item(movId, { title: "Game Night", type: "Movie", status: "Want to Watch", rating: 2, poster: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=200&h=300&fit=crop" }),
      _item(movId, { title: "Breaking Bad", type: "Series", status: "Watched", rating: 5, poster: "https://images.unsplash.com/photo-1440404653325-ab127d49abc1?w=200&h=300&fit=crop" }),
    ];

    // Subscriptions
    const subId = "cat_6";
    items[subId] = [
      _item(subId, { service: "Netflix", cost: 13.99, cycle: "Monthly", renewal_date: _daysAgo(-5), status: "Active" }),
      _item(subId, { service: "Spotify", cost: 9.99, cycle: "Monthly", renewal_date: _daysAgo(-12), status: "Active" }),
      _item(subId, { service: "iCloud+", cost: 2.99, cycle: "Monthly", renewal_date: _daysAgo(-8), status: "Active" }),
      _item(subId, { service: "ChatGPT Plus", cost: 20, cycle: "Monthly", renewal_date: _daysAgo(-3), status: "Active" }),
    ];

    // Contacts
    const conId = "cat_7";
    items[conId] = [
      _item(conId, { name: "Maria K.", relationship: "Friend", birthday: "1998-04-15", last_contact: _daysAgo(3), photo: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&h=200&fit=crop" }),
      _item(conId, { name: "Nikos P.", relationship: "Colleague", birthday: "1995-11-22", last_contact: _daysAgo(1), photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&h=200&fit=crop" }),
      _item(conId, { name: "Mom", relationship: "Family", birthday: "1968-07-10", last_contact: today }),
    ];

    // Goals
    const goalId = "cat_8";
    items[goalId] = [
      _item(goalId, { goal: "Run a half marathon", life_area: "Health", timeframe: "Yearly", deadline: "2027-06-01", progress: 30, status: "In Progress" }),
      _item(goalId, { goal: "Save €5000", life_area: "Finances", timeframe: "Yearly", deadline: "2027-01-01", progress: 60, status: "In Progress" }),
      _item(goalId, { goal: "Learn Italian basics", life_area: "Learning", timeframe: "Quarterly", deadline: "2027-03-01", progress: 15, status: "In Progress" }),
    ];

    // Projects
    const projId = "cat_9";
    items[projId] = [
      _item(projId, { title: "Life OS App", description: "Personal dashboard PWA", status: "In Progress", deadline: "2027-02-01", progress: 70, life_area: "Side Project" }),
      _item(projId, { title: "Portfolio Website", description: "Redesign personal portfolio", status: "Todo", deadline: "2027-03-01", progress: 0, life_area: "Personal" }),
    ];

    // Travel
    const trvId = "cat_10";
    items[trvId] = [
      _item(trvId, { destination: "Nancy", country: "France", status: "Completed", latitude: 48.69, longitude: 6.18, photo: "https://images.unsplash.com/photo-1560969184-10fe8719e047?w=400&h=300&fit=crop", date_from: "2025-03-08" }),
      _item(trvId, { destination: "Metz", country: "France", status: "Completed", latitude: 49.12, longitude: 6.18, photo: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=400&h=300&fit=crop", date_from: "2025-03-10", date_to: "2025-03-12" }),
      _item(trvId, { destination: "Athens", country: "Greece", status: "Completed", latitude: 37.98, longitude: 23.73, photo: "https://images.unsplash.com/photo-1555993539-1732b0258235?w=400&h=300&fit=crop", date_from: "2024-08-05", date_to: "2024-08-10" }),
      _item(trvId, { destination: "Santorini", country: "Greece", status: "Want to Go", latitude: 36.39, longitude: 25.46, photo: "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?w=400&h=300&fit=crop" }),
      _item(trvId, { destination: "Belgrade", country: "Serbia", status: "Completed", latitude: 44.82, longitude: 20.45, photo: "https://images.unsplash.com/photo-1586350977771-b3b0abd50c82?w=400&h=300&fit=crop", date_from: "2024-05-20", date_to: "2024-05-23" }),
      _item(trvId, { destination: "Zagreb", country: "Croatia", status: "Completed", latitude: 45.81, longitude: 15.98, photo: "https://images.unsplash.com/photo-1558271736-cd043ef2e855?w=400&h=300&fit=crop", date_from: "2024-06-01" }),
      _item(trvId, { destination: "Tokyo", country: "Japan", status: "Want to Go", latitude: 35.68, longitude: 139.69 }),
      _item(trvId, { destination: "Lisbon", country: "Portugal", status: "Completed", latitude: 38.72, longitude: -9.14, date_from: "2024-04-10", date_to: "2024-04-14" }),
      _item(trvId, { destination: "Rome", country: "Italy", status: "Completed", latitude: 41.90, longitude: 12.50, date_from: "2023-09-15", date_to: "2023-09-20" }),
      _item(trvId, { destination: "Barcelona", country: "Spain", status: "Completed", latitude: 41.39, longitude: 2.17, date_from: "2023-07-01", date_to: "2023-07-05" }),
      _item(trvId, { destination: "Amsterdam", country: "Netherlands", status: "Completed", latitude: 52.37, longitude: 4.90, date_from: "2023-05-20" }),
      _item(trvId, { destination: "Berlin", country: "Germany", status: "Completed", latitude: 52.52, longitude: 13.41, date_from: "2023-03-10", date_to: "2023-03-14" }),
      _item(trvId, { destination: "Vienna", country: "Austria", status: "Completed", latitude: 48.21, longitude: 16.37, date_from: "2023-01-05" }),
      _item(trvId, { destination: "Prague", country: "Czech Republic", status: "Completed", latitude: 50.08, longitude: 14.44, date_from: "2022-11-20", date_to: "2022-11-23" }),
      _item(trvId, { destination: "Budapest", country: "Hungary", status: "Completed", latitude: 47.50, longitude: 19.04, date_from: "2022-09-15" }),
      _item(trvId, { destination: "Istanbul", country: "Turkey", status: "Completed", latitude: 41.01, longitude: 28.98, date_from: "2022-06-01", date_to: "2022-06-05" }),
      _item(trvId, { destination: "Nicosia", country: "Cyprus", status: "Completed", latitude: 35.17, longitude: 33.36, date_from: "2022-04-10" }),
      _item(trvId, { destination: "Tirana", country: "Albania", status: "Completed", latitude: 41.33, longitude: 19.82, date_from: "2024-02-15" }),
      _item(trvId, { destination: "Sofia", country: "Bulgaria", status: "Completed", latitude: 42.70, longitude: 23.32, date_from: "2024-01-20" }),
      _item(trvId, { destination: "Bucharest", country: "Romania", status: "Completed", latitude: 44.43, longitude: 26.10, date_from: "2023-12-05" }),
      _item(trvId, { destination: "Podgorica", country: "Montenegro", status: "Completed", latitude: 42.44, longitude: 19.26, date_from: "2023-08-10" }),
      _item(trvId, { destination: "Skopje", country: "North Macedonia", status: "Completed", latitude: 41.99, longitude: 21.43, date_from: "2023-08-12" }),
      _item(trvId, { destination: "London", country: "United Kingdom", status: "Completed", latitude: 51.51, longitude: -0.13, date_from: "2022-12-20", date_to: "2022-12-27" }),
    ];

    // Stadiums (cat_11)
    const stadId = "cat_11";
    // Check if Stadiums exists in templates
    const stadCat = categories.find(c => c.name === "Stadiums");
    if (stadCat) {
      items[stadCat.id] = [
        _item(stadCat.id, { name: "OAKA", city: "Athens", country: "Greece", status: "Visited", photo: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=400&h=300&fit=crop" }),
        _item(stadCat.id, { name: "Camp Nou", city: "Barcelona", country: "Spain", status: "Want to Visit", photo: "https://images.unsplash.com/photo-1489944440615-453fc2b6a9a9?w=400&h=300&fit=crop" }),
      ];
    }

    // Work
    const workCat = categories.find(c => c.name === "Work Leave");
    if (workCat) {
      const ym = today.slice(0, 8);
      const prevMonth = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 8); })();
      items[workCat.id] = [
        _item(workCat.id, { date: ym + "02", type: "Telework", notes: "" }),
        _item(workCat.id, { date: ym + "05", type: "Leave", notes: "Personal day" }),
        _item(workCat.id, { date: ym + "08", type: "Telework", notes: "" }),
        _item(workCat.id, { date: ym + "09", type: "Telework", notes: "" }),
        _item(workCat.id, { date: ym + "12", type: "Sick Leave (Doctor)", notes: "Flu" }),
        _item(workCat.id, { date: ym + "13", type: "Sick Leave (Doctor)", notes: "Flu" }),
        _item(workCat.id, { date: ym + "16", type: "Telework from Abroad", notes: "Working from Lisbon" }),
        _item(workCat.id, { date: ym + "17", type: "Telework from Abroad", notes: "Working from Lisbon" }),
        _item(workCat.id, { date: ym + "18", type: "Leave", notes: "Extended Lisbon trip" }),
        _item(workCat.id, { date: ym + "22", type: "Telework", notes: "" }),
        _item(workCat.id, { date: ym + "23", type: "Sick Leave (No Doctor)", notes: "Headache" }),
        _item(workCat.id, { date: ym + "29", type: "Leave", notes: "Holiday" }),
        _item(workCat.id, { date: ym + "30", type: "Leave", notes: "Holiday" }),
        _item(workCat.id, { date: prevMonth + "03", type: "Telework", notes: "" }),
        _item(workCat.id, { date: prevMonth + "10", type: "Leave", notes: "" }),
        _item(workCat.id, { date: prevMonth + "15", type: "Telework from Abroad", notes: "" }),
        _item(workCat.id, { date: prevMonth + "20", type: "Sick Leave (No Doctor)", notes: "" }),
      ];
    }

    State.set("items", items);
    State.set("loading", false);
  }

  // Helpers
  let _counter = 0;
  function _id() { return "demo_" + (++_counter) + "_" + Date.now(); }

  function _item(catId, data) {
    return { id: _id(), category_id: catId, data, created_at: new Date().toISOString() };
  }

  function _daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toISOString().slice(0, 10);
  }

  return { isActive, init, seed };
})();
