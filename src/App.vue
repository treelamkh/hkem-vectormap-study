<template>
  <div class="map-container">
    <div ref="mapContainer" id="map"></div>

    <!-- 控制面板 -->
    <div class="control-panel" :class="{ minimized: isPanelMinimized }">
      <!-- 頂部固定項目 -->
      <div class="panel-header">
        <div class="panel-title-row">
          <span class="panel-main-title">🗺️ 圖層與控制台</span>
          <button class="minimize-btn" @click="togglePanelMinimize">
            {{ isPanelMinimized ? '展開 ＋' : '最小化 －' }}
          </button>
        </div>

        <div v-show="!isPanelMinimized">
          <!-- Debug 本地 PBF Checkbox -->
          <div class="info-row checkbox-row">
            <label class="checkbox-label">
              <input type="checkbox" v-model="isDebugModeY" @change="switchMapSource" />
              <span>🛠️ Debug (使用本地 PBF)</span>
            </label>
          </div>

          <!-- 線上地圖選擇 Dropdown (當 Debug 未勾選時啟用) -->
          <div class="info-row" v-if="!isDebugModeY">
            <label>線上地圖來源:</label>
            <select v-model="onlineMapType" @change="switchMapSource">
              <option value="LandsD">LandsD (地政總署)</option>
              <option value="HKeM">HKeM (自訂 JSON Style)</option>
            </select>
          </div>

          <!-- 當前 Zoom -->
          <div class="info-row">
            <label>當前 Zoom:</label>
            <span class="zoom-badge">{{ currentZoom }}</span>
          </div>

          <!-- 手機陀螺儀旋轉開關 -->
          <div class="info-row">
            <label>陀螺儀旋轉:</label>
            <button class="gyro-btn" :class="{ active: isGyroActive }" @click="toggleGyroCompass">
              {{ isGyroActive ? '已開啟 (ON)' : '已關閉 (OFF)' }}
            </button>
          </div>

          <!-- Auto Clustering 全域 On/Off 切換掣 -->
          <div class="info-row">
            <label>Auto Clustering:</label>
            <button
              type="button"
              class="cluster-toggle-btn"
              :class="{ active: isAutoClusterEnabled }"
              @click="toggleAutoClustering"
            >
              {{ isAutoClusterEnabled ? '已開啟 (ON)' : '已關閉 (OFF)' }}
            </button>
          </div>

          <!-- 自訂 GeoJSON 獨立控制專區 -->
          <div class="custom-layers-section">
            <div class="section-title">📍 圖層控制 (GeoJSON & StopIDFull)</div>

            <!-- 3DPN 三種實作對比 -->
            <div class="info-row custom-layer-row">
              <span class="layer-label">Leaflet 點圖層 (3DPN · 自訂分組)</span>
              <input type="checkbox" v-model="leafletGeoJsonVisible" @change="toggleLeafletGeoJson" />
            </div>
            <div class="info-row custom-layer-row">
              <span class="layer-label">Leaflet 點圖層 (3DPN · Supercluster)</span>
              <input type="checkbox" v-model="leaflet3dpnSuperclusterVisible" @change="toggleLeaflet3dpnSupercluster" />
            </div>
            <div class="info-row custom-layer-row">
              <span class="layer-label">MapLibre 點圖層 (3DPN · Cluster)</span>
              <input type="checkbox" v-model="maplibreGeoJsonVisible" @change="toggleMaplibreGeoJson" />
            </div>

            <!-- StopIDFull 三種實作對比（MapLibre 按 type 各自獨立 Cluster） -->
            <div class="info-row custom-layer-row">
              <span class="layer-label">Leaflet 車站圖層 (StopIDFull · 自訂分組)</span>
              <input type="checkbox" v-model="stopLeafletVisible" @change="toggleStopLeafletLayer" />
            </div>
            <div class="info-row custom-layer-row">
              <span class="layer-label">Leaflet 車站圖層 (StopIDFull · Supercluster)</span>
              <input type="checkbox" v-model="stopSuperclusterVisible" @change="toggleStopSuperclusterLayer" />
            </div>
            <div class="info-row custom-layer-row">
              <span class="layer-label">MapLibre 車站圖層 (StopIDFull · 分 Type Cluster)</span>
              <input type="checkbox" v-model="stopMaplibreVisible" @change="toggleStopMaplibreLayer" />
            </div>

            <!-- TrafficSpeed 獨立圖層開關 -->
            <div class="info-row custom-layer-row">
              <span class="layer-label">TrafficSpeed 獨立圖層</span>
              <input type="checkbox" v-model="trafficSpeedVisible" @change="toggleTrafficSpeedLayer" />
            </div>
            <!-- NSR 獨立圖層開關 -->
            <div class="info-row custom-layer-row">
              <span class="layer-label">NSR 獨立圖層</span>
              <input type="checkbox" v-model="nsrGeoJsonVisible" @change="toggleNsrGeoJson" />
            </div>
            <!-- 控制 Map Label 文字大小 -->
            <div class="info-row custom-layer-row slider-row">
              <span class="layer-label">Label 字體: {{ labelTextSize }}px</span>
              <input type="range" min="10" max="24" step="1" v-model.number="labelTextSize" @input="updateLabelTextSize" />
            </div>
          </div>

          <!-- 快速搜尋框 -->
          <div class="search-row">
            <input
              type="text"
              v-model="searchKeyword"
              placeholder="🔍 快速搜尋圖層..."
              class="search-input"
            />
          </div>
        </div>
      </div>

      <template v-if="!isPanelMinimized">
        <hr />

        <!-- 已關閉 / Uncheck / Disable 圖層清單 -->
        <div class="disabled-layers-section" v-if="filteredDisabledLayers.length > 0">
          <div class="zoom-group-header disabled-group-header">
            <span class="zoom-group-title">
              🚫 已關閉 / Uncheck 圖層 ({{ filteredDisabledLayers.length }} 個)
            </span>
            <button class="toggle-btn" @click="isDisabledGroupCollapsed = !isDisabledGroupCollapsed">
              {{ isDisabledGroupCollapsed ? '展開 +' : '收起 -' }}
            </button>
          </div>

          <div class="zoom-content" v-show="!isDisabledGroupCollapsed">
            <div v-for="layer in filteredDisabledLayers" :key="`off-${layer.id}`" class="layer-item-row">
              <div class="layer-info">
                <input
                  type="checkbox"
                  :checked="false"
                  @change="restoreDisabledLayer(layer)"
                  title="重新開啟並放返原本 Zoom 組別"
                />
                <span class="layer-name disabled-layer-name" :title="layer.id">
                  {{ layer.id }} <small>(z>={{ layer.minzoom }})</small>
                </span>
              </div>
              <div class="layer-controls">
                <button
                  type="button"
                  class="restore-btn"
                  @click="restoreDisabledLayer(layer)"
                  title="重新開啟"
                >
                  開啟
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 動態按 Zoom Level 分類的「當前已 Render」圖層控制清單 -->
        <div class="layer-groups-container">
          <div v-if="Object.keys(filteredLayersByZoom).length === 0" class="empty-layer-hint">
            目前畫面未偵測到已渲染的圖層，請移動或縮放地圖。
          </div>

          <div v-for="(layers, zoomLevel) in filteredLayersByZoom" :key="zoomLevel" class="zoom-group-box">
            <div class="zoom-group-header">
              <span class="zoom-group-title">
                Zoom Level: >= {{ zoomLevel }} (已 Render {{ layers.length }} 個圖層)
              </span>
              <button class="toggle-btn" @click="toggleGroupCollapse(zoomLevel)">
                {{ collapsedGroups[zoomLevel] ? '展開 +' : '收起 -' }}
              </button>
            </div>

            <div class="zoom-content" v-show="!collapsedGroups[zoomLevel]">
              <div v-for="layer in layers" :key="layer.id" class="layer-item-row">
                <!-- 圖層名稱與類型 -->
                <div class="layer-info">
                  <input type="checkbox" v-model="layer.visible" @change="toggleLayerVisibility(layer)" title="On/Off" />
                  <span class="layer-name" :title="layer.id">{{ layer.id }}</span>
                </div>

                <!-- 獨立功能: 調整顏色 -->
                <div class="layer-controls" v-if="layer.hasColor">
                  <input type="color" v-model="layer.color" @change="updateLayerColor(layer)" title="調整顏色" />
                </div>

                <!-- 獨立功能: 調整大小 / 粗幼 -->
                <div class="layer-controls width-control" v-if="layer.hasWidth">
                  <input type="range" min="1" max="20" step="0.5" v-model.number="layer.width" @input="updateLayerWidth(layer)" title="調整粗幼" />
                  <span class="width-val">{{ layer.width }}px</span>
                </div>

                <!-- 高亮 / 取消高亮按鈕 -->
                <div class="layer-controls">
                  <button
                    type="button"
                    class="highlight-btn"
                    :class="{ active: !!layer.highlighted }"
                    @click="toggleLayerHighlight(layer)"
                    :title="layer.highlighted ? '取消高亮並還原圖層設定' : '高亮該圖層並 Pan 去其中一個 Feature'"
                  >
                    {{ layer.highlighted ? '取消高亮' : '高亮' }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, reactive, ref, computed } from 'vue'
import Supercluster from 'supercluster'

const currentZoom = ref(11)
const mapContainer = ref(null)

const isDebugModeY = ref(false)
const onlineMapType = ref('LandsD')

const searchKeyword = ref('')
const isGyroActive = ref(false)
const isAutoClusterEnabled = ref(true)
const isPanelMinimized = ref(false)
const isDisabledGroupCollapsed = ref(false)

const leafletGeoJsonVisible = ref(false)
const leaflet3dpnSuperclusterVisible = ref(false)
const maplibreGeoJsonVisible = ref(false)

const stopLeafletVisible = ref(false)
const stopSuperclusterVisible = ref(false)
const stopMaplibreVisible = ref(false)

const trafficSpeedVisible = ref(false)
const nsrGeoJsonVisible = ref(false)

const labelTextSize = ref(12)
const collapsedGroups = reactive({})

let mapInstance = null
let realMlMap = null

let glLayerLandsD = null
let glLayerHkem = null
let glLayerDebug = null
let currentActiveLayer = null

// 儲存目前高亮圖層還原快照：Map<layerId, snapshot>
const highlightedLayerSnapshots = new Map()

// 跨畫面移動／縮放時保存使用者對各 layer 嘅顏色、粗幼、高亮狀態
const layerUserStates = new Map()
// 固定每個 zoomLevel 組別內嘅 layer 排序：Map<string | number, string[]>
const groupLayerOrder = new Map()
// 追蹤目前處於高亮狀態嘅 layer id，確保 pan 走咗都唔會喺 list 消失或跳位
const activeHighlightedLayerIds = new Set()
// 追蹤被使用者 uncheck / off / disable 嘅 layer id
const disabledLayerIds = new Set()

let renderedRefreshTimer = null
let viewportSyncBoundMap = null

let leaflet3dpnClusterGroup = null
let leaflet3dpnRawGeoJson = null
let leafletSvgRenderer = null

let leaflet3dpnSuperclusterIndex = null
let leaflet3dpnSuperclusterGroup = null

let stopLeafletClusterGroup = null
let stopRawGeoJsonData = null
let leafletClustersMoveEndHandler = null

let stopSuperclusterIndex = null
let stopSuperclusterGroup = null

let stopTypeKeys = []
const stopTypeBoundMlMaps = new WeakSet()

let nsrInteractiveLayer = null

let mlPopupCardEl = null
let mlPopupLngLat = null
let mlPopupMoveHandler = null

const dynamicLayersByZoom = ref({})
const disabledLayersList = ref([])

const ML_3DPN_SOURCE_ID = 'custom-3dpn-source'
const ML_3DPN_POINT_LAYER_ID = 'custom-3dpn-maplibre-layer'
const ML_3DPN_CLUSTER_LAYER_ID = 'custom-3dpn-cluster-layer'
const ML_3DPN_CLUSTER_COUNT_LAYER_ID = 'custom-3dpn-cluster-count-layer'

const STOP_TYPE_STYLES = {
  RS: {
    clusterColors: ['#ff9ff3', '#f368e0', '#c44569'],
    pointColor: '#ee5253',
    clusterRadius: 48
  },
  GMB: {
    clusterColors: ['#80cbc4', '#26a69a', '#00695c'],
    pointColor: '#00897b',
    clusterRadius: 52
  },
  BUS: {
    clusterColors: ['#55efc4', '#00b894', '#00896f'],
    pointColor: '#00b894',
    clusterRadius: 54
  }
}

const DEFAULT_STOP_TYPE_STYLE = {
  clusterColors: ['#74b9ff', '#0984e3', '#0056b3'],
  pointColor: '#0984e3',
  clusterRadius: 52
}

const getStopTypeStyle = (typeKey) => STOP_TYPE_STYLES[typeKey] || DEFAULT_STOP_TYPE_STYLE

const getStopTypeIds = (typeKey) => {
  const safeKey = encodeURIComponent(String(typeKey))
  return {
    sourceId: `custom-stop-src-${safeKey}`,
    clusterLayerId: `custom-stop-cluster-${safeKey}`,
    badgeBgLayerId: `custom-stop-badge-bg-${safeKey}`,
    countLayerId: `custom-stop-count-${safeKey}`,
    pointLayerId: `custom-stop-point-${safeKey}`
  }
}

const zoomToExpandCluster = (mlMap, sourceId, clusterId, coords, fallbackLngLat) => {
  if (!mlMap) return
  const center =
    Array.isArray(coords) && coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number'
      ? coords
      : fallbackLngLat
        ? [fallbackLngLat.lng, fallbackLngLat.lat]
        : null
  if (!center) return

  const [lng, lat] = center
  const currentZ = Number(mapInstance ? mapInstance.getZoom() : mlMap.getZoom())
  const src = mlMap.getSource(sourceId)

  const performZoom = (targetZ) => {
    const nextZoom = Math.min(20, Math.max(Number((currentZ + 1.2).toFixed(2)), Number(targetZ)))
    if (mapInstance && typeof mapInstance.setView === 'function') {
      mapInstance.setView([lat, lng], nextZoom, { animate: true })
    } else {
      mlMap.easeTo({
        center: [lng, lat],
        zoom: nextZoom,
        duration: 350
      })
    }
  }

  if (src && typeof src.getClusterExpansionZoom === 'function' && clusterId !== undefined && clusterId !== null) {
    src.getClusterExpansionZoom(clusterId, (err, expZoom) => {
      if (!err && typeof expZoom === 'number') {
        performZoom(expZoom + 1)
      } else {
        performZoom(currentZ + 2)
      }
    })
  } else {
    performZoom(currentZ + 2)
  }
}

