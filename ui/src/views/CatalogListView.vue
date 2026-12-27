<template>
  <div class="catalog-view">
    <v-alert type="info" variant="tonal" density="compact" class="mb-4">
      {{ t('catalog.intro') }}
    </v-alert>

    <div class="d-flex align-center mb-4 ga-2">
      <h1 class="text-h5 mb-0">{{ t('catalog.title') }}</h1>
      <v-chip v-if="catalogs.length" size="small" variant="tonal" class="ml-1">{{ catalogs.length }}</v-chip>
      <v-spacer />
      <v-btn icon size="small" variant="text" :loading="loading" @click="reload">
        <v-icon>mdi-refresh</v-icon>
        <v-tooltip activator="parent" location="top" :text="t('nav.refresh')" />
      </v-btn>
    </div>

    <v-skeleton-loader v-if="loading && catalogs.length === 0" type="table" />

    <v-alert v-else-if="error" type="warning" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <v-alert v-else-if="!catalogs.length" type="info" variant="tonal" density="compact">
      {{ t('catalog.empty') }}
    </v-alert>

    <LigojDataTable
      v-else
      filename="catalogs.csv"
      :headers="headers"
      :items="catalogs"
      :items-per-page="-1"
      hide-default-footer
      density="compact"
      item-value="node.id"
    >
      <!-- Header icons. Catalog columns are non-sortable, so a custom
           header slot fully owns the cell; each shows a relevant mdi icon
           next to the column title. -->
      <template #header.node="{ column }"><span class="d-inline-flex align-center"><v-icon size="small" class="mr-1">mdi-cloud-outline</v-icon>{{ column.title }}<v-tooltip activator="parent" location="top" :text="column.title" /></span></template>
      <template #header.lastSuccess="{ column }"><span class="d-inline-flex align-center"><v-icon size="small" class="mr-1">mdi-calendar-clock</v-icon>{{ column.title }}<v-tooltip activator="parent" location="top" :text="column.title" /></span></template>
      <template #header.nbQuotes="{ column }">
        <v-icon size="small">mdi-file-document-multiple-outline</v-icon>
        <v-tooltip activator="parent" location="top" :text="column.title" />
      </template>
      <template #header.nbLocations="{ column }">
        <v-icon size="small">mdi-map-marker-outline</v-icon>
        <v-tooltip activator="parent" location="top" :text="column.title" />
      </template>
      <template #header.nbTypes="{ column }">
        <v-icon size="small">mdi-shape-outline</v-icon>
        <v-tooltip activator="parent" location="top" :text="column.title" />
      </template>
      <template #header.nbPrices="{ column }">
        <v-icon size="small">mdi-currency-usd</v-icon>
        <v-tooltip activator="parent" location="top" :text="column.title" />
      </template>
      <template #header.status="{ column }"><span class="d-inline-flex align-center"><v-icon size="small" class="mr-1">mdi-progress-check</v-icon>{{ column.title }}<v-tooltip activator="parent" location="top" :text="column.title" /></span></template>

      <template #item.node="{ item }">
        <div class="d-flex align-center ga-2">
          <NodeIcon :node="item.node" />
          <span class="text-body-2">{{ item.node?.name || item.node?.id }}</span>
        </div>
      </template>
      <template #item.lastSuccess="{ item }">
        {{ formatDate(item.status?.lastSuccess) }}
      </template>
      <template #item.nbQuotes="{ item }">{{ item.nbQuotes ?? 0 }}</template>
      <template #item.nbLocations="{ item }">{{ item.status?.nbLocations ?? '-' }}</template>
      <template #item.nbTypes="{ item }">{{ item.status?.nbTypes ?? '-' }}</template>
      <template #item.nbPrices="{ item }">{{ item.status?.nbPrices ?? '-' }}</template>
      <template #item.status="{ item }">
        <!-- Live progress while an update runs: determinate once the server
             reports a `workload`, indeterminate during initialization. Both
             states share a rich tooltip: the legacy `toStatusText` narrative
             (started/by/step/last success, or updated/duration, or failure
             details) plus the catalog statistics. -->
        <div class="cat-status-cell">
          <div v-if="isRunning(item)" class="run-progress">
            <v-progress-linear :model-value="progressPct(item) ?? 0" :indeterminate="progressPct(item) == null" color="primary" height="6" rounded />
            <div class="run-caption">
              <span class="run-pct">{{ progressPct(item) != null ? progressPct(item) + '%' : t('catalog.status.running') }}</span>
              <span v-if="stepLabel(item)" class="run-phase">{{ stepLabel(item) }}</span>
            </div>
          </div>
          <v-chip v-else :color="statusColor(item)" size="x-small" variant="tonal">
            <v-icon size="x-small" start>{{ statusIcon(item) }}</v-icon>
            {{ statusLabel(item) }}
          </v-chip>
          <v-tooltip activator="parent" location="top" max-width="360" content-class="cat-tip">
            <div v-for="(line, i) in statusLines(item)" :key="i" :class="{ 'font-weight-bold': i === 0 }">{{ line }}</div>
            <div class="cat-tip-stats">
              <span><v-icon size="12">mdi-map-marker-outline</v-icon>{{ compact(item.status?.nbLocations) }} {{ t('catalog.tip.locations') }}</span>
              <span><v-icon size="12">mdi-shape-outline</v-icon>{{ compact(item.status?.nbTypes) }} {{ t('catalog.tip.types') }}</span>
              <span><v-icon size="12">mdi-currency-usd</v-icon>{{ compact(item.status?.nbPrices) }} {{ t('catalog.tip.prices') }}</span>
              <span><v-icon size="12">mdi-leaf</v-icon>{{ compact(item.status?.nbCo2Prices) }} {{ t('catalog.tip.co2Prices') }}</span>
            </div>
          </v-tooltip>
        </div>
      </template>
      <template #item.actions="{ item }">
        <template v-if="isRunning(item)">
          <v-btn icon size="small" variant="text" color="error" @click="cancelImport(item)">
            <v-icon size="small">mdi-cancel</v-icon>
            <v-tooltip activator="parent" location="top" :text="t('catalog.cancel')" />
          </v-btn>
        </template>
        <v-menu v-else>
          <template #activator="{ props: menuProps }">
            <v-btn icon size="small" variant="text" v-bind="menuProps">
              <v-icon size="small">mdi-dots-vertical</v-icon>
              <v-tooltip activator="parent" location="top" :text="t('catalog.actions')" />
            </v-btn>
          </template>
          <v-list density="compact">
            <v-list-item :disabled="!item.canImport" prepend-icon="mdi-download" :title="t('catalog.updateStandard')" @click="runImport(item, false)" />
            <v-list-item :disabled="!item.canImport" prepend-icon="mdi-download-multiple" :title="t('catalog.updateForce')" @click="runImport(item, true)" />
            <v-divider />
            <v-list-item prepend-icon="mdi-cog-outline" :title="t('catalog.config.action')" @click="openConfiguration(item)" />
          </v-list>
        </v-menu>
      </template>
    </LigojDataTable>

    <CatalogConfigDialog v-model="configDialog" :catalog="configCatalog" @saved="reload" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useApi, useAppStore, useErrorStore, useI18nStore, LigojDataTable, NodeIcon } from '@ligoj/host'
