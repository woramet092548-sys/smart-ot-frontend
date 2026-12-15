// ไฟล์: src/components/ImportResult.jsx
// [ผลนำเข้า] หน้าแสดงผลหลังนำเข้าไฟล์สแกนนิ้ว — ตามที่อาจารย์ขอ "ทุกรายการอยู่บรรทัดเดียว แต่เป็นแบบ dropdown"
//   - 1 คน = 1 แถว (รวมวันที่มี OT / ชั่วโมง / ยอดเงิน) กดที่แถวเพื่อเปิดดูรายวัน
//   - วันที่ไม่มี OT และวันที่ไม่มีเวลาสแกน "ซ่อนไว้ก่อน" (ยังบันทึกในระบบครบ) กดปุ่มในแถวรายวันเพื่อแสดง
//   - แยก "ไม่มีเวลาสแกน" (ปกติ = ไม่ได้มาทำงาน/วันหยุด) ออกจากปัญหาที่ต้องตรวจจริง (สแกนไม่ครบ / ข้อมูลผิด)
//   props:
//     summary      = summary จาก backend (inserted / updated / unchanged / skipped_no_scan ...)
//     data         = แถวที่บันทึกแล้ว [{ รหัสพนักงาน, ชื่อ-นามสกุล, วันที่, เวลาเข้า, เวลาออก, ประเภท, ชั่วโมง, ยอดเงิน, importStatus }]
//     skipped      = แถวที่ข้าม [{ row, kind, reason, empId?, fullname?, date? }]
//     missingUsers = รหัสที่ยังไม่มีบัญชี [{ empId, fullname, rows, saved }]
//     dateNotes    = [วันที่ทน] คำเตือนเรื่องวันที่ในไฟล์ [{ level: 'info' | 'warn', text }]
//     onReset      = กด "นำเข้าไฟล์ใหม่"
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle, AlertTriangle, XCircle, ChevronDown, ChevronRight,
  Users, Clock, Wallet, CalendarCheck, Info, LayoutList, CalendarClock,
} from "lucide-react";

const WEEKDAY_TH = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

// "2026-02-02" → "จ. 2/2/2569" (คำนวณวันในสัปดาห์แบบ UTC กันเพี้ยนตามโซนเวลา)
const formatDayThai = (iso) => {
  if (!iso) return "-";
  const [y, m, d] = String(iso).substring(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  const wd = WEEKDAY_TH[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd} ${d}/${m}/${y + 543}`;
};

const fmtNum = (n) => Number(n || 0).toLocaleString("th-TH");

// [สรุปรายเดือน] เดือนที่อยู่ในไฟล์ที่เพิ่งนำเข้า (จากแถวที่บันทึกแล้ว) → ทำปุ่ม "ดูสรุป OT เดือนนี้"
const MONTH_SHORT_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const monthsInData = (data) => {
  const set = new Map();
  for (const r of data) {
    const [y, m] = String(r["วันที่"] || "").substring(0, 10).split("-").map(Number);
    if (y && m) set.set(`${y}-${m}`, { year: y, month: m });
  }
  return [...set.values()].sort((a, b) => b.year - a.year || b.month - a.month);
};

// ป้ายของแถวที่ข้าม (ตาม kind ที่ backend ส่งมา)
const KIND_BADGE = {
  no_scan:       { label: "ไม่มีเวลาสแกน",      cls: "bg-gray-100 text-gray-500" },
  incomplete:    { label: "สแกนไม่ครบ",         cls: "bg-amber-100 text-amber-800" },
  error:         { label: "ข้อมูลผิด",          cls: "bg-red-100 text-red-700" },
  locked:        { label: "ยืนยัน/อนุมัติแล้ว",  cls: "bg-indigo-100 text-indigo-700" },
  hr_cancelled:  { label: "HR ยกเลิกไว้",       cls: "bg-gray-200 text-gray-600" },
  special_event: { label: "กิจกรรมพิเศษ",       cls: "bg-purple-100 text-purple-700" },
  no_permission: { label: "ปิดสิทธิ์ OT",       cls: "bg-gray-200 text-gray-600" },
};
// ป้ายของแถวที่บันทึกแล้ว
const STATUS_BADGE = {
  inserted:  { label: "ใหม่",       cls: "bg-emerald-100 text-emerald-700" },
  updated:   { label: "อัปเดต",     cls: "bg-blue-100 text-blue-700" },
  unchanged: { label: "ไม่เปลี่ยน", cls: "bg-gray-100 text-gray-500" },
};
const PROBLEM_KINDS = new Set(["error", "incomplete"]);           // ต้องให้ HR ตรวจ
const RULE_KINDS = new Set(["locked", "hr_cancelled", "special_event", "no_permission"]);   // ข้ามตามกฎของระบบ

const Badge = ({ cls, children }) => (
  <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-medium whitespace-nowrap ${cls}`}>{children}</span>
);

