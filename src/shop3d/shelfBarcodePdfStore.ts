import { getSupabaseClient } from '../lib/supabaseClient';

export interface ShelfBarcodePdfMeta {
  zoneCode: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  uploadedAt: string;
  syncedToCloud: boolean;
}

export interface ShelfBarcodePdfRecord extends ShelfBarcodePdfMeta {
  blob: Blob;
}

export interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export interface ExtractedPdfBarcodeRow {
  barcode: string;
  name: string;
  price: number;
  shelf_level: number | null;
  page: number;
  rawLine: string;
}

interface StoredIdbPdfEntry extends ShelfBarcodePdfMeta {
  buffer: ArrayBuffer;
}

const IDB_NAME = 'kkp_shelf_barcode_pdfs_v1';
const IDB_STORE = 'pdfs';
const SUPABASE_INDEX_ID = 'shelf_pdf_index';
const SUPABASE_FILE_PREFIX = 'shelf_pdf_file_';

export const MAX_PDF_FILE_BYTES = 15 * 1024 * 1024; // 15 MB local limit
export const MAX_CLOUD_PDF_BYTES = 450 * 1024; // 450 KB direct cloud sync limit

function normalizeZoneCode(zoneCode: string): string {
  return zoneCode.trim().toUpperCase();
}

export function formatPdfSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function openPdfDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'zoneCode' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open PDF IndexedDB'));
  });
}

async function saveShelfPdfLocal(entry: StoredIdbPdfEntry): Promise<void> {
  const db = await openPdfDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save PDF locally'));
  });
  db.close();
}

async function getShelfPdfLocal(zoneCode: string): Promise<ShelfBarcodePdfRecord | null> {
  const code = normalizeZoneCode(zoneCode);
  try {
    const db = await openPdfDb();
    const entry = await new Promise<StoredIdbPdfEntry | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(code);
      req.onsuccess = () => resolve(req.result as StoredIdbPdfEntry | undefined);
      req.onerror = () => reject(req.error || new Error('Failed to read local PDF'));
    });
    db.close();
    if (!entry || !entry.buffer) return null;
    return {
      zoneCode: entry.zoneCode,
      fileName: entry.fileName,
      fileSize: entry.fileSize,
      pageCount: entry.pageCount || 1,
      uploadedAt: entry.uploadedAt,
      syncedToCloud: Boolean(entry.syncedToCloud),
      blob: new Blob([entry.buffer], { type: 'application/pdf' }),
    };
  } catch {
    return null;
  }
}

async function listAllShelfPdfMetaLocal(): Promise<Record<string, ShelfBarcodePdfMeta>> {
  const result: Record<string, ShelfBarcodePdfMeta> = {};
  try {
    const db = await openPdfDb();
    const entries = await new Promise<StoredIdbPdfEntry[]>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve((req.result as StoredIdbPdfEntry[]) || []);
      req.onerror = () => reject(req.error || new Error('Failed to list local PDFs'));
    });
    db.close();
    for (const entry of entries) {
      if (!entry?.zoneCode) continue;
      result[entry.zoneCode] = {
        zoneCode: entry.zoneCode,
        fileName: entry.fileName,
        fileSize: entry.fileSize,
        pageCount: entry.pageCount || 1,
        uploadedAt: entry.uploadedAt,
        syncedToCloud: Boolean(entry.syncedToCloud),
      };
    }
  } catch {
    // ignore IndexedDB errors
  }
  return result;
}

async function deleteShelfPdfLocal(zoneCode: string): Promise<void> {
  const code = normalizeZoneCode(zoneCode);
  try {
    const db = await openPdfDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(code);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete local PDF'));
    });
    db.close();
  } catch {
    // ignore
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function fetchCloudIndexMap(): Promise<Record<string, ShelfBarcodePdfMeta>> {
  const sb = getSupabaseClient();
  if (!sb) return {};
  try {
    const { data, error } = await sb
      .from('shop_settings')
      .select('fest')
      .eq('id', SUPABASE_INDEX_ID)
      .maybeSingle();
    if (error || !data?.fest) return {};
    const parsed = JSON.parse(String(data.fest));
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, ShelfBarcodePdfMeta>;
  } catch {
    return {};
  }
}

async function saveCloudIndexMap(map: Record<string, ShelfBarcodePdfMeta>): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb.from('shop_settings').upsert(
      {
        id: SUPABASE_INDEX_ID,
        fest: JSON.stringify(map),
        sound: true,
        stock_counting_enabled: false,
      },
      { onConflict: 'id' }
    );
  } catch {
    // ignore cloud index sync failures
  }
}