import CatalogConfigDialog from './CatalogConfigDialog.vue'

const api = useApi()
const app = useAppStore()
const errorStore = useErrorStore()
const i18n = useI18nStore()
const t = i18n.t

const loading = ref(false)
const error = ref(null)
const catalogs = ref([])

/* Provider configuration dialog (default location + provider scoped properties). */
const configDialog = ref(false)
const configCatalog = ref(null)

function openConfiguration(catalog) {
  configCatalog.value = catalog
  configDialog.value = true
}

/* Per-node polling timers. Catalog updates run server-side; we poll
 * the catalog list endpoint while any node has `status.start` without
 * `status.end` so progress shows up live. 5 s mirrors the legacy
 * `scheduleUploadStep` interval. */
const POLL_MS = 5000
const pollingTimers = {}

const headers = computed(() => [
  { title: t('catalog.cols.provider'), key: 'node', sortable: false },
  { title: t('catalog.lastSuccess'), key: 'lastSuccess', sortable: false, width: '160px' },
  { title: t('catalog.cols.quotes'), key: 'nbQuotes', sortable: false, width: '80px', align: 'end' },
  { title: t('catalog.cols.locations'), key: 'nbLocations', sortable: false, width: '80px', align: 'end' },
  { title: t('catalog.cols.types'), key: 'nbTypes', sortable: false, width: '80px', align: 'end' },
  { title: t('catalog.cols.prices'), key: 'nbPrices', sortable: false, width: '90px', align: 'end' },
  // Pinned (min = max): the live progress updates change the cell content
  // every few seconds — a floating width made the whole table shift
  { title: t('catalog.status'), key: 'status', sortable: false, width: '255px', minWidth: '255px', maxWidth: '255px' },
  { title: '', key: 'actions', sortable: false, width: '70px', align: 'center' },
])