// รวมแถวที่บันทึก + แถวที่ข้าม → รายคน
const groupByPerson = (data, skipped) => {
  const people = new Map();
  const get = (empId, fullname) => {
    if (!people.has(empId)) {
      people.set(empId, {
        empId, fullname: fullname || "-", days: [],
        otDays: 0, hours: 0, amount: 0,
        counts: { incomplete: 0, error: 0, no_scan: 0, rule: 0 },
      });
    }
    const p = people.get(empId);
    if ((!p.fullname || p.fullname === "-") && fullname) p.fullname = fullname;
    return p;
  };

  // แถวซ้ำในไฟล์ (วันเดียวกัน เวลาเข้าเดียวกัน) ในระบบเก็บแค่ 1 รายการ (แถวหลังทับแถวแรก)
  //   → นับยอดแค่ครั้งเดียว ไม่งั้นยอดรวมบนหน้านี้จะเกินของจริง
  const savedByKey = new Map();
  for (const r of data) {
    const p = get(r["รหัสพนักงาน"], r["ชื่อ-นามสกุล"]);
    const day = {
      date: r["วันที่"], timeStart: r["เวลาเข้า"], timeEnd: r["เวลาออก"],
      type: r["ประเภท"], hours: Number(r["ชั่วโมง"] || 0), total: Number(r["ยอดเงิน"] || 0),
      status: r.importStatus,
    };
    const key = `${p.empId}|${day.date}|${day.timeStart}`;
    const prev = savedByKey.get(key);
    if (prev) {
      Object.assign(prev, day, { dup: true });   // แทนค่าแถวเดิมด้วยแถวหลัง
    } else {
      savedByKey.set(key, day);
      p.days.push(day);
    }
  }
  for (const p of people.values()) {
    for (const d of p.days) {
      if (d.hours > 0) p.otDays++;
      p.hours += d.hours;
      p.amount += d.total;
    }
  }
  for (const s of skipped) {
    if (!s.empId) continue;   // ไม่มีรหัสพนักงาน → ไปอยู่กล่อง "ต้องตรวจ" อย่างเดียว
    const p = get(s.empId, s.fullname);
    p.days.push({ date: s.date || null, kind: s.kind, reason: s.reason, row: s.row });
    if (s.kind === "incomplete" || s.kind === "error" || s.kind === "no_scan") p.counts[s.kind]++;
    else if (RULE_KINDS.has(s.kind)) p.counts.rule++;
  }
  for (const p of people.values()) {
    // เรียงตามวันที่ (แถวที่อ่านวันที่ไม่ได้ไว้ท้ายสุด)
    p.days.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  }
  // เรียงรหัสพนักงานแบบตัวเลข (1, 2, 10 ไม่ใช่ 1, 10, 2)
  return [...people.values()].sort((a, b) =>
    String(a.empId).localeCompare(String(b.empId), "th", { numeric: true })
  );
};

// แถวรายวัน "ที่ซ่อนไว้ก่อน" = บันทึกแล้วแต่ไม่มี OT + ไม่มีเวลาสแกน
const isQuietDay = (day) => (day.kind ? day.kind === "no_scan" : day.hours <= 0);