async function fetchCloudPdfFile(zoneCode: string): Promise<{
  meta: ShelfBarcodePdfMeta;
  buffer: ArrayBuffer;
} | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const code = normalizeZoneCode(zoneCode);
  try {
    const { data, error } = await sb
      .from('shop_settings')
      .select('fest')
      .eq('id', `${SUPABASE_FILE_PREFIX}${code}`)
      .maybeSingle();
    if (error || !data?.fest) return null;
    const parsed = JSON.parse(String(data.fest)) as {
      fileName?: string;
      fileSize?: number;
      pageCount?: number;
      uploadedAt?: string;
      base64?: string;
    };
    if (!parsed?.base64) return null;
    const buffer = base64ToArrayBuffer(parsed.base64);
    return {
      meta: {
        zoneCode: code,
        fileName: parsed.fileName || `${code}-barcode.pdf`,
        fileSize: parsed.fileSize || buffer.byteLength,
        pageCount: parsed.pageCount || 1,
        uploadedAt: parsed.uploadedAt || new Date().toISOString(),
        syncedToCloud: true,
      },
      buffer,
    };
  } catch {
    return null;
  }
}

// Lazy-loaded pdf.js helper so main bundle stays lightweight
let pdfJsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function getPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (!pdfJsPromise) {
    pdfJsPromise = (async () => {
      const [pdfjs, workerMod] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      if (pdfjs.GlobalWorkerOptions && workerMod?.default) {
        pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
      }
      return pdfjs;
    })();
  }
  return pdfJsPromise;
}

export async function getPdfPageCount(buffer: ArrayBuffer): Promise<number> {
  try {
    const pdfjs = await getPdfJs();
    const loadingTask = pdfjs.getDocument({ data: buffer.slice(0) });
    const pdf = await loadingTask.promise;
    const count = pdf.numPages || 1;
    await loadingTask.destroy();
    return count;
  } catch {
    return 1;
  }
}

export async function uploadShelfBarcodePdf(
  zoneCode: string,
  file: File
): Promise<{
  record: ShelfBarcodePdfRecord;
  cloudStatus: 'synced' | 'local_large' | 'local_offline';
}> {
  const code = normalizeZoneCode(zoneCode);
  const isPdfMime = file.type === 'application/pdf';
  const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfMime && !isPdfExt) {
    throw new Error('กรุณาเลือกไฟล์นามสกุล .pdf เท่านั้น');
  }
  if (file.size <= 0) {
    throw new Error('ไฟล์ PDF ว่างเปล่า กรุณาตรวจสอบไฟล์อีกครั้ง');
  }
  if (file.size > MAX_PDF_FILE_BYTES) {
    throw new Error(`ไฟล์มีขนาดใหญ่เกิน ${formatPdfSize(MAX_PDF_FILE_BYTES)} กรุณาลดขนาดไฟล์ก่อนอัปโหลด`);
  }

  const buffer = await file.arrayBuffer();
  // Verify PDF magic header (%PDF-)
  const headerBytes = new Uint8Array(buffer.slice(0, 5));
  const headerText = String.fromCharCode(...headerBytes);
  if (!headerText.startsWith('%PDF')) {
    throw new Error('ไฟล์นี้ไม่ใช่รูปแบบ PDF ที่ถูกต้อง');
  }

  const pageCount = await getPdfPageCount(buffer);
  const uploadedAt = new Date().toISOString();

  let syncedToCloud = false;
  let cloudStatus: 'synced' | 'local_large' | 'local_offline' = 'local_offline';

  const sb = getSupabaseClient();
  if (sb) {
    if (file.size <= MAX_CLOUD_PDF_BYTES) {
      try {
        const base64 = arrayBufferToBase64(buffer);
        const payload = JSON.stringify({
          fileName: file.name,
          fileSize: file.size,
          pageCount,
          uploadedAt,
          base64,
        });
        const { error } = await sb.from('shop_settings').upsert(
          {
            id: `${SUPABASE_FILE_PREFIX}${code}`,
            fest: payload,
            sound: true,
            stock_counting_enabled: false,
          },
          { onConflict: 'id' }
        );
        if (!error) {
          syncedToCloud = true;
          cloudStatus = 'synced';
        }
      } catch {
        cloudStatus = 'local_offline';
      }
    } else {
      cloudStatus = 'local_large';
    }
  }

  const meta: ShelfBarcodePdfMeta = {
    zoneCode: code,
    fileName: file.name,
    fileSize: file.size,
    pageCount,
    uploadedAt,
    syncedToCloud,
  };

  await saveShelfPdfLocal({
    ...meta,
    buffer,
  });

  if (sb) {
    const cloudMap = await fetchCloudIndexMap();
    cloudMap[code] = meta;
    await saveCloudIndexMap(cloudMap);
  }

  return {
    record: {
      ...meta,
      blob: new Blob([buffer], { type: 'application/pdf' }),
    },
    cloudStatus,
  };
}