const createGmbCountBadgeImage = (countVal) => {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  const num = Number(countVal) || 0
  const label = num >= 1000 ? `${(num / 1000).toFixed(1)}k` : String(num)
  const bgColor = num >= 60 ? '#00695c' : num >= 15 ? '#00897b' : '#26a69a'

  const cx = size / 2
  const cy = size / 2
  const r = 25

  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)'
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 2

  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = bgColor
  ctx.fill()
  ctx.restore()

  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.lineWidth = 3.5
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()

  ctx.fillStyle = '#ffffff'
  ctx.font =
    label.length >= 3
      ? '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      : '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, cx, cy + 1)

  return {
    width: size,
    height: size,
    data: ctx.getImageData(0, 0, size, size).data
  }
}

const toHexColor = (val, fallback = '#3388ff') => {
  if (typeof val !== 'string') return fallback
  const trimmed = val.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed
  const match = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i)
  if (!match) return fallback
  const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0')
  return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`
}

const enableMaplibreCanvasPointerEvents = (mlMap) => {
  if (!mlMap || typeof mlMap.getCanvas !== 'function') return
  try {
    const canvas = mlMap.getCanvas()
    if (!canvas) return
    canvas.style.pointerEvents = 'auto'
    if (canvas.parentElement) {
      canvas.parentElement.style.pointerEvents = 'auto'
    }
  } catch (err) {}
}

const ensureBackgroundColor = (mlMap, color = '#eef0f2') => {
  if (!mlMap || typeof mlMap.getStyle !== 'function') return

  const apply = () => {
    try {
      if (!mlMap.isStyleLoaded()) return
      const style = mlMap.getStyle()
      const layers = style?.layers || []
      if (!layers.length) return

      const bgLayers = layers.filter(layer => layer.type === 'background')
      if (bgLayers.length > 0) {
        bgLayers.forEach(layer => {
          try {
            mlMap.setPaintProperty(layer.id, 'background-color', color)
          } catch (err) {}
        })
        return
      }

      const firstLayerId = layers[0]?.id
      if (!mlMap.getLayer('custom-fallback-bg')) {
        mlMap.addLayer(
          {
            id: 'custom-fallback-bg',
            type: 'background',
            paint: {
              'background-color': color
            }
          },
          firstLayerId
        )
      } else {
        mlMap.setPaintProperty('custom-fallback-bg', 'background-color', color)
        try {
          mlMap.moveLayer('custom-fallback-bg', firstLayerId)
        } catch (e) {}
      }
    } catch (err) {}
  }

  if (mlMap.isStyleLoaded()) {
    apply()
  } else {
    mlMap.once('styledata', apply)
  }
}

const filteredLayersByZoom = computed(() => {
  if (!searchKeyword.value.trim()) {
    return dynamicLayersByZoom.value
  }
  const keyword = searchKeyword.value.toLowerCase()
  const result = {}

  Object.keys(dynamicLayersByZoom.value).forEach(zoomLevel => {
    const matchedLayers = dynamicLayersByZoom.value[zoomLevel].filter(layer =>
      layer.id.toLowerCase().includes(keyword)
    )
    if (matchedLayers.length > 0) {
      result[zoomLevel] = matchedLayers
    }
  })
  return result
})

const filteredDisabledLayers = computed(() => {
  if (!searchKeyword.value.trim()) {
    return disabledLayersList.value
  }
  const keyword = searchKeyword.value.toLowerCase()
  return disabledLayersList.value.filter(layer =>
    layer.id.toLowerCase().includes(keyword)
  )
})

const toggleGroupCollapse = (zoomLevel) => {
  collapsedGroups[zoomLevel] = !collapsedGroups[zoomLevel]
}

const togglePanelMinimize = () => {
  isPanelMinimized.value = !isPanelMinimized.value
}

const getNextLayerIdInStyle = (mlMap, layerId) => {
  const layers = mlMap?.getStyle?.()?.layers || []
  const idx = layers.findIndex(l => l.id === layerId)
  if (idx >= 0 && idx + 1 < layers.length) {
    return layers[idx + 1].id
  }
  return undefined
}

const recordAndSetPaint = (mlMap, snap, layerId, prop, value) => {
  try {
    const prev = mlMap.getPaintProperty(layerId, prop)
    snap.paint[prop] = prev !== undefined ? JSON.parse(JSON.stringify(prev)) : undefined
  } catch (e) {
    snap.paint[prop] = undefined
  }
  try {
    mlMap.setPaintProperty(layerId, prop, value)
  } catch (e) {}
}

const recordAndSetLayout = (mlMap, snap, layerId, prop, value) => {
  try {
    const prev = mlMap.getLayoutProperty(layerId, prop)
    snap.layout[prop] = prev !== undefined ? JSON.parse(JSON.stringify(prev)) : undefined
  } catch (e) {
    snap.layout[prop] = undefined
  }
  try {
    mlMap.setLayoutProperty(layerId, prop, value)
  } catch (e) {}
}

const clearAllHighlights = (mlMap = realMlMap) => {
  if (!mlMap || highlightedLayerSnapshots.size === 0) {
    highlightedLayerSnapshots.clear()
    activeHighlightedLayerIds.clear()
    return
  }

  for (const [layerId, snap] of highlightedLayerSnapshots.entries()) {
    try {
      if (mlMap.getLayer(layerId) && snap) {
        if (snap.origMinZoom !== undefined && typeof mlMap.setMinZoom === 'function') {
          mlMap.setMinZoom(layerId, snap.origMinZoom)
        }
        if (snap.origMaxZoom !== undefined && typeof mlMap.setMaxZoom === 'function') {
          mlMap.setMaxZoom(layerId, snap.origMaxZoom)
        }
        if ('origFilter' in snap) {
          mlMap.setFilter(layerId, snap.origFilter ?? null)
        }
        Object.entries(snap.layout || {}).forEach(([prop, val]) => {
          try { mlMap.setLayoutProperty(layerId, prop, val) } catch (e) {}
        })
        Object.entries(snap.paint || {}).forEach(([prop, val]) => {
          try { mlMap.setPaintProperty(layerId, prop, val) } catch (e) {}
        })
        if (snap.beforeId && mlMap.getLayer(snap.beforeId)) {
          try { mlMap.moveLayer(layerId, snap.beforeId) } catch (e) {}
        }
      }
    } catch (e) {}
  }

  highlightedLayerSnapshots.clear()
  activeHighlightedLayerIds.clear()
}

// 從 GeoJSON Geometry 提取第一個可用嘅 [lng, lat] 座標
const extractFirstLngLat = (geometry) => {
  if (!geometry || !geometry.coordinates) return null
  const c = geometry.coordinates
  const type = geometry.type

  if (type === 'Point' && Array.isArray(c) && c.length >= 2) {
    return [Number(c[0]), Number(c[1])]
  }
  if ((type === 'LineString' || type === 'MultiPoint') && Array.isArray(c[0]) && c[0].length >= 2) {
    return [Number(c[0][0]), Number(c[0][1])]
  }
  if ((type === 'Polygon' || type === 'MultiLineString') && Array.isArray(c[0]?.[0]) && c[0][0].length >= 2) {
    return [Number(c[0][0][0]), Number(c[0][0][1])]
  }
  if (type === 'MultiPolygon' && Array.isArray(c[0]?.[0]?.[0]) && c[0][0][0].length >= 2) {
    return [Number(c[0][0][0][0]), Number(c[0][0][0][1])]
  }
  return null
}

// 決定高亮時要跳轉嘅目標 Zoom Level
const resolveTargetHighlightZoom = (spec, currentZ) => {
  const minZ = typeof spec?.minzoom === 'number' ? spec.minzoom : 0
  if (minZ > 0) {
    return Math.min(20, Math.max(minZ, currentZ))
  }
  return Math.min(20, Math.max(13, currentZ))
}

// 高亮 / 取消高亮單一圖層（只針對當前已 render 嘅圖層，高亮並 Pan 去其中一粒 Feature）
const toggleLayerHighlight = (layer) => {
  if (!realMlMap || !layer?.id) return

  const layerId = layer.id
  const styleLayers = realMlMap.getStyle()?.layers || []
  const currentSpec = styleLayers.find(l => l.id === layerId)
  if (!currentSpec || !realMlMap.getLayer(layerId)) {
    console.warn(`⚠️ [Highlight] 找不到圖層 ${layerId}`)
    return
  }

  const prevUserState = layerUserStates.get(layerId) || {}

  if (!layer.highlighted) {
    disabledLayerIds.delete(layerId)

    const beforeId = getNextLayerIdInStyle(realMlMap, layerId)
    const snap = {
      origMinZoom: currentSpec.minzoom,
      origMaxZoom: currentSpec.maxzoom,
      origFilter: currentSpec.filter !== undefined ? JSON.parse(JSON.stringify(currentSpec.filter)) : undefined,
      beforeId,
      paint: {},
      layout: {}
    }
    highlightedLayerSnapshots.set(layerId, snap)
    activeHighlightedLayerIds.add(layerId)

    try {
      if (typeof realMlMap.setMinZoom === 'function') realMlMap.setMinZoom(layerId, 0)
      if (typeof realMlMap.setMaxZoom === 'function') realMlMap.setMaxZoom(layerId, 24)
    } catch (e) {}

    recordAndSetLayout(realMlMap, snap, layerId, 'visibility', 'visible')

    if (currentSpec.type === 'line') {
      recordAndSetPaint(realMlMap, snap, layerId, 'line-color', '#ff007f')
      recordAndSetPaint(realMlMap, snap, layerId, 'line-width', 7)
      recordAndSetPaint(realMlMap, snap, layerId, 'line-opacity', 1)
    } else if (currentSpec.type === 'fill') {
      recordAndSetPaint(realMlMap, snap, layerId, 'fill-color', '#ff007f')
      recordAndSetPaint(realMlMap, snap, layerId, 'fill-opacity', 0.72)
      recordAndSetPaint(realMlMap, snap, layerId, 'fill-outline-color', '#00e5ff')
    } else if (currentSpec.type === 'circle') {
      recordAndSetPaint(realMlMap, snap, layerId, 'circle-color', '#ff007f')
      recordAndSetPaint(realMlMap, snap, layerId, 'circle-radius', 11)
      recordAndSetPaint(realMlMap, snap, layerId, 'circle-opacity', 1)
      recordAndSetPaint(realMlMap, snap, layerId, 'circle-stroke-color', '#ffff00')
      recordAndSetPaint(realMlMap, snap, layerId, 'circle-stroke-width', 3)
    } else if (currentSpec.type === 'symbol') {
      if (currentSpec.layout?.['text-field']) {
        recordAndSetPaint(realMlMap, snap, layerId, 'text-color', '#ffff00')
        recordAndSetPaint(realMlMap, snap, layerId, 'text-halo-color', '#ff007f')
        recordAndSetPaint(realMlMap, snap, layerId, 'text-halo-width', 3)
        recordAndSetLayout(realMlMap, snap, layerId, 'text-allow-overlap', true)
        recordAndSetLayout(realMlMap, snap, layerId, 'text-ignore-placement', true)
      }
      if (currentSpec.layout?.['icon-image']) {
        recordAndSetPaint(realMlMap, snap, layerId, 'icon-opacity', 1)
        recordAndSetLayout(realMlMap, snap, layerId, 'icon-allow-overlap', true)
        recordAndSetLayout(realMlMap, snap, layerId, 'icon-ignore-placement', true)
      }
    }

    try {
      realMlMap.moveLayer(layerId)
      realMlMap.triggerRepaint()
    } catch (e) {}

    layer.highlighted = true
    layer.visible = true
    layerUserStates.set(layerId, {
      ...prevUserState,
      highlighted: true,
      visible: true
    })

    // 既然該 layer 已喺當前畫面 render 緊，直接拎畫面入面其中一粒 feature pan 過去並調至合適 zoom
    try {
      const renderedFeats = realMlMap.queryRenderedFeatures({ layers: [layerId] }) || []
      if (renderedFeats.length > 0 && mapInstance) {
        const picked = renderedFeats[Math.floor(renderedFeats.length / 2)] || renderedFeats[0]
        const lngLat = extractFirstLngLat(picked.geometry)
        if (lngLat && !Number.isNaN(lngLat[0]) && !Number.isNaN(lngLat[1])) {
          const currentZ = Number(mapInstance.getZoom ? mapInstance.getZoom() : currentZoom.value)
          const targetZoom = resolveTargetHighlightZoom(currentSpec, currentZ)
          if (Math.abs(targetZoom - currentZ) >= 0.05) {
            mapInstance.setView([lngLat[1], lngLat[0]], targetZoom, { animate: true })
          } else {
            mapInstance.panTo([lngLat[1], lngLat[0]], { animate: true })
          }
        }
      }
    } catch (e) {}

    scheduleRenderedLayersRefresh(150)
  } else {
    const snap = highlightedLayerSnapshots.get(layerId)
    try {
      if (snap) {
        try {
          if (snap.origMinZoom !== undefined && typeof realMlMap.setMinZoom === 'function') {
            realMlMap.setMinZoom(layerId, snap.origMinZoom)
          }
          if (snap.origMaxZoom !== undefined && typeof realMlMap.setMaxZoom === 'function') {
            realMlMap.setMaxZoom(layerId, snap.origMaxZoom)
          }
        } catch (e) {}

        if ('origFilter' in snap) {
          try {
            realMlMap.setFilter(layerId, snap.origFilter ?? null)
          } catch (e) {}
        }

        Object.entries(snap.layout || {}).forEach(([prop, val]) => {
          try {
            realMlMap.setLayoutProperty(layerId, prop, val)
          } catch (e) {}
        })

        Object.entries(snap.paint || {}).forEach(([prop, val]) => {
          try {
            realMlMap.setPaintProperty(layerId, prop, val)
          } catch (e) {}
        })

        if (snap.beforeId && realMlMap.getLayer(snap.beforeId)) {
          try {
            realMlMap.moveLayer(layerId, snap.beforeId)
          } catch (e) {}
        }
      }

      layer.highlighted = false
      layer.visible = realMlMap.getLayoutProperty(layerId, 'visibility') !== 'none'
      highlightedLayerSnapshots.delete(layerId)
      activeHighlightedLayerIds.delete(layerId)
      layerUserStates.set(layerId, {
        ...prevUserState,
        highlighted: false,
        visible: layer.visible
      })

      try {
        realMlMap.triggerRepaint()
      } catch (e) {}
      scheduleRenderedLayersRefresh(150)
    } catch (err) {
      console.error(`❌ [Highlight] 取消高亮圖層 "${layerId}" 失敗:`, err)
    }
  }
}

const buildSuperclusterIndex = (geoJsonData, radius = 50, maxZoom = 16) => {
  if (!geoJsonData || !Array.isArray(geoJsonData.features)) return null
  const validFeatures = geoJsonData.features.filter(feat => {
    const coords = feat?.geometry?.coordinates
    return Array.isArray(coords) && coords.length >= 2 && !Number.isNaN(Number(coords[0])) && !Number.isNaN(Number(coords[1]))
  })
  const sc = new Supercluster({
    radius,
    maxZoom,
    minPoints: 2
  })
  sc.load(validFeatures)
  return sc
}

const getMapPaddedBbox = (map) => {
  const bounds = map?.getBounds?.()
  if (!bounds) return [-180, -85, 180, 85]
  const padded = bounds.pad(0.15)
  return [padded.getWest(), padded.getSouth(), padded.getEast(), padded.getNorth()]
}

const computeLeafletClusters = (map, geoJsonData, clusterRadiusPx = 52, clusterMaxZoom = 16, autoCluster = true) => {
  if (!map || !geoJsonData || !Array.isArray(geoJsonData.features)) return []

  const zoom = map.getZoom()
  const bounds = map.getBounds()
  const paddedBounds = bounds ? bounds.pad(0.15) : null

  const visiblePoints = []
  for (const feat of geoJsonData.features) {
    const coords = feat?.geometry?.coordinates
    if (!Array.isArray(coords) || coords.length < 2) continue
    const lng = Number(coords[0])
    const lat = Number(coords[1])
    if (Number.isNaN(lat) || Number.isNaN(lng)) continue
    if (paddedBounds && !paddedBounds.contains([lat, lng])) continue

    const pt = map.latLngToLayerPoint([lat, lng])
    visiblePoints.push({
      lat,
      lng,
      x: pt.x,
      y: pt.y,
      props: feat.properties || {}
    })
  }

  if (!autoCluster || zoom >= clusterMaxZoom) {
    return visiblePoints.map(p => ({
      isCluster: false,
      count: 1,
      lat: p.lat,
      lng: p.lng,
      props: p.props
    }))
  }

  const radiusSq = clusterRadiusPx * clusterRadiusPx
  const visited = new Uint8Array(visiblePoints.length)
  const items = []

  for (let i = 0; i < visiblePoints.length; i++) {
    if (visited[i]) continue
    visited[i] = 1

    const seed = visiblePoints[i]
    const members = [seed]
    let sumLat = seed.lat
    let sumLng = seed.lng

    for (let j = i + 1; j < visiblePoints.length; j++) {
      if (visited[j]) continue
      const cand = visiblePoints[j]
      const dx = cand.x - seed.x
      const dy = cand.y - seed.y
      if (dx * dx + dy * dy <= radiusSq) {
        visited[j] = 1
        members.push(cand)
        sumLat += cand.lat
        sumLng += cand.lng
      }
    }

    if (members.length > 1) {
      items.push({
        isCluster: true,
        count: members.length,
        lat: sumLat / members.length,
        lng: sumLng / members.length,
        members
      })
    } else {
      items.push({
        isCluster: false,
        count: 1,
        lat: seed.lat,
        lng: seed.lng,
        props: seed.props
      })
    }
  }

  return items
}

const renderLeaflet3dpnClusters = (map = mapInstance) => {
  if (!map || !leaflet3dpnClusterGroup || !leaflet3dpnRawGeoJson) return
  const L = window.L
  if (!L) return

  leaflet3dpnClusterGroup.clearLayers()
  if (!leafletGeoJsonVisible.value) return

  if (!leafletSvgRenderer) {
    leafletSvgRenderer = L.svg({ padding: 0.5 })
  }

  const clusters = computeLeafletClusters(map, leaflet3dpnRawGeoJson, 50, 16, isAutoClusterEnabled.value)

  clusters.forEach(item => {
    if (item.isCluster) {
      const radius = item.count >= 50 ? 22 : item.count >= 10 ? 17 : 13
      const fillColor = item.count >= 50 ? '#d63031' : item.count >= 10 ? '#e17055' : '#ff7675'

      const circle = L.circleMarker([item.lat, item.lng], {
        renderer: leafletSvgRenderer,
        radius,
        fillColor,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
        interactive: true
      })

      const labelText = item.count >= 1000 ? `${(item.count / 1000).toFixed(1)}k` : String(item.count)
      const labelIcon = L.divIcon({
        className: 'leaflet-3dpn-cluster-label',
        html: `<div style="
          width: ${radius * 2}px;
          height: ${radius * 2}px;
          line-height: ${radius * 2}px;
          text-align: center;
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          pointer-events: none;
          text-shadow: 0 1px 2px rgba(0,0,0,0.45);
        ">${labelText}</div>`,
        iconSize: [radius * 2, radius * 2],
        iconAnchor: [radius, radius]
      })

      const labelMarker = L.marker([item.lat, item.lng], {
        icon: labelIcon,
        interactive: false
      })

      circle.on('mouseover', () => {
        if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
      })
      circle.on('mouseout', () => {
        if (map?.getContainer) map.getContainer().style.cursor = ''
      })
      circle.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        const nextZoom = Math.min(20, Number((map.getZoom() + 2).toFixed(1)))
        map.setView([item.lat, item.lng], nextZoom, { animate: true })
      })

      leaflet3dpnClusterGroup.addLayer(circle)
      leaflet3dpnClusterGroup.addLayer(labelMarker)
    } else {
      const marker = L.circleMarker([item.lat, item.lng], {
        renderer: leafletSvgRenderer,
        radius: 7,
        fillColor: '#ff7675',
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.95,
        interactive: true
      })

      const popupHtml = buildPointPopupHtml(item.props, 'Leaflet · 3DPN 自訂分組')
      marker.bindPopup(popupHtml, { maxWidth: 320 })

      marker.on('mouseover', () => {
        if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
      })
      marker.on('mouseout', () => {
        if (map?.getContainer) map.getContainer().style.cursor = ''
      })
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        marker.openPopup(e.latlng)
      })

      leaflet3dpnClusterGroup.addLayer(marker)
    }
  })

  if (map.hasLayer(leaflet3dpnClusterGroup) && typeof leaflet3dpnClusterGroup.bringToFront === 'function') {
    leaflet3dpnClusterGroup.bringToFront()
  }
}

