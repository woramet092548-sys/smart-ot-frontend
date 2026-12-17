// ไฟล์: src/components/OtTimeline.jsx
// [dropdown แบบ C] คอมโพเนนต์กลาง "การ์ดรายคน + ไทม์ไลน์รายวัน" (ผู้ใช้เลือกแบบ C — 17 ธ.ค. 69)
//   ใช้ร่วมกัน 2 หน้า: components/ImportResult.jsx (ผลนำเข้า) + pages/MonthlyOTSummary.jsx (สรุป OT รายเดือน)
//   - PersonCard   : การ์ด 1 คน กดแล้วเปิด/ปิดแบบลื่น (ความสูงค่อย ๆ ขยาย + ลูกศรหมุน)
//   - TimelineDay  : 1 แถว = 1 วัน มีจุดสีบนเส้นไทม์ไลน์ + ป้ายประเภทวัน + แถบชั่วโมง
//   - DayTypePill  : ป้ายประเภทวัน "วันธรรมดา" / "วันหยุด · เสาร์" / "วันหยุด · <ชื่อวันหยุด>" / "วันทำงานพิเศษ"
//                    ชื่อวันหยุดมาจากปฏิทิน HR (utils/holidays) — หน้าที่ใช้ต้องเรียก useHolidays() ด้วย
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { fmtNum, formatDayThai, dayTypeInfo } from "../utils/ot-format";

const EASE = [0.2, 0.8, 0.2, 1];

const PILL = {
  holiday: "bg-purple-50 text-purple-700 border-purple-100",
  weekday: "bg-blue-50 text-blue-700 border-blue-100",
  workday: "bg-sky-50 text-sky-700 border-sky-100",
};

export const DayTypePill = ({ iso, recordType }) => {
  const t = dayTypeInfo(iso, recordType);
  if (!t) return null;
  return (
    <span title={t.title || t.label}
      className={`inline-block max-w-44 truncate align-middle px-2 py-0.5 rounded-md border text-[11px] font-medium ${PILL[t.kind]}`}>
      {t.label}
    </span>
  );
};

// แถบชั่วโมง (ยาวตามจำนวนชั่วโมง เต็มที่ 5 ชม.)
export const HoursBar = ({ hours, holiday, muted }) => (
  <span className="hidden sm:inline-block w-16 h-1.5 rounded-full bg-gray-100 overflow-hidden align-middle">
    <span className={`block h-full rounded-full ${muted ? "bg-gray-300" : holiday ? "bg-purple-300" : "bg-emerald-300"}`}
      style={{ width: `${Math.min(100, (Number(hours) || 0) / 5 * 100)}%` }} />
  </span>
);

// ── การ์ด 1 คน (หัวการ์ดกดเปิด/ปิด) ──
//   [กรอบโฟกัส] ใช้กรอบฟ้าอ่อนแทนกรอบดำหนาของเบราว์เซอร์ (โผล่หลังกดคีย์บอร์ด) — ยังเห็นตอนใช้คีย์บอร์ด
//   avatar = ข้อความในวงกลม (รหัสพนักงาน), title = ชื่อ, subtitle = บรรทัดรอง, right = ด้านขวา (ยอดเงิน/ป้าย)
export const PersonCard = ({ open, onToggle, avatar, title, subtitle, right, children }) => (
  <div className={`rounded-2xl border bg-white transition-colors duration-200
    ${open ? "border-blue-200 shadow-sm" : "border-gray-200 hover:border-gray-300"}`}>
    <button type="button" onClick={onToggle} aria-expanded={open}
      className="w-full flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 md:gap-x-4 px-4 py-3 text-left rounded-2xl hover:bg-gray-50/60 transition-colors
        focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200">
      <motion.span animate={{ rotate: open ? 90 : 0 }} transition={{ duration: 0.25, ease: EASE }}
        className="text-gray-400 shrink-0 flex">
        <ChevronRight size={18} />
      </motion.span>
      <span className={`min-w-10 h-10 px-2 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 transition-colors
        ${open ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-700"}`}>
        {avatar}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-gray-800 truncate">{title}</span>
        {subtitle && <span className="block text-xs text-gray-500 mt-0.5">{subtitle}</span>}
      </span>
      {/* มือถือ: ยอดเงิน/ป้ายลงไปอยู่บรรทัดใหม่ ชื่อจะได้ไม่ถูกบีบ */}
      <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 basis-full sm:basis-auto sm:shrink-0 sm:max-w-[55%]">{right}</span>
    </button>
    <AnimatePresence initial={false}>
      {open && (
        <motion.div key="body"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.32, ease: EASE }}
          className="overflow-hidden">
          <div className="px-4 pb-4 pt-1 sm:pl-[5.25rem]">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);

