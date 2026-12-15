// ไฟล์: src/pages/MonthlyOTSummary.jsx
// [สรุปรายเดือน] หน้า "สรุป OT รายเดือน" สำหรับ HR / การเงิน / ผอ. (งานค้างหัวข้อ 20.1 ข้อ 1)
//   แก้ข้อติของอาจารย์ "ไม่จัดกลุ่ม / ไม่รู้ข้อมูลไปไหน":
//   - เลือกเดือน (dropdown แสดงเฉพาะเดือนที่มีข้อมูล เปิดมาที่เดือนล่าสุดที่มีข้อมูลให้เลย)
//   - แถบขั้นตอนอนุมัติ: รอยืนยัน → รอหัวหน้า → รอการเงิน → รอผอ. → อนุมัติ (บอกว่าแต่ละขั้นมีกี่คน กดเพื่อกรองได้)
//   - ตาราง 1 คน 1 แถว (วันที่มี OT / ชม. / เงิน / สถานะของเดือน) กดที่แถวเพื่อดูรายวัน
//   - HR / ผอ. ยกเลิก-คืนค่ารายวันได้ (เฉพาะรายการที่ยัง "รอยืนยัน") · การเงินดูอย่างเดียว
//   ข้อมูลมาจาก API เดิม: GET /api/ot-records (รายวันทั้งเดือน) + GET /api/ot-records/months (รายการเดือน)
//   เปิดตรงเดือนได้ด้วยลิงก์ /ot-summary?year=2026&month=2 (ปุ่มในหน้าผลนำเข้าใช้ลิงก์นี้)
import { useEffect, useMemo, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutList, ChevronLeft, ChevronRight, ChevronDown, RefreshCw, Search,
  Users, CalendarCheck, Clock, Wallet, Loader2, XCircle, RotateCcw, Lock,
  Info, AlertTriangle, ArrowRight, CalendarSearch, X,
} from "lucide-react";
import PageTransition from "../components/PageTransition";
import api from "../utils/api";
import { useAuth } from "../context/AuthContext";

// ── ค่าคงที่ ──────────────────────────────────────────────
const HR_CANCEL = "ยกเลิกโดย HR";
// ชื่อสถานะเก่าที่ยังหมายถึง "ก่อนยืนยัน" (ตรงกับ backend)
const LEGACY_PRE_CONFIRM = ["รออนุมัติ", "รอดำเนินการ", "pending"];