async function reload() {
  loading.value = true
  error.value = null
  try {
    const data = await api.get('rest/service/prov/catalog')
    if (!Array.isArray(data)) {
      error.value = t('catalog.loadFailed') || 'Failed to load catalogs.'
      return
    }
    catalogs.value = data
    // Re-arm polling for any catalog that's still running.
    for (const c of data) {
      if (isRunning(c)) ensurePolling(c.node?.id)
    }
  } finally {
    loading.value = false
  }
}

function isRunning(c) {
  if (!c?.status) return false
  return c.status.start && !c.status.end
}

function statusColor(c) {
  if (!c?.status) return 'grey'
  if (isRunning(c)) return 'primary'
  if (c.status.end && c.status.failed) return 'error'
  if (c.status.end) return 'success'
  return 'grey'
}

function statusIcon(c) {
  if (!c?.status) return 'mdi-help-circle-outline'
  if (isRunning(c)) return 'mdi-progress-clock'
  if (c.status.end && c.status.failed) return 'mdi-alert'
  if (c.status.end) return 'mdi-check-circle'
  return 'mdi-clock-outline'
}

function statusLabel(c) {
  if (!c?.status) return t('catalog.status.unknown')
  if (isRunning(c)) {
    const pct = progressPct(c)
    return pct != null ? `${pct}%` : t('catalog.status.running')
  }
  if (c.status.end && c.status.failed) return t('catalog.status.failed')
  if (c.status.end) return t('catalog.status.ok')
  return t('catalog.status.never')
}

/* Progress helpers — mirror the legacy `toProgress` / `toStep`: the API
 * reports the total step count as `workload` (NOT `total`), the completed
 * steps as `done`, and the human-readable current step as `phase` (+
 * optional `location`), e.g. "ec2 (scoring 1/2)@eu-west-3". */
function progressPct(c) {
  const s = c?.status
  return s?.workload ? Math.round((s.done / s.workload) * 100) : null
}

function stepLabel(c) {
  const s = c?.status || {}
  if (s.phase) return s.phase + (s.location ? '@' + s.location : '')
  return s.location ? '@' + s.location : ''
}

/** Compact large counters (1905486 → "1.9M") for the statistics line. */
function compact(v) {
  if (v == null) return '—'
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(v)
}

/** "1h 20m" style duration between two epoch millis. */
function humanDuration(start, end) {
  const min = Math.max(1, Math.round((end - start) / 60000))
  const h = Math.floor(min / 60)
  return h ? `${h}h ${min % 60}m` : `${min}m`
}

const progressLabel = (c) => {
  const s = c?.status || {}
  const pct = progressPct(c)
  return pct != null ? `${pct}% (${s.done}/${s.workload})` : t('catalog.status.running')
}

/**
 * The legacy `toStatusText` narrative, one line per fact: running (progress,
 * step, started/by, last success), failure (when, last step, last success) or
 * success (updated/by, duration). First line is the headline.
 */
function statusLines(c) {
  const s = c?.status || {}
  const lines = []
  if (isRunning(c)) {
    lines.push(progressLabel(c))
    const step = stepLabel(c)
    if (step) lines.push(t('catalog.tip.step', { step }))
    if (s.start) lines.push(t('catalog.tip.started', { date: formatDate(s.start), author: s.author || '?' }))
    lines.push(s.lastSuccess
      ? t('catalog.tip.lastSuccess', { date: formatDate(s.lastSuccess) })
      : t('catalog.tip.firstImport'))
  } else if (s.end && s.start && s.failed) {
    lines.push(t('catalog.tip.failed', { date: formatDate(s.end) }))
    lines.push(t('catalog.tip.started', { date: formatDate(s.start), author: s.author || '?' }))
    lines.push(t('catalog.tip.lastStep', { step: stepLabel(c) || '?', progress: progressLabel(c) }))
    if (s.lastSuccess) lines.push(t('catalog.tip.lastSuccess', { date: formatDate(s.lastSuccess) }))
  } else if (s.end && s.start) {
    lines.push(t('catalog.tip.updated', { date: formatDate(s.end), author: s.author || '?' }))
    lines.push(t('catalog.tip.took', { duration: humanDuration(s.start, s.end) }))
  } else if (s.lastSuccess) {
    lines.push(t('catalog.tip.lastSuccess', { date: formatDate(s.lastSuccess) }))
  } else {
    lines.push(t('catalog.status.never'))
  }
  return lines
}

