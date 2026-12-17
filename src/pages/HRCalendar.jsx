// ไฟล์: src/pages/HRCalendar.jsx
// [ปฏิทิน HR] หน้า "ปฏิทิน HR" สำหรับ HR / ผอ. (ข้อติอาจารย์ "HR แก้ปฏิทินไม่ได้" — 15 ธ.ค. 69)
//   รวม 2 เรื่องไว้ในปฏิทินเดียว (แทนหน้า "กิจกรรมพิเศษ" เดิม — /special-events เด้งมาหน้านี้):
//   (ก) วันหยุด / วันทำงานพิเศษของทั้งหน่วยงาน  → ตาราง org_holidays (API /holidays)
//       บันทึก/แก้/ลบแล้ว backend คิด OT ของวันนั้นใหม่ให้อัตโนมัติ (เฉพาะรายการที่ยัง 'รอยืนยัน')
//   (ข) กิจกรรมพิเศษรายคน (ไปอบรม/รับปริญญา ฯลฯ) → ตาราง special_events (API /events)
//       เพิ่มแล้ว OT วันนั้นที่นำเข้าไว้ถูกยกเลิกอัตโนมัติ / ลบแล้วคืนค่าให้
import { useEffect, useMemo, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  CalendarDays, ChevronLeft, ChevronRight, Plus, X, Trash2, Check, Loader2,
  Search, Info, AlertTriangle, Pencil, RefreshCw, Briefcase, PartyPopper, Users, CheckCircle,
} from "lucide-react";
import PageTransition from "../components/PageTransition";
import api from "../utils/api";
import { loadHolidays } from "../utils/holidays";

const MONTH_TH = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const WEEKDAY_FULL = ["วันอาทิตย์", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัสบดี", "วันศุกร์", "วันเสาร์"];
const pad2 = (n) => String(n).padStart(2, "0");
const isoOf = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;
const dayLabel = (y, m, d) => `${WEEKDAY_FULL[new Date(y, m - 1, d).getDay()]} ${d} ${MONTH_TH[m - 1]} ${y + 543}`;

// วันของกิจกรรม — ใช้ event_day ('YYYY-MM-DD') จาก backend ถ้ามี (กันวันเลื่อนตามโซนเวลา)
const eventDay = (e) => {
  if (e.event_day) return e.event_day;
  const d = new Date(e.event_date);
  return isoOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
};

// ── กล่องผลลัพธ์ (ข้อความจาก backend อาจยาว + มีคำเตือน) ──
const ResultBox = ({ result, onClose }) => {
  if (!result) return null;
  const warn = result.type === "error" || String(result.text).includes("⚠️");
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className={`p-3 rounded-xl border flex items-start gap-2 text-sm
        ${result.type === "error" ? "bg-red-50 border-red-200 text-red-700"
          : warn ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-emerald-50 border-emerald-200 text-emerald-700"}`}>
      {result.type === "error" || warn ? <AlertTriangle size={18} className="shrink-0 mt-0.5" /> : <CheckCircle size={18} className="shrink-0 mt-0.5" />}
      <span className="flex-1">{result.text}</span>
      <button onClick={onClose} className="opacity-60 hover:opacity-100" aria-label="ปิด"><X size={16} /></button>
    </motion.div>
  );
};

