import QRCode from 'qrcode';

export const SHOP_PROMPTPAY_PHONE = '0837596411';
export const SHOP_PROMPTPAY_DISPLAY = '083-759-6411';

export type PaymentQrPrintSize = 'tag9' | 'small' | 'medium' | 'large';

export interface PaymentQrA4Spec {
  size: PaymentQrPrintSize;
  labelTh: string;
  countPerPage: number;
  pageWidthMm: number;
  pageHeightMm: number;
  marginMm: number;
  cols: number;
  rows: number;
  gapXMm: number;
  gapYMm: number;
  cardWidthMm: number;
  cardHeightMm: number;
  description: string;
}

export function getPaymentQrA4Spec(size: PaymentQrPrintSize): PaymentQrA4Spec {
  const pageWidthMm = 210;
  const pageHeightMm = 297;
  const marginMm = 10;
  const usableW = pageWidthMm - marginMm * 2; // 190mm
  const usableH = pageHeightMm - marginMm * 2; // 277mm

  if (size === 'tag9') {
    const cols = 3;
    const rows = 3;
    const gapXMm = 4;
    const gapYMm = 4;
    return {
      size,
      labelTh: 'ป้ายห้อย',
      countPerPage: 9,
      pageWidthMm,
      pageHeightMm,
      marginMm,
      cols,
      rows,
      gapXMm,
      gapYMm,
      cardWidthMm: (usableW - gapXMm * (cols - 1)) / cols,
      cardHeightMm: (usableH - gapYMm * (rows - 1)) / rows,
      description: '9 ป้าย / 1 หน้า A4 (ขนาดเท่าป้ายห้อยเชลฟ์ พร้อมรูเจาะ)',
    };
  }

  if (size === 'small') {
    const cols = 2;
    const rows = 2;
    const gapXMm = 5;
    const gapYMm = 5;
    return {
      size,
      labelTh: 'เล็ก',
      countPerPage: 4,
      pageWidthMm,
      pageHeightMm,
      marginMm,
      cols,
      rows,
      gapXMm,
      gapYMm,
      cardWidthMm: (usableW - gapXMm * (cols - 1)) / cols,
      cardHeightMm: (usableH - gapYMm * (rows - 1)) / rows,
      description: '4 ป้าย / 1 หน้า A4 (ตั้งโต๊ะกะทัดรัด)',
    };
  }

  if (size === 'medium') {
    const cols = 1;
    const rows = 2;
    const gapXMm = 0;
    const gapYMm = 6;
    return {
      size,
      labelTh: 'กลาง',
      countPerPage: 2,
      pageWidthMm,
      pageHeightMm,
      marginMm,
      cols,
      rows,
      gapXMm,
      gapYMm,
      cardWidthMm: usableW,
      cardHeightMm: (usableH - gapYMm * (rows - 1)) / rows,
      description: '2 ป้าย / 1 หน้า A4 (ตั้งเคาน์เตอร์มาตรฐาน)',
    };
  }

  return {
    size,
    labelTh: 'ใหญ่',
    countPerPage: 1,
    pageWidthMm,
    pageHeightMm,
    marginMm,
    cols: 1,
    rows: 1,
    gapXMm: 0,
    gapYMm: 0,
    cardWidthMm: usableW,
    cardHeightMm: usableH,
    description: '1 ป้ายเต็มแผ่น / 1 หน้า A4 (สแกนชัดระยะไกล)',
  };
}

function formatTlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function formatThaiPhoneDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return raw;
}

/**
 * Generates an authentic Bank of Thailand EMVCo Thai PromptPay QR payload.
 * Supports static QR (no amount) and dynamic QR (with exact THB amount for future automatic payment).
 */
