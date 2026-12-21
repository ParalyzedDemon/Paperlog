let state = JSON.parse(localStorage.getItem('openbookly_v2')) || {
  books: [],
  sessions: [],
  dailyGoal: 30
};

let timerInterval = null;
let startTimestamp = null;
let accumulatedMs = 0;

function saveState() {
  localStorage.setItem('openbookly_v2', JSON.stringify(state));
  render();
}

function getLocalDateStr(dateObj) {
  const d = dateObj || new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function getElapsedSeconds() {
  const runningMs = startTimestamp ? (Date.now() - startTimestamp) : 0;
  return Math.floor((accumulatedMs + runningMs) / 1000);
}

function updateTimerDisplay() {
  const sec = getElapsedSeconds();
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  document.getElementById('timerDisplay').textContent = h + ':' + m + ':' + s;
}

function toggleTimer() {
  const btn = document.getElementById('startBtn');
  if (timerInterval) {
    accumulatedMs += Date.now() - startTimestamp;
    startTimestamp = null;
    clearInterval(timerInterval);
    timerInterval = null;
    btn.textContent = 'Resume';
  } else {
    if (!state.books.length) return alert('Add a book first!');
    startTimestamp = Date.now();
    timerInterval = setInterval(updateTimerDisplay, 500);
    btn.textContent = 'Pause';
  }
}

function resetTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  startTimestamp = null;
  accumulatedMs = 0;
  updateTimerDisplay();
  document.getElementById('startBtn').textContent = 'Start';
}

function addBook() {
  const title = document.getElementById('bookTitle').value.trim();
  const author = document.getElementById('bookAuthor').value.trim();
  const totalPages = parseInt(document.getElementById('bookPages').value, 10);
  if (!title || !totalPages || totalPages <= 0) {
    return alert('Enter a valid title and page count.');
  }
  state.books.push({
    id: Date.now().toString(),
    title: title,
    author: author,
    totalPages: totalPages,
    currentPage: 0
  });
  document.getElementById('bookTitle').value = '';
  document.getElementById('bookAuthor').value = '';
  document.getElementById('bookPages').value = '';
  saveState();
}

function finishSessionPrompt() {
  const bookId = document.getElementById('activeBookSelect').value;
  const book = state.books.find(function (b) { return b.id === bookId; });
  if (!book) return alert('Select a book first.');

  const trackedMins = Math.max(1, Math.round(getElapsedSeconds() / 60));
  const inputMins = parseInt(prompt('Minutes read (tracked ' + trackedMins + ' min):', trackedMins), 10);
  if (!inputMins || inputMins <= 0) return;

  const newPage = parseInt(
    prompt('Current page? (Was ' + book.currentPage + ' / ' + book.totalPages + ')', book.currentPage),
    10
  );
  if (isNaN(newPage) || newPage < book.currentPage) {
    return alert('Page must be equal to or higher than your previous page.');
  }

  const note = prompt('Optional favorite quote or session note (leave blank to skip):', '') || '';
  const pagesRead = Math.min(book.totalPages, newPage) - book.currentPage;
  book.currentPage = Math.min(book.totalPages, newPage);

  state.sessions.push({
    bookId: book.id,
    bookTitle: book.title,
    date: getLocalDateStr(),
    minutes: inputMins,
    pagesRead: pagesRead,
    note: note.trim()
  });

  resetTimer();
  saveState();
}

function setDailyGoal() {
  const val = parseInt(prompt('Set daily page goal:', state.dailyGoal || 30), 10);
  if (val && val > 0) {
    state.dailyGoal = val;
    saveState();
  }
}

function deleteBook(id) {
  if (!confirm('Remove this book from your library?')) return;
  state.books = state.books.filter(function (b) { return b.id !== id; });
  saveState();
}