export async function loadShelfBarcodePdf(zoneCode: string): Promise<{
  record: ShelfBarcodePdfRecord | null;
  cloudMetaOnly: ShelfBarcodePdfMeta | null;
}> {
  const code = normalizeZoneCode(zoneCode);
  const local = await getShelfPdfLocal(code);
  const cloudFile = await fetchCloudPdfFile(code);

  if (cloudFile) {
    const cloudTime = Date.parse(cloudFile.meta.uploadedAt) || 0;
    const localTime = local ? Date.parse(local.uploadedAt) || 0 : -1;
    if (!local || cloudTime > localTime) {
      await saveShelfPdfLocal({
        ...cloudFile.meta,
        buffer: cloudFile.buffer,
      }).catch(() => {});
      return {
        record: {
          ...cloudFile.meta,
          blob: new Blob([cloudFile.buffer], { type: 'application/pdf' }),
        },
        cloudMetaOnly: null,
      };
    }
  }

  if (local) {
    return { record: local, cloudMetaOnly: null };
  }

  const cloudIndex = await fetchCloudIndexMap();
  if (cloudIndex[code]) {
    return { record: null, cloudMetaOnly: cloudIndex[code] };
  }

  return { record: null, cloudMetaOnly: null };
}

export async function loadAllShelfPdfMeta(): Promise<Record<string, ShelfBarcodePdfMeta>> {
  const [localMap, cloudMap] = await Promise.all([
    listAllShelfPdfMetaLocal(),
    fetchCloudIndexMap(),
  ]);
  const merged: Record<string, ShelfBarcodePdfMeta> = { ...cloudMap };
  for (const [code, localMeta] of Object.entries(localMap)) {
    const existing = merged[code];
    if (!existing) {
      merged[code] = localMeta;
    } else {
      const localTs = Date.parse(localMeta.uploadedAt) || 0;
      const cloudTs = Date.parse(existing.uploadedAt) || 0;
      merged[code] = localTs >= cloudTs ? localMeta : existing;
    }
  }
  return merged;
}

export async function removeShelfBarcodePdf(zoneCode: string): Promise<void> {
  const code = normalizeZoneCode(zoneCode);
  await deleteShelfPdfLocal(code);
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.from('shop_settings').delete().eq('id', `${SUPABASE_FILE_PREFIX}${code}`);
      const cloudMap = await fetchCloudIndexMap();
      if (cloudMap[code]) {
        delete cloudMap[code];
        await saveCloudIndexMap(cloudMap);
      }
    } catch {
      // ignore cloud deletion errors
    }
  }
}

export async function renderPdfPages(
  blob: Blob,
  maxPages = 8,
  scale = 1.35
): Promise<{ pageCount: number; pages: RenderedPdfPage[] }> {
  const buffer = await blob.arrayBuffer();
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages || 1;
  const renderCount = Math.min(pageCount, maxPages);
  const pages: RenderedPdfPage[] = [];

  for (let i = 1; i <= renderCount; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      pages.push({
        pageNumber: i,
        dataUrl: canvas.toDataURL('image/png'),
        width: canvas.width,
        height: canvas.height,
      });
    }
    page.cleanup();
  }

  await loadingTask.destroy();
  return { pageCount, pages };
}

interface PositionedTextToken {
  str: string;
  x: number;
  y: number;
}