const renderLeaflet3dpnSupercluster = (map = mapInstance) => {
  if (!map || !leaflet3dpnSuperclusterGroup || !leaflet3dpnSuperclusterIndex || !leaflet3dpnRawGeoJson) return
  const L = window.L
  if (!L) return

  leaflet3dpnSuperclusterGroup.clearLayers()
  if (!leaflet3dpnSuperclusterVisible.value) return

  if (!leafletSvgRenderer) {
    leafletSvgRenderer = L.svg({ padding: 0.5 })
  }

  const bbox = getMapPaddedBbox(map)
  const zoom = Math.floor(map.getZoom())
  const bounds = map.getBounds()?.pad(0.15)

  const items = isAutoClusterEnabled.value
    ? leaflet3dpnSuperclusterIndex.getClusters(bbox, zoom)
    : leaflet3dpnRawGeoJson.features
        .filter(f => {
          const c = f?.geometry?.coordinates
          if (!Array.isArray(c) || c.length < 2) return false
          return !bounds || bounds.contains([Number(c[1]), Number(c[0])])
        })
        .map(f => ({
          type: 'Feature',
          geometry: f.geometry,
          properties: { ...(f.properties || {}), cluster: false }
        }))

  items.forEach(feat => {
    const [lng, lat] = feat.geometry.coordinates
    const props = feat.properties || {}

    if (props.cluster && isAutoClusterEnabled.value) {
      const count = props.point_count
      const clusterId = props.cluster_id
      const radius = count >= 50 ? 22 : count >= 10 ? 17 : 13
      const fillColor = count >= 50 ? '#4834d4' : count >= 10 ? '#686de0' : '#a29bfe'

      const circle = L.circleMarker([lat, lng], {
        renderer: leafletSvgRenderer,
        radius,
        fillColor,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
        interactive: true
      })

      const labelText = count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count)
      const labelIcon = L.divIcon({
        className: 'leaflet-3dpn-supercluster-label',
        html: `<div style="
          width: ${radius * 2}px;
          height: ${radius * 2}px;
          line-height: ${radius * 2}px;
          text-align: center;
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          pointer-events: none;
          text-shadow: 0 1px 2px rgba(0,0,0,0.45);
        ">${labelText}</div>`,
        iconSize: [radius * 2, radius * 2],
        iconAnchor: [radius, radius]
      })

      const labelMarker = L.marker([lat, lng], {
        icon: labelIcon,
        interactive: false
      })

      circle.on('mouseover', () => {
        if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
      })
      circle.on('mouseout', () => {
        if (map?.getContainer) map.getContainer().style.cursor = ''
      })
      circle.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        const expansionZoom = leaflet3dpnSuperclusterIndex.getClusterExpansionZoom(clusterId)
        const targetZoom = Math.min(20, Math.max(Number((map.getZoom() + 1.5).toFixed(1)), expansionZoom + 1))
        map.setView([lat, lng], targetZoom, { animate: true })
      })

      leaflet3dpnSuperclusterGroup.addLayer(circle)
      leaflet3dpnSuperclusterGroup.addLayer(labelMarker)
    } else {
      const marker = L.circleMarker([lat, lng], {
        renderer: leafletSvgRenderer,
        radius: 7,
        fillColor: '#686de0',
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.95,
        interactive: true
      })

      const popupHtml = buildPointPopupHtml(props, 'Leaflet · 3DPN Supercluster')
      marker.bindPopup(popupHtml, { maxWidth: 320 })

      marker.on('mouseover', () => {
        if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
      })
      marker.on('mouseout', () => {
        if (map?.getContainer) map.getContainer().style.cursor = ''
      })
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        marker.openPopup(e.latlng)
      })

      leaflet3dpnSuperclusterGroup.addLayer(marker)
    }
  })

  if (map.hasLayer(leaflet3dpnSuperclusterGroup) && typeof leaflet3dpnSuperclusterGroup.bringToFront === 'function') {
    leaflet3dpnSuperclusterGroup.bringToFront()
  }
}

const toggleLeafletGeoJson = () => {
  if (!mapInstance || !leaflet3dpnClusterGroup) return

  if (leafletGeoJsonVisible.value) {
    if (!mapInstance.hasLayer(leaflet3dpnClusterGroup)) {
      leaflet3dpnClusterGroup.addTo(mapInstance)
    }
    renderLeaflet3dpnClusters(mapInstance)
  } else {
    leaflet3dpnClusterGroup.clearLayers()
    if (mapInstance.hasLayer(leaflet3dpnClusterGroup)) {
      mapInstance.removeLayer(leaflet3dpnClusterGroup)
    }
  }
}

const toggleLeaflet3dpnSupercluster = () => {
  if (!mapInstance || !leaflet3dpnSuperclusterGroup) return

  if (leaflet3dpnSuperclusterVisible.value) {
    if (!mapInstance.hasLayer(leaflet3dpnSuperclusterGroup)) {
      leaflet3dpnSuperclusterGroup.addTo(mapInstance)
    }
    renderLeaflet3dpnSupercluster(mapInstance)
  } else {
    leaflet3dpnSuperclusterGroup.clearLayers()
    if (mapInstance.hasLayer(leaflet3dpnSuperclusterGroup)) {
      mapInstance.removeLayer(leaflet3dpnSuperclusterGroup)
    }
  }
}

const removeMaplibreCard = () => {
  if (mlPopupCardEl && mlPopupCardEl.parentElement) {
    mlPopupCardEl.parentElement.removeChild(mlPopupCardEl)
  }
  mlPopupCardEl = null
  mlPopupLngLat = null
}

const updateMaplibreCardPosition = (mlMap) => {
  if (!mlMap || !mlPopupCardEl || !mlPopupLngLat || typeof mlMap.project !== 'function') return
  try {
    const pt = mlMap.project(mlPopupLngLat)
    const canvas = mlMap.getCanvas?.()
    const maxW = canvas ? canvas.clientWidth : window.innerWidth
    const maxH = canvas ? canvas.clientHeight : window.innerHeight

    const cardWidth = mlPopupCardEl.offsetWidth || 280
    const cardHeight = mlPopupCardEl.offsetHeight || 180

    let left = Math.round(pt.x - cardWidth / 2)
    let top = Math.round(pt.y - cardHeight - 16)

    if (top < 12) {
      top = Math.round(pt.y + 16)
    }
    left = Math.max(12, Math.min(left, Math.max(12, maxW - cardWidth - 12)))
    top = Math.max(12, Math.min(top, Math.max(12, maxH - cardHeight - 12)))

    mlPopupCardEl.style.left = `${left}px`
    mlPopupCardEl.style.top = `${top}px`
  } catch (err) {}
}