function formatDate(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 16).replace('T', ' ')
}

defineExpose({ statusLines, compact, humanDuration })

/* ---------- Import / cancel ---------- */

async function runImport(catalog, force) {
  const id = catalog?.node?.id
  if (!id) return
  const url = `rest/service/prov/catalog/${encodeURIComponent(id)}${force ? '?force=true' : ''}`
  // The update endpoint answers 204 No Content: `api.post` returns the same
  // `null` for that success as for a failure, which used to bail out here
  // before polling ever started. Ask for the raw Response and branch on the
  // real status instead (errors are already toasted by the error store).
  const res = await api.post(url, null, { raw: true })
  if (!res?.ok) return
  errorStore.success(t('catalog.statusStarted', { name: catalog.node.name || id }), { node: catalog.node })
  // Local optimistic update so the row shows a starting progress until the
  // next poll lands; reset the previous run's counters so the bar doesn't
  // briefly show the stale 100%.
  catalog.status = {
    ...(catalog.status || {}),
    start: Date.now(), end: null, failed: false,
    done: 0, workload: 0, phase: null, location: null,
  }
  ensurePolling(id)
}

async function cancelImport(catalog) {
  const id = catalog?.node?.id
  if (!id) return
  // Same 204 No Content contract as the start endpoint — see runImport.
  const res = await api.del(`rest/service/prov/catalog/${encodeURIComponent(id)}`, { raw: true })
  if (!res?.ok) return
  errorStore.success(t('catalog.statusCanceled', { name: catalog.node.name || id }), { node: catalog.node })
  await reload()
}

function ensurePolling(id) {
  if (!id || pollingTimers[id]) return
  pollingTimers[id] = setInterval(async () => {
    const data = await api.get('rest/service/prov/catalog')
    if (!Array.isArray(data)) return
    catalogs.value = data
    const c = data.find((x) => x.node?.id === id)
    if (!c || !isRunning(c)) {
      clearInterval(pollingTimers[id])
      delete pollingTimers[id]
    }
  }, POLL_MS)
}

function stopAllPolling() {
  for (const id of Object.keys(pollingTimers)) {
    clearInterval(pollingTimers[id])
    delete pollingTimers[id]
  }
}

onMounted(async () => {
  app.setBreadcrumbs(() => [
      { title: t('nav.home'), to: '/' },
      { title: t('prov.title') },
      { title: t('catalog.title') },
    ],
    { refresh: reload },
  )
  await reload()
})

onBeforeUnmount(stopAllPolling)
</script>

<style>
/* Status tooltip content — unscoped (teleported outside the component). */
.cat-tip .cat-tip-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 6px;
  padding-top: 5px;
  border-top: 1px solid rgba(var(--v-theme-surface), 0.35);
  font-variant-numeric: tabular-nums;
  font-size: 0.85em;
}
.cat-tip .cat-tip-stats .v-icon {
  margin-right: 3px;
  vertical-align: -1px;
}
</style>

<style scoped>
.catalog-view {
  padding: 0.5rem;
}

/* Live update progress (status column while an import runs). */
.run-progress {
  min-width: 130px;
  padding: 2px 0;
}

.run-caption {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-top: 3px;
  font-size: 11px;
  line-height: 1.2;
}

.run-pct {
  font-weight: 700;
  color: rgb(var(--v-theme-primary-text, var(--v-theme-primary)));
  flex: none;
  /* Stable digit widths: the percentage ticks without wiggling the cell */
  font-variant-numeric: tabular-nums;
  min-width: 34px;
}

.run-phase {
  color: rgba(var(--v-theme-on-surface), .6);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
