// ไฟล์: src/utils/holidays.js (ฝั่ง FRONTEND)
// [Phase 3.1] วันหยุดราชการไทย — สำหรับแสดงในปฏิทิน (โอทีของฉัน / จัดตาราง OT / ปฏิทิน HR)
// [ปฏิทิน HR] ตั้งแต่ 15 ธ.ค. 69 วันหยุดจริงมาจาก API GET /api/holidays (ตาราง org_holidays ที่ HR แก้ได้)
//   - หน้าที่แสดงวันหยุดให้เรียก useHolidays() ที่ต้น component → โหลดครั้งเดียว แล้ว render ใหม่เมื่อโหลดเสร็จ
//   - รายการ HOLIDAYS ด้านล่างเหลือไว้เป็น "สำรอง" ระหว่างโหลด / ถ้าโหลดไม่ได้ — ไม่ต้องแก้ให้ตรง backend อีกแล้ว
//   ที่มา (สำรอง): ปฏิทินวันหยุดราชการ 2569 + 2570 (ฉบับเบื้องต้น)
import { useEffect, useState } from 'react';
import api from './api';

// key = 'YYYY-MM-DD' (ค.ศ.) → ชื่อวันหยุด
const HOLIDAYS = {
  // ───────── ปี 2569 (2026) ─────────
  '2026-01-01': 'วันขึ้นปีใหม่',
  '2026-01-02': 'วันหยุดพิเศษ',
  '2026-03-03': 'วันมาฆบูชา',
  '2026-04-06': 'วันจักรี',
  '2026-04-13': 'วันสงกรานต์',
  '2026-04-14': 'วันสงกรานต์',
  '2026-04-15': 'วันสงกรานต์',
  '2026-05-01': 'วันแรงงานแห่งชาติ',
  '2026-05-04': 'วันฉัตรมงคล',
  '2026-05-13': 'วันพืชมงคล',
  '2026-05-31': 'วันวิสาขบูชา',
  '2026-06-01': 'วันหยุดชดเชยวันวิสาขบูชา',
  '2026-06-03': 'วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าฯ พระบรมราชินี',
  '2026-07-28': 'วันเฉลิมพระชนมพรรษา ร.10',
  '2026-07-29': 'วันอาสาฬหบูชา',
  '2026-07-30': 'วันเข้าพรรษา',
  '2026-08-12': 'วันแม่แห่งชาติ',
  '2026-10-13': 'วันคล้ายวันสวรรคต ร.9',
  // 16 ต.ค. 69 = วันหยุดพิเศษเฉพาะส่วนราชการใน กทม. (ประชุมธนาคารโลก-IMF) — มจพ. ไม่หยุด (ยืนยัน 30 ก.ย. 69) → คิด OT เป็นวันธรรมดาตามปกติ
  '2026-10-23': 'วันปิยมหาราช',
  '2026-12-05': 'วันพ่อแห่งชาติ',
  '2026-12-07': 'วันหยุดชดเชยวันพ่อแห่งชาติ',
  '2026-12-10': 'วันรัฐธรรมนูญ',
  '2026-12-31': 'วันสิ้นปี',

  // ───────── ปี 2570 (2027) ─────────
  // ⚠️ ฉบับเบื้องต้น (26 ก.ย. 69) — รวบรวมจากปฏิทินวันหยุด 2570 ที่เผยแพร่แล้ว + คิดวันชดเชยตามกฎ
  //    (วันหยุดตรงเสาร์/อาทิตย์ → ชดเชยวันทำการถัดไป) สลค. มักประกาศรายการทางการช่วง พ.ย. ของปีก่อน
  //    → พอประกาศแล้วให้เทียบอีกรอบ + เพิ่ม "วันพืชมงคล" และ "วันหยุดพิเศษ" (ถ้ามี)
  '2027-01-01': 'วันขึ้นปีใหม่',
  '2027-02-21': 'วันมาฆบูชา',                          // อาทิตย์
  '2027-02-22': 'วันหยุดชดเชยวันมาฆบูชา',
  '2027-04-06': 'วันจักรี',
  '2027-04-13': 'วันสงกรานต์',
  '2027-04-14': 'วันสงกรานต์',
  '2027-04-15': 'วันสงกรานต์',
  '2027-05-01': 'วันแรงงานแห่งชาติ',                   // เสาร์
  '2027-05-03': 'วันหยุดชดเชยวันแรงงานแห่งชาติ',
  '2027-05-04': 'วันฉัตรมงคล',
  // วันพืชมงคล 2570 — ยังไม่ประกาศ (สำนักพระราชวังประกาศทีหลัง) → เพิ่มเมื่อรู้วันที่
  '2027-05-20': 'วันวิสาขบูชา',
  '2027-06-03': 'วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าฯ พระบรมราชินี',
  '2027-07-18': 'วันอาสาฬหบูชา',                      // อาทิตย์
  '2027-07-19': 'วันเข้าพรรษา',
  '2027-07-20': 'วันหยุดชดเชยวันอาสาฬหบูชา',          // ⚠️ บางปฏิทินไม่ได้ใส่ — ยืนยันกับประกาศ สลค. อีกครั้ง
  '2027-07-28': 'วันเฉลิมพระชนมพรรษา ร.10',
  '2027-08-12': 'วันแม่แห่งชาติ',
  '2027-10-13': 'วันคล้ายวันสวรรคต ร.9',
  '2027-10-23': 'วันปิยมหาราช',                       // เสาร์
  '2027-10-25': 'วันหยุดชดเชยวันปิยมหาราช',
  '2027-12-05': 'วันพ่อแห่งชาติ',                     // อาทิตย์
  '2027-12-06': 'วันหยุดชดเชยวันพ่อแห่งชาติ',
  '2027-12-10': 'วันรัฐธรรมนูญ',
  '2027-12-31': 'วันสิ้นปี',
};