const showMaplibreNativeCard = (mlMap, lngLat, props, sourceTag = 'MapLibre') => {
  if (!mlMap || typeof mlMap.getCanvas !== 'function') return
  const canvas = mlMap.getCanvas()
  const host = canvas?.parentElement || mapContainer.value
  if (!host) return

  removeMaplibreCard()
  mlPopupLngLat = lngLat

  const card = document.createElement('div')
  card.className = 'maplibre-native-point-card'
  card.style.cssText = `
    position: absolute;
    z-index: 2200;
    background: #ffffff;
    border: 1px solid #d0d7de;
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
    pointer-events: auto;
    max-width: 310px;
  `

  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.textContent = '✕'
  closeBtn.title = '關閉'
  closeBtn.style.cssText = `
    position: absolute;
    top: 6px;
    right: 8px;
    border: none;
    background: transparent;
    color: #57606f;
    font-size: 14px;
    font-weight: bold;
    cursor: pointer;
    line-height: 1;
    padding: 2px 4px;
  `
  closeBtn.addEventListener('click', (ev) => {
    ev.stopPropagation()
    removeMaplibreCard()
  })

  const body = document.createElement('div')
  body.style.paddingRight = '18px'
  body.innerHTML = buildPointPopupHtml(props, sourceTag)

  card.appendChild(closeBtn)
  card.appendChild(body)
  host.appendChild(card)
  mlPopupCardEl = card

  updateMaplibreCardPosition(mlMap)

  if (!mlPopupMoveHandler) {
    mlPopupMoveHandler = () => {
      if (realMlMap) {
        updateMaplibreCardPosition(realMlMap)
      }
    }
    mlMap.on('move', mlPopupMoveHandler)
    mlMap.on('zoom', mlPopupMoveHandler)
  }
}

const syncMaplibre3dpnLayersVisibility = (mlMap, visible) => {
  if (!mlMap) return
  const pointVis = visible ? 'visible' : 'none'
  const clusterVis = visible && isAutoClusterEnabled.value ? 'visible' : 'none'

  if (mlMap.getLayer(ML_3DPN_POINT_LAYER_ID)) {
    try {
      mlMap.setFilter(
        ML_3DPN_POINT_LAYER_ID,
        isAutoClusterEnabled.value ? ['!', ['has', 'point_count']] : ['all']
      )
    } catch (e) {}
  }

  if (mlMap.getLayer(ML_3DPN_CLUSTER_LAYER_ID)) {
    mlMap.setLayoutProperty(ML_3DPN_CLUSTER_LAYER_ID, 'visibility', clusterVis)
    try { mlMap.moveLayer(ML_3DPN_CLUSTER_LAYER_ID) } catch (e) {}
  }
  if (mlMap.getLayer(ML_3DPN_CLUSTER_COUNT_LAYER_ID)) {
    mlMap.setLayoutProperty(ML_3DPN_CLUSTER_COUNT_LAYER_ID, 'visibility', clusterVis)
    try { mlMap.moveLayer(ML_3DPN_CLUSTER_COUNT_LAYER_ID) } catch (e) {}
  }
  if (mlMap.getLayer(ML_3DPN_POINT_LAYER_ID)) {
    mlMap.setLayoutProperty(ML_3DPN_POINT_LAYER_ID, 'visibility', pointVis)
    try { mlMap.moveLayer(ML_3DPN_POINT_LAYER_ID) } catch (e) {}
  }
}

const toggleMaplibreGeoJson = () => {
  if (!realMlMap) return
  enableMaplibreCanvasPointerEvents(realMlMap)

  if (!maplibreGeoJsonVisible.value) {
    removeMaplibreCard()
  }

  const hasAnyLayer = realMlMap.getLayer(ML_3DPN_POINT_LAYER_ID) || realMlMap.getLayer(ML_3DPN_CLUSTER_LAYER_ID)
  if (hasAnyLayer) {
    syncMaplibre3dpnLayersVisibility(realMlMap, maplibreGeoJsonVisible.value)
  }
  scheduleRenderedLayersRefresh(150)
}

const updateLabelTextSize = () => {
  if (!realMlMap) return
  const style = realMlMap.getStyle()
  if (!style || !style.layers) return

  style.layers.forEach(layer => {
    if (layer.type === 'symbol' && layer.layout && layer.layout['text-field']) {
      try {
        realMlMap.setLayoutProperty(layer.id, 'text-size', labelTextSize.value)
      } catch (e) {}
    }
  })
}

const buildPointPopupHtml = (props = {}, sourceTag = '') => {
  const priorityKeys = [
    'id',
    'type',
    'lat',
    'lng',
    'OBJECTID',
    'PedestrianRouteID',
    'AliasNameTC',
    'AliasNameEN',
    'StreetNameTC',
    'StreetNameEN',
    'FeatureType',
    'CrossingFeature',
    'WheelchairAccess',
    'WheelchairBarrier',
    'WeatherProof',
    'Gradient',
    'Direction',
    'ST_CODE',
    'LastAmendmentDate'
  ]

  const allKeys = Object.keys(props)
  const orderedKeys = [
    ...priorityKeys.filter(k => k in props),
    ...allKeys.filter(k => !priorityKeys.includes(k))
  ]

  const rowsHtml = orderedKeys
    .map(key => {
      const val = props[key]
      const displayVal = val === null || val === undefined || val === '' ? '<i>null</i>' : String(val)
      return `
        <tr>
          <td style="padding: 2px 8px 2px 0; font-weight: 600; color: #34495e; white-space: nowrap; vertical-align: top;">${key}</td>
          <td style="padding: 2px 0; color: #2c3e50; word-break: break-word;">${displayVal}</td>
        </tr>
      `
    })
    .join('')

  const title = props.AliasNameTC || props.AliasNameEN || (props.id !== undefined ? `Stop #${props.id}` : '') || props.OBJECTID || '點圖層屬性'
  const badge = sourceTag ? ` <span style="font-size:11px;font-weight:600;color:#636e72;">[${sourceTag}]</span>` : ''

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; line-height: 1.45; max-width: 290px; max-height: 230px; overflow-y: auto; padding: 8px 10px;">
      <div style="font-weight: 700; font-size: 13px; color: #0984e3; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px solid #e1e4e8;">
        📍 ${title}${badge}
      </div>
      <table style="border-collapse: collapse; width: 100%;">
        ${rowsHtml}
      </table>
    </div>
  `
}

const convertStopArrayToGeoJson = (rawArray = []) => {
  if (!Array.isArray(rawArray)) {
    return { type: 'FeatureCollection', features: [] }
  }

  const features = []
  for (const item of rawArray) {
    if (!item || !Array.isArray(item.shape) || item.shape.length < 2) continue
    const lat = Number(item.shape[0])
    const lng = Number(item.shape[1])
    if (Number.isNaN(lat) || Number.isNaN(lng)) continue

    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [lng, lat]
      },
      properties: {
        id: item.id ?? '',
        type: item.type ?? 'UNKNOWN',
        lat,
        lng
      }
    })
  }

  return {
    type: 'FeatureCollection',
    features
  }
}

const renderStopLeafletClusters = (map = mapInstance) => {
  if (!map || !stopLeafletClusterGroup || !stopRawGeoJsonData) return
  const L = window.L
  if (!L) return

  stopLeafletClusterGroup.clearLayers()
  if (!stopLeafletVisible.value) return

  if (!leafletSvgRenderer) {
    leafletSvgRenderer = L.svg({ padding: 0.5 })
  }

  const clusters = computeLeafletClusters(map, stopRawGeoJsonData, 52, 16, isAutoClusterEnabled.value)

  clusters.forEach(item => {
    if (item.isCluster) {
      const radius = item.count >= 60 ? 22 : item.count >= 15 ? 17 : 13
      const fillColor = item.count >= 60 ? '#00796b' : item.count >= 15 ? '#009688' : '#26a69a'

      const circle = L.circleMarker([item.lat, item.lng], {
        renderer: leafletSvgRenderer,
        radius,
        fillColor,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
        interactive: true
      })

      const labelText = item.count >= 1000 ? `${(item.count / 1000).toFixed(1)}k` : String(item.count)
      const labelIcon = L.divIcon({
        className: 'leaflet-stop-cluster-label',
        html: `<div style="
          width: ${radius * 2}px;
          height: ${radius * 2}px;
          line-height: ${radius * 2}px;
          text-align: center;
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          pointer-events: none;
          text-shadow: 0 1px 2px rgba(0,0,0,0.45);
        ">${labelText}</div>`,
        iconSize: [radius * 2, radius * 2],
        iconAnchor: [radius, radius]
      })

      const labelMarker = L.marker([item.lat, item.lng], {
        icon: labelIcon,
        interactive: false
      })

      circle.on('mouseover', () => {
        if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
      })
      circle.on('mouseout', () => {
        if (map?.getContainer) map.getContainer().style.cursor = ''
      })
      circle.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        const nextZoom = Math.min(20, Number((map.getZoom() + 2).toFixed(1)))
        map.setView([item.lat, item.lng], nextZoom, { animate: true })
      })

      stopLeafletClusterGroup.addLayer(circle)
      stopLeafletClusterGroup.addLayer(labelMarker)
    } else {
      const stopType = item.props?.type || ''
      const fillColor = stopType === 'BUS' ? '#00b894' : '#e17055'

      const marker = L.circleMarker([item.lat, item.lng], {
        renderer: leafletSvgRenderer,
        radius: 6,
        fillColor,
        color: '#ffffff',
        weight: 1.5,
        opacity: 1,
        fillOpacity: 0.92,
        interactive: true
      })

      const popupHtml = buildPointPopupHtml(item.props, 'StopIDFull · Leaflet 自訂分組')
      marker.bindPopup(popupHtml, { maxWidth: 320 })

      marker.on('mouseover', () => {
        if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
      })
      marker.on('mouseout', () => {
        if (map?.getContainer) map.getContainer().style.cursor = ''
      })
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        marker.openPopup(e.latlng)
      })

      stopLeafletClusterGroup.addLayer(marker)
    }
  })

  if (map.hasLayer(stopLeafletClusterGroup) && typeof stopLeafletClusterGroup.bringToFront === 'function') {
    stopLeafletClusterGroup.bringToFront()
  }
}

const renderStopSuperclusterLeaflet = (map = mapInstance) => {
  if (!map || !stopSuperclusterGroup || !stopSuperclusterIndex || !stopRawGeoJsonData) return
  const L = window.L
  if (!L) return

  stopSuperclusterGroup.clearLayers()
  if (!stopSuperclusterVisible.value) return

  if (!leafletSvgRenderer) {
    leafletSvgRenderer = L.svg({ padding: 0.5 })
  }

  const bbox = getMapPaddedBbox(map)
  const zoom = Math.floor(map.getZoom())
  const bounds = map.getBounds()?.pad(0.15)

  const items = isAutoClusterEnabled.value
    ? stopSuperclusterIndex.getClusters(bbox, zoom)
    : stopRawGeoJsonData.features
        .filter(f => {
          const c = f?.geometry?.coordinates
          if (!Array.isArray(c) || c.length < 2) return false
          return !bounds || bounds.contains([Number(c[1]), Number(c[0])])
        })
        .map(f => ({
          type: 'Feature',
          geometry: f.geometry,
          properties: { ...(f.properties || {}), cluster: false }
        }))

  items.forEach(feat => {
    const [lng, lat] = feat.geometry.coordinates
    const props = feat.properties || {}

    if (props.cluster && isAutoClusterEnabled.value) {
      const count = props.point_count
      const clusterId = props.cluster_id
      const radius = count >= 60 ? 22 : count >= 15 ? 17 : 13
      const fillColor = count >= 60 ? '#5f27cd' : count >= 15 ? '#8854d0' : '#a55eea'

      const circle = L.circleMarker([lat, lng], {
        renderer: leafletSvgRenderer,
        radius,
        fillColor,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
        interactive: true
      })

      const labelText = count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count)
      const labelIcon = L.divIcon({
        className: 'leaflet-stop-supercluster-label',
        html: `<div style="
          width: ${radius * 2}px;
          height: ${radius * 2}px;
          line-height: ${radius * 2}px;
          text-align: center;
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          pointer-events: none;
          text-shadow: 0 1px 2px rgba(0,0,0,0.45);
        ">${labelText}</div>`,
        iconSize: [radius * 2, radius * 2],
        iconAnchor: [radius, radius]
      })

      const labelMarker = L.marker([lat, lng], {
        icon: labelIcon,
        interactive: false
      })

      circle.on('mouseover', () => {
        if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
      })
      circle.on('mouseout', () => {
        if (map?.getContainer) map.getContainer().style.cursor = ''
      })
      circle.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        const expansionZoom = stopSuperclusterIndex.getClusterExpansionZoom(clusterId)
        const targetZoom = Math.min(20, Math.max(Number((map.getZoom() + 1.5).toFixed(1)), expansionZoom + 1))
        map.setView([lat, lng], targetZoom, { animate: true })
      })

      stopSuperclusterGroup.addLayer(circle)
      stopSuperclusterGroup.addLayer(labelMarker)
    } else {
      const stopType = props.type || ''
      const fillColor = stopType === 'BUS' ? '#8854d0' : '#fa8231'

      const marker = L.circleMarker([lat, lng], {
        renderer: leafletSvgRenderer,
        radius: 6,
        fillColor,
        color: '#ffffff',
        weight: 1.5,
        opacity: 1,
        fillOpacity: 0.92,
        interactive: true
      })

      const popupHtml = buildPointPopupHtml(props, 'StopIDFull · Leaflet Supercluster')
      marker.bindPopup(popupHtml, { maxWidth: 320 })

      marker.on('mouseover', () => {
        if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
      })
      marker.on('mouseout', () => {
        if (map?.getContainer) map.getContainer().style.cursor = ''
      })
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        marker.openPopup(e.latlng)
      })

      stopSuperclusterGroup.addLayer(marker)
    }
  })

  if (map.hasLayer(stopSuperclusterGroup) && typeof stopSuperclusterGroup.bringToFront === 'function') {
    stopSuperclusterGroup.bringToFront()
  }
}