export function buildPromptPayPayload(phoneOrId: string, amount?: number | null): string {
  const digits = phoneOrId.replace(/\D/g, '');
  const hasAmount = typeof amount === 'number' && Number.isFinite(amount) && amount > 0;

  let targetSubTag = '01';
  let targetValue = digits;

  if (digits.length === 10 && digits.startsWith('0')) {
    targetSubTag = '01';
    targetValue = `0066${digits.slice(1)}`;
  } else if (digits.length === 13) {
    targetSubTag = '02';
    targetValue = digits;
  } else if (digits.length === 15) {
    targetSubTag = '03';
    targetValue = digits;
  } else {
    targetSubTag = '01';
    targetValue = digits.startsWith('0066') ? digits : `0066${digits.replace(/^0/, '')}`;
  }

  const merchantAccountInfo =
    formatTlv('00', 'A000000677010111') + formatTlv(targetSubTag, targetValue);

  const chunks: string[] = [
    formatTlv('00', '01'), // Payload Format Indicator
    formatTlv('01', hasAmount ? '12' : '11'), // 11 = static, 12 = dynamic with amount
    formatTlv('29', merchantAccountInfo), // PromptPay Merchant Account Info
    formatTlv('58', 'TH'), // Country Code
    formatTlv('53', '764'), // Currency Code (THB)
  ];

  if (hasAmount) {
    chunks.push(formatTlv('54', amount.toFixed(2)));
  }

  const body = `${chunks.join('')}6304`;
  return `${body}${crc16Ccitt(body)}`;
}

export function drawQrMatrixToCanvas(
  ctx: CanvasRenderingContext2D,
  payload: string,
  x: number,
  y: number,
  size: number,
  quietZoneModules = 2
): void {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  const totalModules = moduleCount + quietZoneModules * 2;
  const cellSize = size / totalModules;

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, size, size);

  ctx.fillStyle = '#111827';
  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (qr.modules.get(row, col)) {
        const rx = x + (col + quietZoneModules) * cellSize;
        const ry = y + (row + quietZoneModules) * cellSize;
        ctx.fillRect(Math.floor(rx), Math.floor(ry), Math.ceil(cellSize), Math.ceil(cellSize));
      }
    }
  }
  ctx.restore();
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

/**
 * Draws the live 3D counter computer monitor screen texture.
 * - enabled = true  => Crisp scannable Thai PromptPay QR (083-759-6411)
 * - enabled = false => Standard POS standby screen (no payment QR)
 */