// ขั้นตอนอนุมัติตามลำดับ (สีเดียวกับปฏิทินหน้าโอทีของฉัน)
const FLOW = [
  { key: "รอยืนยัน",  label: "รอพนักงานยืนยัน", pill: "bg-orange-50 text-orange-700 border-orange-200", dot: "bg-orange-500",  ring: "ring-orange-300" },
  { key: "รอหัวหน้า", label: "รอหัวหน้าฝ่าย",   pill: "bg-amber-50 text-amber-700 border-amber-200",    dot: "bg-amber-500",   ring: "ring-amber-300" },
  { key: "รอการเงิน", label: "รอฝ่ายการเงิน",   pill: "bg-sky-50 text-sky-700 border-sky-200",          dot: "bg-sky-500",     ring: "ring-sky-300" },
  { key: "รอผอ.",     label: "รอผู้อำนวยการ",    pill: "bg-violet-50 text-violet-700 border-violet-200", dot: "bg-violet-500",  ring: "ring-violet-300" },
  { key: "อนุมัติ",    label: "อนุมัติแล้ว",       pill: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500", ring: "ring-emerald-300" },
];
const FLOW_INDEX = Object.fromEntries(FLOW.map((f, i) => [f.key, i]));
const CANCEL_PILL = "bg-slate-100 text-slate-500 border-slate-200";

const MONTH_TH = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const WEEKDAY_TH = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

// ── ตัวช่วย ──────────────────────────────────────────────
const fmtNum = (n) => Number(n || 0).toLocaleString("th-TH");
const monthLabel = (y, m) => `${MONTH_TH[m - 1]} ${Number(y) + 543}`;

// สถานะชื่อเก่า → 'รอยืนยัน'
const normStatus = (s) => (LEGACY_PRE_CONFIRM.includes(s) ? "รอยืนยัน" : s);
const flowOf = (s) => FLOW[FLOW_INDEX[normStatus(s)]];

// วันที่ของรายการเป็น 'YYYY-MM-DD' — ใช้ work_date จาก backend (กันเลื่อนวันตามโซนเวลา)
//   เผื่อ backend เก่ายังไม่มี work_date → แปลงจาก date_work ตามเวลาเครื่องผู้ใช้
const dayKey = (r) => {
  if (r.work_date) return r.work_date;
  const d = new Date(r.date_work);
  if (isNaN(d)) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// "2026-02-02" → "จ. 2/2/2569"
const formatDayThai = (iso) => {
  if (!iso) return "-";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const wd = WEEKDAY_TH[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd} ${d}/${m}/${y + 543}`;
};

// สถานะของเดือน (ของพนักงาน 1 คน) จากทุกวันที่ยังไม่ถูกยกเลิก
//   ทุกวันอยู่ขั้นเดียวกัน → แสดงขั้นนั้น
//   อยู่หลายขั้นปนกัน → แสดง "ขั้นที่ช้าที่สุด" + บอกว่าปนกัน (เช่น ตีกลับมาบางวัน)
const monthStatusOf = (days) => {
  const counts = {};
  for (const d of days) {
    if (d.status === HR_CANCEL) continue;
    const k = normStatus(d.status);
    counts[k] = (counts[k] || 0) + 1;
  }
  const keys = Object.keys(counts);
  if (keys.length === 0) return { key: HR_CANCEL, mixed: false, counts };
  keys.sort((a, b) => (FLOW_INDEX[a] ?? -1) - (FLOW_INDEX[b] ?? -1));
  return { key: keys[0], mixed: keys.length > 1, counts };
};

// คนนี้มีรายการอยู่ในขั้นที่เลือกไหม (ใช้กรองตามแถบขั้นตอน)
const inStage = (p, stage) => p.days.some((d) =>
  (d.status === HR_CANCEL ? HR_CANCEL : normStatus(d.status)) === stage);

// รวมรายการรายวัน → รายคน
const groupByPerson = (records) => {
  const map = new Map();
  for (const r of records) {
    if (!map.has(r.empId)) {
      map.set(r.empId, {
        empId: r.empId, fullname: r.fullname || "-", hasAccount: !!Number(r.has_account ?? 1),
        days: [], otDays: 0, hours: 0, amount: 0, cancelled: 0,
      });
    }
    const p = map.get(r.empId);
    const day = {
      id: r.id, date: dayKey(r), timeStart: r.time_start, timeEnd: r.time_end, type: r.type,
      hours: Number(r.hours || 0), total: Number(r.total || 0), status: r.status,
      location: r.location, approverName: r.approver_name,
    };
    p.days.push(day);
    if (day.status === HR_CANCEL) {
      p.cancelled++;
    } else {
      p.hours += day.hours;
      p.amount += day.total;
      if (day.hours > 0) p.otDays++;
    }
  }
  const people = [...map.values()];
  for (const p of people) {
    p.days.sort((a, b) => a.date.localeCompare(b.date) || String(a.timeStart).localeCompare(String(b.timeStart)));
    p.monthStatus = monthStatusOf(p.days);
  }
  // เรียงรหัสแบบตัวเลข (1, 2, 10 ไม่ใช่ 1, 10, 2)
  return people.sort((a, b) => String(a.empId).localeCompare(String(b.empId), "th", { numeric: true }));
};

// ── ป้ายสถานะ ─────────────────────────────────────────────
const StatusPill = ({ status }) => {
  const f = flowOf(status);
  const cls = status === HR_CANCEL ? CANCEL_PILL : f?.pill || "bg-slate-50 text-slate-500 border-slate-200";
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border whitespace-nowrap ${cls}`}>
      {f && <span className={`w-1.5 h-1.5 rounded-full ${f.dot}`} />}
      {status === HR_CANCEL ? "ยกเลิกโดย HR" : normStatus(status)}
    </span>
  );
};

const MonthStatusCell = ({ ms }) => {
  if (ms.key === HR_CANCEL) return <StatusPill status={HR_CANCEL} />;
  const detail = Object.entries(ms.counts)
    .sort((a, b) => (FLOW_INDEX[a[0]] ?? -1) - (FLOW_INDEX[b[0]] ?? -1))
    .map(([k, n]) => `${k} ${n} วัน`).join(" · ");
  return (
    <div className="flex flex-col items-start gap-1">
      <StatusPill status={ms.key} />
      {ms.mixed && <span className="text-[11px] text-slate-500" title={detail}>ปนกัน: {detail}</span>}
    </div>
  );
};