function calcStats() {
  const totalMins = state.sessions.reduce(function (a, s) { return a + s.minutes; }, 0);
  const totalPages = state.sessions.reduce(function (a, s) { return a + s.pagesRead; }, 0);
  const avgSpeed = totalMins > 0 ? Math.round((totalPages / totalMins) * 60) : 0;

  const todayStr = getLocalDateStr();
  const todayPages = state.sessions
    .filter(function (s) { return s.date === todayStr; })
    .reduce(function (a, s) { return a + s.pagesRead; }, 0);

  const uniqueDates = Array.from(new Set(state.sessions.map(function (s) { return s.date; }))).sort().reverse();
  let streak = 0;
  const check = new Date();
  const yesterday = new Date();
  yesterday.setDate(check.getDate() - 1);

  if (uniqueDates[0] === todayStr || uniqueDates[0] === getLocalDateStr(yesterday)) {
    const parts = uniqueDates[0].split('-');
    const cursor = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    for (let i = 0; i < uniqueDates.length; i++) {
      if (uniqueDates[i] === getLocalDateStr(cursor)) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
  }

  return { avgSpeed: avgSpeed, streak: streak, todayPages: todayPages };
}

function getFinishEstimate(book, globalSpeed) {
  const remaining = book.totalPages - book.currentPage;
  if (remaining <= 0) return 'Finished! 🎉';

  const bookSessions = state.sessions.filter(function (s) { return s.bookId === book.id; });
  const bMins = bookSessions.reduce(function (a, s) { return a + s.minutes; }, 0);
  const bPages = bookSessions.reduce(function (a, s) { return a + s.pagesRead; }, 0);
  const speed = (bMins > 0 && bPages > 0) ? (bPages / bMins) * 60 : globalSpeed;

  const daysAtGoal = Math.ceil(remaining / (state.dailyGoal || 30));
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + daysAtGoal);
  const dateLabel = targetDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  if (!speed) {
    return 'Est. finish: ' + dateLabel + ' (' + daysAtGoal + 'd at daily goal)';
  }
  const hrsLeft = (remaining / speed).toFixed(1);
  return '~' + hrsLeft + ' hrs left (' + Math.round(speed) + ' pg/hr) • Finish by ' + dateLabel;
}

function render() {
  const stats = calcStats();
  const goal = state.dailyGoal || 30;
  const goalPct = Math.min(100, Math.round((stats.todayPages / goal) * 100));

  document.getElementById('streakStat').textContent = stats.streak + ' days 🔥';
  document.getElementById('speedStat').textContent = stats.avgSpeed + ' pg/hr';
  document.getElementById('goalTargetLabel').textContent = goal;
  document.getElementById('todayGoalStat').textContent = stats.todayPages + ' / ' + goal;
  document.getElementById('goalBar').style.width = goalPct + '%';

  const select = document.getElementById('activeBookSelect');
  const prev = select.value;
  select.innerHTML = '';
  if (!state.books.length) {
    const opt = document.createElement('option');
    opt.textContent = 'Add a book first...';
    select.appendChild(opt);
  } else {
    state.books.forEach(function (b) {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = b.title;
      select.appendChild(opt);
    });
    if (prev && state.books.some(function (b) { return b.id === prev; })) {
      select.value = prev;
    }
  }

  const list = document.getElementById('libraryList');
  list.innerHTML = '';
  if (!state.books.length) {
    list.textContent = 'No books added yet.';
  } else {
    state.books.forEach(function (b) {
      const pct = Math.min(100, Math.round((b.currentPage / b.totalPages) * 100));
      const item = document.createElement('div');
      item.className = 'book-item';

      const topRow = document.createElement('div');
      topRow.className = 'flex between';

      const titleWrap = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = b.title + ' ';
      const authorSpan = document.createElement('span');
      authorSpan.className = 'muted';
      authorSpan.textContent = 'by ' + (b.author || 'Unknown');
      titleWrap.appendChild(strong);
      titleWrap.appendChild(authorSpan);

      const pageSpan = document.createElement('span');
      pageSpan.className = 'muted';
      pageSpan.textContent = b.currentPage + ' / ' + b.totalPages + ' pgs (' + pct + '%)';

      topRow.appendChild(titleWrap);
      topRow.appendChild(pageSpan);

      const bar = document.createElement('div');
      bar.className = 'progress-bar';
      const fill = document.createElement('div');
      fill.className = 'progress-fill';
      fill.style.width = pct + '%';
      bar.appendChild(fill);

      const bottomRow = document.createElement('div');
      bottomRow.className = 'flex between';

      const estSpan = document.createElement('span');
      estSpan.className = 'muted';
      estSpan.textContent = '⏳ ' + getFinishEstimate(b, stats.avgSpeed);

      const delBtn = document.createElement('button');
      delBtn.className = 'danger';
      delBtn.textContent = 'Remove';
      delBtn.onclick = function () { deleteBook(b.id); };

      bottomRow.appendChild(estSpan);
      bottomRow.appendChild(delBtn);

      item.appendChild(topRow);
      item.appendChild(bar);
      item.appendChild(bottomRow);
      list.appendChild(item);
    });
  }

  renderQuotes();
  renderChart();
}