// ── ตารางรายวันของพนักงาน 1 คน (เปิดจาก ▼) ──
const PersonDays = ({ person }) => {
  const [showAll, setShowAll] = useState(false);
  const quietCount = person.days.filter(isQuietDay).length;
  const days = showAll ? person.days : person.days.filter((d) => !isQuietDay(d));

  return (
    <div className="px-4 md:px-8 py-4 bg-gray-50/70">
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr>
              <th className="px-3 py-2 text-left font-medium">วันที่</th>
              <th className="px-3 py-2 text-center font-medium">เข้างาน</th>
              <th className="px-3 py-2 text-center font-medium">ออกงาน</th>
              <th className="px-3 py-2 text-center font-medium">ประเภท</th>
              <th className="px-3 py-2 text-center font-medium">OT (ชม.)</th>
              <th className="px-3 py-2 text-right font-medium">ยอดเงิน (฿)</th>
              <th className="px-3 py-2 text-left font-medium">ผล</th>
            </tr>
          </thead>
          <tbody>
            {days.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-center text-gray-400">
                  ไม่มีวันที่มี OT ในไฟล์นี้
                </td>
              </tr>
            ) : (
              days.map((d, i) =>
                d.kind ? (
                  // แถวที่ข้าม
                  <tr key={i} className="border-t">
                    <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{formatDayThai(d.date)}</td>
                    <td className="px-3 py-2 text-center text-gray-300" colSpan={5}>—</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge cls={KIND_BADGE[d.kind]?.cls || "bg-gray-100 text-gray-500"}>
                          {KIND_BADGE[d.kind]?.label || d.kind}
                        </Badge>
                        {d.kind !== "no_scan" && <span className="text-xs text-gray-500">{d.reason} (แถว {d.row})</span>}
                      </div>
                    </td>
                  </tr>
                ) : (
                  // แถวที่บันทึกแล้ว
                  <tr key={i} className={`border-t ${d.hours > 0 ? "" : "text-gray-400"}`}>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDayThai(d.date)}</td>
                    <td className="px-3 py-2 text-center">{d.timeStart || "-"}</td>
                    <td className="px-3 py-2 text-center">{d.timeEnd || "-"}</td>
                    <td className="px-3 py-2 text-center">
                      <Badge cls={d.type === "วันหยุด" ? "bg-purple-100 text-purple-700" : "bg-blue-50 text-blue-700"}>
                        {d.type || "-"}
                      </Badge>
                    </td>
                    <td className={`px-3 py-2 text-center ${d.hours > 0 ? "font-semibold text-emerald-700" : ""}`}>
                      {fmtNum(d.hours)}
                    </td>
                    <td className={`px-3 py-2 text-right ${d.total > 0 ? "font-semibold text-gray-800" : ""}`}>
                      {fmtNum(d.total)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge cls={STATUS_BADGE[d.status]?.cls || "bg-gray-100 text-gray-500"}>
                          {STATUS_BADGE[d.status]?.label || "-"}
                        </Badge>
                        {d.dup && <span className="text-xs text-amber-700">ซ้ำในไฟล์ (นับครั้งเดียว)</span>}
                      </div>
                    </td>
                  </tr>
                )
              )
            )}
          </tbody>
        </table>
      </div>
      {quietCount > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          className="mt-2 text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline"
        >
          {showAll
            ? "ซ่อนวันที่ไม่มี OT / ไม่มีเวลาสแกน"
            : `แสดงวันที่ไม่มี OT / ไม่มีเวลาสแกน (${quietCount} วัน) — ยังบันทึกในระบบครบ`}
        </button>
      )}
    </div>
  );
};