function buildTextLines(tokens: PositionedTextToken[]): string[] {
  const filtered = tokens
    .map((t) => ({ ...t, str: t.str.replace(/\s+/g, ' ').trim() }))
    .filter((t) => t.str.length > 0);
  if (filtered.length === 0) return [];

  // Sort top-to-bottom (higher Y first in PDF coordinates), then left-to-right
  filtered.sort((a, b) => {
    if (Math.abs(b.y - a.y) > 4.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: PositionedTextToken[][] = [];
  for (const token of filtered) {
    const lastRow = rows[rows.length - 1];
    if (!lastRow || Math.abs(lastRow[0].y - token.y) > 4.5) {
      rows.push([token]);
    } else {
      lastRow.push(token);
    }
  }

  return rows
    .map((row) =>
      row
        .sort((a, b) => a.x - b.x)
        .map((t) => t.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean);
}

function extractPriceFromText(text: string): { price: number; cleaned: string } {
  // Match explicit Thai baht / currency patterns first, e.g. ฿25, 25 บาท, 25.00.-
  const explicitMatch = text.match(/(?:฿|THB|ราคา[:\s]*)\s*(\d{1,5}(?:\.\d{1,2})?)|(\d{1,5}(?:\.\d{1,2})?)\s*(?:บาท|บ\.|฿|\.-)/i);
  if (explicitMatch) {
    const numStr = explicitMatch[1] || explicitMatch[2];
    const price = Math.round(Number(numStr) || 0);
    const cleaned = text.replace(explicitMatch[0], ' ').replace(/\s+/g, ' ').trim();
    return { price, cleaned };
  }

  // Fallback: trailing small number like "โค้ก 325 มล. 18" or "ขนม 20.00"
  const trailingMatch = text.match(/(?:^|\s)(\d{1,4}(?:\.\d{1,2})?)\s*$/);
  if (trailingMatch) {
    const num = Number(trailingMatch[1]);
    if (Number.isFinite(num) && num >= 1 && num <= 9999) {
      const cleaned = text.slice(0, text.length - trailingMatch[0].length).trim();
      if (cleaned.length >= 2) {
        return { price: Math.round(num), cleaned };
      }
    }
  }

  return { price: 0, cleaned: text };
}

function extractShelfLevelFromText(text: string): { level: number | null; cleaned: string } {
  const m = text.match(/ชั้น\s*(?:ที่\s*)?([1-9])/i);
  if (!m) return { level: null, cleaned: text };
  return {
    level: Number(m[1]),
    cleaned: text.replace(m[0], ' ').replace(/\s+/g, ' ').trim(),
  };
}

export async function extractBarcodesFromPdf(blob: Blob): Promise<ExtractedPdfBarcodeRow[]> {
  const buffer = await blob.arrayBuffer();
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;

  const seenBarcodes = new Set<string>();
  const results: ExtractedPdfBarcodeRow[] = [];

  // Matches 8-14 digit barcodes (contiguous or EAN-13 spaced like "8 850999 320001")
  const barcodeRegex = /\b(?:\d{8,14}|\d[\s-]\d{6}[\s-]\d{6})\b/g;

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const tokens: PositionedTextToken[] = [];
    for (const item of content.items) {
      if ('str' in item && typeof item.str === 'string' && Array.isArray(item.transform)) {
        tokens.push({
          str: item.str,
          x: Number(item.transform[4]) || 0,
          y: Number(item.transform[5]) || 0,
        });
      }
    }
    const lines = buildTextLines(tokens);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const matches = [...line.matchAll(barcodeRegex)];
      if (matches.length === 0) continue;

      for (const match of matches) {
        const rawCode = match[0];
        const digits = rawCode.replace(/[\s-]/g, '');
        if (digits.length < 8 || digits.length > 14) continue;
        if (seenBarcodes.has(digits)) continue;
        seenBarcodes.add(digits);

        // Remove the barcode from the line to infer product name & price
        let rest = line
          .replace(rawCode, ' ')
          .replace(/^[\d.)\-\s]+/, '')
          .replace(/\s+/g, ' ')
          .trim();

        const { level, cleaned: withoutLevel } = extractShelfLevelFromText(rest);
        const { price: linePrice, cleaned: withoutPrice } = extractPriceFromText(withoutLevel);

        let name = withoutPrice.replace(/^[-:|•·\s]+|[-:|•·\s]+$/g, '').trim();
        let price = linePrice;

        // If barcode was alone on its own line (common on barcode label sheets), look at previous line
        if (!name && i > 0) {
          const prevLine = lines[i - 1];
          const prevHasBarcode = /\b\d{8,14}\b/.test(prevLine);
          if (!prevHasBarcode) {
            const prevPrice = extractPriceFromText(prevLine);
            if (!price && prevPrice.price > 0) price = prevPrice.price;
            name = prevPrice.cleaned.replace(/^[\d.)\-\s]+/, '').trim();
          }
        }

        // Check next line for price if still 0
        if (!price && i + 1 < lines.length) {
          const nextLine = lines[i + 1];
          if (!/\b\d{8,14}\b/.test(nextLine)) {
            const nextPrice = extractPriceFromText(nextLine);
            if (nextPrice.price > 0) price = nextPrice.price;
          }
        }

        results.push({
          barcode: digits,
          name: name || `สินค้าบาร์โค้ด ${digits.slice(-4)}`,
          price,
          shelf_level: level,
          page: pageNum,
          rawLine: line,
        });
      }
    }
    page.cleanup();
  }

  await loadingTask.destroy();
  return results;
}
