// ไฟล์: src/utils/ot-format.js
// [dropdown แบบ C] ตัวช่วยแสดงผลรายวัน (ใช้กับ components/OtTimeline.jsx, ImportResult.jsx, MonthlyOTSummary.jsx)
//   แยกจากไฟล์คอมโพเนนต์ตามกฎ ESLint (react-refresh: ไฟล์คอมโพเนนต์ควร export แต่คอมโพเนนต์)
import { getSpecialDay, isDayOff } from "./holidays";

const WEEKDAY_TH = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
export const fmtNum = (n) => Number(n || 0).toLocaleString("th-TH");

// "2026-02-02" → Date (เวลาท้องถิ่น เที่ยงคืน)
const isoToDate = (iso) => {
  const [y, m, d] = String(iso || "").substring(0, 10).split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};

// "2026-02-02" → "จ. 2/2/2569"
export const formatDayThai = (iso) => {
  const dt = isoToDate(iso);
  if (!dt) return iso || "ไม่ทราบวันที่";
  return `${WEEKDAY_TH[dt.getDay()]} ${dt.getDate()}/${dt.getMonth() + 1}/${dt.getFullYear() + 543}`;
};

// ประเภทวัน → { label, kind: 'holiday' | 'weekday' | 'workday', title }
//   recordType = ประเภทที่ระบบใช้คิดเงินจริง ('วันหยุด' / 'วันธรรมดา') ถ้ามี — ไม่มี (แถวที่ข้าม) ดูจากปฏิทินแทน
export const dayTypeInfo = (iso, recordType) => {
  const dt = isoToDate(iso);
  if (!dt) return null;
  const special = getSpecialDay(dt);
  const holiday = recordType ? recordType === "วันหยุด" : isDayOff(dt);
  if (holiday) {
    const why = special?.kind === "holiday" ? special.name
      : dt.getDay() === 0 ? "อาทิตย์" : dt.getDay() === 6 ? "เสาร์" : "";
    return { kind: "holiday", label: why ? `วันหยุด · ${why}` : "วันหยุด", title: why };
  }
  if (special?.kind === "workday") return { kind: "workday", label: "วันทำงานพิเศษ", title: special.name };
  return { kind: "weekday", label: "วันธรรมดา", title: "" };
};
