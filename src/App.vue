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

          <!-- 自訂 GeoJSON 獨立控制專區 -->
          <div class="custom-layers-section">
            <div class="section-title">📍 圖層控制 (GeoJSON)</div>
            <div class="info-row custom-layer-row">
              <span class="layer-label">Leaflet 點圖層</span>
              <input type="checkbox" v-model="leafletGeoJsonVisible" @change="toggleLeafletGeoJson" />
            </div>
            <div class="info-row custom-layer-row">
              <span class="layer-label">MapLibre 點圖層</span>
              <input type="checkbox" v-model="maplibreGeoJsonVisible" @change="toggleMaplibreGeoJson" />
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
              placeholder="🔍 快速搜尋 Layer Name..."
              class="search-input"
            />
          </div>
        </div>
      </div>

      <template v-if="!isPanelMinimized">
        <hr />

        <!-- 動態按 Zoom Level 分類的圖層控制清單 -->
        <div class="layer-groups-container">
          <div v-for="(layers, zoomLevel) in filteredLayersByZoom" :key="zoomLevel" class="zoom-group-box">
            <div class="zoom-group-header">
              <span class="zoom-group-title">
                Zoom Level: >= {{ zoomLevel }} (共 {{ layers.length }} 個圖層)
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

const currentZoom = ref(11)
const mapContainer = ref(null)

const isDebugModeY = ref(false)       // Checkbox: 是否使用本地 PBF
const onlineMapType = ref('LandsD')   // Dropdown: 線上地圖選項 ('LandsD' 或 'HKeM')

const searchKeyword = ref('')
const isGyroActive = ref(false)
const isPanelMinimized = ref(false)

// 預設關閉 Leaflet 點圖層
const leafletGeoJsonVisible = ref(false)
const maplibreGeoJsonVisible = ref(false)

// TrafficSpeed 獨立圖層開關（預設關閉）
const trafficSpeedVisible = ref(false)

// NSR 獨立圖層開關（預設關閉）
const nsrGeoJsonVisible = ref(false)

// 調整大小的響應式變數
const labelTextSize = ref(12)

// 記錄每個 Zoom 群組的收合狀態 (false 代表展開，true 代表收起)
const collapsedGroups = reactive({})

let mapInstance = null
let realMlMap = null

// 儲存三種不同的 MapLibre 圖層實例
let glLayerLandsD = null
let glLayerHkem = null
let glLayerDebug = null
let currentActiveLayer = null

// Leaflet 獨立 GeoJSON Layer 實例
let leafletGeoJsonLayer = null
let leafletSvgRenderer = null

// 儲存透明 Leaflet 互動 Layer 實例
let nsrInteractiveLayer = null

// MapLibre 原生浮動屬性卡片狀態
let mlPopupCardEl = null
let mlPopupLngLat = null
let mlPopupMoveHandler = null

// 儲存按 Zoom Level 分類的動態圖層清單
const dynamicLayersByZoom = ref({})