// ── หน้าต่างเพิ่มกิจกรรมพิเศษ (หลายคน + ช่วงวันที่) ──
const EventModal = ({ open, presetDate, onClose, onSaved }) => {
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [form, setForm] = useState({ empIds: [], date_start: "", date_end: "", event_name: "" });
  const [term, setTerm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setForm({ empIds: [], date_start: presetDate || "", date_end: presetDate || "", event_name: "" });
    setTerm("");
    setError("");
    setLoadingUsers(true);
    api.get("/events/users")
      .then((res) => setUsers(res.data || []))
      .catch(() => setError("โหลดรายชื่อพนักงานไม่สำเร็จ"))
      .finally(() => setLoadingUsers(false));
  }, [open, presetDate]);

  if (!open) return null;
  const shown = users.filter((u) => {
    const t = term.trim().toLowerCase();
    return !t || String(u.empId).toLowerCase().includes(t) || String(u.fullname || "").toLowerCase().includes(t);
  });
  const toggle = (empId) => setForm((f) => ({
    ...f, empIds: f.empIds.includes(empId) ? f.empIds.filter((e) => e !== empId) : [...f.empIds, empId],
  }));

  const save = async () => {
    if (!form.event_name.trim()) return setError("กรุณาระบุชื่อกิจกรรม");
    if (!form.date_start) return setError("กรุณาเลือกวันที่");
    if (form.empIds.length === 0) return setError("กรุณาเลือกพนักงานอย่างน้อย 1 คน");
    setSaving(true);
    setError("");
    try {
      const res = await api.post("/events", { ...form, date_end: form.date_end || form.date_start });
      onSaved(res.data?.message || "เพิ่มกิจกรรมพิเศษแล้ว");
    } catch (err) {
      setError(err.response?.data?.message || "เพิ่มกิจกรรมไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4"
      onClick={() => !saving && onClose()}>
      <motion.div initial={{ scale: 0.95, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 16 }}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <PartyPopper size={22} className="text-rose-500" /> เพิ่มกิจกรรมพิเศษรายคน
          </h3>
          <button onClick={onClose} disabled={saving} className="text-slate-400 hover:text-slate-600 p-1" aria-label="ปิด"><X size={22} /></button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 flex gap-2">
            <Info size={14} className="shrink-0 mt-0.5 text-slate-400" />
            วันที่มีกิจกรรมพิเศษจะไม่คิด OT — ถ้านำเข้าไฟล์ไว้แล้ว ระบบยกเลิก OT วันนั้นให้อัตโนมัติ (เฉพาะรายการที่ยัง "รอยืนยัน") และถ้าลบกิจกรรมทีหลัง ระบบคืนค่าให้
          </p>
          <div>
            <label className="text-xs font-bold text-slate-500 mb-1.5 block">ชื่อกิจกรรม</label>
            <input type="text" value={form.event_name} maxLength={200}
              onChange={(e) => setForm({ ...form, event_name: e.target.value })}
              placeholder="เช่น งานพระราชทานปริญญาบัตร, อบรมเชิงปฏิบัติการ"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-100" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-500 mb-1.5 block">วันที่เริ่ม</label>
              <input type="date" value={form.date_start}
                onChange={(e) => setForm({ ...form, date_start: e.target.value, date_end: form.date_end && form.date_end >= e.target.value ? form.date_end : e.target.value })}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-100" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 mb-1.5 block">ถึงวันที่ (เลือกช่วงได้)</label>
              <input type="date" value={form.date_end} min={form.date_start || undefined}
                onChange={(e) => setForm({ ...form, date_end: e.target.value })}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-100" />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2 gap-3">
              <label className="text-xs font-bold text-slate-500">เลือกพนักงาน</label>
              <span className="text-[11px] text-rose-600 font-bold">เลือกแล้ว {form.empIds.length} คน</span>
            </div>
            <div className="relative mb-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={15} />
              <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="ค้นหาชื่อ / รหัส"
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-100" />
            </div>
            <div className="border border-slate-200 rounded-xl max-h-56 overflow-y-auto divide-y divide-slate-50">
              {loadingUsers ? (
                <p className="text-center text-xs text-slate-400 py-6"><Loader2 className="inline animate-spin mr-2" size={14} />กำลังโหลด...</p>
              ) : shown.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-6">ไม่พบพนักงาน</p>
              ) : shown.map((u) => {
                const checked = form.empIds.includes(u.empId);
                return (
                  <button key={u.empId} type="button" onClick={() => toggle(u.empId)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${checked ? "bg-rose-50" : "hover:bg-slate-50"}`}>
                    <span className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ${checked ? "bg-rose-500 border-rose-500" : "border-slate-300"}`}>
                      {checked && <Check size={14} className="text-white" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-slate-700 truncate">{u.fullname || "-"}</span>
                      <span className="block text-[11px] text-slate-400">{u.empId}</span>
                    </span>
                    {!Number(u.has_account ?? 1) && (
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-orange-100 text-orange-700 whitespace-nowrap">ยังไม่มีบัญชี</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          {error && <p className="text-sm text-red-600 flex items-center gap-1.5"><AlertTriangle size={15} /> {error}</p>}
        </div>

        <div className="flex gap-3 p-6 border-t border-slate-100">
          <button onClick={onClose} disabled={saving}
            className="flex-1 py-3 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-50 disabled:opacity-50">ยกเลิก</button>
          <button onClick={save} disabled={saving}
            className="flex-1 py-3 rounded-xl bg-rose-500 text-white font-semibold text-sm hover:bg-rose-600 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <><Loader2 size={16} className="animate-spin" /> กำลังบันทึก...</> : <><Check size={16} /> บันทึก</>}
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
};

// ═══════════════════════════════════════════════════════════
export default function HRCalendar() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState(now.getDate());

  const [holidays, setHolidays] = useState([]);      // ของทั้งปีที่แสดง [{ id, date, name, kind }]
  const [source, setSource] = useState("db");        // 'code' = ยังไม่ได้สร้างตาราง (แก้ไม่ได้)
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);         // { type: 'ok' | 'error', text }
  const [busy, setBusy] = useState(false);

  const [editing, setEditing] = useState(false);      // ฟอร์มวันหยุดของวันที่เลือก
  const [hForm, setHForm] = useState({ name: "", kind: "holiday" });
  const [eventModal, setEventModal] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [h, e] = await Promise.all([
        api.get("/holidays", { params: { year } }),
        api.get("/events", { params: { month, year } }),
      ]);
      setHolidays(h.data?.holidays || []);
      setSource(h.data?.source || "db");
      setEvents(e.data || []);
    } catch (err) {
      setResult({ type: "error", text: err.response?.data?.message || "โหลดข้อมูลปฏิทินไม่สำเร็จ" });
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => { load(); }, [load]);

  const holidayByDate = useMemo(() => new Map(holidays.map((h) => [h.date, h])), [holidays]);
  const eventsByDate = useMemo(() => {
    const m = new Map();
    for (const e of events) {
      const k = eventDay(e);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(e);
    }
    return m;
  }, [events]);

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDay = new Date(year, month - 1, 1).getDay();
  const cells = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const monthHolidays = holidays.filter((h) => h.date.startsWith(`${year}-${pad2(month)}-`));
  const isToday = (d) => d === now.getDate() && month === now.getMonth() + 1 && year === now.getFullYear();

  const sel = selectedDay && selectedDay <= daysInMonth ? selectedDay : null;
  const selIso = sel ? isoOf(year, month, sel) : null;
  const selWeekend = sel ? [0, 6].includes(new Date(year, month - 1, sel).getDay()) : false;
  const selHoliday = selIso ? holidayByDate.get(selIso) : null;
  const selEvents = selIso ? eventsByDate.get(selIso) || [] : [];
  const readOnly = source !== "db";

  // เลือกวันใหม่ → ปิดฟอร์มแก้ไข
  useEffect(() => { setEditing(false); }, [selIso]);

  const goMonth = (delta) => {
    let m = month + delta, y = year;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    setMonth(m); setYear(y); setSelectedDay(null);
  };

  const afterChange = (text) => {
    setResult({ type: "ok", text });
    loadHolidays(true);    // ให้ปฏิทินหน้าอื่น (โอทีของฉัน ฯลฯ) เห็นวันหยุดใหม่ทันที
    load();
  };

  const startEdit = () => {
    setHForm(selHoliday ? { name: selHoliday.name, kind: selHoliday.kind } : { name: "", kind: selWeekend ? "workday" : "holiday" });
    setEditing(true);
  };

  const saveHoliday = async () => {
    if (!hForm.name.trim()) return setResult({ type: "error", text: "กรุณาระบุชื่อวัน" });
    setBusy(true);
    try {
      const res = selHoliday
        ? await api.put(`/holidays/${selHoliday.id}`, { name: hForm.name.trim(), kind: hForm.kind })
        : await api.post("/holidays", { date: selIso, name: hForm.name.trim(), kind: hForm.kind });
      setEditing(false);
      afterChange(res.data?.message || "บันทึกแล้ว");
    } catch (err) {
      setResult({ type: "error", text: err.response?.data?.message || "บันทึกไม่สำเร็จ" });
    } finally {
      setBusy(false);
    }
  };

  const deleteHoliday = async () => {
    if (!selHoliday) return;
    if (!window.confirm(`ลบ "${selHoliday.name}" ออกจากปฏิทินใช่ไหม?\nระบบจะคิด OT ของวันนี้ใหม่ให้อัตโนมัติ`)) return;
    setBusy(true);
    try {
      const res = await api.delete(`/holidays/${selHoliday.id}`);
      afterChange(res.data?.message || "ลบแล้ว");
    } catch (err) {
      setResult({ type: "error", text: err.response?.data?.message || "ลบไม่สำเร็จ" });
    } finally {
      setBusy(false);
    }
  };

  const recalc = async () => {
    setBusy(true);
    try {
      const res = await api.post("/holidays/recalc", { date: selIso });
      setResult({ type: "ok", text: res.data?.message || "คิดใหม่แล้ว" });
    } catch (err) {
      setResult({ type: "error", text: err.response?.data?.message || "คิด OT ใหม่ไม่สำเร็จ" });
    } finally {
      setBusy(false);
    }
  };

  const deleteEvent = async (ev) => {
    if (!window.confirm(`ลบกิจกรรม "${ev.event_name}" ของ ${ev.fullname || ev.empId} ใช่ไหม?\nถ้ามี OT วันนั้นที่ถูกยกเลิกเพราะกิจกรรมนี้ ระบบจะคืนค่าให้`)) return;
    setBusy(true);
    try {
      const res = await api.delete(`/events/${ev.id}`);
      afterChange(res.data?.message || "ลบกิจกรรมแล้ว");
    } catch (err) {
      setResult({ type: "error", text: err.response?.data?.message || "ลบกิจกรรมไม่สำเร็จ" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageTransition>
      <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">

        {/* ── หัวหน้า ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white p-5 rounded-3xl border border-slate-200 shadow-sm gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
              <CalendarDays size={26} className="text-blue-600" /> ปฏิทิน HR
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              วันหยุด / วันทำงานพิเศษของหน่วยงาน และกิจกรรมพิเศษรายคน — กดที่วันในปฏิทินเพื่อจัดการ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setEventModal(true)}
              className="whitespace-nowrap flex items-center gap-2 bg-rose-500 text-white px-4 py-2.5 rounded-xl font-semibold text-sm hover:bg-rose-600 shadow-sm">
              <Plus size={18} /> เพิ่มกิจกรรมพิเศษ
            </button>
            <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl p-1">
              <button onClick={() => goMonth(-1)} className="p-1.5 hover:bg-white rounded-lg text-slate-500" aria-label="เดือนก่อน"><ChevronLeft size={18} /></button>
              <span className="text-sm font-semibold text-slate-700 min-w-[140px] text-center">{MONTH_TH[month - 1]} {year + 543}</span>
              <button onClick={() => goMonth(1)} className="p-1.5 hover:bg-white rounded-lg text-slate-500" aria-label="เดือนถัดไป"><ChevronRight size={18} /></button>
            </div>
          </div>
        </div>

        {readOnly && (
          <div className="p-3 rounded-xl border bg-amber-50 border-amber-200 text-amber-800 text-sm flex gap-2">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            ยังไม่ได้สร้างตารางวันหยุดในฐานข้อมูล — ตอนนี้แสดงวันหยุดชุดเดิมในโค้ด และยังแก้ไขไม่ได้ (ให้รันไฟล์ migrations/2569-12-15_add_org_holidays.sql ก่อน) ส่วนกิจกรรมพิเศษใช้ได้ตามปกติ
          </div>
        )}
        <AnimatePresence>{result && <ResultBox result={result} onClose={() => setResult(null)} />}</AnimatePresence>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* ── ปฏิทิน ── */}
          <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="bg-rose-50 rounded-2xl p-3 border border-rose-100 text-center">
                <p className="text-xs text-rose-600 font-medium">วันหยุดเดือนนี้</p>
                <p className="text-xl font-bold text-rose-700">{monthHolidays.filter((h) => h.kind === "holiday").length} <span className="text-xs font-normal">วัน</span></p>
              </div>
              <div className="bg-sky-50 rounded-2xl p-3 border border-sky-100 text-center">
                <p className="text-xs text-sky-600 font-medium">วันทำงานพิเศษ</p>
                <p className="text-xl font-bold text-sky-700">{monthHolidays.filter((h) => h.kind === "workday").length} <span className="text-xs font-normal">วัน</span></p>
              </div>
              <div className="bg-violet-50 rounded-2xl p-3 border border-violet-100 text-center">
                <p className="text-xs text-violet-600 font-medium">กิจกรรมพิเศษ</p>
                <p className="text-xl font-bold text-violet-700">{new Set(events.map((e) => e.empId)).size} <span className="text-xs font-normal">คน · {events.length} วัน-คน</span></p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 mb-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-100 border border-rose-200" /> วันหยุดของหน่วยงาน</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-sky-100 border border-sky-200" /> วันทำงานพิเศษ (คิด OT แบบวันธรรมดา)</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-slate-100 border border-slate-200" /> เสาร์-อาทิตย์</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-violet-500" /> กิจกรรมพิเศษรายคน</span>
            </div>

            <div className="grid grid-cols-7 gap-1 mb-1">
              {["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"].map((d, i) => (
                <div key={d} className={`text-center text-xs font-semibold py-1 ${i === 0 || i === 6 ? "text-rose-400" : "text-slate-400"}`}>{d}</div>
              ))}
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-24 text-slate-400"><Loader2 className="w-6 h-6 animate-spin mr-3" /> กำลังโหลด...</div>
            ) : (
              <div className="grid grid-cols-7 gap-1">
                {cells.map((d, idx) => {
                  if (!d) return <div key={idx} />;
                  const iso = isoOf(year, month, d);
                  const h = holidayByDate.get(iso);
                  const evs = eventsByDate.get(iso) || [];
                  const weekend = [0, 6].includes(new Date(year, month - 1, d).getDay());
                  const selected = d === sel;
                  const tone = h?.kind === "holiday" ? "bg-rose-50 border-rose-100"
                    : h?.kind === "workday" ? "bg-sky-50 border-sky-100"
                      : weekend ? "bg-slate-50 border-slate-100" : "bg-white border-slate-100";
                  return (
                    <button key={idx} type="button" onClick={() => setSelectedDay(d)}
                      className={`min-h-24 p-1.5 rounded-xl border-2 text-left flex flex-col transition-all hover:border-blue-300
                        ${tone} ${selected ? "!border-blue-500 ring-2 ring-blue-100" : ""} ${isToday(d) && !selected ? "!border-blue-200" : ""}`}>
                      <span className={`text-xs font-bold ${isToday(d) ? "text-blue-600" : h?.kind === "holiday" || (weekend && h?.kind !== "workday") ? "text-rose-500" : "text-slate-600"}`}>{d}</span>
                      {h && (
                        <span className={`mt-0.5 text-[10px] leading-tight font-medium line-clamp-2 ${h.kind === "holiday" ? "text-rose-600" : "text-sky-700"}`} title={h.name}>
                          {h.kind === "workday" ? "ทำงาน: " : ""}{h.name}
                        </span>
                      )}
                      {evs.length > 0 && (
                        <span className="mt-auto pt-1 text-[10px] text-violet-700 font-medium flex items-center gap-1" title={evs.map((e) => `${e.fullname || e.empId}: ${e.event_name}`).join("\n")}>
                          <span className="w-1.5 h-1.5 rounded-full bg-violet-500 shrink-0" />
                          <span className="truncate">{evs.length === 1 ? (evs[0].fullname || evs[0].empId) : `${evs.length} คน`}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── แผงจัดการวันที่เลือก ── */}
          <div className="lg:col-span-4 space-y-4">
            {!sel ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-slate-400 text-sm shadow-sm">
                <CalendarDays className="mx-auto mb-2 text-slate-300" size={36} /> กดที่วันในปฏิทินเพื่อจัดการ
              </div>
            ) : (
              <>
                <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
                  <p className="text-xs text-slate-400">วันที่เลือก</p>
                  <h3 className="text-lg font-bold text-slate-800">{dayLabel(year, month, sel)}</h3>
                  <p className="text-sm mt-1">
                    {selHoliday?.kind === "holiday" ? <span className="text-rose-600 font-medium">วันหยุด — คิด OT แบบวันหยุด</span>
                      : selHoliday?.kind === "workday" ? <span className="text-sky-700 font-medium">วันทำงานพิเศษ — คิด OT แบบวันธรรมดา (นับจาก 17:00)</span>
                        : selWeekend ? <span className="text-slate-500">วันเสาร์-อาทิตย์ — คิด OT แบบวันหยุด</span>
                          : <span className="text-slate-500">วันทำงานปกติ — คิด OT แบบวันธรรมดา</span>}
                  </p>
                </div>

                {/* (ก) วันหยุด / วันทำงานพิเศษ */}
                <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-bold text-slate-700 text-sm flex items-center gap-2"><Briefcase size={16} className="text-blue-500" /> วันหยุดของหน่วยงาน</h4>
                    {!readOnly && !editing && (
                      selHoliday ? (
                        <div className="flex gap-1">
                          <button onClick={startEdit} disabled={busy} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100" title="แก้ไข" aria-label="แก้ไข"><Pencil size={15} /></button>
                          <button onClick={deleteHoliday} disabled={busy} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50" title="ลบ" aria-label="ลบวันหยุด"><Trash2 size={15} /></button>
                        </div>
                      ) : (
                        <button onClick={startEdit} className="text-xs font-semibold text-blue-600 hover:bg-blue-50 px-2 py-1 rounded-lg flex items-center gap-1">
                          <Plus size={14} /> {selWeekend ? "ตั้งเป็นวันทำงานพิเศษ / วันหยุด" : "ตั้งเป็นวันหยุด"}
                        </button>
                      )
                    )}
                  </div>

                  {editing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { k: "holiday", label: "วันหยุด", desc: "คิด OT แบบวันหยุด", ok: true },
                          { k: "workday", label: "วันทำงานพิเศษ", desc: "เฉพาะเสาร์-อาทิตย์", ok: selWeekend },
                        ].map((o) => (
                          <button key={o.k} type="button" disabled={!o.ok} onClick={() => setHForm({ ...hForm, kind: o.k })}
                            className={`p-2.5 rounded-xl border-2 text-left text-sm disabled:opacity-40 disabled:cursor-not-allowed
                              ${hForm.kind === o.k ? (o.k === "holiday" ? "border-rose-400 bg-rose-50" : "border-sky-400 bg-sky-50") : "border-slate-200"}`}>
                            <span className="block font-semibold text-slate-700">{o.label}</span>
                            <span className="block text-[11px] text-slate-500">{o.desc}</span>
                          </button>
                        ))}
                      </div>
                      <input value={hForm.name} onChange={(e) => setHForm({ ...hForm, name: e.target.value })} maxLength={150}
                        placeholder={hForm.kind === "holiday" ? "เช่น วันหยุดพิเศษตามมติ ครม." : "เช่น ทำงานชดเชยวันหยุด"}
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-100" />
                      <p className="text-[11px] text-slate-400">บันทึกแล้ว ระบบคิด OT ของวันนี้ใหม่ให้อัตโนมัติ (เฉพาะรายการที่ยัง "รอยืนยัน")</p>
                      <div className="flex gap-2">
                        <button onClick={() => setEditing(false)} disabled={busy} className="flex-1 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm hover:bg-slate-50">ยกเลิก</button>
                        <button onClick={saveHoliday} disabled={busy} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 flex items-center justify-center gap-1.5 disabled:opacity-60">
                          {busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} บันทึก
                        </button>
                      </div>
                    </div>
                  ) : selHoliday ? (
                    <div className={`p-3 rounded-xl border ${selHoliday.kind === "holiday" ? "bg-rose-50 border-rose-100" : "bg-sky-50 border-sky-100"}`}>
                      <p className={`text-xs font-semibold ${selHoliday.kind === "holiday" ? "text-rose-600" : "text-sky-700"}`}>
                        {selHoliday.kind === "holiday" ? "วันหยุด" : "วันทำงานพิเศษ"}
                      </p>
                      <p className="text-sm font-medium text-slate-700">{selHoliday.name}</p>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400">ไม่มี</p>
                  )}

                  {!readOnly && !editing && (
                    <button onClick={recalc} disabled={busy}
                      className="mt-3 text-[11px] text-slate-500 hover:text-blue-600 flex items-center gap-1" title='ใช้หลังผู้อนุมัติตีกลับรายการที่ล็อกไว้เป็น "รอยืนยัน"'>
                      <RefreshCw size={12} className={busy ? "animate-spin" : ""} /> คิด OT วันนี้ใหม่
                    </button>
                  )}
                </div>

                {/* (ข) กิจกรรมพิเศษรายคน */}
                <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-bold text-slate-700 text-sm flex items-center gap-2"><Users size={16} className="text-violet-500" /> กิจกรรมพิเศษรายคน ({selEvents.length})</h4>
                    <button onClick={() => setEventModal(true)} className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg flex items-center gap-1">
                      <Plus size={14} /> เพิ่ม
                    </button>
                  </div>
                  {selEvents.length === 0 ? (
                    <p className="text-sm text-slate-400">ไม่มีกิจกรรมพิเศษวันนี้</p>
                  ) : (
                    <div className="space-y-2">
                      {selEvents.map((e) => (
                        <div key={e.id} className="flex items-start justify-between gap-2 bg-violet-50/60 p-3 rounded-xl border border-violet-100">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-700 truncate">{e.fullname || e.empId}</p>
                            <p className="text-[11px] text-slate-400">{e.empId}</p>
                            <p className="text-xs text-violet-700 mt-0.5">{e.event_name}</p>
                          </div>
                          <button onClick={() => deleteEvent(e)} disabled={busy} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50" title="ลบ" aria-label={`ลบกิจกรรมของ ${e.fullname || e.empId}`}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {eventModal && (
          <EventModal open={eventModal} presetDate={selIso} onClose={() => setEventModal(false)}
            onSaved={(msg) => { setEventModal(false); afterChange(msg); }} />
        )}
      </AnimatePresence>
    </PageTransition>
  );
}