const ensureLeafletClusterViewportListeners = (map) => {
  if (!map || leafletClustersMoveEndHandler) return
  leafletClustersMoveEndHandler = () => {
    if (leafletGeoJsonVisible.value) {
      renderLeaflet3dpnClusters(map)
    }
    if (leaflet3dpnSuperclusterVisible.value) {
      renderLeaflet3dpnSupercluster(map)
    }
    if (stopLeafletVisible.value) {
      renderStopLeafletClusters(map)
    }
    if (stopSuperclusterVisible.value) {
      renderStopSuperclusterLeaflet(map)
    }
  }
  map.on('moveend', leafletClustersMoveEndHandler)
  map.on('zoomend', leafletClustersMoveEndHandler)
}

const toggleStopLeafletLayer = () => {
  if (!mapInstance || !stopLeafletClusterGroup) return

  if (stopLeafletVisible.value) {
    if (!mapInstance.hasLayer(stopLeafletClusterGroup)) {
      stopLeafletClusterGroup.addTo(mapInstance)
    }
    renderStopLeafletClusters(mapInstance)
  } else {
    stopLeafletClusterGroup.clearLayers()
    if (mapInstance.hasLayer(stopLeafletClusterGroup)) {
      mapInstance.removeLayer(stopLeafletClusterGroup)
    }
  }
}

const toggleStopSuperclusterLayer = () => {
  if (!mapInstance || !stopSuperclusterGroup) return

  if (stopSuperclusterVisible.value) {
    if (!mapInstance.hasLayer(stopSuperclusterGroup)) {
      stopSuperclusterGroup.addTo(mapInstance)
    }
    renderStopSuperclusterLeaflet(mapInstance)
  } else {
    stopSuperclusterGroup.clearLayers()
    if (mapInstance.hasLayer(stopSuperclusterGroup)) {
      mapInstance.removeLayer(stopSuperclusterGroup)
    }
  }
}

const syncStopMaplibreLayersVisibility = (mlMap, visible) => {
  if (!mlMap || !stopTypeKeys.length) return
  const pointVis = visible ? 'visible' : 'none'
  const clusterVis = visible && isAutoClusterEnabled.value ? 'visible' : 'none'
  const pointFilter = isAutoClusterEnabled.value ? ['!', ['has', 'point_count']] : ['all']

  stopTypeKeys.forEach((typeKey) => {
    const { clusterLayerId, badgeBgLayerId, countLayerId, pointLayerId } = getStopTypeIds(typeKey)

    if (mlMap.getLayer(pointLayerId)) {
      try {
        mlMap.setFilter(pointLayerId, pointFilter)
        mlMap.setLayoutProperty(pointLayerId, 'visibility', pointVis)
        mlMap.moveLayer(pointLayerId)
      } catch (e) {}
    }

    if (mlMap.getLayer(clusterLayerId)) {
      try {
        mlMap.setLayoutProperty(clusterLayerId, 'visibility', clusterVis)
        mlMap.moveLayer(clusterLayerId)
      } catch (e) {}
    }

    if (mlMap.getLayer(badgeBgLayerId)) {
      try {
        mlMap.setLayoutProperty(badgeBgLayerId, 'visibility', clusterVis)
        mlMap.moveLayer(badgeBgLayerId)
      } catch (e) {}
    }

    if (mlMap.getLayer(countLayerId)) {
      try {
        mlMap.setLayoutProperty(countLayerId, 'visibility', clusterVis)
        mlMap.moveLayer(countLayerId)
      } catch (e) {}
    }
  })
}

const toggleAutoClustering = () => {
  isAutoClusterEnabled.value = !isAutoClusterEnabled.value

  if (!isAutoClusterEnabled.value) {
    removeMaplibreCard()
  }

  if (realMlMap) {
    syncMaplibre3dpnLayersVisibility(realMlMap, maplibreGeoJsonVisible.value)
    syncStopMaplibreLayersVisibility(realMlMap, stopMaplibreVisible.value)
  }

  if (mapInstance) {
    if (leafletGeoJsonVisible.value) {
      renderLeaflet3dpnClusters(mapInstance)
    }
    if (leaflet3dpnSuperclusterVisible.value) {
      renderLeaflet3dpnSupercluster(mapInstance)
    }
    if (stopLeafletVisible.value) {
      renderStopLeafletClusters(mapInstance)
    }
    if (stopSuperclusterVisible.value) {
      renderStopSuperclusterLeaflet(mapInstance)
    }
  }
  scheduleRenderedLayersRefresh(150)
}

const toggleStopMaplibreLayer = () => {
  if (!realMlMap) return
  enableMaplibreCanvasPointerEvents(realMlMap)
  setupCustomIcons(realMlMap)

  if (!stopMaplibreVisible.value) {
    removeMaplibreCard()
  }

  const firstTypeKey = stopTypeKeys[0]
  const hasLayer = firstTypeKey && realMlMap.getLayer(getStopTypeIds(firstTypeKey).pointLayerId)
  if (hasLayer) {
    syncStopMaplibreLayersVisibility(realMlMap, stopMaplibreVisible.value)
    try { realMlMap.triggerRepaint() } catch (e) {}
  }
  scheduleRenderedLayersRefresh(150)
}

