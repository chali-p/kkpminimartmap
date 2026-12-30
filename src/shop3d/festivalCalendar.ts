export type ConcreteFestivalId =
  | 'normal'
  | 'newyear'
  | 'cny'
  | 'valentine'
  | 'songkran'
  | 'mother'
  | 'halloween'
  | 'loy'
  | 'father'
  | 'xmas';

export type FestivalSettingId = 'auto' | ConcreteFestivalId;

export interface FestivalInfo {
  id: ConcreteFestivalId;
  label: string;
  shortName: string;
}

export const FESTIVAL_CATALOG: Record<ConcreteFestivalId, FestivalInfo> = {
  normal: { id: 'normal', label: '🌸 ปกติ', shortName: 'วันปกติ' },
  newyear: { id: 'newyear', label: '🎆 ปีใหม่', shortName: 'เทศกาลปีใหม่' },
  cny: { id: 'cny', label: '🏮 ตรุษจีน', shortName: 'เทศกาลตรุษจีน' },
  valentine: { id: 'valentine', label: '💝 วาเลนไทน์', shortName: 'วันวาเลนไทน์' },
  songkran: { id: 'songkran', label: '💦 สงกรานต์', shortName: 'เทศกาลสงกรานต์' },
  mother: { id: 'mother', label: '💙 วันแม่', shortName: 'วันแม่แห่งชาติ' },
  halloween: { id: 'halloween', label: '🎃 ฮาโลวีน', shortName: 'วันฮาโลวีน' },
  loy: { id: 'loy', label: '🪷 ลอยกระทง', shortName: 'วันลอยกระทง' },
  father: { id: 'father', label: '💛 วันพ่อ', shortName: 'วันพ่อแห่งชาติ' },
  xmas: { id: 'xmas', label: '🎄 คริสต์มาส', shortName: 'เทศกาลคริสต์มาส' },
};

export const FESTIVAL_OPTIONS: Array<{ id: FestivalSettingId; label: string }> = [
  { id: 'auto', label: '✨ อัตโนมัติตามวันเทศกาล' },
  { id: 'normal', label: FESTIVAL_CATALOG.normal.label },
  { id: 'newyear', label: FESTIVAL_CATALOG.newyear.label },
  { id: 'cny', label: FESTIVAL_CATALOG.cny.label },
  { id: 'valentine', label: FESTIVAL_CATALOG.valentine.label },
  { id: 'songkran', label: FESTIVAL_CATALOG.songkran.label },
  { id: 'mother', label: FESTIVAL_CATALOG.mother.label },
  { id: 'halloween', label: FESTIVAL_CATALOG.halloween.label },
  { id: 'loy', label: FESTIVAL_CATALOG.loy.label },
  { id: 'father', label: FESTIVAL_CATALOG.father.label },
  { id: 'xmas', label: FESTIVAL_CATALOG.xmas.label },
];

// Accurate Lunar New Year (Chinese New Year) dates [month (1-12), day]
const CNY_DATES: Record<number, [number, number]> = {
  2024: [2, 10],
  2025: [1, 29],
  2026: [2, 17],
  2027: [2, 6],
  2028: [1, 26],
  2029: [2, 13],
  2030: [2, 3],
  2031: [1, 23],
  2032: [2, 11],
  2033: [1, 31],
  2034: [2, 19],
  2035: [2, 8],
};

// Accurate Thai Loy Krathong dates (15th day of 12th Thai lunar month) [month (1-12), day]
const LOY_KRATHONG_DATES: Record<number, [number, number]> = {
  2024: [11, 15],
  2025: [11, 5],
  2026: [11, 24],
  2027: [11, 13],
  2028: [11, 1],
  2029: [11, 20],
  2030: [11, 9],
  2031: [10, 29],
  2032: [11, 16],
  2033: [11, 6],
  2034: [11, 25],
  2035: [11, 14],
};

function getBangkokYmd(now: Date): { year: number; month: number; day: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)) {
      return { year, month, day };
    }
  } catch {
    // fallback to device local date
  }
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