// แปลง Date → 'YYYY-MM-DD' (อิงเวลาท้องถิ่น กัน timezone shift)
const toKey = (dateInput) => {
  const d = (dateInput instanceof Date) ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// ── [ปฏิทิน HR] วันหยุดจาก API ─────────────────────────────
let serverMap = null;            // 'YYYY-MM-DD' → { id, name, kind: 'holiday' | 'workday' }
let serverSource = null;         // 'db' | 'code'
let loadPromise = null;
let version = 0;
const listeners = new Set();

// โหลดวันหยุดทั้งหมดจาก backend (force = โหลดใหม่ เช่น หลัง HR แก้ปฏิทิน)
export const loadHolidays = (force = false) => {
  if (serverMap && !force) return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = api.get('/holidays')
    .then((res) => {
      const m = new Map();
      for (const h of res.data?.holidays || []) m.set(h.date, { id: h.id, name: h.name, kind: h.kind });
      serverMap = m;
      serverSource = res.data?.source || null;
      version++;
      listeners.forEach((fn) => fn(version));
    })
    .catch(() => { /* โหลดไม่ได้ → ใช้รายการสำรองในไฟล์นี้ */ })
    .finally(() => { loadPromise = null; });
  return loadPromise;
};

// ใช้ใน component: const holidaysVersion = useHolidays();  (เรียกเพื่อให้ปฏิทินอัปเดตเมื่อโหลดเสร็จ)
export const useHolidays = () => {
  const [v, setV] = useState(version);
  useEffect(() => {
    listeners.add(setV);
    loadHolidays();
    return () => { listeners.delete(setV); };
  }, []);
  return v;
};

export const getHolidaySource = () => serverSource;

// ข้อมูลวันพิเศษของวันนั้น { name, kind } หรือ null
export const getSpecialDay = (dateInput) => {
  const key = toKey(dateInput);
  if (!key) return null;
  if (serverMap) return serverMap.get(key) || null;
  return HOLIDAYS[key] ? { id: null, name: HOLIDAYS[key], kind: 'holiday' } : null;
};

// คืนชื่อวันหยุด (ถ้ามี — ไม่รวมวันทำงานพิเศษ), ไม่ใช่ → null
export const getHolidayName = (dateInput) => {
  const s = getSpecialDay(dateInput);
  return s && s.kind === 'holiday' ? s.name : null;
};

// ชื่อวันทำงานพิเศษ (เสาร์/อาทิตย์ที่ต้องมาทำงาน) ถ้ามี, ไม่ใช่ → null
export const getWorkdayName = (dateInput) => {
  const s = getSpecialDay(dateInput);
  return s && s.kind === 'workday' ? s.name : null;
};

// เป็นวันหยุดไหม (เสาร์/อาทิตย์ + วันหยุดของหน่วยงาน − วันทำงานพิเศษ) — ตรงกับที่ backend ใช้คิด OT
export const isDayOff = (dateInput) => {
  const s = getSpecialDay(dateInput);
  if (s?.kind === 'workday') return false;
  if (s?.kind === 'holiday') return true;
  const d = (dateInput instanceof Date) ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return false;
  return d.getDay() === 0 || d.getDay() === 6;
};

// คืน "ป้ายเหตุผล" วันหยุด — วันหยุด→ชื่อ, เสาร์/อาทิตย์→วันเสาร์/วันอาทิตย์, วันทำงาน→null
export const getDayOffLabel = (dateInput) => {
  const name = getHolidayName(dateInput);
  if (name) return name;
  if (!isDayOff(dateInput)) return null;
  const d = (dateInput instanceof Date) ? dateInput : new Date(dateInput);
  return d.getDay() === 0 ? 'วันอาทิตย์' : 'วันเสาร์';
};

export { HOLIDAYS };