// 將顏色標準化為 6 位 #rrggbb hex，避免 <input type="color"> 警告
const toHexColor = (val, fallback = '#3388ff') => {
  if (typeof val !== 'string') return fallback
  const trimmed = val.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed
  const match = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i)
  if (!match) return fallback
  const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0')
  return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`
}

// 確保 MapLibre canvas 及其父容器可接收原生滑鼠／觸控事件
const enableMaplibreCanvasPointerEvents = (mlMap, reason = '') => {
  if (!mlMap || typeof mlMap.getCanvas !== 'function') return
  try {
    const canvas = mlMap.getCanvas()
    if (!canvas) return
    canvas.style.pointerEvents = 'auto'
    if (canvas.parentElement) {
      canvas.parentElement.style.pointerEvents = 'auto'
    }
    console.log(`🖱️ [MapLibre Canvas | ${reason}] pointer-events 已設為 auto`, {
      canvasPointerEvents: window.getComputedStyle(canvas).pointerEvents,
      parentPointerEvents: canvas.parentElement ? window.getComputedStyle(canvas.parentElement).pointerEvents : null
    })
  } catch (err) {
    console.warn('⚠️ [MapLibre Canvas] 設定 pointer-events 失敗:', err)
  }
}

// 自動印出 Leaflet 點圖層診斷資訊
const logLeafletPointDiagnostics = (reason = '') => {
  try {
    const hasMap = !!mapInstance
    const hasLayer = !!leafletGeoJsonLayer
    const isOnMap = !!(mapInstance && leafletGeoJsonLayer && mapInstance.hasLayer(leafletGeoJsonLayer))
    let subLayerCount = 0
    if (leafletGeoJsonLayer && typeof leafletGeoJsonLayer.getLayers === 'function') {
      subLayerCount = leafletGeoJsonLayer.getLayers().length
    }

    const svgInteractive = document.querySelectorAll('.leaflet-overlay-pane svg path.leaflet-interactive').length
    const canvasInteractive = document.querySelectorAll('.leaflet-overlay-pane canvas.leaflet-interactive').length
    const overlayPane = document.querySelector('.leaflet-overlay-pane')
    const overlayStyle = overlayPane ? window.getComputedStyle(overlayPane) : null

    console.log(`🧪 [Leaflet Point Diag | ${reason}]`, {
      visibleCheckbox: leafletGeoJsonVisible.value,
      hasMap,
      hasLayer,
      isOnMap,
      subLayerCount,
      svgInteractiveCount: svgInteractive,
      canvasInteractiveCount: canvasInteractive,
      overlayPointerEvents: overlayStyle?.pointerEvents,
      overlayZIndex: overlayStyle?.zIndex
    })
  } catch (err) {
    console.warn('⚠️ [Leaflet Point Diag] 診斷 log 執行失敗:', err)
  }
}

// 自動印出 MapLibre 點圖層診斷資訊
const logMaplibrePointDiagnostics = (reason = '', layerId = 'custom-3dpn-maplibre-layer') => {
  try {
    const hasMl = !!realMlMap
    const hasLayer = !!(realMlMap && realMlMap.getLayer(layerId))
    const vis = hasLayer ? realMlMap.getLayoutProperty(layerId, 'visibility') : null
    const canvas = realMlMap?.getCanvas?.()
    console.log(`🧪 [MapLibre Point Diag | ${reason}]`, {
      visibleCheckbox: maplibreGeoJsonVisible.value,
      hasMl,
      hasLayer,
      visibility: vis,
      clickBound: !!realMlMap?._3dpnClickBound,
      canvasPointerEvents: canvas ? window.getComputedStyle(canvas).pointerEvents : null
    })
  } catch (err) {
    console.warn('⚠️ [MapLibre Point Diag] 診斷 log 執行失敗:', err)
  }
}

// 確保底層有柔和的背景色（避免高速縮放露底時過於刺眼）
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
          } catch (err) {
            console.warn('⚠️ [BG Color] 更新 background layer 失敗:', layer.id, err)
          }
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
    } catch (err) {
      console.warn('⚠️ [BG Color] 延後重試或略過:', err?.message || err)
    }
  }

  if (mlMap.isStyleLoaded()) {
    apply()
  } else {
    mlMap.once('styledata', apply)
  }
}

// 計算屬性：根據搜尋關鍵字即時過濾圖層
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

// 切換特定 Zoom 群組的收合/展開
const toggleGroupCollapse = (zoomLevel) => {
  collapsedGroups[zoomLevel] = !collapsedGroups[zoomLevel]
}

// 切換整個控制面板的最小化/展開
const togglePanelMinimize = () => {
  isPanelMinimized.value = !isPanelMinimized.value
}

// 1. 控制 Leaflet GeoJSON Layer 顯隱
const toggleLeafletGeoJson = () => {
  if (!mapInstance || !leafletGeoJsonLayer) {
    console.warn('⚠️ [Leaflet Point] mapInstance 或 leafletGeoJsonLayer 尚未就緒')
    logLeafletPointDiagnostics('toggle-not-ready')
    return
  }

  if (leafletGeoJsonVisible.value) {
    leafletGeoJsonLayer.addTo(mapInstance)
    if (typeof leafletGeoJsonLayer.bringToFront === 'function') {
      leafletGeoJsonLayer.bringToFront()
    }
    console.log('✅ [Leaflet Point] 已開啟 Leaflet 點圖層並置頂')
  } else {
    mapInstance.removeLayer(leafletGeoJsonLayer)
    console.log('ℹ️ [Leaflet Point] 已關閉 Leaflet 點圖層')
  }

  setTimeout(() => logLeafletPointDiagnostics('after-toggle'), 150)
}

// 移除 MapLibre 原生浮動卡片
const removeMaplibreCard = () => {
  if (mlPopupCardEl && mlPopupCardEl.parentElement) {
    mlPopupCardEl.parentElement.removeChild(mlPopupCardEl)
  }
  mlPopupCardEl = null
  mlPopupLngLat = null
}

// 依 MapLibre 經緯度投影更新浮動卡片位置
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

    // 避免超出容器頂部或左右邊界
    if (top < 12) {
      top = Math.round(pt.y + 16)
    }
    left = Math.max(12, Math.min(left, Math.max(12, maxW - cardWidth - 12)))
    top = Math.max(12, Math.min(top, Math.max(12, maxH - cardHeight - 12)))

    mlPopupCardEl.style.left = `${left}px`
    mlPopupCardEl.style.top = `${top}px`
  } catch (err) {
    console.warn('⚠️ [MapLibre Card] 更新位置失敗:', err)
  }
}

// 在 MapLibre 容器內顯示原生浮動屬性卡片
const showMaplibreNativeCard = (mlMap, lngLat, props) => {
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
    console.log('❎ [MapLibre Card] 已手動關閉屬性卡片')
  })

  const body = document.createElement('div')
  body.style.paddingRight = '18px'
  body.innerHTML = buildPointPopupHtml(props, 'MapLibre')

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

  const rect = card.getBoundingClientRect()
  console.log('🪟 [MapLibre Card] 已建立並顯示於畫面:', {
    lngLat,
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    zIndex: window.getComputedStyle(card).zIndex
  })
}

// 2. 控制 MapLibre GeoJSON Layer 顯隱
const toggleMaplibreGeoJson = () => {
  if (!realMlMap) {
    console.warn('⚠️ [MapLibre Point] realMlMap 尚未就緒')
    return
  }
  const layerId = 'custom-3dpn-maplibre-layer'
  enableMaplibreCanvasPointerEvents(realMlMap, 'toggle-maplibre-layer')

  if (!maplibreGeoJsonVisible.value) {
    removeMaplibreCard()
  }

  if (realMlMap.getLayer(layerId)) {
    const visibility = maplibreGeoJsonVisible.value ? 'visible' : 'none'
    realMlMap.setLayoutProperty(layerId, 'visibility', visibility)
    try {
      realMlMap.moveLayer(layerId)
    } catch (e) {}
    console.log(`✅ [MapLibre Point] 已設定 ${layerId} visibility = ${visibility}`)
  } else {
    console.warn(`⚠️ [MapLibre Point] 找不到圖層 ${layerId}`)
  }

  logMaplibrePointDiagnostics('after-toggle', layerId)
}

// 3. 即時調整 Map Label 字體大小
const updateLabelTextSize = () => {
  if (!realMlMap) return
  const style = realMlMap.getStyle()
  if (!style || !style.layers) return

  style.layers.forEach(layer => {
    if (layer.type === 'symbol' && layer.layout && layer.layout['text-field']) {
      try {
        realMlMap.setLayoutProperty(layer.id, 'text-size', labelTextSize.value)
      } catch (e) {
        // 忽略不支援 text-size 的圖層
      }
    }
  })
}

// 產生點圖層 Popup HTML，優先顯示常用屬性，其餘欄位亦完整列出
const buildPointPopupHtml = (props = {}, sourceTag = '') => {
  const priorityKeys = [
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

  const title = props.AliasNameTC || props.AliasNameEN || props.OBJECTID || '點圖層屬性'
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

// 綁定 MapLibre 點圖層原生 mouseenter / mouseleave / click 事件
const bindMaplibrePointLayerClick = (map, mlMap, layerId) => {
  if (!map || !mlMap || !layerId) return
  enableMaplibreCanvasPointerEvents(mlMap, 'bind-click')

  if (mlMap._3dpnClickBound) {
    console.log('ℹ️ [MapLibre Point] click 事件已綁定，略過重複綁定')
    return
  }
  mlMap._3dpnClickBound = true

  mlMap.on('mouseenter', layerId, (e) => {
    console.log('🖱️ [MapLibre Point] mouseenter:', {
      OBJECTID: e.features?.[0]?.properties?.OBJECTID,
      AliasNameTC: e.features?.[0]?.properties?.AliasNameTC
    })
    try {
      mlMap.getCanvas().style.cursor = 'pointer'
    } catch (err) {}
    if (map?.getContainer) {
      map.getContainer().style.cursor = 'pointer'
    }
  })

  mlMap.on('mouseleave', layerId, () => {
    try {
      mlMap.getCanvas().style.cursor = ''
    } catch (err) {}
    if (map?.getContainer) {
      map.getContainer().style.cursor = ''
    }
  })

  mlMap.on('click', layerId, (e) => {
    if (!maplibreGeoJsonVisible.value) {
      console.log('ℹ️ [MapLibre Point] 點圖層目前未勾選，略過 onclick')
      return
    }

    let feature = (e.features && e.features[0]) || null
    if (!feature && e.point) {
      const hits = mlMap.queryRenderedFeatures(e.point, { layers: [layerId] })
      feature = (hits && hits[0]) || null
    }
    if (!feature) {
      console.warn('⚠️ [MapLibre Point] click 觸發但未能取得 feature')
      return
    }

    const props = feature.properties || {}
    const coords = feature.geometry?.coordinates
    const mlLngLat =
      Array.isArray(coords) && coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number'
        ? [coords[0], coords[1]]
        : e.lngLat
          ? [e.lngLat.lng, e.lngLat.lat]
          : null

    console.log('🎯 [MapLibre Point] onclick 觸發:', {
      OBJECTID: props.OBJECTID,
      PedestrianRouteID: props.PedestrianRouteID,
      AliasNameTC: props.AliasNameTC,
      AliasNameEN: props.AliasNameEN,
      StreetNameTC: props.StreetNameTC,
      mlLngLat
    })

    if (!mlLngLat) return

    try {
      if (typeof mlMap.easeTo === 'function') {
        mlMap.easeTo({ center: mlLngLat, duration: 250 })
      }
    } catch (err) {}

    showMaplibreNativeCard(mlMap, mlLngLat, props)
    setTimeout(() => updateMaplibreCardPosition(mlMap), 280)
  })

  console.log(`✅ [MapLibre Point] 已成功綁定原生 onclick 至 ${layerId}`)
}

// 載入並初始化自訂 Leaflet GeoJSON 資料 (3DPN) 與 MapLibre 點圖層
const initCustomGeoJsonLayers = async (map, mlMap) => {
  try {
    const basePath = import.meta.env.BASE_URL || '/'
    const res = await fetch(`${basePath}3DPN_midpt_WGS84.geojson`)
    const geoJsonData = await res.json()

    const L = window.L
    if (!leafletSvgRenderer) {
      leafletSvgRenderer = L.svg({ padding: 0.5 })
    }

    if (leafletGeoJsonLayer && map.hasLayer(leafletGeoJsonLayer)) {
      map.removeLayer(leafletGeoJsonLayer)
    }

    leafletGeoJsonLayer = L.geoJSON(geoJsonData, {
      pointToLayer: (feature, latlng) => {
        return L.circleMarker(latlng, {
          renderer: leafletSvgRenderer,
          radius: 7,
          fillColor: '#ff7675',
          color: '#ffffff',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.95,
          interactive: true
        })
      },
      onEachFeature: (feature, layer) => {
        const props = feature.properties || {}
        const popupHtml = buildPointPopupHtml(props, 'Leaflet')

        layer.bindPopup(popupHtml, { maxWidth: 320 })

        layer.on('mouseover', (e) => {
          console.log('🖱️ [Leaflet Point] mouseover:', {
            OBJECTID: props.OBJECTID,
            AliasNameTC: props.AliasNameTC,
            latlng: e.latlng
          })
          if (map?.getContainer) {
            map.getContainer().style.cursor = 'pointer'
          }
        })

        layer.on('mouseout', () => {
          if (map?.getContainer) {
            map.getContainer().style.cursor = ''
          }
        })

        layer.on('click', (e) => {
          console.log('🎯 [Leaflet Point] onclick 觸發:', {
            OBJECTID: props.OBJECTID,
            PedestrianRouteID: props.PedestrianRouteID,
            AliasNameTC: props.AliasNameTC,
            AliasNameEN: props.AliasNameEN,
            StreetNameTC: props.StreetNameTC,
            latlng: e.latlng
          })
          L.DomEvent.stopPropagation(e)
          layer.openPopup(e.latlng)
        })
      }
    })

    if (leafletGeoJsonVisible.value) {
      leafletGeoJsonLayer.addTo(map)
      if (typeof leafletGeoJsonLayer.bringToFront === 'function') {
        leafletGeoJsonLayer.bringToFront()
      }
    }

    const sourceId = 'custom-3dpn-source'
    const layerId = 'custom-3dpn-maplibre-layer'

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
        type: 'circle',
        source: sourceId,
        minzoom: 0,
        maxzoom: 24,
        layout: {
          visibility: maplibreGeoJsonVisible.value ? 'visible' : 'none'
        },
        paint: {
          'circle-radius': 6,
          'circle-color': '#0984e3',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff'
        }
      })
    }

    mlMap.moveLayer(layerId)
    bindMaplibrePointLayerClick(map, mlMap, layerId)

    console.log('✨ [GeoJson] 成功載入 3DPN 點圖層（Leaflet + MapLibre onclick 皆已就緒）！')
    logLeafletPointDiagnostics('init-complete')
    logMaplibrePointDiagnostics('init-complete', layerId)
  } catch (err) {
    console.error('❌ [GeoJson] 載入失敗:', err)
  }
}

// 動態產生高畫質、100% 透明背景的箭頭圖標
const setupCustomIcons = (mlMap) => {
  if (!mlMap) return
  const basePath = import.meta.env.BASE_URL || '/'

  const icons = [
    { name: 'tlamp20', filename: 'tlamp20.png' },
    { name: 'walk30', filename: 'walk30.png' },
    { name: 'tlift40', filename: 'tlift40.png' }
  ]

  icons.forEach(icon => {
    const iconUrl = `${window.location.origin}${basePath}${icon.filename}`
    if (!mlMap.hasImage(icon.name)) {
      mlMap.loadImage(iconUrl, (error, image) => {
        if (!error && !mlMap.hasImage(icon.name)) {
          mlMap.addImage(icon.name, image)
        }
      })
    }
  })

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
  console.log('✨ [Icons] 成功動態註冊內建高畫質透明箭頭！')
}

// 處理手機陀螺儀事件回調
const handleDeviceOrientation = (event) => {
  if (!realMlMap) return
  const alpha = event.alpha
  if (alpha !== null && alpha !== undefined) {
    const bearing = 360 - alpha
    realMlMap.rotateTo(bearing, { duration: 0 })
  }
}

// 啟動或關閉陀螺儀地圖旋轉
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

// 自動從 MapLibre 實例提取所有圖層並分類
const extractAndGroupLayers = () => {
  if (!realMlMap) return
  const style = realMlMap.getStyle()
  if (!style || !style.layers) return

  const groups = {}

  style.layers.forEach(layer => {
    const minZoom = layer.minzoom !== undefined ? layer.minzoom : 0
    if (!groups[minZoom]) {
      groups[minZoom] = []
    }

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

    groups[minZoom].push({
      id: layer.id,
      type: type,
      visible: realMlMap.getLayoutProperty(layer.id, 'visibility') !== 'none',
      color: toHexColor(defaultColor, '#3388ff'),
      width: typeof defaultWidth === 'number' ? defaultWidth : 2,
      hasColor: hasColor || type === 'line' || type === 'fill' || type === 'circle',
      hasWidth: hasWidth || type === 'line' || type === 'circle'
    })
  })

  dynamicLayersByZoom.value = groups
}

// 1. 切換圖層 On/Off
const toggleLayerVisibility = (layer) => {
  if (!realMlMap) return
  const visibility = layer.visible ? 'visible' : 'none'
  try {
    realMlMap.setLayoutProperty(layer.id, 'visibility', visibility)
  } catch (e) {
    console.warn(`切換圖層 ${layer.id} 顯隱失敗:`, e)
  }
}

// 2. 調整圖層顏色
const updateLayerColor = (layer) => {
  if (!realMlMap) return
  try {
    const prop = layer.type === 'fill' ? 'fill-color' : layer.type === 'circle' ? 'circle-color' : 'line-color'
    realMlMap.setPaintProperty(layer.id, prop, layer.color)
  } catch (e) {
    console.warn(`設定圖層 ${layer.id} 顏色失敗:`, e)
  }
}

// 3. 調整圖層大小 / 粗幼
const updateLayerWidth = (layer) => {
  if (!realMlMap) return
  try {
    const prop = layer.type === 'circle' ? 'circle-radius' : 'line-width'
    realMlMap.setPaintProperty(layer.id, prop, layer.width)
  } catch (e) {
    console.warn(`設定圖層 ${layer.id} 粗幼失敗:`, e)
  }
}

// 捕捉 MapLibre 實例並進行頂層層級排列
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
      }
      realMlMap = instance
      if (isNewInstance) {
        realMlMap._3dpnClickBound = false
      }
      window.mlMap = realMlMap

      enableMaplibreCanvasPointerEvents(realMlMap, 'capture-instance')
      ensureBackgroundColor(realMlMap, '#eef0f2')
      if (!realMlMap._bgColorListenerAdded) {
        realMlMap._bgColorListenerAdded = true
        realMlMap.on('styledata', () => {
          ensureBackgroundColor(realMlMap, '#eef0f2')
          enableMaplibreCanvasPointerEvents(realMlMap, 'styledata')
        })
      }

      setupCustomIcons(realMlMap)

      try {
        if (realMlMap.getLayer('PPISLAMP')) {
          realMlMap.moveLayer('PPISLAMP')
        }
        if (realMlMap.getLayer('PPISWALK')) {
          realMlMap.moveLayer('PPISWALK')
        }
        if (realMlMap.getLayer('PPISLIFT')) {
          realMlMap.moveLayer('PPISLIFT')
        }
        if (realMlMap.getLayer('centerline-line-layer')) {
          realMlMap.moveLayer('centerline-line-layer')
        }
      } catch (e) {
        console.warn('移動圖層失敗:', e)
      }

      initCustomGeoJsonLayers(mapInstance, realMlMap)
      initTrafficSpeedGeoJson(realMlMap)
      initNsrGeoJsonLayer(mapInstance, realMlMap)

      extractAndGroupLayers()
    } else {
      setTimeout(checkInstance, 100)
    }
  }
  checkInstance()
}

// 統一的地圖來源切換函式
const switchMapSource = () => {
  if (!mapInstance) return

  removeMaplibreCard()

  if (currentActiveLayer && mapInstance.hasLayer(currentActiveLayer)) {
    mapInstance.removeLayer(currentActiveLayer)
  }

  if (isDebugModeY.value) {
    console.log('🛠️ [Map Switch] 切換至 Debug 模式 (本地 tiles pbf)')
    if (glLayerDebug) {
      glLayerDebug.addTo(mapInstance)
      currentActiveLayer = glLayerDebug
      captureMapInstance(glLayerDebug)
    }
  } else {
    if (onlineMapType.value === 'HKeM') {
      console.log('🌐 [Map Switch] 切換至線上 HKeM (讀取 public/config/maplibre-root.json)')
      if (glLayerHkem) {
        glLayerHkem.addTo(mapInstance)
        currentActiveLayer = glLayerHkem
        captureMapInstance(glLayerHkem)
      }
    } else {
      console.log('🌐 [Map Switch] 切換至線上 LandsD Map API')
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
      enableMaplibreCanvasPointerEvents(realMlMap, 'switch-source')
      extractAndGroupLayers()
    }
  }, 300)
}

// 控制 TrafficSpeed 獨立圖層顯隱
const toggleTrafficSpeedLayer = () => {
  if (!realMlMap) return
  const visibility = trafficSpeedVisible.value ? 'visible' : 'none'
  if (realMlMap.getLayer('traffic-speed-line-layer')) {
    realMlMap.setLayoutProperty('traffic-speed-line-layer', 'visibility', visibility)
  }
  if (realMlMap.getLayer('traffic-speed-arrow-layer')) {
    realMlMap.setLayoutProperty('traffic-speed-arrow-layer', 'visibility', visibility)
  }
}

// 載入並初始化 trafficspeed.geojson (支援底線與動態箭頭)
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
    console.log('✨ [TrafficSpeed] 成功載入 trafficspeed 獨立圖層與動態箭頭！')
  } catch (err) {
    console.error('❌ [TrafficSpeed] 載入 trafficspeed.geojson 失敗:', err)
  }
}

// 控制 NSR 顯隱（同時控制 MapLibre 視覺線與 Leaflet 透明互動線）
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
}

// 載入並初始化 nsr.geojson (MapLibre 負責渲染 + Leaflet 負責透明 click 互動)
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

    console.log('✨ [GeoJson] 成功建立 MapLibre 渲染 + Leaflet 透明點擊互動雙層架構！')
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
  map.on('popupopen', (e) => {
    console.log('💬 [Leaflet Popup] popupopen 觸發:', e.popup?.getLatLng())
  })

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
                     .replace(/Arial%20Regular/g, 'Noto%20Sans%20Regular')
                     .replace(/Arial Regular/g, 'Noto%20Sans%20Regular')
                     .replace(/Arial%20Bold/g, 'Noto%20Sans%20Bold')
                     .replace(/Arial Bold/g, 'Noto%20Sans%20Bold')
                     .replace(/Arial/g, 'Noto%20Sans%20Regular')
    }
    return { url: reqUrl }
  }

  let mapStyleLandsD = null
  let mapStyleHkem = null
  let mapStyleDebug = null

  const basePath = import.meta.env.BASE_URL || '/'

  // 1. 載入 LandsD 原始線上 Style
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

  // 2. 載入 public/config/maplibre-root.json 作為 HKeM 樣式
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

  // 3. 建立 Debug Style (指向本地 tiles pbf)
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

  // 4. 獨立載入並合併 Label Style 給三種版本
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

  // 5. 建立圖層實例
  if (mapStyleLandsD) {
    glLayerLandsD = L.maplibreGL({ style: mapStyleLandsD, maxZoom: 20, transformRequest: fontTransform, fadeDuration: 0, mapOptions: { maxTileCacheSize: 100 } })
  }
  if (mapStyleHkem) {
    glLayerHkem = L.maplibreGL({ style: mapStyleHkem, maxZoom: 20, transformRequest: fontTransform, fadeDuration: 0, mapOptions: { maxTileCacheSize: 100 } })
  }
  if (mapStyleDebug) {
    glLayerDebug = L.maplibreGL({ style: mapStyleDebug, maxZoom: 20, transformRequest: fontTransform, fadeDuration: 0, mapOptions: { maxTileCacheSize: 100 } })
  }

  // 預設載入 LandsD
  if (glLayerLandsD) {
    glLayerLandsD.addTo(map)
    currentActiveLayer = glLayerLandsD
    captureMapInstance(glLayerLandsD)
  }
})

onUnmounted(() => {
  removeMaplibreCard()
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
  width: 350px;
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

.gyro-btn {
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

.layer-groups-container {
  overflow-y: auto;
  flex: 1;
  padding-right: 4px;
  display: flex;
  flex-direction: column;
  gap: 8px;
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
  width: 60px;
}

.width-val {
  font-size: 10px;
  color: #57606f;
  width: 28px;
  text-align: right;
}
</style>