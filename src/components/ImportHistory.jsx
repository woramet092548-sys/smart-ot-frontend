// ไฟล์: src/components/ImportHistory.jsx
// [ประวัติ] ประวัติการนำเข้าแบบไทม์ไลน์ — 1 ครั้งที่นำเข้า = 1 การ์ด (นำเข้าวันเดียวกันหลายครั้งก็แยกการ์ด)
//   ข้อมูลจาก GET /upload/history: import_date, import_time, total_records, people, work_months,
//   ot_count, total_hours, total_amount — people / work_months มีเฉพาะ backend ใหม่
//   (ถ้ายังไม่ได้ deploy backend ป้ายจำนวนคน + เดือน + ปุ่มไปหน้าสรุปจะซ่อนเอง)
// [บันทึกการนำเข้า] source = 'log' (ตาราง import_logs: 1 แถว = กดนำเข้า 1 ครั้ง มีชื่อไฟล์ ผู้นำเข้า ใหม่/อัปเดต/ไม่เปลี่ยน)
//   is_legacy = 1 → ประวัติเก่าที่ย้ายมา (ไม่มีชื่อไฟล์) / source = 'records' → ยังไม่ได้รัน SQL (วิธีเดิม)
import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  History, ChevronRight, Users, CalendarDays, ArrowRight, Clock, Inbox, FileSpreadsheet, Info,
} from "lucide-react";
import { fmtNum, formatDateThaiShort, formatMonthThai } from "../utils/ot-format";

const EASE = [0.22, 1, 0.36, 1];