function toUtcDayNumber(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function isWithinDayWindow(
  currentDayNum: number,
  targetYear: number,
  targetMonth: number,
  targetDay: number,
  daysBefore: number,
  daysAfter: number
): boolean {
  const target = toUtcDayNumber(targetYear, targetMonth, targetDay);
  return currentDayNum >= target - daysBefore && currentDayNum <= target + daysAfter;
}

/**
 * Automatically determines the active festival theme for the given date (Bangkok timezone).
 */
export function detectFestivalForDate(now: Date = new Date()): ConcreteFestivalId {
  const { year, month, day } = getBangkokYmd(now);
  const todayNum = toUtcDayNumber(year, month, day);

  // 1. New Year: Dec 28 – Jan 5
  if ((month === 12 && day >= 28) || (month === 1 && day <= 5)) {
    return 'newyear';
  }

  // 2. Christmas: Dec 15 – Dec 27
  if (month === 12 && day >= 15 && day <= 27) {
    return 'xmas';
  }

  // 3. Father's Day (Thailand): Dec 2 – Dec 7
  if (month === 12 && day >= 2 && day <= 7) {
    return 'father';
  }

  // 4. Songkran: Apr 10 – Apr 18
  if (month === 4 && day >= 10 && day <= 18) {
    return 'songkran';
  }

  // 5. Mother's Day (Thailand): Aug 9 – Aug 14
  if (month === 8 && day >= 9 && day <= 14) {
    return 'mother';
  }

  // 6. Loy Krathong (lunar): 4 days before through 2 days after
  const loyDate = LOY_KRATHONG_DATES[year] || [11, 15];
  if (isWithinDayWindow(todayNum, year, loyDate[0], loyDate[1], 4, 2)) {
    return 'loy';
  }

  // 7. Halloween: Oct 25 – Nov 1
  if ((month === 10 && day >= 25) || (month === 11 && day <= 1)) {
    return 'halloween';
  }

  // 8. Valentine's Day: Feb 10 – Feb 16 (priority on Feb 13–15 if overlapping CNY)
  const cnyDate = CNY_DATES[year] || [2, 1];
  const inValentineCore = month === 2 && day >= 13 && day <= 15;
  const inValentine = month === 2 && day >= 10 && day <= 16;
  if (inValentineCore) {
    return 'valentine';
  }

  // 9. Chinese New Year (lunar): 5 days before through 5 days after
  if (isWithinDayWindow(todayNum, year, cnyDate[0], cnyDate[1], 5, 5)) {
    return 'cny';
  }

  if (inValentine) {
    return 'valentine';
  }

  return 'normal';
}

export function resolveActiveFestival(
  setting: string | undefined,
  now: Date = new Date()
): ConcreteFestivalId {
  if (!setting || setting === 'auto') {
    return detectFestivalForDate(now);
  }
  if (setting in FESTIVAL_CATALOG) {
    return setting as ConcreteFestivalId;
  }
  return detectFestivalForDate(now);
}

export function isValidFestivalSetting(value: unknown): value is FestivalSettingId {
  return typeof value === 'string' && (value === 'auto' || value in FESTIVAL_CATALOG);
}

interface UpcomingEntry {
  id: ConcreteFestivalId;
  year: number;
  month: number;
  day: number;
}

const THAI_SHORT_MONTHS = [
  '',
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export function getNextUpcomingFestival(
  now: Date = new Date()
): { info: FestivalInfo; dateLabel: string } {
  const { year, month, day } = getBangkokYmd(now);
  const todayNum = toUtcDayNumber(year, month, day);

  const candidates: UpcomingEntry[] = [];
  for (const y of [year, year + 1]) {
    const cny = CNY_DATES[y] || [2, 1];
    const loy = LOY_KRATHONG_DATES[y] || [11, 15];
    candidates.push(
      { id: 'newyear', year: y, month: 1, day: 1 },
      { id: 'cny', year: y, month: cny[0], day: cny[1] },
      { id: 'valentine', year: y, month: 2, day: 14 },
      { id: 'songkran', year: y, month: 4, day: 13 },
      { id: 'mother', year: y, month: 8, day: 12 },
      { id: 'halloween', year: y, month: 10, day: 31 },
      { id: 'loy', year: y, month: loy[0], day: loy[1] },
      { id: 'father', year: y, month: 12, day: 5 },
      { id: 'xmas', year: y, month: 12, day: 25 }
    );
  }

  candidates.sort(
    (a, b) => toUtcDayNumber(a.year, a.month, a.day) - toUtcDayNumber(b.year, b.month, b.day)
  );

  const next =
    candidates.find((c) => toUtcDayNumber(c.year, c.month, c.day) > todayNum) || candidates[0];

  return {
    info: FESTIVAL_CATALOG[next.id],
    dateLabel: `${next.day} ${THAI_SHORT_MONTHS[next.month]}`,
  };
}