const initStopMaplibreByType = (map, mlMap, geoJsonData) => {
  if (!mlMap || !geoJsonData?.features) return

  const groupedFeatures = {}
  geoJsonData.features.forEach((feat) => {
    const t = String(feat?.properties?.type || 'UNKNOWN').trim() || 'UNKNOWN'
    if (!groupedFeatures[t]) groupedFeatures[t] = []
    groupedFeatures[t].push(feat)
  })

  stopTypeKeys = Object.keys(groupedFeatures)

  const initialPointVis = stopMaplibreVisible.value ? 'visible' : 'none'
  const initialClusterVis = stopMaplibreVisible.value && isAutoClusterEnabled.value ? 'visible' : 'none'
  const pointFilter = isAutoClusterEnabled.value ? ['!', ['has', 'point_count']] : ['all']

  const shouldBindEvents = !stopTypeBoundMlMaps.has(mlMap)
  if (shouldBindEvents) {
    stopTypeBoundMlMaps.add(mlMap)
  }

  stopTypeKeys.forEach((typeKey) => {
    const typeStyle = getStopTypeStyle(typeKey)
    const [cLow, cMid, cHigh] = typeStyle.clusterColors
    const { sourceId, clusterLayerId, badgeBgLayerId, countLayerId, pointLayerId } = getStopTypeIds(typeKey)
    const isGmbCluster = typeKey === 'GMB'

    const fc = {
      type: 'FeatureCollection',
      features: groupedFeatures[typeKey]
    }

    if (mlMap.getSource(sourceId)) {
      mlMap.getSource(sourceId).setData(fc)
    } else {
      mlMap.addSource(sourceId, {
        type: 'geojson',
        data: fc,
        cluster: true,
        clusterMaxZoom: 16,
        clusterRadius: typeStyle.clusterRadius
      })
    }

    if (!mlMap.getLayer(clusterLayerId)) {
      if (isGmbCluster) {
        mlMap.addLayer({
          id: clusterLayerId,
          type: 'symbol',
          source: sourceId,
          filter: ['has', 'point_count'],
          minzoom: 0,
          maxzoom: 24,
          layout: {
            visibility: initialClusterVis,
            'icon-image': 'GMB_',
            'icon-size': [
              'step',
              ['get', 'point_count'],
              0.22,
              15,
              0.28,
              60,
              0.34
            ],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true
          }
        })
      } else {
        mlMap.addLayer({
          id: clusterLayerId,
          type: 'circle',
          source: sourceId,
          filter: ['has', 'point_count'],
          minzoom: 0,
          maxzoom: 24,
          layout: {
            visibility: initialClusterVis
          },
          paint: {
            'circle-color': [
              'step',
              ['get', 'point_count'],
              cLow,
              15,
              cMid,
              60,
              cHigh
            ],
            'circle-radius': [
              'step',
              ['get', 'point_count'],
              15,
              15,
              21,
              60,
              27
            ],
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#ffffff',
            'circle-opacity': 0.92
          }
        })
      }
    }

    if (isGmbCluster && !mlMap.getLayer(badgeBgLayerId)) {
      mlMap.addLayer({
        id: badgeBgLayerId,
        type: 'symbol',
        source: sourceId,
        filter: ['has', 'point_count'],
        minzoom: 0,
        maxzoom: 24,
        layout: {
          visibility: initialClusterVis,
          'icon-image': ['concat', 'gmb_badge_', ['to-string', ['get', 'point_count']]],
          'icon-offset': [26, -22],
          'icon-size': [
            'step',
            ['get', 'point_count'],
            0.34,
            15,
            0.38,
            60,
            0.42
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true
        }
      })
    }

    if (!isGmbCluster && !mlMap.getLayer(countLayerId)) {
      mlMap.addLayer({
        id: countLayerId,
        type: 'symbol',
        source: sourceId,
        filter: ['has', 'point_count'],
        minzoom: 0,
        maxzoom: 24,
        layout: {
          visibility: initialClusterVis,
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 12,
          'text-allow-overlap': true,
          'text-ignore-placement': true
        },
        paint: {
          'text-color': '#ffffff'
        }
      })
    }

    if (!mlMap.getLayer(pointLayerId)) {
      mlMap.addLayer({
        id: pointLayerId,
        type: 'circle',
        source: sourceId,
        filter: pointFilter,
        minzoom: 0,
        maxzoom: 24,
        layout: {
          visibility: initialPointVis
        },
        paint: {
          'circle-radius': 6,
          'circle-color': typeStyle.pointColor,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff'
        }
      })
    }

    if (shouldBindEvents) {
      const hoverTargets = isGmbCluster
        ? [clusterLayerId, badgeBgLayerId, pointLayerId]
        : [clusterLayerId, pointLayerId]

      hoverTargets.forEach((lid) => {
        mlMap.on('mouseenter', lid, () => {
          try { mlMap.getCanvas().style.cursor = 'pointer' } catch (e) {}
          if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
        })
        mlMap.on('mouseleave', lid, () => {
          try { mlMap.getCanvas().style.cursor = '' } catch (e) {}
          if (map?.getContainer) map.getContainer().style.cursor = ''
        })
      })

      const clusterClickLayers = isGmbCluster ? [clusterLayerId, badgeBgLayerId] : [clusterLayerId]
      clusterClickLayers.forEach((cLayerId) => {
        mlMap.on('click', cLayerId, (e) => {
          if (!stopMaplibreVisible.value || !isAutoClusterEnabled.value) return
          const hit = mlMap.queryRenderedFeatures(e.point, { layers: clusterClickLayers })?.[0]
          if (!hit) return

          const clusterId = hit.properties?.cluster_id
          const coords = hit.geometry?.coordinates
          removeMaplibreCard()
          zoomToExpandCluster(mlMap, sourceId, clusterId, coords, e.lngLat)
        })
      })

      mlMap.on('click', pointLayerId, (e) => {
        if (!stopMaplibreVisible.value) return
        const feature = e.features?.[0] || mlMap.queryRenderedFeatures(e.point, { layers: [pointLayerId] })?.[0]
        if (!feature) return

        const props = feature.properties || {}
        const coords = feature.geometry?.coordinates
        const mlLngLat =
          Array.isArray(coords) && coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number'
            ? [coords[0], coords[1]]
            : e.lngLat
              ? [e.lngLat.lng, e.lngLat.lat]
              : null
        if (!mlLngLat) return

        try { mlMap.easeTo({ center: mlLngLat, duration: 250 }) } catch (err) {}
        showMaplibreNativeCard(mlMap, mlLngLat, props, `StopIDFull · ${typeKey}`)
        setTimeout(() => updateMaplibreCardPosition(mlMap), 280)
      })
    }
  })

  syncStopMaplibreLayersVisibility(mlMap, stopMaplibreVisible.value)
}

const initStopIdFullLayers = async (map, mlMap) => {
  try {
    const L = window.L
    if (!stopRawGeoJsonData) {
      const basePath = import.meta.env.BASE_URL || '/'
      const res = await fetch(`${basePath}StopIDFull.json`)
      const rawData = await res.json()
      stopRawGeoJsonData = convertStopArrayToGeoJson(rawData)
    }

    if (!stopSuperclusterIndex) {
      stopSuperclusterIndex = buildSuperclusterIndex(stopRawGeoJsonData, 52, 16)
    }

    if (!stopLeafletClusterGroup) {
      stopLeafletClusterGroup = L.layerGroup()
    }
    if (!stopSuperclusterGroup) {
      stopSuperclusterGroup = L.layerGroup()
    }

    ensureLeafletClusterViewportListeners(map)

    if (stopLeafletVisible.value) {
      if (!map.hasLayer(stopLeafletClusterGroup)) {
        stopLeafletClusterGroup.addTo(map)
      }
      renderStopLeafletClusters(map)
    }

    if (stopSuperclusterVisible.value) {
      if (!map.hasLayer(stopSuperclusterGroup)) {
        stopSuperclusterGroup.addTo(map)
      }
      renderStopSuperclusterLeaflet(map)
    }

    if (!mlMap) return
    initStopMaplibreByType(map, mlMap, stopRawGeoJsonData)
    scheduleRenderedLayersRefresh(200)
  } catch (err) {
    console.error('❌ [StopIDFull] 載入 StopIDFull.json 失敗:', err)
  }
}

const bindMaplibrePointLayerClick = (map, mlMap, layerId) => {
  if (!map || !mlMap || !layerId) return
  enableMaplibreCanvasPointerEvents(mlMap)

  if (mlMap._3dpnClickBound) return
  mlMap._3dpnClickBound = true

  mlMap.on('mouseenter', ML_3DPN_CLUSTER_LAYER_ID, () => {
    try { mlMap.getCanvas().style.cursor = 'pointer' } catch (err) {}
    if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
  })

  mlMap.on('mouseleave', ML_3DPN_CLUSTER_LAYER_ID, () => {
    try { mlMap.getCanvas().style.cursor = '' } catch (err) {}
    if (map?.getContainer) map.getContainer().style.cursor = ''
  })

  mlMap.on('click', ML_3DPN_CLUSTER_LAYER_ID, (e) => {
    if (!maplibreGeoJsonVisible.value || !isAutoClusterEnabled.value) return

    const features = mlMap.queryRenderedFeatures(e.point, {
      layers: [ML_3DPN_CLUSTER_LAYER_ID]
    })
    const clusterFeature = features?.[0]
    if (!clusterFeature) return

    const clusterId = clusterFeature.properties?.cluster_id
    const coords = clusterFeature.geometry?.coordinates

    removeMaplibreCard()
    zoomToExpandCluster(mlMap, ML_3DPN_SOURCE_ID, clusterId, coords, e.lngLat)
  })

  mlMap.on('mouseenter', layerId, () => {
    try { mlMap.getCanvas().style.cursor = 'pointer' } catch (err) {}
    if (map?.getContainer) map.getContainer().style.cursor = 'pointer'
  })

  mlMap.on('mouseleave', layerId, () => {
    try { mlMap.getCanvas().style.cursor = '' } catch (err) {}
    if (map?.getContainer) map.getContainer().style.cursor = ''
  })

  mlMap.on('click', layerId, (e) => {
    if (!maplibreGeoJsonVisible.value) return

    let feature = (e.features && e.features[0]) || null
    if (!feature && e.point) {
      const hits = mlMap.queryRenderedFeatures(e.point, { layers: [layerId] })
      feature = (hits && hits[0]) || null
    }
    if (!feature) return

    const props = feature.properties || {}
    const coords = feature.geometry?.coordinates
    const mlLngLat =
      Array.isArray(coords) && coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number'
        ? [coords[0], coords[1]]
        : e.lngLat
          ? [e.lngLat.lng, e.lngLat.lat]
          : null

    if (!mlLngLat) return

    try {
      if (typeof mlMap.easeTo === 'function') {
        mlMap.easeTo({ center: mlLngLat, duration: 250 })
      }
    } catch (err) {}

    showMaplibreNativeCard(mlMap, mlLngLat, props, 'MapLibre')
    setTimeout(() => updateMaplibreCardPosition(mlMap), 280)
  })
}

const initCustomGeoJsonLayers = async (map, mlMap) => {
  try {
    const L = window.L
    if (!leaflet3dpnRawGeoJson) {
      const basePath = import.meta.env.BASE_URL || '/'
      const res = await fetch(`${basePath}3DPN_midpt_WGS84.geojson`)
      leaflet3dpnRawGeoJson = await res.json()
    }

    if (!leaflet3dpnSuperclusterIndex) {
      leaflet3dpnSuperclusterIndex = buildSuperclusterIndex(leaflet3dpnRawGeoJson, 50, 16)
    }

    if (!leaflet3dpnClusterGroup) {
      leaflet3dpnClusterGroup = L.layerGroup()
    }
    if (!leaflet3dpnSuperclusterGroup) {
      leaflet3dpnSuperclusterGroup = L.layerGroup()
    }

    ensureLeafletClusterViewportListeners(map)

    if (leafletGeoJsonVisible.value) {
      if (!map.hasLayer(leaflet3dpnClusterGroup)) {
        leaflet3dpnClusterGroup.addTo(map)
      }
      renderLeaflet3dpnClusters(map)
    }

    if (leaflet3dpnSuperclusterVisible.value) {
      if (!map.hasLayer(leaflet3dpnSuperclusterGroup)) {
        leaflet3dpnSuperclusterGroup.addTo(map)
      }
      renderLeaflet3dpnSupercluster(map)
    }

    const initialPointVis = maplibreGeoJsonVisible.value ? 'visible' : 'none'
    const initialClusterVis = maplibreGeoJsonVisible.value && isAutoClusterEnabled.value ? 'visible' : 'none'

    if (mlMap.getSource(ML_3DPN_SOURCE_ID)) {
      mlMap.getSource(ML_3DPN_SOURCE_ID).setData(leaflet3dpnRawGeoJson)
    } else {
      mlMap.addSource(ML_3DPN_SOURCE_ID, {
        type: 'geojson',
        data: leaflet3dpnRawGeoJson,
        cluster: true,
        clusterMaxZoom: 16,
        clusterRadius: 50
      })
    }

    if (!mlMap.getLayer(ML_3DPN_CLUSTER_LAYER_ID)) {
      mlMap.addLayer({
        id: ML_3DPN_CLUSTER_LAYER_ID,
        type: 'circle',
        source: ML_3DPN_SOURCE_ID,
        filter: ['has', 'point_count'],
        minzoom: 0,
        maxzoom: 24,
        layout: {
          visibility: initialClusterVis
        },
        paint: {
          'circle-color': [
            'step',
            ['get', 'point_count'],
            '#74b9ff',
            10,
            '#0984e3',
            50,
            '#0056b3'
          ],
          'circle-radius': [
            'step',
            ['get', 'point_count'],
            15,
            10,
            21,
            50,
            27
          ],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.92
        }
      })
    }

    if (!mlMap.getLayer(ML_3DPN_CLUSTER_COUNT_LAYER_ID)) {
      mlMap.addLayer({
        id: ML_3DPN_CLUSTER_COUNT_LAYER_ID,
        type: 'symbol',
        source: ML_3DPN_SOURCE_ID,
        filter: ['has', 'point_count'],
        minzoom: 0,
        maxzoom: 24,
        layout: {
          visibility: initialClusterVis,
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 12,
          'text-allow-overlap': true,
          'text-ignore-placement': true
        },
        paint: {
          'text-color': '#ffffff'
        }
      })
    }

    if (!mlMap.getLayer(ML_3DPN_POINT_LAYER_ID)) {
      mlMap.addLayer({
        id: ML_3DPN_POINT_LAYER_ID,
        type: 'circle',
        source: ML_3DPN_SOURCE_ID,
        filter: isAutoClusterEnabled.value ? ['!', ['has', 'point_count']] : ['all'],
        minzoom: 0,
        maxzoom: 24,
        layout: {
          visibility: initialPointVis
        },
        paint: {
          'circle-radius': 6,
          'circle-color': '#0984e3',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff'
        }
      })
    }

    syncMaplibre3dpnLayersVisibility(mlMap, maplibreGeoJsonVisible.value)
    bindMaplibrePointLayerClick(map, mlMap, ML_3DPN_POINT_LAYER_ID)
    scheduleRenderedLayersRefresh(200)
  } catch (err) {
    console.error('❌ [GeoJson] 載入失敗:', err)
  }
}

const setupCustomIcons = (mlMap) => {
  if (!mlMap) return
  const basePath = import.meta.env.BASE_URL || '/'

  const icons = [
    { name: 'tlamp20', filename: 'tlamp20.png' },
    { name: 'walk30', filename: 'walk30.png' },
    { name: 'tlift40', filename: 'tlift40.png' },
    { name: 'GMB_', filename: 'GMB_.png' }
  ]

  icons.forEach(icon => {
    const iconUrl = `${window.location.origin}${basePath}${icon.filename}`
    if (!mlMap.hasImage(icon.name)) {
      mlMap.loadImage(iconUrl, (error, image) => {
        if (!error && image && !mlMap.hasImage(icon.name)) {
          mlMap.addImage(icon.name, image)
          try {
            mlMap.triggerRepaint()
          } catch (e) {}
        }
      })
    }
  })

  for (let n = 2; n <= 30; n++) {
    const badgeId = `gmb_badge_${n}`
    if (!mlMap.hasImage(badgeId)) {
      mlMap.addImage(badgeId, createGmbCountBadgeImage(n))
    }
  }

  if (!mlMap._gmbBadgeMissingBound) {
    mlMap._gmbBadgeMissingBound = true
    mlMap.on('styleimagemissing', (e) => {
      if (e?.id && e.id.startsWith('gmb_badge_')) {
        const countStr = e.id.replace('gmb_badge_', '')
        if (!mlMap.hasImage(e.id)) {
          mlMap.addImage(e.id, createGmbCountBadgeImage(countStr))
        }
      }
    })
  }

  const createArrowImage = (color) => {
    const size = 48
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')

    ctx.clearRect(0, 0, size, size)

    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(8, 6)
    ctx.lineTo(40, 24)
    ctx.lineTo(8, 42)
    ctx.closePath()
    ctx.fill()

    return {
      width: size,
      height: size,
      data: ctx.getImageData(0, 0, size, size).data
    }
  }

  if (!mlMap.hasImage('arrow_orange')) {
    mlMap.addImage('arrow_orange', createArrowImage('#ffa500'))
  }
  if (!mlMap.hasImage('arrow_blue')) {
    mlMap.addImage('arrow_blue', createArrowImage('#0084ff'))
  }
}

const handleDeviceOrientation = (event) => {
  if (!realMlMap) return
  const alpha = event.alpha
  if (alpha !== null && alpha !== undefined) {
    const bearing = 360 - alpha
    realMlMap.rotateTo(bearing, { duration: 0 })
  }
}

const toggleGyroCompass = async () => {
  if (isGyroActive.value) {
    window.removeEventListener('deviceorientation', handleDeviceOrientation)
    isGyroActive.value = false
    if (realMlMap) {
      realMlMap.rotateTo(0, { duration: 300 })
    }
  } else {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const permissionState = await DeviceOrientationEvent.requestPermission()
        if (permissionState === 'granted') {
          window.addEventListener('deviceorientation', handleDeviceOrientation)
          isGyroActive.value = true
        } else {
          alert('權限被拒絕，無法使用陀螺儀旋轉地圖。')
        }
      } catch (error) {
        console.error('❌ 請求陀螺儀權限失敗:', error)
      }
    } else if ('ondeviceorientation' in window) {
      window.addEventListener('deviceorientation', handleDeviceOrientation)
      isGyroActive.value = true
    } else {
      alert('您的瀏覽器或裝置不支援陀螺儀感測器。')
    }
  }
}

// 建立單一 layer item 物件
const buildLayerItem = (layer, minZoom, isHighlighted) => {
  const type = layer.type
  let defaultColor = '#3388ff'
  let defaultWidth = 2
  let hasColor = false
  let hasWidth = false

  if (layer.paint) {
    if (layer.paint['line-color']) { hasColor = true; defaultColor = layer.paint['line-color'] }
    else if (layer.paint['fill-color']) { hasColor = true; defaultColor = layer.paint['fill-color'] }
    else if (layer.paint['circle-color']) { hasColor = true; defaultColor = layer.paint['circle-color'] }

    if (layer.paint['line-width']) { hasWidth = true; defaultWidth = layer.paint['line-width'] }
    else if (layer.paint['circle-radius']) { hasWidth = true; defaultWidth = layer.paint['circle-radius'] }
  }

  const savedState = layerUserStates.get(layer.id) || {}
  const isDisabled = disabledLayerIds.has(layer.id)

  return {
    id: layer.id,
    type: type,
    minzoom: minZoom,
    visible: !isDisabled,
    highlighted: isHighlighted,
    color: savedState.color || toHexColor(defaultColor, '#3388ff'),
    width: savedState.width !== undefined ? savedState.width : (typeof defaultWidth === 'number' ? defaultWidth : 2),
    hasColor: hasColor || type === 'line' || type === 'fill' || type === 'circle',
    hasWidth: hasWidth || type === 'line' || type === 'circle'
  }
}

// 只提取「當前 Map 真正有 Render 出嚟」（加上仍處於高亮狀態）嘅圖層，並將 uncheck / off 圖層分入 disabledLayersList
const extractAndGroupRenderedLayers = () => {
  if (!realMlMap || typeof realMlMap.queryRenderedFeatures !== 'function') return
  const style = realMlMap.getStyle()
  if (!style || !style.layers) return

  let renderedFeatures = []
  try {
    renderedFeatures = realMlMap.queryRenderedFeatures() || []
  } catch (e) {
    renderedFeatures = []
  }

  const renderedLayerIds = new Set()
  renderedFeatures.forEach(feat => {
    const lid = feat?.layer?.id
    if (lid && lid !== 'custom-fallback-bg' && !disabledLayerIds.has(lid)) {
      renderedLayerIds.add(lid)
    }
  })

  const styleLayerMap = new Map()
  style.layers.forEach(l => {
    styleLayerMap.set(l.id, l)
  })

  // 清理已不存在於當前 style 嘅 disabledLayerIds
  for (const did of Array.from(disabledLayerIds)) {
    if (!styleLayerMap.has(did)) {
      disabledLayerIds.delete(did)
    }
  }

  // 1. 建立「已關閉 / Uncheck / Disable」清單（依 style.layers 原始順序）
  const offItems = []
  style.layers.forEach(layer => {
    if (!disabledLayerIds.has(layer.id)) return
    const minZoom = layer.minzoom !== undefined ? layer.minzoom : 0
    offItems.push(buildLayerItem(layer, minZoom, false))
  })
  disabledLayersList.value = offItems

  // 2. 合併：當前有 render 嘅 layer + 仍處於高亮中且未被關閉嘅 layer
  const candidateIds = new Set([
    ...renderedLayerIds,
    ...Array.from(activeHighlightedLayerIds).filter(id => !disabledLayerIds.has(id))
  ])

  const rawGroups = {}

  candidateIds.forEach(layerId => {
    const layer = styleLayerMap.get(layerId)
    if (!layer) return

    const minZoom = layer.minzoom !== undefined ? layer.minzoom : 0
    if (!rawGroups[minZoom]) {
      rawGroups[minZoom] = new Map()
    }

    const isHighlighted =
      highlightedLayerSnapshots.has(layer.id) ||
      activeHighlightedLayerIds.has(layer.id)

    rawGroups[minZoom].set(layer.id, buildLayerItem(layer, minZoom, isHighlighted))
  })

  const sortedGroups = {}
  Object.keys(rawGroups).forEach(zoomKey => {
    const mapInGroup = rawGroups[zoomKey]
    const prevOrder = groupLayerOrder.get(zoomKey) || []
    const nextOrder = [...prevOrder.filter(id => mapInGroup.has(id))]

    style.layers.forEach(l => {
      if (mapInGroup.has(l.id) && !nextOrder.includes(l.id)) {
        nextOrder.push(l.id)
      }
    })

    groupLayerOrder.set(zoomKey, nextOrder)
    sortedGroups[zoomKey] = nextOrder.map(id => mapInGroup.get(id)).filter(Boolean)
  })

  dynamicLayersByZoom.value = sortedGroups
}