export default function ImportResult({ summary, data, skipped, missingUsers, dateNotes = [], onReset }) {
  const people = useMemo(() => groupByPerson(data, skipped), [data, skipped]);
  const importedMonths = useMemo(() => monthsInData(data), [data]);   // [สรุปรายเดือน]
  const [openIds, setOpenIds] = useState(() => new Set());
  const [showAllProblems, setShowAllProblems] = useState(false);

  const problems = skipped.filter((s) => PROBLEM_KINDS.has(s.kind));
  const ruleSkips = skipped.filter((s) => RULE_KINDS.has(s.kind)).length;
  const totals = people.reduce(
    (t, p) => ({ otDays: t.otDays + p.otDays, hours: t.hours + p.hours, amount: t.amount + p.amount }),
    { otDays: 0, hours: 0, amount: 0 }
  );
  const saved = (summary.inserted || 0) + (summary.updated || 0) + (summary.unchanged || 0);

  const toggle = (empId) => {
    const next = new Set(openIds);
    next.has(empId) ? next.delete(empId) : next.add(empId);
    setOpenIds(next);
  };
  const allOpen = people.length > 0 && openIds.size === people.length;
  const toggleAll = () => setOpenIds(allOpen ? new Set() : new Set(people.map((p) => p.empId)));

  const shownProblems = showAllProblems ? problems : problems.slice(0, 8);

  return (
    <div>
      {/* ── การ์ดสรุป (นับเฉพาะ OT จริง) ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        {[
          { icon: Users, label: "พนักงาน", value: fmtNum(people.length), unit: "คน", cls: "bg-blue-50 border-blue-100 text-blue-700" },
          { icon: CalendarCheck, label: "วันที่มี OT", value: fmtNum(totals.otDays), unit: "วัน", cls: "bg-emerald-50 border-emerald-100 text-emerald-700" },
          { icon: Clock, label: "รวม OT", value: fmtNum(totals.hours), unit: "ชั่วโมง", cls: "bg-indigo-50 border-indigo-100 text-indigo-700" },
          { icon: Wallet, label: "รวมยอดเงิน", value: fmtNum(totals.amount), unit: "บาท", cls: "bg-amber-50 border-amber-100 text-amber-700" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className={`rounded-xl p-4 text-center border ${card.cls}`}>
              <p className="text-sm font-medium flex items-center justify-center gap-1.5 opacity-80">
                <Icon size={15} /> {card.label}
              </p>
              <p className="text-3xl font-bold mt-1">{card.value}</p>
              <p className="text-xs opacity-70">{card.unit}</p>
            </div>
          );
        })}
      </div>

      {/* ── บรรทัดสถานะการบันทึก ── */}
      <p className="mb-6 text-sm text-gray-500 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-1 text-emerald-700 font-medium">
          <CheckCircle size={15} /> บันทึกลงระบบ {fmtNum(saved)} รายการ
        </span>
        <span>ใหม่ {fmtNum(summary.inserted)} · อัปเดต {fmtNum(summary.updated)} · ไม่เปลี่ยน {fmtNum(summary.unchanged)}</span>
        {summary.skipped_no_scan > 0 && (
          <span className="text-gray-400">· ไม่มีเวลาสแกน {fmtNum(summary.skipped_no_scan)} วัน (ปกติ ไม่ใช่ข้อผิดพลาด)</span>
        )}
        {ruleSkips > 0 && <span className="text-gray-400">· ข้ามตามกฎของระบบ {fmtNum(ruleSkips)} รายการ</span>}
      </p>

      {/* ── [วันที่ทน] ผลตรวจวันที่ทั้งไฟล์ (แบบ เดือน/วัน, ปน 2 แบบ, แถวที่น่าจะพิมพ์สลับ) ── */}
      {dateNotes.length > 0 && (
        <div className={`mb-6 p-4 rounded-xl border ${dateNotes.some((n) => n.level === "warn")
          ? "bg-amber-50 border-amber-200" : "bg-sky-50 border-sky-200"}`}>
          <div className="flex items-start gap-2">
            <CalendarClock className={`shrink-0 mt-0.5 ${dateNotes.some((n) => n.level === "warn") ? "text-amber-600" : "text-sky-600"}`} size={18} />
            <div>
              <p className={`font-semibold text-sm ${dateNotes.some((n) => n.level === "warn") ? "text-amber-800" : "text-sky-800"}`}>
                ตรวจวันที่ในไฟล์
              </p>
              <ul className="mt-1 space-y-1">
                {dateNotes.map((n, i) => (
                  <li key={i} className={`text-xs flex items-start gap-1.5 ${n.level === "warn" ? "text-amber-800" : "text-sky-700"}`}>
                    {n.level === "warn"
                      ? <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                      : <Info size={13} className="shrink-0 mt-0.5" />}
                    <span>{n.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ── [ยังไม่มีบัญชี] รหัสในไฟล์ที่ยังไม่มีบัญชีในระบบ — แค่แจ้งให้รู้ (บัญชีมาจาก SSO) ── */}
      {missingUsers.length > 0 && (
        <div className="mb-6 p-4 bg-orange-50 border border-orange-200 rounded-xl">
          <div className="flex items-start gap-2">
            <AlertTriangle className="text-orange-600 shrink-0 mt-0.5" size={18} />
            <div>
              <p className="font-semibold text-orange-800 text-sm">
                พบรหัสพนักงาน {missingUsers.length} รหัสในไฟล์ที่ยังไม่มีบัญชีในระบบ
              </p>
              <p className="text-xs text-orange-700 mt-1">
                รายการ OT ถูกบันทึกไว้แล้ว แต่ยังไม่มีใครกดยืนยันได้ จนกว่าพนักงานจะมีบัญชี
                (บัญชีมาจากระบบ SSO ของมหาวิทยาลัย) — เมื่อมีบัญชีแล้ว รายการจะผูกกับพนักงานเองตามรหัสพนักงาน
                ถ้ารหัสในไฟล์พิมพ์ผิด ให้แก้ไฟล์แล้วนำเข้าใหม่
              </p>
              <p className="text-xs text-orange-700 mt-2">
                {missingUsers.slice(0, 10).map((m) => `${m.empId}${m.fullname ? ` ${m.fullname}` : ""}`).join(" · ")}
                {missingUsers.length > 10 && ` · และอีก ${missingUsers.length - 10} รหัส`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── ปัญหาที่ต้องตรวจ (สแกนไม่ครบ / ข้อมูลผิด) ── */}
      {problems.length > 0 && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
          <div className="flex items-center gap-2 mb-2">
            <XCircle className="text-red-600" size={18} />
            <p className="font-semibold text-red-700 text-sm">ต้องตรวจ {problems.length} แถว — แถวเหล่านี้ยังไม่ได้บันทึก</p>
          </div>
          <ul className="text-xs text-red-700 space-y-1 ml-6 list-disc">
            {shownProblems.map((s, i) => (
              <li key={i}>
                แถวที่ {s.row}
                {s.empId ? ` · ${s.empId}${s.fullname ? ` ${s.fullname}` : ""}` : ""}
                {s.date ? ` · ${formatDayThai(s.date)}` : ""} — {s.reason}
              </li>
            ))}
          </ul>
          {problems.length > 8 && (
            <button type="button" onClick={() => setShowAllProblems(!showAllProblems)}
              className="mt-2 ml-6 text-xs font-medium text-red-700 hover:underline">
              {showAllProblems ? "ย่อรายการ" : `ดูทั้งหมด ${problems.length} แถว`}
            </button>
          )}
          <p className="mt-2 ml-6 text-xs text-red-600/80">
            แก้ในไฟล์แล้วนำเข้าใหม่ได้เลย — แถวที่บันทึกไปแล้วจะไม่ซ้ำ (ระบบอัปเดตทับให้)
          </p>
        </div>
      )}

      {/* ── หัวตารางรายคน ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-lg font-bold text-gray-800 flex items-center">
            <CheckCircle className="mr-2 text-emerald-500" size={20} />
            สรุปรายคน
          </h3>
          <p className="text-sm text-gray-500 mt-0.5 flex items-center gap-1">
            <Info size={14} /> กดที่ชื่อเพื่อดูรายวัน · วันที่ไม่มี OT ซ่อนไว้ก่อน (ยังบันทึกในระบบครบ)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* [สรุปรายเดือน] ไปหน้าสรุปของเดือนในไฟล์ (เห็นสถานะอนุมัติ + ยอดรวมทั้งเดือน ไม่ใช่แค่ไฟล์นี้) */}
          {importedMonths.slice(0, 3).map((m) => (
            <Link key={`${m.year}-${m.month}`} to={`/ot-summary?year=${m.year}&month=${m.month}`}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium text-sm flex items-center gap-1.5 shadow-sm">
              <LayoutList size={16} />
              ดูสรุป OT เดือน {MONTH_SHORT_TH[m.month - 1]} {m.year + 543}
            </Link>
          ))}
          {people.length > 0 && (
            <button onClick={toggleAll}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 font-medium text-sm">
              {allOpen ? "ปิดทั้งหมด" : "เปิดดูทุกคน"}
            </button>
          )}
          <button onClick={onReset}
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 font-medium text-sm">
            นำเข้าไฟล์ใหม่
          </button>
        </div>
      </div>

      {/* ── ตารางรายคน: 1 คน 1 แถว + ▼ ดูรายวัน ── */}
      <div className="overflow-x-auto border rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 border-b text-sm text-gray-600">
              <th className="p-4 w-10"></th>
              <th className="p-4 font-semibold whitespace-nowrap">รหัสพนักงาน</th>
              <th className="p-4 font-semibold whitespace-nowrap">ชื่อ-นามสกุล</th>
              <th className="p-4 font-semibold text-center whitespace-nowrap">วันที่มี OT</th>
              <th className="p-4 font-semibold text-center whitespace-nowrap">OT (ชม.)</th>
              <th className="p-4 font-semibold text-right whitespace-nowrap">ยอดเงิน (฿)</th>
              <th className="p-4 font-semibold whitespace-nowrap">หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            {people.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-gray-400">ไม่พบข้อมูลพนักงานในไฟล์</td>
              </tr>
            ) : (
              people.map((p) => {
                const open = openIds.has(p.empId);
                return [
                  <tr key={p.empId} onClick={() => toggle(p.empId)}
                    className={`border-b cursor-pointer transition ${open ? "bg-emerald-50/60" : "hover:bg-gray-50"}`}>
                    <td className="p-4 text-gray-400">
                      {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                    </td>
                    <td className="p-4 text-sm font-semibold text-gray-800">{p.empId}</td>
                    <td className="p-4 text-sm text-gray-700">{p.fullname}</td>
                    <td className="p-4 text-sm text-center text-gray-700">{fmtNum(p.otDays)}</td>
                    <td className="p-4 text-sm text-center">
                      <span className={`px-2 py-1 rounded-md font-bold text-xs ${p.hours > 0 ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                        {fmtNum(p.hours)} ชม.
                      </span>
                    </td>
                    <td className="p-4 text-sm text-right font-semibold text-gray-800">{fmtNum(p.amount)}</td>
                    <td className="p-4">
                      <div className="flex flex-wrap gap-1">
                        {p.counts.incomplete > 0 && <Badge cls={KIND_BADGE.incomplete.cls}>สแกนไม่ครบ {p.counts.incomplete}</Badge>}
                        {p.counts.error > 0 && <Badge cls={KIND_BADGE.error.cls}>ข้อมูลผิด {p.counts.error}</Badge>}
                        {p.counts.rule > 0 && <Badge cls="bg-gray-200 text-gray-600">ข้าม {p.counts.rule}</Badge>}
                        {p.counts.incomplete + p.counts.error + p.counts.rule === 0 && (
                          <span className="text-xs text-gray-300">—</span>
                        )}
                      </div>
                    </td>
                  </tr>,
                  open && (
                    <tr key={`${p.empId}-days`} className="border-b">
                      <td colSpan={7} className="p-0">
                        <PersonDays person={p} />
                      </td>
                    </tr>
                  ),
                ];
              })
            )}
          </tbody>
          {people.length > 0 && (
            <tfoot>
              <tr className="bg-gray-50 border-t-2 text-sm font-bold text-gray-800">
                <td className="p-4"></td>
                <td className="p-4" colSpan={2}>รวม {fmtNum(people.length)} คน</td>
                <td className="p-4 text-center">{fmtNum(totals.otDays)}</td>
                <td className="p-4 text-center">{fmtNum(totals.hours)} ชม.</td>
                <td className="p-4 text-right">{fmtNum(totals.amount)}</td>
                <td className="p-4"></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