export function drawCounterMonitorScreen(
  canvas: HTMLCanvasElement,
  enabled: boolean,
  showShopName: boolean
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontStack = '"Mali", "Noto Sans Thai", sans-serif';

  if (!enabled) {
    // Standard calm POS cashier screen when Payment QR mode is turned OFF
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#1e2c2a');
    grad.addColorStop(1, '#2d4540');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Top bar
    ctx.fillStyle = '#5FB894';
    ctx.fillRect(0, 0, w, h * 0.17);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(h * 0.085)}px ${fontStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(showShopName ? 'POS · kookkikminimart' : 'POS · แคชเชียร์', w * 0.05, h * 0.088);

    // Minimalist receipt preview lines
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    drawRoundedRectPath(ctx, w * 0.06, h * 0.24, w * 0.54, h * 0.64, 14);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fillRect(w * 0.1, h * (0.32 + i * 0.12), w * (0.34 - (i % 2) * 0.08), h * 0.045);
      ctx.fillStyle = '#8be0be';
      ctx.fillRect(w * 0.48, h * (0.32 + i * 0.12), w * 0.08, h * 0.045);
    }

    // Right side numeric keypad mockup
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    drawRoundedRectPath(ctx, w * 0.64, h * 0.24, w * 0.3, h * 0.64, 14);
    ctx.fill();
    ctx.fillStyle = '#D96B43';
    drawRoundedRectPath(ctx, w * 0.68, h * 0.68, w * 0.22, h * 0.14, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(h * 0.065)}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText('คิดเงิน', w * 0.79, h * 0.75);
    return;
  }

  // Payment QR ON: Clean PromptPay blue/white monitor screen
  ctx.fillStyle = '#f4f8fc';
  ctx.fillRect(0, 0, w, h);

  // PromptPay Navy Header
  ctx.fillStyle = '#113566';
  ctx.fillRect(0, 0, w, h * 0.21);

  // Small accent stripe
  ctx.fillStyle = '#00a6e6';
  ctx.fillRect(0, h * 0.21, w, h * 0.025);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(h * 0.095)}px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Thai QR Payment · พร้อมเพย์', w / 2, h * 0.105);

  // Left: Real scannable PromptPay QR code in crisp white card
  const qrCardSize = Math.round(h * 0.66);
  const qrCardX = Math.round(w * 0.055);
  const qrCardY = Math.round(h * 0.28);

  ctx.save();
  drawRoundedRectPath(ctx, qrCardX, qrCardY, qrCardSize, qrCardSize, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cfe0f5';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  const payload = buildPromptPayPayload(SHOP_PROMPTPAY_PHONE);
  const qrPad = Math.round(qrCardSize * 0.06);
  drawQrMatrixToCanvas(
    ctx,
    payload,
    qrCardX + qrPad,
    qrCardY + qrPad,
    qrCardSize - qrPad * 2,
    1
  );

  // Right: PromptPay details & scan instruction
  const rightX = qrCardX + qrCardSize + Math.round(w * 0.045);
  const rightW = w - rightX - Math.round(w * 0.045);
  const rightCx = rightX + rightW / 2;

  ctx.fillStyle = '#113566';
  ctx.font = `700 ${Math.round(h * 0.09)}px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('สแกนจ่ายเงิน', rightCx, h * 0.40, rightW);

  // Mint PromptPay number pill
  ctx.save();
  drawRoundedRectPath(ctx, rightX, h * 0.49, rightW, h * 0.17, 12);
  ctx.fillStyle = '#e7f4ff';
  ctx.fill();
  ctx.strokeStyle = '#8ec0eb';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#0f3d75';
  ctx.font = `700 ${Math.round(h * 0.085)}px ${fontStack}`;
  ctx.fillText(SHOP_PROMPTPAY_DISPLAY, rightCx, h * 0.575, rightW - 14);

  ctx.fillStyle = '#4a5d73';
  ctx.font = `600 ${Math.round(h * 0.062)}px ${fontStack}`;
  ctx.fillText('รองรับทุกธนาคาร', rightCx, h * 0.74, rightW);

  ctx.fillStyle = '#1f6b4e';
  ctx.font = `700 ${Math.round(h * 0.062)}px ${fontStack}`;
  ctx.fillText('คลิกจอเพื่อขยายสแกน', rightCx, h * 0.85, rightW);
}

/**
 * Generates and downloads a guaranteed single-page A4 PDF (210x297mm, 10mm margins)
 * for PromptPay payment QR in Small (4/A4), Medium (2/A4), or Large (1/A4).
 */
export async function downloadPaymentQrPdf(options: {
  size: PaymentQrPrintSize;
  phone?: string;
  amount?: number | null;
  showShopName?: boolean;
}): Promise<{ fileName: string; spec: PaymentQrA4Spec }> {
  const phone = options.phone || SHOP_PROMPTPAY_PHONE;
  const amount =
    typeof options.amount === 'number' && Number.isFinite(options.amount) && options.amount > 0
      ? options.amount
      : null;
  const showShopName = Boolean(options.showShopName);
  const spec = getPaymentQrA4Spec(options.size);
  const payload = buildPromptPayPayload(phone, amount);
  const displayPhone = formatThaiPhoneDisplay(phone);

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const [{ jsPDF }] = await Promise.all([import('jspdf')]);

  const pxPerMm = 8; // 1680 x 2376 px (~203 DPI crisp print quality)
  const mm = (v: number) => v * pxPerMm;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(mm(spec.pageWidthMm));
  canvas.height = Math.round(mm(spec.pageHeightMm));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ไม่สามารถสร้างกระดาษ A4 ได้');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const fontStack = '"Mali", "Noto Sans Thai", "Sarabun", sans-serif';

  for (let i = 0; i < spec.countPerPage; i++) {
    const col = i % spec.cols;
    const row = Math.floor(i / spec.cols);
    const xMm = spec.marginMm + col * (spec.cardWidthMm + spec.gapXMm);
    const yMm = spec.marginMm + row * (spec.cardHeightMm + spec.gapYMm);
    const wMm = spec.cardWidthMm;
    const hMm = spec.cardHeightMm;

    // Outer dashed cut guide (solid accent frame on Large full-page)
    ctx.save();
    drawRoundedRectPath(ctx, mm(xMm), mm(yMm), mm(wMm), mm(hMm), mm(options.size === 'large' ? 6 : 4));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = options.size === 'large' ? '#113566' : '#9eb3c9';
    ctx.lineWidth = mm(options.size === 'large' ? 0.9 : 0.5);
    if (options.size !== 'large') {
      ctx.setLineDash([mm(2), mm(1.5)]);
    }
    ctx.stroke();
    ctx.restore();

    if (options.size === 'tag9') {
      // Hang-Tag Size (9 per A4, 60.7 x 89.7 mm, exact shelf hang-tag dimensions + top punch hole)
      const cxMm = xMm + wMm / 2;

      // Top punch hole circle (6mm)
      ctx.save();
      ctx.beginPath();
      ctx.arc(mm(cxMm), mm(yMm + 6.0), mm(3.0), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#8a7160';
      ctx.lineWidth = mm(0.45);
      ctx.stroke();
      ctx.restore();

      // Compact PromptPay header bar
      const hdrY = yMm + 11.2;
      const hdrH = 9.5;
      ctx.save();
      drawRoundedRectPath(ctx, mm(xMm + 3), mm(hdrY), mm(wMm - 6), mm(hdrH), mm(2.2));
      ctx.fillStyle = '#113566';
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${mm(3.3)}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('THAI QR · พร้อมเพย์', mm(cxMm), mm(hdrY + hdrH / 2), mm(wMm - 8));

      // Scan title
      ctx.fillStyle = '#113566';
      ctx.font = `700 ${mm(3.6)}px ${fontStack}`;
      ctx.fillText('สแกนจ่ายเงิน', mm(cxMm), mm(yMm + 25.4));

      // Crisp QR Box
      const qrBox = 38;
      const qrX = cxMm - qrBox / 2;
      const qrY = yMm + 29.2;
      ctx.save();
      drawRoundedRectPath(ctx, mm(qrX), mm(qrY), mm(qrBox), mm(qrBox), mm(2.4));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#c9dcf0';
      ctx.lineWidth = mm(0.45);
      ctx.stroke();
      ctx.restore();
      drawQrMatrixToCanvas(ctx, payload, mm(qrX + 2.2), mm(qrY + 2.2), mm(qrBox - 4.4), 2);

      // Phone pill
      const pillW = 46;
      const pillH = 8.2;
      const pillY = qrY + qrBox + 3.2;
      ctx.save();
      drawRoundedRectPath(ctx, mm(cxMm - pillW / 2), mm(pillY), mm(pillW), mm(pillH), mm(2.2));
      ctx.fillStyle = '#eef6ff';
      ctx.fill();
      ctx.strokeStyle = '#8cbce8';
      ctx.lineWidth = mm(0.4);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#0f3d75';
      ctx.font = `700 ${mm(3.75)}px ${fontStack}`;
      ctx.fillText(displayPhone, mm(cxMm), mm(pillY + pillH / 2), mm(pillW - 3));

      // Bottom caption / amount
      const bottomY = pillY + pillH + 4.0;
      if (amount !== null) {
        ctx.fillStyle = '#D96B43';
        ctx.font = `700 ${mm(3.2)}px ${fontStack}`;
        ctx.fillText(
          `${amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`,
          mm(cxMm),
          mm(bottomY),
          mm(wMm - 5)
        );
      } else {
        ctx.fillStyle = '#1f6b4e';
        ctx.font = `700 ${mm(2.7)}px ${fontStack}`;
        ctx.fillText('รองรับทุกธนาคาร', mm(cxMm), mm(bottomY), mm(wMm - 5));
      }

      if (showShopName) {
        ctx.fillStyle = '#7a6252';
        ctx.font = `600 ${mm(2.3)}px ${fontStack}`;
        ctx.fillText('kookkikminimart', mm(cxMm), mm(yMm + hMm - 3.6), mm(wMm - 6));
      }
    } else if (options.size === 'medium') {
      // Medium (2 per A4): Clean landscape counter standee card (190 x 135.5 mm)
      const headerH = 22;
      ctx.save();
      drawRoundedRectPath(ctx, mm(xMm + 2), mm(yMm + 2), mm(wMm - 4), mm(headerH), mm(3));
      ctx.fillStyle = '#113566';
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${mm(6.4)}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('THAI QR PAYMENT · พร้อมเพย์', mm(xMm + wMm / 2), mm(yMm + 2 + headerH / 2));

      // Left: Large QR box
      const qrBox = 90;
      const qrX = xMm + 12;
      const qrY = yMm + headerH + (hMm - headerH - qrBox) / 2 + 1;
      ctx.save();
      drawRoundedRectPath(ctx, mm(qrX), mm(qrY), mm(qrBox), mm(qrBox), mm(3.5));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#c9dcf0';
      ctx.lineWidth = mm(0.6);
      ctx.stroke();
      ctx.restore();
      drawQrMatrixToCanvas(ctx, payload, mm(qrX + 4.5), mm(qrY + 4.5), mm(qrBox - 9), 2);

      // Right: Payment details
      const rightCenterX = xMm + 12 + qrBox + (wMm - 12 - qrBox - 8) / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#113566';
      ctx.font = `700 ${mm(7.2)}px ${fontStack}`;
      ctx.fillText('สแกนจ่ายเงิน', mm(rightCenterX), mm(yMm + 46));

      ctx.fillStyle = '#475569';
      ctx.font = `600 ${mm(4.2)}px ${fontStack}`;
      ctx.fillText('พร้อมเพย์ (PromptPay)', mm(rightCenterX), mm(yMm + 57));

      // Phone box
      const pillW = 68;
      const pillH = 16;
      ctx.save();
      drawRoundedRectPath(
        ctx,
        mm(rightCenterX - pillW / 2),
        mm(yMm + 66),
        mm(pillW),
        mm(pillH),
        mm(3.5)
      );
      ctx.fillStyle = '#eef6ff';
      ctx.fill();
      ctx.strokeStyle = '#8cbce8';
      ctx.lineWidth = mm(0.5);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#0f3d75';
      ctx.font = `700 ${mm(6.4)}px ${fontStack}`;
      ctx.fillText(displayPhone, mm(rightCenterX), mm(yMm + 66 + pillH / 2));

      if (amount !== null) {
        ctx.fillStyle = '#D96B43';
        ctx.font = `700 ${mm(6.2)}px ${fontStack}`;
        ctx.fillText(
          `ยอดชำระ ${amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`,
          mm(rightCenterX),
          mm(yMm + 94)
        );
      } else {
        ctx.fillStyle = '#1f6b4e';
        ctx.font = `700 ${mm(4.3)}px ${fontStack}`;
        ctx.fillText('รองรับแอปธนาคารทุกธนาคาร', mm(rightCenterX), mm(yMm + 94));
      }

      if (showShopName) {
        ctx.fillStyle = '#7a6252';
        ctx.font = `600 ${mm(4.0)}px ${fontStack}`;
        ctx.fillText('kookkikminimart', mm(rightCenterX), mm(yMm + 114));
      }
    } else {
      // Small (4 per A4, portrait 92.5x136mm) & Large (1 per A4, portrait 190x277mm)
      const isLarge = options.size === 'large';
      const cxMm = xMm + wMm / 2;
      const padMm = isLarge ? 8 : 3.5;
      const headerH = isLarge ? 34 : 17;

      ctx.save();
      drawRoundedRectPath(
        ctx,
        mm(xMm + padMm),
        mm(yMm + padMm),
        mm(wMm - padMm * 2),
        mm(headerH),
        mm(isLarge ? 5 : 3)
      );
      ctx.fillStyle = '#113566';
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${mm(isLarge ? 9.5 : 4.6)}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('THAI QR PAYMENT · พร้อมเพย์', mm(cxMm), mm(yMm + padMm + headerH / 2));

      // Title
      ctx.fillStyle = '#113566';
      ctx.font = `700 ${mm(isLarge ? 10.5 : 5.4)}px ${fontStack}`;
      ctx.fillText('สแกนจ่ายเงิน', mm(cxMm), mm(yMm + (isLarge ? 56 : 29)));

      // QR Box
      const qrBox = isLarge ? 128 : 62;
      const qrX = cxMm - qrBox / 2;
      const qrY = yMm + (isLarge ? 68 : 36);

      ctx.save();
      drawRoundedRectPath(ctx, mm(qrX), mm(qrY), mm(qrBox), mm(qrBox), mm(isLarge ? 5 : 3));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#c9dcf0';
      ctx.lineWidth = mm(isLarge ? 0.8 : 0.5);
      ctx.stroke();
      ctx.restore();

      const qrPad = isLarge ? 6 : 3;
      drawQrMatrixToCanvas(ctx, payload, mm(qrX + qrPad), mm(qrY + qrPad), mm(qrBox - qrPad * 2), 2);

      // PromptPay phone badge
      const pillW = isLarge ? 116 : 62;
      const pillH = isLarge ? 22 : 11.5;
      const pillY = qrY + qrBox + (isLarge ? 14 : 6.5);
      ctx.save();
      drawRoundedRectPath(ctx, mm(cxMm - pillW / 2), mm(pillY), mm(pillW), mm(pillH), mm(isLarge ? 5 : 3));
      ctx.fillStyle = '#eef6ff';
      ctx.fill();
      ctx.strokeStyle = '#8cbce8';
      ctx.lineWidth = mm(isLarge ? 0.7 : 0.45);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#0f3d75';
      ctx.font = `700 ${mm(isLarge ? 10 : 5.1)}px ${fontStack}`;
      ctx.fillText(displayPhone, mm(cxMm), mm(pillY + pillH / 2));

      const afterPillY = pillY + pillH + (isLarge ? 13 : 6.5);
      if (amount !== null) {
        ctx.fillStyle = '#D96B43';
        ctx.font = `700 ${mm(isLarge ? 9 : 4.5)}px ${fontStack}`;
        ctx.fillText(
          `ยอดชำระ ${amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`,
          mm(cxMm),
          mm(afterPillY)
        );
      } else {
        ctx.fillStyle = '#1f6b4e';
        ctx.font = `700 ${mm(isLarge ? 6.8 : 3.5)}px ${fontStack}`;
        ctx.fillText('รองรับแอปธนาคารทุกธนาคาร (PromptPay)', mm(cxMm), mm(afterPillY));
      }

      if (showShopName) {
        ctx.fillStyle = '#7a6252';
        ctx.font = `600 ${mm(isLarge ? 6 : 3.2)}px ${fontStack}`;
        ctx.fillText('kookkikminimart', mm(cxMm), mm(yMm + hMm - (isLarge ? 14 : 6.5)));
      }
    }
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const imgData = canvas.toDataURL('image/png');
  pdf.addImage(imgData, 'PNG', 0, 0, spec.pageWidthMm, spec.pageHeightMm, undefined, 'FAST');

  const today = new Date();
  const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(
    today.getDate()
  ).padStart(2, '0')}`;
  const fileName = `promptpay-qr-${options.size}-A4-${stamp}.pdf`;

  const blob = pdf.output('blob');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);

  return { fileName, spec };
}
