export interface QrHangTagPdfEntry {
  code: string;
  name: string;
  url: string;
}

export type HangTagLayoutMode = 6 | 9;

export interface A4HangTagSpec {
  pageWidthMm: number;
  pageHeightMm: number;
  marginMm: number;
  cols: number;
  rows: number;
  gapXMm: number;
  gapYMm: number;
  cardWidthMm: number;
  cardHeightMm: number;
}

export function getA4HangTagSpec(tagsPerPage: HangTagLayoutMode): A4HangTagSpec {
  const pageWidthMm = 210;
  const pageHeightMm = 297;
  const marginMm = 10;
  const cols = tagsPerPage === 9 ? 3 : 2;
  const rows = 3;
  const gapXMm = tagsPerPage === 9 ? 4 : 6;
  const gapYMm = tagsPerPage === 9 ? 4 : 5;
  const usableW = pageWidthMm - marginMm * 2;
  const usableH = pageHeightMm - marginMm * 2;
  const cardWidthMm = (usableW - gapXMm * (cols - 1)) / cols;
  const cardHeightMm = (usableH - gapYMm * (rows - 1)) / rows;

  return {
    pageWidthMm,
    pageHeightMm,
    marginMm,
    cols,
    rows,
    gapXMm,
    gapYMm,
    cardWidthMm,
    cardHeightMm,
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (ctx.measureText(clean).width <= maxWidth) return [clean];

  const lines: string[] = [];
  let current = '';

  // Support Thai (no spaces) and spaced text cleanly by iterating characters
  for (const ch of Array.from(clean)) {
    const candidate = current + ch;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (lines.length === maxLines - 1) {
        let trimmed = current;
        while (trimmed.length > 1 && ctx.measureText(trimmed + '…').width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed + '…');
        return lines;
      }
      if (current) lines.push(current.trim());
      current = ch === ' ' ? '' : ch;
    }
  }
  if (current.trim() && lines.length < maxLines) {
    lines.push(current.trim());
  }
  return lines;
}

function svgElementToImage(svgEl: SVGSVGElement, renderPx = 512): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(renderPx));
    clone.setAttribute('height', String(renderPx));

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(clone);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('ไม่สามารถแปลงภาพ QR Code ได้'));
    };
    img.src = url;
  });
}

function chunkList<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) {
    out.push(list.slice(i, i + size));
  }
  return out;
}

