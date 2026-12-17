// ไฟล์: src/App.jsx
// [Phase 2.8] เปลี่ยน Navbar → Sidebar (อาจารย์สั่งย้ายเมนูเป็น sidebar ซ้าย)
//   - desktop: เนื้อหาเว้นซ้ายตามความกว้าง sidebar (240px / 72px เมื่อพับ)
//   - mobile: sidebar เป็น overlay เลื่อนเข้า ส่วนเนื้อหาไม่เว้นซ้าย
import { useState, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";

// Components
import Sidebar from "./components/Sidebar"; // [Phase 2.8] ใหม่ (แทน Navbar)
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";

// Pages
import Login from "./pages/Login";
// import Register from "./pages/Register";   // [ปิดสมัคร] ไม่มีการสมัครเอง (ข้อมูลบุคลากรมาจากมหาวิทยาลัย) — เก็บไฟล์ไว้เผื่อใช้
import MyOT from "./pages/MyOT";
import ReportPage from "./pages/ReportPage";
import ApproveOT from "./pages/ApproveOT";
import AdminPanel from "./pages/AdminPanel";
import FinanceOT from "./pages/FinanceOT";
import FinanceApproveOT from "./pages/FinanceApproveOT";
import Signature from "./pages/Signature";
import ImportExcel from "./pages/ImportExcel";
import OTPermissions from "./pages/OTPermissions";   // [Phase 2.1]
import ShiftSchedule from "./pages/ShiftSchedule";    // [Phase 2.2]
// [ปฏิทิน HR] หน้า "กิจกรรมพิเศษ" เดิม (pages/SpecialEvents.jsx) รวมเข้าปฏิทิน HR แล้ว — เก็บไฟล์ไว้แต่ไม่ได้ใช้
import HRCalendar from "./pages/HRCalendar";        // [ปฏิทิน HR]
import DutyReport from "./pages/DutyReport";          // [Phase D]
import AdminApproveOT from "./pages/AdminApproveOT";
import Profile from "./pages/Profile";                // [โปรไฟล์]
import MonthlyOTSummary from "./pages/MonthlyOTSummary";   // [สรุปรายเดือน]

export default function App() {
  const location = useLocation();
  const isAuthPage = ["/login", "/register"].includes(location.pathname);

  // [Phase 2.8] ตามสถานะ sidebar (เก็บใน localStorage) เพื่อให้เนื้อหา shift ตาม
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('sidebar_collapsed') === '1'
  );
  // sync เมื่อ Sidebar เปลี่ยนสถานะ (เผื่อมีการกดยุบ/กาง)
  useEffect(() => {
    const onStorage = () => {
      setCollapsed(localStorage.getItem('sidebar_collapsed') === '1');
    };
    window.addEventListener('storage', onStorage);
    // poll ทุก 200ms เผื่อ event storage ไม่ทำงานข้าม component ในแท็บเดียวกัน
    const interval = setInterval(onStorage, 200);
    return () => {
      window.removeEventListener('storage', onStorage);
      clearInterval(interval);
    };
  }, []);

  return (
    <AuthProvider>
      {!isAuthPage && <Sidebar />}

      {/* [Phase 2.8] เนื้อหา shift ตามความกว้าง sidebar
          - mobile: ไม่ shift (sidebar เป็น overlay)
          - desktop: shift ตามที่ sidebar พับ/กาง */}
      <div
        className={
          isAuthPage
            ? ""
            : `min-h-screen transition-[padding] duration-300 ease-in-out
               ${collapsed ? 'md:pl-[72px]' : 'md:pl-60'}`
        }
      >
        <div className={isAuthPage ? "" : "max-w-7xl mx-auto p-4 md:p-6"}>
          <AnimatePresence mode="wait">
            <Routes location={location} key={location.pathname}>

              {/* Public */}
              <Route path="/" element={<Navigate to="/login" />} />
              <Route path="/login" element={<Login />} />
              {/* [ปิดสมัคร] ใครเข้า /register ให้เด้งกลับหน้า login */}
              <Route path="/register" element={<Navigate to="/login" replace />} />

              {/* พนักงานทั่วไป */}
              <Route path="/my-ot" element={<ProtectedRoute><MyOT /></ProtectedRoute>} />
              <Route path="/claim-ot" element={<Navigate to="/my-ot" replace />} />
              <Route path="/report" element={<ProtectedRoute><ReportPage /></ProtectedRoute>} />
              <Route path="/signature" element={<ProtectedRoute><Signature /></ProtectedRoute>} />
              {/* [โปรไฟล์] ทุก role — เห็นเฉพาะของตัวเอง */}
              <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path="/duty-report" element={<ProtectedRoute><DutyReport /></ProtectedRoute>} />

              {/* หัวหน้าฝ่าย / Admin */}
              <Route path="/approve-ot" element={
                <ProtectedRoute roles={["supervisor", "admin"]}><ApproveOT /></ProtectedRoute>
              } />

              {/* [Phase 2.2] จัดตาราง OT */}
              <Route path="/shift-schedule" element={
                <ProtectedRoute roles={["supervisor", "admin"]}><ShiftSchedule /></ProtectedRoute>
              } />

              {/* นำเข้า Excel */}
              <Route path="/import-excel" element={
                <ProtectedRoute roles={["admin", "hr", "finance"]}><ImportExcel /></ProtectedRoute>
              } />

              {/* [Phase 2.1] จัดการสิทธิ์ทำ OT */}
              <Route path="/ot-permissions" element={
                <ProtectedRoute roles={["hr", "admin"]}><OTPermissions /></ProtectedRoute>
              } />

              {/* [ปฏิทิน HR] วันหยุด/วันทำงานพิเศษ + กิจกรรมพิเศษรายคน (แทนหน้า "กิจกรรมพิเศษ" เดิม) */}
              <Route path="/hr-calendar" element={
                <ProtectedRoute roles={["hr", "admin"]}><HRCalendar /></ProtectedRoute>
              } />
              <Route path="/special-events" element={<Navigate to="/hr-calendar" replace />} />

              {/* [สรุปรายเดือน] HR / การเงิน / ผอ. (การเงินดูอย่างเดียว — ปุ่มยกเลิก/คืนค่าเห็นเฉพาะ HR, ผอ.) */}
              <Route path="/ot-summary" element={
                <ProtectedRoute roles={["hr", "finance", "admin"]}><MonthlyOTSummary /></ProtectedRoute>
              } />

              {/* การเงิน */}
              <Route path="/finance" element={
                <ProtectedRoute roles={["admin", "finance", "supervisor"]}><FinanceOT /></ProtectedRoute>
              } />

              {/* การเงิน - อนุมัติ (Phase E) */}
              <Route path="/finance-approve" element={
                <ProtectedRoute roles={["finance", "admin"]}><FinanceApproveOT /></ProtectedRoute>
              } />

              {/* Admin */}
              <Route path="/admin" element={
                <ProtectedRoute roles={["admin"]}><AdminPanel /></ProtectedRoute>
              } />

              {/* ผอ. - อนุมัติขั้นสุดท้าย (Phase E) */}
              <Route path="/admin-approve" element={
                <ProtectedRoute roles={["admin"]}><AdminApproveOT /></ProtectedRoute>
              } />

              <Route path="*" element={<Navigate to="/login" />} />

            </Routes>
          </AnimatePresence>
        </div>
      </div>
    </AuthProvider>
  );
}