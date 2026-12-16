const tokenInput = document.getElementById('token')
const loadBtn = document.getElementById('loadBtn')
const statusEl = document.getElementById('status')
const summaryEl = document.getElementById('summary')
const casesEl = document.getElementById('casesList')
const errorsEl = document.getElementById('errorsList')

async function api(path, options = {}) {
  const token = tokenInput.value.trim()
  const headers = { ...(options.headers || {}) }
  if (token) headers.authorization = `Bearer ${token}`
  if (options.body) headers['content-type'] = 'application/json'
  const res = await fetch(path, { ...options, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error?.message || `HTTP ${res.status}`)
  }
  return data
}

function renderSummary(data) {
  summaryEl.replaceChildren()
  for (const [label, value] of [
    ['Scope', data.scope],
    ['Active users', String(data.activeUsers)],
    ['Pending deliveries', String(data.pendingDeliveries)],
    ['Audit ID', data.auditId]
  ]) {
    const card = document.createElement('div')
    card.className = 'card'
    const strong = document.createElement('strong')
    strong.textContent = label
    const p = document.createElement('p')
    p.textContent = value
    card.append(strong, p)
    summaryEl.append(card)
  }
}

function renderItems(listEl, items, kind) {
  listEl.replaceChildren()
  if (!items.length) {
    const li = document.createElement('li')
    li.textContent = 'None.'
    listEl.append(li)
    return
  }
  for (const item of items) {
    const li = document.createElement('li')
    const text = document.createElement('span')
    text.textContent = kind === 'case'
      ? `[${item.status}] ${item.kind}: ${item.summary} `
      : `[${item.state}] ${item.screen} (${item.occurrences}x): ${item.message} `
    li.append(text)
    if (item.status !== 'resolved' && item.state !== 'resolved') {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = 'Resolve'
      btn.addEventListener('click', async () => {
        try {
          await api('/api/v1/admin/cases/resolve', {
            method: 'POST',
            body: JSON.stringify({ kind, id: item.id, note: 'Resolved via operator portal' })
          })
          await loadPortal()
        } catch (err) {
          statusEl.textContent = err.message
        }
      })
      li.append(btn)
    }
    listEl.append(li)
  }
}

async function loadPortal() {
  statusEl.textContent = 'Loading operator data...'
  try {
    const summary = await api('/api/v1/admin/summary')
    renderSummary(summary)
    const casesData = await api('/api/v1/admin/cases')
    renderItems(casesEl, casesData.cases || [], 'case')
    renderItems(errorsEl, casesData.errors || [], 'error')
    statusEl.textContent = 'Operator view loaded and audited.'
  } catch (err) {
    statusEl.textContent = err.message
  }
}

loadBtn.addEventListener('click', loadPortal)