// สีจุดบนไทม์ไลน์
const DOT = {
  holiday: "bg-purple-500 ring-purple-100",
  weekday: "bg-emerald-500 ring-emerald-100",
  workday: "bg-sky-500 ring-sky-100",
  muted: "bg-gray-300 ring-gray-100",
  warn: "bg-amber-500 ring-amber-100",
  error: "bg-red-500 ring-red-100",
};

// ── 1 วันบนไทม์ไลน์ ──
//   dot: 'auto' (ตามประเภทวัน) | 'muted' | 'warn' | 'error'
//   hours/total = null → ไม่แสดงตัวเลข (เช่นแถวที่ข้าม)
//   badges = ป้ายสถานะ/ผล, action = ปุ่มด้านขวาสุด, note = ข้อความบรรทัดล่าง (เหตุผล/ภาระงาน)
export const TimelineDay = ({
  iso, timeStart, timeEnd, recordType, hours = null, total = null,
  dot = "auto", muted = false, struck = false, badges, action, note, last = false,
}) => {
  const t = dayTypeInfo(iso, recordType);
  const dotKey = dot === "auto" ? (t?.kind || "muted") : dot;
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center w-3 shrink-0">
        <span className={`w-2.5 h-2.5 rounded-full ring-4 mt-[7px] ${DOT[dotKey] || DOT.muted}`} />
        {!last && <span className="flex-1 w-px bg-gray-200 mt-1" />}
      </div>
      <div className={`flex-1 min-w-0 ${last ? "" : "pb-3"}`}>
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${muted ? "text-gray-400" : "text-gray-700"}`}>
          <span className={`w-28 shrink-0 font-medium ${struck ? "line-through" : ""}`}>{formatDayThai(iso)}</span>
          <span className="w-24 shrink-0 text-xs tabular-nums text-gray-500">
            {timeStart || timeEnd ? `${timeStart || "–"} – ${timeEnd || "–"}` : "ไม่มีเวลา"}
          </span>
          <span className="w-44 shrink-0"><DayTypePill iso={iso} recordType={recordType} /></span>
          {hours !== null && (
            <span className="flex items-center gap-2 shrink-0">
              <HoursBar hours={hours} holiday={t?.kind === "holiday"} muted={muted || struck} />
              <span className={`w-12 text-right text-xs tabular-nums ${!muted && hours > 0 ? "font-semibold text-emerald-700" : ""}`}>
                {fmtNum(hours)} ชม.
              </span>
              <span className={`w-16 text-right tabular-nums ${!muted && total > 0 ? "font-semibold text-gray-800" : ""} ${struck ? "line-through" : ""}`}>
                {fmtNum(total)} ฿
              </span>
            </span>
          )}
          {badges && <span className="flex flex-wrap items-center gap-1.5">{badges}</span>}
          {action && <span className="ml-auto shrink-0">{action}</span>}
        </div>
        {note && <div className="mt-1 text-xs text-gray-500 break-words">{note}</div>}
      </div>
    </div>
  );
};