// ── หน้าต่างยืนยัน ยกเลิก / คืนค่า ───────────────────────────
const ActionDialog = ({ dialog, onClose, onConfirm, busy }) => {
  const [reason, setReason] = useState("");
  if (!dialog) return null;
  const isCancel = dialog.action === "cancel";
  const { person, day } = dialog;
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={() => !busy && onClose()}
    >
      <motion.div
        className="w-full max-w-md bg-white rounded-3xl shadow-xl p-6"
        initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 10 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-2xl ${isCancel ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"}`}>
              {isCancel ? <XCircle size={22} /> : <RotateCcw size={22} />}
            </div>
            <h3 className="text-lg font-bold text-slate-800">
              {isCancel ? "ยกเลิก OT วันนี้" : "คืนค่ารายการ"}
            </h3>
          </div>
          <button onClick={onClose} disabled={busy} className="p-1 text-slate-400 hover:text-slate-600" aria-label="ปิด">
            <X size={20} />
          </button>
        </div>

        <div className="mt-4 p-3 rounded-xl bg-slate-50 text-sm text-slate-700 space-y-0.5">
          <p><span className="text-slate-400">พนักงาน:</span> {person.empId} {person.fullname}</p>
          <p><span className="text-slate-400">วันที่:</span> {formatDayThai(day.date)} · {day.timeStart || "-"}–{day.timeEnd || "-"}</p>
          <p><span className="text-slate-400">OT:</span> {fmtNum(day.hours)} ชม. · {fmtNum(day.total)} บาท</p>
        </div>

        {isCancel ? (
          <>
            <p className="mt-4 text-sm text-slate-600">
              วันนี้จะไม่ถูกนับเงิน และนำเข้าไฟล์ซ้ำก็จะไม่กลับมา (กด "คืนค่า" ได้ภายหลัง)
            </p>
            <label className="block mt-3 text-sm font-medium text-slate-700">
              เหตุผล <span className="text-slate-400 font-normal">(ไม่บังคับ)</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              maxLength={200}
              placeholder="เช่น ไปราชการนอกสถานที่"
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-rose-100"
            />
          </>
        ) : (
          <p className="mt-4 text-sm text-slate-600">
            รายการจะกลับเป็น <b>"รอยืนยัน"</b> แล้วพนักงานต้องกดยืนยันใหม่
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} disabled={busy}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50">
            ไม่ใช่
          </button>
          <button
            onClick={() => onConfirm(reason.trim())}
            disabled={busy}
            className={`px-4 py-2 rounded-xl text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-60
              ${isCancel ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"}`}
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {isCancel ? "ยืนยันยกเลิก" : "ยืนยันคืนค่า"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

// ── ตารางรายวันของพนักงาน 1 คน (เปิดจาก ▼) ──────────────────
// วันที่ไม่มี OT (0 ชม.) ซ่อนไว้ก่อน — วันที่ HR ยกเลิกแสดงเสมอ
const isQuietDay = (d) => d.hours <= 0 && d.status !== HR_CANCEL;

const PersonDays = ({ person, canEdit, busyId, onAction }) => {
  const [showAll, setShowAll] = useState(false);
  const quietCount = person.days.filter(isQuietDay).length;
  const days = showAll ? person.days : person.days.filter((d) => !isQuietDay(d));
  const cols = canEdit ? 9 : 8;

  return (
    <div className="px-4 md:px-8 py-4 bg-slate-50/70">
      {!person.hasAccount && (
        <p className="mb-3 text-xs text-orange-700 flex items-start gap-1.5">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          รหัสนี้ยังไม่มีบัญชีในระบบ (บัญชีมาจาก SSO ของมหาวิทยาลัย) จึงยังไม่มีใครกด "ยืนยันทั้งเดือน" ได้ — รายการจะค้างที่ "รอยืนยัน"
        </p>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2 text-left font-medium">วันที่</th>
              <th className="px-3 py-2 text-center font-medium">เข้างาน</th>
              <th className="px-3 py-2 text-center font-medium">ออกงาน</th>
              <th className="px-3 py-2 text-center font-medium">ประเภท</th>
              <th className="px-3 py-2 text-center font-medium">OT (ชม.)</th>
              <th className="px-3 py-2 text-right font-medium">ยอดเงิน (฿)</th>
              <th className="px-3 py-2 text-left font-medium">สถานะ</th>
              <th className="px-3 py-2 text-left font-medium">ภาระงาน / หมายเหตุ</th>
              {canEdit && <th className="px-3 py-2 text-center font-medium">จัดการ</th>}
            </tr>
          </thead>
          <tbody>
            {days.length === 0 ? (
              <tr>
                <td colSpan={cols} className="px-3 py-4 text-center text-slate-400">ไม่มีวันที่มี OT ในเดือนนี้</td>
              </tr>
            ) : (
              days.map((d) => {
                const cancelled = d.status === HR_CANCEL;
                const preConfirm = normStatus(d.status) === "รอยืนยัน";
                return (
                  <tr key={d.id} className={`border-t border-slate-100 ${cancelled ? "bg-slate-50 text-slate-400" : d.hours > 0 ? "" : "text-slate-400"}`}>
                    <td className={`px-3 py-2 whitespace-nowrap ${cancelled ? "line-through" : ""}`}>{formatDayThai(d.date)}</td>
                    <td className="px-3 py-2 text-center">{d.timeStart || "-"}</td>
                    <td className="px-3 py-2 text-center">{d.timeEnd || "-"}</td>
                    <td className="px-3 py-2 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-medium whitespace-nowrap
                        ${d.type === "วันหยุด" ? "bg-purple-100 text-purple-700" : "bg-blue-50 text-blue-700"}`}>
                        {d.type || "-"}
                      </span>
                    </td>
                    <td className={`px-3 py-2 text-center ${d.hours > 0 && !cancelled ? "font-semibold text-emerald-700" : ""}`}>
                      {fmtNum(d.hours)}
                    </td>
                    <td className={`px-3 py-2 text-right ${d.total > 0 && !cancelled ? "font-semibold text-slate-800" : ""}`}>
                      {fmtNum(d.total)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusPill status={d.status} />
                      {cancelled && d.approverName && (
                        <span className="block mt-0.5 text-[11px] text-slate-400">โดย {d.approverName}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 max-w-[260px]">
                      <span className="block truncate text-xs text-slate-500" title={d.location || ""}>
                        {d.location || "—"}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="px-3 py-2 text-center">
                        {busyId === d.id ? (
                          <Loader2 className="mx-auto animate-spin text-slate-400" size={18} />
                        ) : cancelled ? (
                          <button onClick={() => onAction("restore", person, d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold">
                            <RotateCcw size={13} /> คืนค่า
                          </button>
                        ) : preConfirm ? (
                          <button onClick={() => onAction("cancel", person, d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold">
                            <XCircle size={13} /> ยกเลิก
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 whitespace-nowrap"
                            title='ส่งอนุมัติแล้ว — ถ้าต้องยกเลิก ให้ผู้อนุมัติ "ตีกลับ" จนเป็น "รอยืนยัน" ก่อน'>
                            <Lock size={12} /> ส่งอนุมัติแล้ว
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {quietCount > 0 && (
        <button type="button" onClick={() => setShowAll(!showAll)}
          className="mt-2 text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline">
          {showAll ? "ซ่อนวันที่ไม่มี OT" : `แสดงวันที่ไม่มี OT (${quietCount} วัน)`}
        </button>
      )}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
export default function MonthlyOTSummary() {
  const { user } = useAuth();
  const canEdit = ["hr", "admin"].includes(user?.role);   // การเงินดูอย่างเดียว

  const [searchParams, setSearchParams] = useSearchParams();
  const year = Number(searchParams.get("year")) || null;
  const month = Number(searchParams.get("month")) || null;

  const [months, setMonths] = useState([]);          // เดือนที่มีข้อมูล (ใหม่ → เก่า)
  const [monthsLoading, setMonthsLoading] = useState(true);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [stageFilter, setStageFilter] = useState("all");   // all | สถานะใน FLOW | ยกเลิกโดย HR
  const [searchTerm, setSearchTerm] = useState("");
  const [openIds, setOpenIds] = useState(() => new Set());
  const [dialog, setDialog] = useState(null);              // { action, person, day }
  const [busyId, setBusyId] = useState(null);

  const selectMonth = useCallback((y, m, replace = false) => {
    setSearchParams({ year: String(y), month: String(m) }, { replace });
  }, [setSearchParams]);

  // 1) โหลดรายการเดือนที่มีข้อมูล
  const loadMonths = useCallback(async () => {
    try {
      const res = await api.get("/ot-records/months");
      setMonths(res.data || []);
      return res.data || [];
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "โหลดรายการเดือนไม่สำเร็จ");
      return [];
    } finally {
      setMonthsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMonths().then((list) => {
      // ไม่ได้ระบุเดือนมาในลิงก์ → เปิดที่เดือนล่าสุดที่มีข้อมูล
      if ((!year || !month) && list.length > 0) selectMonth(list[0].year, list[0].month, true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2) โหลดรายการรายวันของเดือนที่เลือก
  useEffect(() => {
    if (!year || !month) return;
    let ignore = false;
    setLoading(true);
    setErrorMsg("");
    api.get("/ot-records", { params: { month, year } })
      .then((res) => { if (!ignore) setRecords(res.data || []); })
      .catch((err) => {
        if (!ignore) {
          setRecords([]);
          setErrorMsg(err.response?.data?.message || "โหลดข้อมูลไม่สำเร็จ");
        }
      })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [year, month, reloadKey]);

  // เปลี่ยนเดือน → ล้างตัวกรอง/แถวที่เปิดไว้
  useEffect(() => {
    setOpenIds(new Set());
    setStageFilter("all");
  }, [year, month]);

  const people = useMemo(() => groupByPerson(records), [records]);

  // จำนวนคน + ยอดเงิน แยกตามขั้น (ใช้ทำแถบขั้นตอน) — นับ "รายวัน"
  //   คนที่มีหลายขั้นปนกัน (เช่น ยืนยันครึ่งเดือนแรกแล้ว นำเข้าครึ่งหลังทีหลัง) จะถูกนับในทุกขั้นที่มีรายการอยู่
  //   ยอดเงินของแต่ละขั้น = ผลรวมของวันที่อยู่ขั้นนั้นจริง → รวมทุกขั้นได้เท่ากับยอดรวมทั้งเดือน
  const stageStats = useMemo(() => {
    const s = Object.fromEntries([...FLOW.map((f) => f.key), HR_CANCEL].map((k) => [k, { people: new Set(), amount: 0, days: 0 }]));
    for (const p of people) {
      for (const d of p.days) {
        const k = d.status === HR_CANCEL ? HR_CANCEL : normStatus(d.status);
        if (!s[k]) s[k] = { people: new Set(), amount: 0, days: 0 };
        s[k].people.add(p.empId);
        s[k].days++;
        if (k !== HR_CANCEL) s[k].amount += d.total;
      }
    }
    for (const k of Object.keys(s)) s[k].people = s[k].people.size;
    return s;
  }, [people]);

  const visible = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return people.filter((p) =>
      (stageFilter === "all" || inStage(p, stageFilter)) &&
      (!term || String(p.empId).toLowerCase().includes(term) || String(p.fullname).toLowerCase().includes(term))
    );
  }, [people, stageFilter, searchTerm]);

  const sum = (list) => list.reduce(
    (t, p) => ({ otDays: t.otDays + p.otDays, hours: t.hours + p.hours, amount: t.amount + p.amount }),
    { otDays: 0, hours: 0, amount: 0 }
  );
  const totals = useMemo(() => sum(people), [people]);
  const visibleTotals = useMemo(() => sum(visible), [visible]);
  const filtered = stageFilter !== "all" || searchTerm.trim() !== "";
  const noAccount = people.filter((p) => !p.hasAccount).length;

  // dropdown เดือน — ถ้าเดือนในลิงก์ไม่มีข้อมูล ก็ยังให้เห็นในรายการ
  const monthOptions = useMemo(() => {
    const list = [...months];
    if (year && month && !list.some((m) => m.year === year && m.month === month)) {
      list.push({ year, month, people: 0, none: true });
      list.sort((a, b) => b.year - a.year || b.month - a.month);
    }
    return list;
  }, [months, year, month]);
  const curIdx = monthOptions.findIndex((m) => m.year === year && m.month === month);
  const older = curIdx >= 0 ? monthOptions[curIdx + 1] : null;
  const newer = curIdx > 0 ? monthOptions[curIdx - 1] : null;

  const toggle = (empId) => {
    const next = new Set(openIds);
    next.has(empId) ? next.delete(empId) : next.add(empId);
    setOpenIds(next);
  };
  const allOpen = visible.length > 0 && visible.every((p) => openIds.has(p.empId));
  const toggleAll = () => setOpenIds(allOpen ? new Set() : new Set(visible.map((p) => p.empId)));

  // ยกเลิก / คืนค่า รายวัน
  const runAction = async (reason) => {
    const { action, person, day } = dialog;
    setBusyId(day.id);
    try {
      if (action === "cancel") {
        await api.patch(`/ot-records/${day.id}/cancel-by-hr`, { reason });
      } else {
        await api.patch(`/ot-records/${day.id}/restore`);
      }
      setDialog(null);
      setNotice(action === "cancel"
        ? `ยกเลิก OT ของ ${person.fullname} วันที่ ${formatDayThai(day.date)} แล้ว`
        : `คืนค่ารายการของ ${person.fullname} วันที่ ${formatDayThai(day.date)} แล้ว (กลับเป็น "รอยืนยัน")`);
      setReloadKey((k) => k + 1);   // โหลดเดือนนี้ใหม่ (ยอดรวมทุกจุดจะตรงกับฐานข้อมูล)
      loadMonths();
    } catch (err) {
      setDialog(null);
      setErrorMsg(err.response?.data?.message || "ทำรายการไม่สำเร็จ");
      setReloadKey((k) => k + 1);
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  return (
    <PageTransition>
      <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">

        {/* ── หัวหน้า + เลือกเดือน ── */}
        <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div>
              <h2 className="text-2xl font-bold text-gray-800 flex items-center">
                <LayoutList className="mr-3 text-blue-600" size={28} />
                สรุป OT รายเดือน
              </h2>
              <p className="text-gray-500 mt-1 text-sm">
                ภาพรวม OT ทั้งหน่วยงาน 1 คน 1 แถว — กดที่ชื่อเพื่อดูรายวัน
                {!canEdit && " (ดูอย่างเดียว)"}
              </p>
            </div>

            <div className="flex items-center gap-2 w-full lg:w-auto">
              <button onClick={() => older && selectMonth(older.year, older.month)} disabled={!older || loading}
                className="p-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                title="เดือนก่อนหน้า (ที่มีข้อมูล)" aria-label="เดือนก่อนหน้า">
                <ChevronLeft size={18} />
              </button>
              <select
                value={year && month ? `${year}-${month}` : ""}
                onChange={(e) => { const [y, m] = e.target.value.split("-").map(Number); selectMonth(y, m); }}
                disabled={monthsLoading || monthOptions.length === 0}
                className="flex-1 min-w-0 lg:flex-none lg:min-w-[230px] px-3 md:px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold text-gray-700 outline-none focus:ring-2 focus:ring-blue-100"
                aria-label="เลือกเดือน"
              >
                {monthOptions.length === 0 && <option value="">{monthsLoading ? "กำลังโหลด..." : "ยังไม่มีข้อมูล"}</option>}
                {monthOptions.map((m) => (
                  <option key={`${m.year}-${m.month}`} value={`${m.year}-${m.month}`}>
                    {monthLabel(m.year, m.month)} {m.none ? "(ไม่มีข้อมูล)" : `· ${m.people} คน`}
                  </option>
                ))}
              </select>
              <button onClick={() => newer && selectMonth(newer.year, newer.month)} disabled={!newer || loading}
                className="p-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                title="เดือนถัดไป (ที่มีข้อมูล)" aria-label="เดือนถัดไป">
                <ChevronRight size={18} />
              </button>
              <button onClick={() => { setReloadKey((k) => k + 1); loadMonths(); }} disabled={loading}
                className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-500 hover:bg-gray-100 disabled:opacity-40"
                title="โหลดข้อมูลใหม่" aria-label="โหลดข้อมูลใหม่">
                <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          </div>

          {/* ข้อความแจ้ง */}
          <AnimatePresence>
            {errorMsg && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="mt-5 p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-sm text-red-700">
                <XCircle size={18} className="shrink-0 mt-0.5" />
                <span className="flex-1">{errorMsg}</span>
                <button onClick={() => setErrorMsg("")} className="text-red-400 hover:text-red-600" aria-label="ปิด"><X size={16} /></button>
              </motion.div>
            )}
            {notice && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="mt-5 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-700">
                {notice}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── ยังไม่มีข้อมูลเลย ── */}
        {!monthsLoading && months.length === 0 && !errorMsg && (
          <div className="bg-white p-12 rounded-3xl border border-gray-100 text-center">
            <CalendarSearch className="mx-auto text-gray-300 mb-3" size={48} />
            <p className="font-semibold text-gray-600">ยังไม่มีข้อมูล OT ในระบบ</p>
            <p className="text-sm text-gray-400 mt-1">นำเข้าไฟล์สแกนนิ้วที่เมนู "นำเข้า Excel" ก่อน แล้วกลับมาดูหน้านี้</p>
          </div>
        )}

        {year && month && (months.length > 0 || records.length > 0) && (
          <>
            {/* ── การ์ดยอดรวมทั้งหน่วยงาน (ไม่นับวันที่ HR ยกเลิก) ── */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { icon: Users, label: "พนักงาน", value: people.length, unit: "คน", cls: "bg-blue-50 border-blue-100 text-blue-700" },
                { icon: CalendarCheck, label: "วันที่มี OT", value: totals.otDays, unit: "วัน", cls: "bg-emerald-50 border-emerald-100 text-emerald-700" },
                { icon: Clock, label: "รวม OT", value: totals.hours, unit: "ชั่วโมง", cls: "bg-indigo-50 border-indigo-100 text-indigo-700" },
                { icon: Wallet, label: "รวมยอดเงิน", value: totals.amount, unit: "บาท", cls: "bg-amber-50 border-amber-100 text-amber-700" },
              ].map((c) => {
                const Icon = c.icon;
                return (
                  <div key={c.label} className={`rounded-2xl p-4 text-center border ${c.cls}`}>
                    <p className="text-sm font-medium flex items-center justify-center gap-1.5 opacity-80"><Icon size={15} /> {c.label}</p>
                    <p className="text-3xl font-bold mt-1">{loading ? "…" : fmtNum(c.value)}</p>
                    <p className="text-xs opacity-70">{c.unit}</p>
                  </div>
                );
              })}
            </div>

            {/* ── แถบขั้นตอนอนุมัติ (กดเพื่อกรอง) ── */}
            <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 mb-3">
                <p className="text-sm font-semibold text-gray-700">ขั้นตอนอนุมัติของเดือน {monthLabel(year, month)}</p>
                <p className="text-xs text-gray-400 flex items-center gap-1"><Info size={13} /> กดที่ขั้นเพื่อดูเฉพาะคนในขั้นนั้น</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-nowrap items-stretch gap-2">
                <button onClick={() => setStageFilter("all")}
                  className={`px-4 py-3 rounded-2xl border text-left transition min-w-[92px]
                    ${stageFilter === "all" ? "bg-slate-800 border-slate-800 text-white" : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                  <p className="text-xs opacity-80">ทั้งหมด</p>
                  <p className="text-lg font-bold">{people.length} <span className="text-xs font-normal">คน</span></p>
                </button>
                {FLOW.map((f, i) => {
                  const st = stageStats[f.key];
                  const active = stageFilter === f.key;
                  return (
                    <div key={f.key} className="flex items-center gap-2 lg:flex-1 lg:min-w-[140px]">
                      {i > 0 && <ArrowRight size={16} className="text-gray-300 shrink-0 hidden lg:block" />}
                      <button onClick={() => setStageFilter(active ? "all" : f.key)}
                        className={`flex-1 px-4 py-3 rounded-2xl border text-left transition
                          ${active ? `${f.pill} ring-2 ${f.ring}` : st.people > 0 ? `${f.pill} hover:brightness-95` : "bg-white border-gray-200 text-gray-400 hover:bg-gray-50"}`}>
                        <p className="text-xs flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${st.people > 0 ? f.dot : "bg-gray-300"}`} />
                          {f.label}
                        </p>
                        <p className="text-lg font-bold">{st.people} <span className="text-xs font-normal">คน</span></p>
                        <p className="text-[11px] opacity-80">{fmtNum(st.amount)} บาท</p>
                      </button>
                    </div>
                  );
                })}
              </div>
              {stageStats[HR_CANCEL].days > 0 && (
                <button onClick={() => setStageFilter(stageFilter === HR_CANCEL ? "all" : HR_CANCEL)}
                  className={`mt-3 text-xs px-3 py-1.5 rounded-lg border ${stageFilter === HR_CANCEL ? "bg-slate-200 border-slate-300 ring-2 ring-slate-300" : "bg-slate-50 border-slate-200 hover:bg-slate-100"} text-slate-600`}>
                  HR ยกเลิกไว้ {stageStats[HR_CANCEL].days} วัน ({stageStats[HR_CANCEL].people} คน) — ไม่นับเงิน
                </button>
              )}
              <p className="mt-3 text-xs text-gray-400">
                ตัวเลขในแต่ละขั้น = จำนวนคนที่มีรายการอยู่ในขั้นนั้น (คนเดียวอาจอยู่หลายขั้น ถ้ามีบางวันถูกตีกลับหรือนำเข้าเพิ่มทีหลัง)
              </p>
            </div>

            {/* ── ตารางรายคน ── */}
            <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-100 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-lg font-bold text-gray-800">
                    รายคน {filtered && <span className="text-sm font-normal text-gray-400">(แสดง {visible.length} จาก {people.length} คน)</span>}
                  </h3>
                  <p className="text-sm text-gray-500 mt-0.5">
                    กดที่ชื่อเพื่อดูรายวัน · วันที่ไม่มี OT ซ่อนไว้ก่อน
                    {noAccount > 0 && <span className="text-orange-600"> · ยังไม่มีบัญชี {noAccount} คน</span>}
                  </p>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1 md:flex-none">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" size={16} />
                    <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="ค้นหาชื่อ / รหัส"
                      className="pl-9 pr-3 py-2 w-full md:w-48 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-100" />
                  </div>
                  {visible.length > 0 && (
                    <button onClick={toggleAll}
                      className="px-4 py-2 border border-gray-300 rounded-xl text-gray-600 hover:bg-gray-50 font-medium text-sm whitespace-nowrap">
                      {allOpen ? "ปิดทั้งหมด" : "เปิดดูทุกคน"}
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto border border-gray-200 rounded-2xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b text-sm text-gray-600">
                      <th className="p-4 w-10"></th>
                      <th className="p-4 font-semibold whitespace-nowrap">รหัสพนักงาน</th>
                      <th className="p-4 font-semibold whitespace-nowrap">ชื่อ-นามสกุล</th>
                      <th className="p-4 font-semibold text-center whitespace-nowrap">วันที่มี OT</th>
                      <th className="p-4 font-semibold text-center whitespace-nowrap">OT (ชม.)</th>
                      <th className="p-4 font-semibold text-right whitespace-nowrap">ยอดเงิน (฿)</th>
                      <th className="p-4 font-semibold whitespace-nowrap">สถานะของเดือน</th>
                      <th className="p-4 font-semibold whitespace-nowrap">หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={8} className="p-12 text-center">
                        <Loader2 className="mx-auto animate-spin text-blue-500" size={30} />
                        <p className="text-sm text-gray-400 mt-2">กำลังโหลดข้อมูล...</p>
                      </td></tr>
                    ) : visible.length === 0 ? (
                      <tr><td colSpan={8} className="p-10 text-center text-gray-400">
                        {people.length === 0 ? `ไม่มีข้อมูล OT ในเดือน ${monthLabel(year, month)}` : "ไม่พบพนักงานตามตัวกรอง"}
                      </td></tr>
                    ) : (
                      visible.map((p) => {
                        const open = openIds.has(p.empId);
                        return [
                          <tr key={p.empId} onClick={() => toggle(p.empId)}
                            className={`border-b cursor-pointer transition ${open ? "bg-blue-50/60" : "hover:bg-gray-50"}`}>
                            <td className="p-4 text-gray-400">{open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}</td>
                            <td className="p-4 text-sm font-semibold text-gray-800">{p.empId}</td>
                            <td className="p-4 text-sm text-gray-700">{p.fullname}</td>
                            <td className="p-4 text-sm text-center text-gray-700">{fmtNum(p.otDays)}</td>
                            <td className="p-4 text-sm text-center">
                              <span className={`px-2 py-1 rounded-md font-bold text-xs ${p.hours > 0 ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                                {fmtNum(p.hours)} ชม.
                              </span>
                            </td>
                            <td className="p-4 text-sm text-right font-semibold text-gray-800">{fmtNum(p.amount)}</td>
                            <td className="p-4"><MonthStatusCell ms={p.monthStatus} /></td>
                            <td className="p-4">
                              <div className="flex flex-wrap gap-1">
                                {!p.hasAccount && (
                                  <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-orange-100 text-orange-700 whitespace-nowrap">ยังไม่มีบัญชี</span>
                                )}
                                {p.cancelled > 0 && (
                                  <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-200 text-slate-600 whitespace-nowrap">HR ยกเลิก {p.cancelled} วัน</span>
                                )}
                                {p.hasAccount && p.cancelled === 0 && <span className="text-xs text-gray-300">—</span>}
                              </div>
                            </td>
                          </tr>,
                          open && (
                            <tr key={`${p.empId}-days`} className="border-b">
                              <td colSpan={8} className="p-0">
                                <PersonDays person={p} canEdit={canEdit} busyId={busyId}
                                  onAction={(action, person, day) => setDialog({ action, person, day })} />
                              </td>
                            </tr>
                          ),
                        ];
                      })
                    )}
                  </tbody>
                  {!loading && visible.length > 0 && (
                    <tfoot>
                      <tr className="bg-gray-50 border-t-2 text-sm font-bold text-gray-800">
                        <td className="p-4"></td>
                        <td className="p-4" colSpan={2}>
                          {filtered ? `รวมที่แสดง ${fmtNum(visible.length)} คน` : `รวมทั้งหน่วยงาน ${fmtNum(people.length)} คน`}
                        </td>
                        <td className="p-4 text-center">{fmtNum(visibleTotals.otDays)}</td>
                        <td className="p-4 text-center">{fmtNum(visibleTotals.hours)} ชม.</td>
                        <td className="p-4 text-right">{fmtNum(visibleTotals.amount)}</td>
                        <td className="p-4" colSpan={2}></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
              <p className="mt-3 text-xs text-gray-400">
                ยอดเงินคิดจากทุกวันที่ยังไม่ถูกยกเลิก (รวมวันที่ยังไม่อนุมัติ) — ยอดที่เบิกจ่ายจริงดูที่เมนู "การเงิน" (เฉพาะที่ ผอ. อนุมัติแล้ว)
              </p>
            </div>
          </>
        )}
      </div>

      {/* หน้าต่างยืนยัน — วางที่ body (createPortal) กันตำแหน่งเพี้ยนเพราะ animation ของ PageTransition */}
      {createPortal(
        <AnimatePresence>
          {dialog && (
            <ActionDialog key={`${dialog.action}-${dialog.day.id}`} dialog={dialog} busy={busyId !== null}
              onClose={() => setDialog(null)} onConfirm={runAction} />
          )}
        </AnimatePresence>,
        document.body
      )}
    </PageTransition>
  );
}