function renderQuotes() {
  const qList = document.getElementById('quotesList');
  qList.innerHTML = '';
  const noted = state.sessions.filter(function (s) { return s.note; }).slice(-5).reverse();
  if (!noted.length) {
    qList.textContent = 'No quotes or notes saved yet.';
    return;
  }
  noted.forEach(function (s) {
    const div = document.createElement('div');
    div.className = 'quote-item';
    const text = document.createElement('div');
    text.textContent = '"' + s.note + '"';
    const meta = document.createElement('div');
    meta.className = 'muted';
	meta.textContent = '— ' + (s.bookTitle || 'Book') + ' (' + s.date + ')';
div.appendChild(text);
div.appendChild(meta);
qList.appendChild(div);
});
}
function renderChart() {
const canvas = document.getElementById('pagesChart');
const ctx = canvas.getContext('2d');
const w = canvas.width;
const h = canvas.height;
ctx.clearRect(0, 0, w, h);
const labels = [];
const values = [];
for (let i = 6; i >= 0; i--) {
const d = new Date();
d.setDate(d.getDate() - i);
const iso = getLocalDateStr(d);
labels.push(iso.slice(5));
const sum = state.sessions
.filter(function (s) { return s.date === iso; })
.reduce(function (a, s) { return a + s.pagesRead; }, 0);
values.push(sum);
}
const maxVal = Math.max.apply(null, values.concat([state.dailyGoal || 30]));
const colW = w / 7;
const padBottom = 26;
const padTop = 22;
const chartH = h - padBottom - padTop;
values.forEach(function (val, idx) {
const barW = colW * 0.5;
const barH = (val / maxVal) * chartH;
const x = idx * colW + (colW - barW) / 2;
const y = h - padBottom - barH;
ctx.fillStyle = val >= (state.dailyGoal || 30) ? '#4ade80' : '#38bdf8';
ctx.fillRect(x, y, barW, Math.max(2, barH));
ctx.fillStyle = '#f8fafc';
ctx.font = '12px system-ui';
ctx.textAlign = 'center';
ctx.fillText(val + 'p', x + barW / 2, y - 6);
ctx.fillStyle = '#94a3b8';
ctx.fillText(labels[idx], x + barW / 2, h - 8);
});
}
function exportData() {
const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
const a = document.createElement('a');
a.href = URL.createObjectURL(blob);
a.download = 'openbookly-backup-' + getLocalDateStr() + '.json';
a.click();
}
function importData(e) {
const file = e.target.files[0];
if (!file) return;
const reader = new FileReader();
reader.onload = function (ev) {
try {
state = JSON.parse(ev.target.result);
saveState();
} catch (err) {
alert('Invalid JSON backup file.');
}
};
reader.readAsText(file);
}
document.getElementById('goalBtn').onclick = setDailyGoal;
document.getElementById('exportBtn').onclick = exportData;
document.getElementById('importBtn').onclick = function () { document.getElementById('importFile').click(); };
document.getElementById('importFile').onchange = importData;
document.getElementById('startBtn').onclick = toggleTimer;
document.getElementById('finishBtn').onclick = finishSessionPrompt;
document.getElementById('resetBtn').onclick = resetTimer;
document.getElementById('addBookBtn').onclick = addBook;
if ('serviceWorker' in navigator) {
navigator.serviceWorker.register('sw.js').catch(function () {});
}
render();