export async function downloadQrHangTagsPdf(options: {
  tags: QrHangTagPdfEntry[];
  tagsPerPage: HangTagLayoutMode;
  showShopName: boolean;
  qrSvgLookup: Map<string, SVGSVGElement>;
  fileName?: string;
}): Promise<{ pageCount: number; fileName: string }> {
  const { tags, tagsPerPage, showShopName, qrSvgLookup } = options;
  if (tags.length === 0) {
    throw new Error('กรุณาเลือกอย่างน้อย 1 เชลฟ์ก่อนดาวน์โหลด');
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const [{ jsPDF }] = await Promise.all([import('jspdf')]);
  const spec = getA4HangTagSpec(tagsPerPage);
  const pages = chunkList(tags, tagsPerPage);

  // 8 px/mm (~203 DPI) => 1680 x 2376 px crisp A4 canvas
  const pxPerMm = 8;
  const mm = (val: number) => val * pxPerMm;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(mm(spec.pageWidthMm));
  canvas.height = Math.round(mm(spec.pageHeightMm));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถสร้างหน้ากระดาษ A4 สำหรับดาวน์โหลดได้');
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const fontStack = '"Mali", "Noto Sans Thai", "Sarabun", sans-serif';
  const isNine = tagsPerPage === 9;

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
    const pageTags = pages[pageIdx];

    // Pure white A4 sheet background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < pageTags.length; i++) {
      const tag = pageTags[i];
      const col = i % spec.cols;
      const row = Math.floor(i / spec.cols);

      const xMm = spec.marginMm + col * (spec.cardWidthMm + spec.gapXMm);
      const yMm = spec.marginMm + row * (spec.cardHeightMm + spec.gapYMm);
      const wMm = spec.cardWidthMm;
      const hMm = spec.cardHeightMm;
      const cxMm = xMm + wMm / 2;

      // Dashed outer cut border
      ctx.save();
      drawRoundedRectPath(ctx, mm(xMm), mm(yMm), mm(wMm), mm(hMm), mm(isNine ? 3.5 : 4.2));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#b9a491';
      ctx.lineWidth = mm(0.45);
      ctx.setLineDash([mm(1.8), mm(1.4)]);
      ctx.stroke();
      ctx.restore();

      // Top punch hole circle
      const holeDiamMm = isNine ? 6.0 : 7.5;
      const holeCyMm = yMm + (isNine ? 6.2 : 7.6);
      ctx.save();
      ctx.beginPath();
      ctx.arc(mm(cxMm), mm(holeCyMm), mm(holeDiamMm / 2), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#8a7160';
      ctx.lineWidth = mm(0.45);
      ctx.stroke();
      ctx.restore();

      // Shelf Code
      const codeY = yMm + (isNine ? 15.8 : 19.2);
      ctx.save();
      ctx.fillStyle = '#1f6b4e';
      ctx.font = `700 ${mm(isNine ? 6.0 : 7.8)}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag.code, mm(cxMm), mm(codeY), mm(wMm - 6));
      ctx.restore();

      // Shelf Name (up to 2 clean wrapped lines)
      ctx.save();
      ctx.fillStyle = '#4a3a30';
      const nameFontMm = isNine ? 3.15 : 3.9;
      ctx.font = `700 ${mm(nameFontMm)}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const nameLines = wrapTextLines(ctx, tag.name, mm(wMm - (isNine ? 6.5 : 9)), 2);
      const nameStartY = yMm + (isNine ? (nameLines.length > 1 ? 21.6 : 23.0) : (nameLines.length > 1 ? 26.2 : 27.6));
      const nameLineStep = isNine ? 4.0 : 4.9;
      nameLines.forEach((line, lineIdx) => {
        ctx.fillText(line, mm(cxMm), mm(nameStartY + lineIdx * nameLineStep));
      });
      ctx.restore();

      // QR Code Frame + Crisp Vector-Rendered QR Image
      const qrBoxMm = isNine ? 35.5 : 42.5;
      const qrInnerMm = isNine ? 30.8 : 37.0;
      const qrBoxX = cxMm - qrBoxMm / 2;
      const qrBoxY = yMm + (isNine ? 30.0 : 34.0);

      ctx.save();
      drawRoundedRectPath(ctx, mm(qrBoxX), mm(qrBoxY), mm(qrBoxMm), mm(qrBoxMm), mm(2.6));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#d9ebe2';
      ctx.lineWidth = mm(0.45);
      ctx.stroke();
      ctx.restore();

      const svgEl = qrSvgLookup.get(tag.code);
      if (svgEl) {
        try {
          const qrImg = await svgElementToImage(svgEl, 512);
          const qrX = cxMm - qrInnerMm / 2;
          const qrY = qrBoxY + (qrBoxMm - qrInnerMm) / 2;
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(qrImg, mm(qrX), mm(qrY), mm(qrInnerMm), mm(qrInnerMm));
          ctx.restore();
        } catch {
          // fallback ignored
        }
      }

      // Bottom Scan Caption
      const captionY = yMm + hMm - (showShopName ? (isNine ? 10.6 : 11.4) : (isNine ? 8.2 : 9.2));
      ctx.save();
      ctx.fillStyle = '#2b211b';
      ctx.font = `700 ${mm(isNine ? 2.95 : 3.7)}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('สแกนดูสินค้าและเช็กราคา', mm(cxMm), mm(captionY), mm(wMm - 5));

      if (showShopName) {
        ctx.fillStyle = '#8a7160';
        ctx.font = `600 ${mm(isNine ? 2.3 : 2.75)}px ${fontStack}`;
        ctx.fillText('kookkikminimart', mm(cxMm), mm(yMm + hMm - (isNine ? 5.8 : 6.2)), mm(wMm - 6));
      }
      ctx.restore();
    }

    if (pageIdx > 0) {
      pdf.addPage('a4', 'portrait');
    }
    const imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, spec.pageWidthMm, spec.pageHeightMm, undefined, 'FAST');
  }

  const today = new Date();
  const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(
    today.getDate()
  ).padStart(2, '0')}`;
  const outName =
    options.fileName || `qr-shelf-tags-${tagsPerPage}per-page-A4-${stamp}.pdf`;

  // Trigger clean blob download (safe inside iframes, never uses window.open)
  const pdfBlob = pdf.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = outName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);

  return { pageCount: pages.length, fileName: outName };
}