// 延遲刷新當前已 Render 圖層清單（避免 move/zoom 期間頻繁重算）
const scheduleRenderedLayersRefresh = (delay = 150) => {
  if (renderedRefreshTimer) {
    clearTimeout(renderedRefreshTimer)
  }
  renderedRefreshTimer = setTimeout(() => {
    extractAndGroupRenderedLayers()
  }, delay)
}

// 綁定 Leaflet 視角變動監聽，令 panel 名單跟隨當前已 render 嘅 layer 更新
const ensureViewportRenderedLayersSync = (map) => {
  if (!map || viewportSyncBoundMap === map) return
  viewportSyncBoundMap = map

  const onViewportChange = () => {
    scheduleRenderedLayersRefresh(180)
  }

  map.on('moveend', onViewportChange)
  map.on('zoomend', onViewportChange)
}

// 1. 切換圖層 On/Off（uncheck 時移入「已關閉 / Uncheck 圖層」清單）
const toggleLayerVisibility = (layer) => {
  if (!realMlMap || !layer?.id) return

  if (!layer.visible) {
    // 若處於高亮狀態，先還原高亮快照
    if (highlightedLayerSnapshots.has(layer.id)) {
      const snap = highlightedLayerSnapshots.get(layer.id)
      try {
        if (snap?.origMinZoom !== undefined && typeof realMlMap.setMinZoom === 'function') {
          realMlMap.setMinZoom(layer.id, snap.origMinZoom)
        }
        if (snap?.origMaxZoom !== undefined && typeof realMlMap.setMaxZoom === 'function') {
          realMlMap.setMaxZoom(layer.id, snap.origMaxZoom)
        }
        if (snap && 'origFilter' in snap) {
          realMlMap.setFilter(layer.id, snap.origFilter ?? null)
        }
        Object.entries(snap?.layout || {}).forEach(([prop, val]) => {
          try { realMlMap.setLayoutProperty(layer.id, prop, val) } catch (e) {}
        })
        Object.entries(snap?.paint || {}).forEach(([prop, val]) => {
          try { realMlMap.setPaintProperty(layer.id, prop, val) } catch (e) {}
        })
        if (snap?.beforeId && realMlMap.getLayer(snap.beforeId)) {
          try { realMlMap.moveLayer(layer.id, snap.beforeId) } catch (e) {}
        }
      } catch (e) {}
      highlightedLayerSnapshots.delete(layer.id)
    }
    activeHighlightedLayerIds.delete(layer.id)
    disabledLayerIds.add(layer.id)
    layer.highlighted = false

    try {
      realMlMap.setLayoutProperty(layer.id, 'visibility', 'none')
    } catch (e) {}
  } else {
    disabledLayerIds.delete(layer.id)
    try {
      realMlMap.setLayoutProperty(layer.id, 'visibility', 'visible')
    } catch (e) {}
  }

  const prev = layerUserStates.get(layer.id) || {}
  layerUserStates.set(layer.id, { ...prev, visible: layer.visible, highlighted: false })
  extractAndGroupRenderedLayers()
}

// 從「已關閉 / Uncheck 圖層」清單 check 返，還原 visibility 並擺返去原本 zoom 組別
const restoreDisabledLayer = (layer) => {
  if (!realMlMap || !layer?.id) return

  disabledLayerIds.delete(layer.id)
  try {
    realMlMap.setLayoutProperty(layer.id, 'visibility', 'visible')
    realMlMap.triggerRepaint()
  } catch (e) {}

  const prev = layerUserStates.get(layer.id) || {}
  layerUserStates.set(layer.id, { ...prev, visible: true })

  extractAndGroupRenderedLayers()
  scheduleRenderedLayersRefresh(180)
}

// 2. 調整圖層顏色
const updateLayerColor = (layer) => {
  if (!realMlMap) return
  try {
    const prop = layer.type === 'fill' ? 'fill-color' : layer.type === 'circle' ? 'circle-color' : 'line-color'
    realMlMap.setPaintProperty(layer.id, prop, layer.color)
  } catch (e) {}
  const prev = layerUserStates.get(layer.id) || {}
  layerUserStates.set(layer.id, { ...prev, color: layer.color })
}

// 3. 調整圖層大小 / 粗幼
const updateLayerWidth = (layer) => {
  if (!realMlMap) return
  try {
    const prop = layer.type === 'circle' ? 'circle-radius' : 'line-width'
    realMlMap.setPaintProperty(layer.id, prop, layer.width)
  } catch (e) {}
  const prev = layerUserStates.get(layer.id) || {}
  layerUserStates.set(layer.id, { ...prev, width: layer.width })
}

const attachOverlaysWhenStyleReady = (mlMap) => {
  const runAttach = () => {
    try {
      if (mlMap.getLayer('PPISLAMP')) mlMap.moveLayer('PPISLAMP')
      if (mlMap.getLayer('PPISWALK')) mlMap.moveLayer('PPISWALK')
      if (mlMap.getLayer('PPISLIFT')) mlMap.moveLayer('PPISLIFT')
      if (mlMap.getLayer('centerline-line-layer')) mlMap.moveLayer('centerline-line-layer')
    } catch (e) {}

    initCustomGeoJsonLayers(mapInstance, mlMap)
    initStopIdFullLayers(mapInstance, mlMap)
    initTrafficSpeedGeoJson(mlMap)
    initNsrGeoJsonLayer(mapInstance, mlMap)
    scheduleRenderedLayersRefresh(250)
  }

  if (mlMap.isStyleLoaded && mlMap.isStyleLoaded()) {
    runAttach()
  } else {
    mlMap.once('styledata', runAttach)
    mlMap.once('load', runAttach)
  }
}

const captureMapInstance = (layer) => {
  if (!layer) return

  const findInstance = () => {
    if (typeof layer.getMaplibreMap === 'function' && layer.getMaplibreMap()) {
      return layer.getMaplibreMap()
    }
    if (layer._glMap) return layer._glMap
    if (layer._maplibreMap) return layer._maplibreMap
    for (const key of Object.keys(layer)) {
      if (layer[key] && typeof layer[key].setPaintProperty === 'function') {
        return layer[key]
      }
    }
    return null
  }

  const checkInstance = () => {
    const instance = findInstance()
    if (instance) {
      const isNewInstance = realMlMap !== instance
      if (isNewInstance) {
        removeMaplibreCard()
        clearAllHighlights(realMlMap)
      }
      realMlMap = instance
      if (isNewInstance) {
        realMlMap._3dpnClickBound = false
      }
      window.mlMap = realMlMap

      enableMaplibreCanvasPointerEvents(realMlMap)
      ensureBackgroundColor(realMlMap, '#eef0f2')
      setupCustomIcons(realMlMap)

      if (!realMlMap._bgColorListenerAdded) {
        realMlMap._bgColorListenerAdded = true
        realMlMap.on('styledata', () => {
          ensureBackgroundColor(realMlMap, '#eef0f2')
          enableMaplibreCanvasPointerEvents(realMlMap)
          setupCustomIcons(realMlMap)
          scheduleRenderedLayersRefresh(200)
        })
      }

      if (!realMlMap._renderSyncListenerAdded) {
        realMlMap._renderSyncListenerAdded = true
        realMlMap.on('idle', () => {
          extractAndGroupRenderedLayers()
        })
      }

      if (mapInstance) {
        ensureViewportRenderedLayersSync(mapInstance)
      }

      attachOverlaysWhenStyleReady(realMlMap)
    } else {
      setTimeout(checkInstance, 100)
    }
  }
  checkInstance()
}

const switchMapSource = () => {
  if (!mapInstance) return

  removeMaplibreCard()
  clearAllHighlights(realMlMap)
  disabledLayerIds.clear()
  groupLayerOrder.clear()

  if (currentActiveLayer && mapInstance.hasLayer(currentActiveLayer)) {
    mapInstance.removeLayer(currentActiveLayer)
  }

  if (isDebugModeY.value) {
    if (glLayerDebug) {
      glLayerDebug.addTo(mapInstance)
      currentActiveLayer = glLayerDebug
      captureMapInstance(glLayerDebug)
    }
  } else {
    if (onlineMapType.value === 'HKeM') {
      if (glLayerHkem) {
        glLayerHkem.addTo(mapInstance)
        currentActiveLayer = glLayerHkem
        captureMapInstance(glLayerHkem)
      }
    } else {
      if (glLayerLandsD) {
        glLayerLandsD.addTo(mapInstance)
        currentActiveLayer = glLayerLandsD
        captureMapInstance(glLayerLandsD)
      }
    }
  }

  setTimeout(() => {
    if (realMlMap) {
      realMlMap.resize()
      ensureBackgroundColor(realMlMap, '#eef0f2')
      enableMaplibreCanvasPointerEvents(realMlMap)
      setupCustomIcons(realMlMap)
      extractAndGroupRenderedLayers()
    }
  }, 300)
}

const toggleTrafficSpeedLayer = () => {
  if (!realMlMap) return
  const visibility = trafficSpeedVisible.value ? 'visible' : 'none'
  if (realMlMap.getLayer('traffic-speed-line-layer')) {
    realMlMap.setLayoutProperty('traffic-speed-line-layer', 'visibility', visibility)
  }
  if (realMlMap.getLayer('traffic-speed-arrow-layer')) {
    realMlMap.setLayoutProperty('traffic-speed-arrow-layer', 'visibility', visibility)
  }
  scheduleRenderedLayersRefresh(150)
}

const initTrafficSpeedGeoJson = async (mlMap) => {
  if (!mlMap) return
  try {
    const basePath = import.meta.env.BASE_URL || '/'
    const res = await fetch(`${basePath}trafficspeed.geojson`)
    const geoJsonData = await res.json()

    const sourceId = 'traffic-speed-source'
    const lineLayerId = 'traffic-speed-line-layer'
    const arrowLayerId = 'traffic-speed-arrow-layer'
    const initialVisibility = trafficSpeedVisible.value ? 'visible' : 'none'

    if (mlMap.getSource(sourceId)) {
      mlMap.getSource(sourceId).setData(geoJsonData)
    } else {
      mlMap.addSource(sourceId, {
        type: 'geojson',
        data: geoJsonData
      })
    }

    if (!mlMap.getLayer(lineLayerId)) {
      mlMap.addLayer({
        id: lineLayerId,
        type: 'line',
        source: sourceId,
        minzoom: 0,
        maxzoom: 24,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
          'visibility': initialVisibility
        },
        paint: {
          'line-width': 4,
          'line-color': [
            'match',
            ['get', 'ROAD_SATURATION_LEVEL'],
            'TRAFFIC GOOD', '#2ed573',
            'TRAFFIC AVERAGE', '#ffa500',
            'TRAFFIC BAD', '#ff4757',
            '#ced6e0'
          ]
        }
      })
    }

    if (!mlMap.getLayer(arrowLayerId)) {
      mlMap.addLayer({
        id: arrowLayerId,
        type: 'symbol',
        source: sourceId,
        minzoom: 12,
        maxzoom: 24,
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 35,
          'icon-image': [
            'match',
            ['get', 'ROAD_SATURATION_LEVEL'],
            'TRAFFIC AVERAGE', 'arrow_blue',
            'TRAFFIC GOOD', 'arrow_blue',
            'arrow_orange'
          ],
          'icon-size': 0.35,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'icon-rotation-alignment': 'map',
          'visibility': initialVisibility
        }
      })
    }

    mlMap.moveLayer(lineLayerId)
    mlMap.moveLayer(arrowLayerId)
    scheduleRenderedLayersRefresh(200)
  } catch (err) {
    console.error('❌ [TrafficSpeed] 載入 trafficspeed.geojson 失敗:', err)
  }
}

const toggleNsrGeoJson = () => {
  if (!realMlMap) return
  const layerId = 'custom-nsr-maplibre-layer'
  const visibility = nsrGeoJsonVisible.value ? 'visible' : 'none'

  if (realMlMap.getLayer(layerId)) {
    realMlMap.setLayoutProperty(layerId, 'visibility', visibility)
  }

  if (mapInstance && nsrInteractiveLayer) {
    if (nsrGeoJsonVisible.value) {
      nsrInteractiveLayer.addTo(mapInstance)
      nsrInteractiveLayer.bringToFront()
    } else {
      mapInstance.removeLayer(nsrInteractiveLayer)
    }
  }
  scheduleRenderedLayersRefresh(150)
}