// ป้ายตัวเลขเล็ก ๆ
const Chip = ({ icon: Icon, tone = "slate", children }) => {
  const tones = {
    slate: "bg-slate-100 text-slate-600",
    emerald: "bg-emerald-50 text-emerald-700",
    indigo: "bg-indigo-50 text-indigo-700",
    rose: "bg-rose-50 text-rose-700",
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium whitespace-nowrap ${tones[tone]}`}>
      {Icon && <Icon size={12} />} {children}
    </span>
  );
};

// ── 1 ครั้งที่นำเข้า (จุด + เส้น + การ์ด) ──
const HistoryItem = ({ row, index, latest, last, maxHours }) => {
  const months = String(row.work_months || "").split(",").filter(Boolean);
  const hours = Number(row.total_hours || 0);
  const barPct = maxHours > 0 ? Math.max(4, (hours / maxHours) * 100) : 0;
  const logged = row.source === "log" && !Number(row.is_legacy);   // [บันทึกการนำเข้า] มีรายละเอียดครบ
  const saved = Number(row.saved ?? row.total_records ?? 0);
  const allSame = logged && saved > 0 && Number(row.unchanged) === saved;

  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 10) * 0.04, duration: 0.3, ease: EASE }}
      className="relative flex gap-3 sm:gap-4">
      {/* เส้นไทม์ไลน์ + จุด (ล่าสุด = เขียว) */}
      <div className="relative w-3 shrink-0 flex justify-center">
        <span className={`relative z-10 mt-[18px] w-3 h-3 rounded-full ring-4
          ${latest ? "bg-emerald-500 ring-emerald-100" : "bg-indigo-400 ring-indigo-50"}`} />
        {!last && <span className="absolute top-[30px] -bottom-[18px] w-px bg-slate-200" />}
      </div>

      {/* การ์ด */}
      <div className={`flex-1 min-w-0 mb-3 rounded-2xl border bg-white px-4 py-3 transition-colors duration-200
        hover:shadow-sm ${latest ? "border-emerald-200" : "border-slate-200 hover:border-indigo-200"}`}>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800 flex flex-wrap items-center gap-x-2 gap-y-1">
              {formatDateThaiShort(row.import_date)}
              <span className="inline-flex items-center gap-1 text-slate-400 font-normal">
                <Clock size={12} /> {row.import_time || "-"} น.
              </span>
              {latest && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">ล่าสุด</span>
              )}
            </p>
            {/* [บันทึกการนำเข้า] ชื่อไฟล์ + ผู้นำเข้า (ประวัติเก่าไม่มีข้อมูลนี้) */}
            {logged ? (
              <p className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                <FileSpreadsheet size={13} className="shrink-0 text-emerald-500" />
                <span className="truncate max-w-[calc(100%-1.25rem)]" title={row.file_name || ""}>{row.file_name || "ไม่ทราบชื่อไฟล์"}</span>
                {(row.imported_by_name || row.imported_by) && (
                  <span className="text-slate-400 whitespace-nowrap">· โดย {row.imported_by_name || row.imported_by}</span>
                )}
              </p>
            ) : row.source === "log" && (
              <p className="text-[11px] text-slate-400 mt-1">ประวัติเก่า (ก่อนเริ่มบันทึกการนำเข้า) — ไม่มีชื่อไฟล์/ผู้นำเข้า</p>
            )}
            {months.length > 0 && (
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                <CalendarDays size={13} className="shrink-0" />
                ข้อมูลงานเดือน {months.map(formatMonthThai).join(" · ")}
              </p>
            )}
          </div>
          <p className="text-base font-bold text-slate-800 tabular-nums whitespace-nowrap">{fmtNum(row.total_amount)} ฿</p>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {row.people != null && <Chip icon={Users} tone="indigo">{fmtNum(row.people)} คน</Chip>}
          <Chip tone="emerald">มี OT {fmtNum(row.ot_days ?? row.ot_count)} วัน</Chip>
          <span className="inline-flex items-center gap-2 ml-1 text-xs font-semibold text-slate-600 tabular-nums">
            <span className="w-16 sm:w-24 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <span className="block h-full rounded-full bg-indigo-300" style={{ width: `${barPct}%` }} />
            </span>
            {fmtNum(hours)} ชม.
          </span>
        </div>

        {/* [บันทึกการนำเข้า] ผลการบันทึก: ใหม่ / อัปเดต / ไม่เปลี่ยน + สิ่งที่ต้องตรวจ */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          {logged ? (
            <>
              <span>
                บันทึก {fmtNum(saved)} รายการ — ใหม่ {fmtNum(row.inserted)} · อัปเดต {fmtNum(row.updated)} · ไม่เปลี่ยน {fmtNum(row.unchanged)}
                {allSame && <span className="text-slate-400"> (ข้อมูลเหมือนเดิมทั้งหมด)</span>}
              </span>
              {Number(row.needs_check) > 0 && <Chip tone="rose">ต้องตรวจ {fmtNum(row.needs_check)} แถว</Chip>}
              {Number(row.missing_codes) > 0 && <Chip>ไม่พบรหัสในระบบ {fmtNum(row.missing_codes)}</Chip>}
            </>
          ) : (
            <span>บันทึกใหม่ {fmtNum(saved)} รายการ</span>
          )}
        </div>

        {/* ปุ่มไปหน้าสรุป OT รายเดือน (1 ปุ่มต่อ 1 เดือนที่อยู่ในไฟล์) */}
        {months.length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-x-4 gap-y-1">
            {months.map((ym) => {
              const [y, m] = ym.split("-").map(Number);
              return (
                <Link key={ym} to={`/ot-summary?year=${y}&month=${m}`}
                  className="group inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800">
                  ดูสรุป OT เดือน {formatMonthThai(ym)}
                  <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </motion.li>
  );
};

// ── โครงตอนกำลังโหลด ──
const Skeleton = () => (
  <ul className="space-y-3" aria-label="กำลังโหลดประวัติ">
    {[0, 1, 2].map((i) => (
      <li key={i} className="flex gap-3 sm:gap-4 animate-pulse">
        <span className="mt-[18px] w-3 h-3 rounded-full bg-slate-200 shrink-0" />
        <div className="flex-1 rounded-2xl border border-slate-100 px-4 py-3 space-y-2">
          <div className="h-3.5 w-40 rounded bg-slate-200" />
          <div className="h-3 w-28 rounded bg-slate-100" />
          <div className="h-3 w-56 rounded bg-slate-100" />
        </div>
      </li>
    ))}
  </ul>
);

// ── การ์ดประวัติการนำเข้า (กดหัวเพื่อซ่อน/แสดง) ──
const ImportHistory = ({ items = [], loading = false }) => {
  const [open, setOpen] = useState(true);
  const maxHours = items.reduce((mx, r) => Math.max(mx, Number(r.total_hours || 0)), 0);
  const latest = items[0];
  const oldMode = items.some((r) => r.source === "records");   // [บันทึกการนำเข้า] ยังไม่ได้รัน SQL

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
      className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 p-6 text-left hover:bg-gray-50/60 transition-colors
          focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-200">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 bg-indigo-50 rounded-xl shrink-0">
            <History className="text-indigo-500" size={22} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-gray-800 text-lg">ประวัติการนำเข้าข้อมูล</h3>
            <p className="text-sm text-gray-400">
              {loading ? "กำลังโหลด…"
                : latest ? `แสดง ${items.length} ครั้งล่าสุด · ล่าสุด ${formatDateThaiShort(latest.import_date)} ${latest.import_time || ""} น.`
                : "ยังไม่มีประวัติ"}
            </p>
          </div>
        </div>
        <motion.span animate={{ rotate: open ? 90 : 0 }} transition={{ duration: 0.25, ease: EASE }}
          className="text-gray-400 shrink-0 flex">
          <ChevronRight size={20} />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: EASE }} className="overflow-hidden">
            <div className="px-4 sm:px-6 pb-6">
              {loading ? <Skeleton /> : items.length === 0 ? (
                <div className="py-10 text-center">
                  <Inbox className="mx-auto h-10 w-10 text-gray-200 mb-3" />
                  <p className="text-gray-400 font-medium">ยังไม่มีประวัติการนำเข้าข้อมูล</p>
                </div>
              ) : (
                <>
                {oldMode && (
                  <p className="mb-3 text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 flex items-start gap-1.5">
                    <Info size={14} className="shrink-0 mt-0.5" />
                    ประวัติยังเป็นแบบเดิม (ยังไม่ได้รันไฟล์ SQL บันทึกการนำเข้า) — นำเข้าไฟล์เดิมซ้ำจะไม่ขึ้นการ์ดใหม่
                  </p>
                )}
                <ol>
                  {items.map((row, i) => (
                    <HistoryItem key={row.batch_key || `${row.import_date}-${row.import_time}-${i}`} row={row} index={i}
                      latest={i === 0} last={i === items.length - 1} maxHours={maxHours} />
                  ))}
                </ol>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default ImportHistory;
