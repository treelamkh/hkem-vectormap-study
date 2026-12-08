import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import xlsx from 'xlsx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const excelPath = path.join(__dirname, 'public', 'landsd_layers_to_be_keep_in_hkem_v1.5.xlsx');
const jsonPath = path.join(__dirname, 'public', 'config', 'maplibre-root.json');
const outputJsonPath = path.join(__dirname, 'public', 'config', 'maplibre-root-updated.json');

const targetId = 'Lv19-Lv20/43_HydrographyPoly_5K/OG, LAF';

const workbook = xlsx.readFile(excelPath);
const worksheet = workbook.Sheets[workbook.SheetNames[0]];
const matrix = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

const headerRow = matrix[0] || [];
const keepColIndex = headerRow.findIndex((h) => String(h).trim() === 'Keep in HKeM VectorMap');
const idColIndex = headerRow.findIndex((h) => String(h).trim() === 'id');

const eIdx = keepColIndex !== -1 ? keepColIndex : 4;
const gIdx = idColIndex !== -1 ? idColIndex : 6;

const keepIds = new Set();

for (let r = 1; r < matrix.length; r++) {
  const row = matrix[r];
  if (!row) continue;

  const keepFlag = String(row[eIdx] ?? '').trim().toUpperCase();
  const layerId = String(row[gIdx] ?? '');

  if (layerId === targetId) {
    console.log(`Excel 實體第 ${r + 1} 行 -> E欄: "${row[eIdx]}" | G欄: "${layerId}"`);
  }

  if (keepFlag === 'Y' && layerId !== '') {
    keepIds.add(layerId);
  }
}

const mapStyle = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const originalCount = Array.isArray(mapStyle.layers) ? mapStyle.layers.length : 0;

mapStyle.layers = (mapStyle.layers || []).filter((layer) => keepIds.has(layer.id));
const updatedCount = mapStyle.layers.length;

console.log(`保留數量: ${updatedCount} / ${originalCount}（移除 ${originalCount - updatedCount} 條）`);
console.log(`targetId 係咪喺 keepIds 入面:`, keepIds.has(targetId));

fs.writeFileSync(outputJsonPath, JSON.stringify(mapStyle, null, 2), 'utf8');
console.log(`已輸出至: ${outputJsonPath}`);