const initNsrGeoJsonLayer = async (map, mlMap) => {
  if (!mlMap) return
  try {
    const basePath = import.meta.env.BASE_URL || '/'
    const res = await fetch(`${basePath}nsr.geojson`)
    const geoJsonData = await res.json()

    const sourceId = 'custom-nsr-source'
    const layerId = 'custom-nsr-maplibre-layer'

    if (mlMap.getSource(sourceId)) {
      mlMap.getSource(sourceId).setData(geoJsonData)
    } else {
      mlMap.addSource(sourceId, {
        type: 'geojson',
        data: geoJsonData
      })
    }

    if (!mlMap.getLayer(layerId)) {
      mlMap.addLayer({
        id: layerId,
        type: 'line',
        source: sourceId,
        minzoom: 0,
        maxzoom: 24,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
          'visibility': nsrGeoJsonVisible.value ? 'visible' : 'none'
        },
        paint: {
          'line-width': 4,
          'line-color': '#9b59b6'
        }
      })
    }

    try {
      mlMap.moveLayer(layerId)
    } catch (e) {}

    const L = window.L
    if (nsrInteractiveLayer && map.hasLayer(nsrInteractiveLayer)) {
      map.removeLayer(nsrInteractiveLayer)
    }

    nsrInteractiveLayer = L.geoJSON(geoJsonData, {
      style: {
        color: '#000000',
        weight: 18,
        opacity: 0,
        interactive: true
      },
      onEachFeature: (feature, layer) => {
        const props = feature.properties || {}
        const vehicleType = props.VEHICLE_TYPE ?? 'N/A'
        const timeZone = props.TIMEZ_ZONE ?? 'N/A'
        const effectiveDay = props.EFFECTIVE_DAY ?? 'N/A'

        const popupHtml = `
          <div style="font-family: sans-serif; font-size: 13px; line-height: 1.6; padding: 4px;">
            <b style="color: #9b59b6;">📌 NSR Feature 屬性</b><br>
            <b>VEHICLE_TYPE:</b> ${vehicleType}<br>
            <b>TIMEZ_ZONE:</b> ${timeZone}<br>
            <b>EFFECTIVE_DAY:</b> ${effectiveDay}
          </div>
        `

        layer.on('mouseover', () => {
          map.getContainer().style.cursor = 'pointer'
        })
        layer.on('mouseout', () => {
          map.getContainer().style.cursor = ''
        })

        layer.on('click', (e) => {
          L.popup()
            .setLatLng(e.latlng)
            .setContent(popupHtml)
            .addTo(map)
        })
      }
    })

    if (nsrGeoJsonVisible.value) {
      nsrInteractiveLayer.addTo(map)
      nsrInteractiveLayer.bringToFront()
    }
    scheduleRenderedLayersRefresh(200)
  } catch (err) {
    console.error('❌ [GeoJson] 載入 nsr.geojson 失敗:', err)
  }
}

onMounted(async () => {
  if (!mapContainer.value) return

  const L = window.L
  if (!L) return

  const map = L.map(mapContainer.value, {
    center: [22.3193, 114.1694],
    zoom: 11,
    minZoom: 8,
    maxZoom: 20,
    zoomSnap: 0.1,
    zoomDelta: 0.1,
    fadeAnimation: false
  })
  mapInstance = map

  map.on('zoom', () => { currentZoom.value = Number(map.getZoom().toFixed(1)) })
  ensureViewportRenderedLayersSync(map)

  const fontTransform = (url) => {
    let reqUrl = url
    if (reqUrl && reqUrl.includes('/fonts/')) {
      reqUrl = reqUrl.replace(/LianHeiHK%20Bold/g, 'Noto%20Sans%20Bold')
                     .replace(/LianHeiHK Bold/g, 'Noto Sans Bold')
                     .replace(/LianHeiHK%20Regular/g, 'Noto%20Sans%20Regular')
                     .replace(/LianHeiHK Regular/g, 'Noto Sans Regular')
                     .replace(/CyansHeiHK%20Bold/g, 'Noto%20Sans%20Bold')
                     .replace(/CyansHeiHK Bold/g, 'Noto Sans Bold')
                     .replace(/CyansHeiHK%20Regular/g, 'Noto%20Sans%20Regular')
                     .replace(/CyansHeiHK Regular/g, 'Noto Sans Regular')
                    //  .replace(/Arial%20Regular/g, 'Noto%20Sans%20Regular')
                    //  .replace(/Arial Regular/g, 'Noto Sans Regular')
                    //  .replace(/Arial%20Bold/g, 'Noto%20Sans%20Bold')
                    //  .replace(/Arial Bold/g, 'Noto Sans Bold')
                    //  .replace(/Arial/g, 'Noto%20Sans%20Regular')
    }
    return { url: reqUrl }
  }

  let mapStyleLandsD = null
  let mapStyleHkem = null
  let mapStyleDebug = null

  const basePath = import.meta.env.BASE_URL || '/'

  try {
    const styleUrl = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/vt/basemap/WGS84/resources/styles/root.json'
    const res = await fetch(styleUrl)
    const textData = await res.text()
    const fixedText = textData.replace(/\.\.\/\.\.\//g, 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/vt/basemap/WGS84/')
    mapStyleLandsD = JSON.parse(fixedText)

    if (mapStyleLandsD.sources) {
      Object.keys(mapStyleLandsD.sources).forEach(key => {
        if (mapStyleLandsD.sources[key].type === 'vector') {
          mapStyleLandsD.sources[key].maxzoom = 15
          mapStyleLandsD.sources[key].tiles = [
            'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/vt/basemap/WGS84/tile/{z}/{y}/{x}.pbf'
          ]
        }
      })
    }
  } catch (err) {
    console.error('❌ [Map Style] LandsD 載入失敗:', err)
  }

  try {
    const hkemJsonUrl = `${window.location.origin}${basePath}config/maplibre-root.json`
    const resHkem = await fetch(hkemJsonUrl)
    const hkemText = await resHkem.text()

    const fixedHkemText = hkemText.replace(/\.\.\/\.\.\/|\.\.\//g, 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/vt/basemap/WGS84/')
    mapStyleHkem = JSON.parse(fixedHkemText)

    if (mapStyleHkem.sources) {
      Object.keys(mapStyleHkem.sources).forEach(key => {
        if (mapStyleHkem.sources[key].type === 'vector') {
          mapStyleHkem.sources[key].maxzoom = 15
          mapStyleHkem.sources[key].tiles = [
            'https://eo-map-rr.hkemobility.gov.hk/map_pbf/COMBINED/{z}/{x}/{y}.pbf'
          ]
          delete mapStyleHkem.sources[key].bounds
        }
      })
    }
  } catch (err) {
    console.error('❌ [Map Style] 載入 public/config/maplibre-root.json 失敗:', err)
  }

  try {
    if (mapStyleHkem) {
      mapStyleDebug = JSON.parse(JSON.stringify(mapStyleHkem))
      if (mapStyleDebug.sources) {
        Object.keys(mapStyleDebug.sources).forEach(key => {
          if (mapStyleDebug.sources[key].type === 'vector') {
            mapStyleDebug.sources[key].tiles = [
              `${window.location.origin}${basePath}tiles/{z}/{x}/{y}.pbf`
            ]
          }
        })
      }
    }
  } catch (err) {
    console.error('❌ [Map Style] Debug 樣式建立失敗:', err)
  }

  try {
    const styLabelUrl = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/vt/label/hk/tc/WGS84/resources/styles/root.json'
    const [resL1, resL2, resL3] = await Promise.all([fetch(styLabelUrl), fetch(styLabelUrl), fetch(styLabelUrl)])

    const [t1, t2, t3] = await Promise.all([resL1.text(), resL2.text(), resL3.text()])
    const fixText = (txt) => txt.replace(/\.\.\/\.\.\/|\.\.\/|\.\.\/\.\.\/\.\.\//g, 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/vt/label/hk/tc/WGS84/')

    const label1 = JSON.parse(fixText(t1))
    const label2 = JSON.parse(fixText(t2))
    const label3 = JSON.parse(fixText(t3))

    const setupLabels = (mapStyle, labelStyle, labelSourceName) => {
      if (!mapStyle) return
      mapStyle.glyphs = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/vt/label/hk/tc/WGS84/resources/fonts/{fontstack}/{range}.pbf'
      const sKey = Object.keys(labelStyle.sources)[0] || 'esri'
      const sObj = labelStyle.sources[sKey]
      if (sObj) {
        sObj.maxzoom = 15
        sObj.tiles = ['https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/vt/label/hk/tc/WGS84/tile/{z}/{y}/{x}.pbf']
        mapStyle.sources[labelSourceName] = sObj
        if (labelStyle.layers) {
          labelStyle.layers.forEach(l => { l.source = labelSourceName })
        }
      }
      if (labelStyle.layers) {
        mapStyle.layers = [...mapStyle.layers, ...labelStyle.layers]
      }
    }

    setupLabels(mapStyleLandsD, label1, 'hk_label_landsd')
    setupLabels(mapStyleHkem, label2, 'hk_label_hkem')
    setupLabels(mapStyleDebug, label3, 'hk_label_dbg')
  } catch (err) {
    console.error('❌ [Label Style] 載入失敗:', err)
  }

  if (mapStyleLandsD) {
    glLayerLandsD = L.maplibreGL({ style: mapStyleLandsD, maxZoom: 20, transformRequest: fontTransform, fadeDuration: 0, mapOptions: { maxTileCacheSize: 100 } })
  }
  if (mapStyleHkem) {
    glLayerHkem = L.maplibreGL({ style: mapStyleHkem, maxZoom: 20, transformRequest: fontTransform, fadeDuration: 0, mapOptions: { maxTileCacheSize: 100 } })
  }
  if (mapStyleDebug) {
    glLayerDebug = L.maplibreGL({ style: mapStyleDebug, maxZoom: 20, transformRequest: fontTransform, fadeDuration: 0, mapOptions: { maxTileCacheSize: 100 } })
  }

  if (glLayerLandsD) {
    glLayerLandsD.addTo(map)
    currentActiveLayer = glLayerLandsD
    captureMapInstance(glLayerLandsD)
  }
})

onUnmounted(() => {
  if (renderedRefreshTimer) clearTimeout(renderedRefreshTimer)
  removeMaplibreCard()
  clearAllHighlights(realMlMap)
  window.removeEventListener('deviceorientation', handleDeviceOrientation)
})
</script>

<style scoped>
.map-container {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
}

#map {
  width: 100%;
  height: 100%;
}

.control-panel {
  position: absolute;
  top: 10px;
  left: 10px;
  background: rgba(255, 255, 255, 0.96);
  padding: 12px;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  max-height: 88vh;
  width: 390px;
  display: flex;
  flex-direction: column;
  z-index: 1000;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  color: #2c3e50;
  box-sizing: border-box;
  transition: width 0.2s ease, padding 0.2s ease;
}

.control-panel.minimized {
  width: 180px;
  max-height: auto;
  padding: 8px 12px;
}

.panel-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.panel-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: bold;
  font-size: 13px;
  color: #2c3e50;
}

.minimize-btn {
  background: #dfe4ea;
  border: none;
  border-radius: 4px;
  padding: 3px 8px;
  font-size: 11px;
  cursor: pointer;
  color: #2f3640;
  font-weight: bold;
}

.minimize-btn:hover {
  background: #ced6e0;
}

.info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  gap: 8px;
}

.checkbox-row {
  justify-content: flex-start;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-weight: 600;
}

.info-row select {
  padding: 3px 6px;
  border: 1px solid #ced6e0;
  border-radius: 4px;
  font-size: 12px;
  background: #fff;
}

.zoom-badge {
  background: #2c3e50;
  color: #fff;
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: bold;
  font-size: 11px;
}

.gyro-btn,
.cluster-toggle-btn {
  background: #f1f2f6;
  border: 1px solid #ced6e0;
  border-radius: 4px;
  padding: 3px 8px;
  font-size: 11px;
  cursor: pointer;
  color: #2f3640;
}

.gyro-btn.active {
  background: #2ed573;
  border-color: #2ed573;
  color: #fff;
  font-weight: bold;
}

.cluster-toggle-btn.active {
  background: #0984e3;
  border-color: #0984e3;
  color: #fff;
  font-weight: bold;
}

.custom-layers-section {
  margin-top: 8px;
  padding: 8px;
  background: #f8f9fa;
  border: 1px solid #e9ecef;
  border-radius: 6px;
}

.section-title {
  font-weight: bold;
  font-size: 12px;
  margin-bottom: 4px;
  color: #34495e;
}

.custom-layer-row {
  margin-top: 4px;
}

.layer-label {
  font-size: 12px;
  color: #2f3542;
}

.slider-row input[type="range"] {
  width: 130px;
}

.search-row {
  margin-top: 8px;
}

.search-input {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid #ced6e0;
  border-radius: 4px;
  font-size: 12px;
  box-sizing: border-box;
}

.control-panel hr {
  border: none;
  border-top: 1px solid #e1e4e8;
  margin: 8px 0;
  flex-shrink: 0;
}

.disabled-layers-section {
  border: 1px solid #ffccc7;
  border-radius: 6px;
  background: #fff2f0;
  overflow: hidden;
  flex-shrink: 0;
  margin-bottom: 8px;
  max-height: 165px;
  display: flex;
  flex-direction: column;
}

.disabled-group-header {
  background: #ffebe8;
  color: #a8071a;
}

.disabled-layers-section .zoom-content {
  overflow-y: auto;
  background: #fff;
}

.disabled-layer-name {
  color: #8c8c8c;
}

.restore-btn {
  background: #e6f7ff;
  border: 1px solid #91d5ff;
  border-radius: 4px;
  padding: 2px 7px;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  color: #0958d9;
  white-space: nowrap;
}

.restore-btn:hover {
  background: #bae7ff;
}

.layer-groups-container {
  overflow-y: auto;
  flex: 1;
  padding-right: 4px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.empty-layer-hint {
  font-size: 11px;
  color: #747d8c;
  padding: 10px 6px;
  text-align: center;
}

.zoom-group-box {
  border: 1px solid #e1e4e8;
  border-radius: 6px;
  background: #fff;
  overflow: hidden;
  flex-shrink: 0;
}

.zoom-group-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #f1f2f6;
  padding: 6px 8px;
  font-weight: bold;
  font-size: 11px;
  color: #2f3542;
}

.toggle-btn {
  background: #fff;
  border: 1px solid #ced6e0;
  border-radius: 4px;
  padding: 1px 6px;
  font-size: 11px;
  cursor: pointer;
}

.zoom-content {
  padding: 6px 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.layer-item-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-bottom: 4px;
  border-bottom: 1px dashed #f1f2f6;
}

.layer-item-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.layer-info {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.layer-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 11px;
  color: #2f3542;
}

.layer-controls {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.layer-controls input[type="color"] {
  width: 22px;
  height: 20px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
}

.width-control input[type="range"] {
  width: 52px;
}

.width-val {
  font-size: 10px;
  color: #57606f;
  width: 26px;
  text-align: right;
}

.highlight-btn {
  background: #fff0f6;
  border: 1px solid #ff85c0;
  border-radius: 4px;
  padding: 2px 6px;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  color: #c41d7f;
  white-space: nowrap;
}

.highlight-btn:hover {
  background: #ffd6e7;
}

.highlight-btn.active {
  background: #ff007f;
  border-color: #ff007f;
  color: #ffffff;
  font-weight: 700;
}
</style>