// ไฟล์: src/pages/ImportExcel.jsx
// [CSV] ให้เลือกไฟล์ .csv ได้ด้วย (เดิมรับแค่ .xlsx/.xls) — backend รองรับ .csv อยู่แล้ว
// [ยังไม่มีบัญชี] เตือนรหัสพนักงานในไฟล์ที่ไม่พบในระบบ (แค่แจ้ง — บัญชีมาจาก SSO ของมหาวิทยาลัย ระบบไม่สร้างเอง)
// [ประวัติ] ประวัติการนำเข้าเปลี่ยนจากตารางเป็นไทม์ไลน์ 1 ครั้ง = 1 การ์ด (แยกไฟล์: components/ImportHistory.jsx)
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  UploadCloud, FileSpreadsheet, Loader2, XCircle,
} from "lucide-react";
import api from "../utils/api";
import ImportResult from "../components/ImportResult";   // [ผลนำเข้า]
import ImportHistory from "../components/ImportHistory"; // [ประวัติ]

const ImportExcel = () => {
  const [step, setStep] = useState(0);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewData, setPreviewData] = useState([]);
  const [errorMsg, setErrorMsg] = useState("");
  const [summary, setSummary] = useState({ total: 0, inserted: 0, updated: 0, skipped: 0 });
  const [skippedRows, setSkippedRows] = useState([]);
  const [missingUsers, setMissingUsers] = useState([]);   // [ยังไม่มีบัญชี] [{ empId, fullname, rows, saved }]
  const [dateNotes, setDateNotes] = useState([]);         // [วันที่ทน] คำเตือนเรื่องวันที่ในไฟล์ [{ level, text }]
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => { fetchHistory(); }, []);

  const fetchHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await api.get("/upload/history");
      setHistory(res.data || []);
    } catch (err) {
      console.error("ไม่สามารถโหลดประวัติได้:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setErrorMsg("");
      setStep(0);
    }
  };

  const handleUploadClick = async () => {
    if (!selectedFile) return;
    setStep(1);
    setErrorMsg("");
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      const response = await api.post("/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const data = response.data.data || [];
      const sum = response.data.summary || { total: data.length, inserted: data.length, updated: 0, skipped: 0 };
      setPreviewData(data);
      setSummary(sum);
      setSkippedRows(response.data.skipped || []);
      setMissingUsers(response.data.missingUsers || []);   // [ยังไม่มีบัญชี]
      setDateNotes(response.data.dateCheck?.notes || []);   // [วันที่ทน]
      setStep(2);
      fetchHistory();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "เกิดข้อผิดพลาดในการอัปโหลด");
      setStep(0);
    }
  };

  const resetProcess = () => {
    setSelectedFile(null);
    setPreviewData([]);
    setSkippedRows([]);
    setMissingUsers([]);
    setDateNotes([]);
    setErrorMsg("");
    setStep(0);
    const input = document.getElementById("file-upload");
    if (input) input.value = "";
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">

      {/* Card อัปโหลด */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
        <div className="mb-8 border-b pb-6">
          <h2 className="text-2xl font-bold text-gray-800 flex items-center">
            <FileSpreadsheet className="mr-3 text-emerald-500" size={28} />
            นำเข้าข้อมูลเวลาปฏิบัติงาน (Import Excel / CSV)
          </h2>
          <p className="text-gray-500 mt-2">
            สำหรับฝ่ายบุคคล (HR) นำเข้าไฟล์ข้อมูลการสแกนนิ้วจากเครื่องลงเวลา
          </p>
          <div className="mt-3 text-xs text-gray-400 bg-gray-50 px-3 py-2 rounded-lg inline-block">
            💡 OT วันธรรมดา นับจากเวลา <b>17:00</b> เป็นต้นไป (cap 3 ชม. @ 50฿) | วันหยุด cap 5 ชม. @ 60฿
          </div>
        </div>

        <AnimatePresence mode="wait">
          {step === 0 && (
            <motion.div key="s0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="max-w-2xl mx-auto">
              {errorMsg && (
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                  className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                  <XCircle className="text-red-500 mt-0.5 shrink-0" size={18} />
                  <div>
                    <p className="font-semibold text-red-700 text-sm">เกิดข้อผิดพลาด</p>
                    <p className="text-red-600 text-sm mt-0.5">{errorMsg}</p>
                  </div>
                </motion.div>
              )}
              <div className="border-2 border-dashed border-gray-300 rounded-3xl p-12 text-center hover:bg-gray-50 transition duration-300">
                <UploadCloud className="mx-auto h-16 w-16 text-gray-400 mb-4" />
                <h3 className="text-lg font-semibold text-gray-700 mb-2">
                  ลากไฟล์มาวางที่นี่ หรือ คลิกเพื่อเลือกไฟล์
                </h3>
                {/* [CSV] เพิ่ม .csv ในข้อความ + ใน accept ของช่องเลือกไฟล์ */}
                <p className="text-sm text-gray-500 mb-6">รองรับไฟล์ .xlsx, .xls, .csv (ไฟล์จากเครื่องสแกนนิ้ว)</p>
                <input type="file" id="file-upload" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFileChange} />
                <label htmlFor="file-upload" className="cursor-pointer bg-white border border-gray-300 text-gray-700 px-6 py-2.5 rounded-full font-medium hover:bg-gray-50 transition shadow-sm">
                  เลือกไฟล์ Excel / CSV
                </label>
                {selectedFile && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    className="mt-6 p-4 bg-emerald-50 rounded-xl border border-emerald-100 flex items-center justify-between">
                    <div className="flex items-center text-emerald-700">
                      <FileSpreadsheet size={20} className="mr-2 shrink-0" />
                      <span className="font-medium truncate max-w-xs">{selectedFile.name}</span>
                    </div>
                    <button onClick={handleUploadClick}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium transition shadow-md">
                      อัปโหลดและบันทึก
                    </button>
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}

          {step === 1 && (
            <motion.div key="s1" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="py-20 text-center">
              <Loader2 className="mx-auto h-16 w-16 text-emerald-500 animate-spin mb-6" />
              <h3 className="text-xl font-bold text-gray-700">กำลังประมวลผลข้อมูล...</h3>
              <p className="text-gray-500 mt-2">ระบบกำลังอ่านไฟล์ คำนวณ OT และบันทึกลงฐานข้อมูล</p>
            </motion.div>
          )}

          {/* [ผลนำเข้า] 1 คน 1 แถว กด ▼ ดูรายวัน (component แยกไฟล์: components/ImportResult.jsx) */}
          {step === 2 && (
            <motion.div key="s2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <ImportResult
                summary={summary}
                data={previewData}
                skipped={skippedRows}
                missingUsers={missingUsers}
                dateNotes={dateNotes}
                onReset={resetProcess}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* [ประวัติ] ไทม์ไลน์ประวัติการนำเข้า */}
      <ImportHistory items={history} loading={historyLoading} />
    </div>
  );
};

export default ImportExcel;