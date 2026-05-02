import { useState } from 'react';
import { ChevronDown, ChevronRight, Clock, Activity } from 'lucide-react';
import RiskBadge from './RiskBadge';
import { historyData } from '../data/mockData';

export default function HistoryTable() {
  const [expanded, setExpanded] = useState(null);

  const toggle = (id) => setExpanded((cur) => (cur === id ? null : id));

  return (
    <div className="card">
      {/* หัวข้อตาราง */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="font-semibold text-slate-800 text-base">ประวัติการนอนหลับ</h3>
          <p className="text-xs text-slate-400 mt-0.5">คลิกแถวเพื่อดูผลการวิเคราะห์ AI</p>
        </div>
        <span className="text-xs text-slate-400 bg-slate-100 px-3 py-1 rounded-full">
          {historyData.length} คืนล่าสุด
        </span>
      </div>

      {/* ตาราง — เดสก์ท็อป */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100">
              {['วันที่', 'เวลานอนหลับ', 'ระยะเวลา', 'การกรน', 'เหตุการณ์', 'ระดับความเสี่ยง', ''].map((h) => (
                <th
                  key={h}
                  className="text-left text-xs font-semibold text-slate-400 uppercase tracking-wide pb-3 pr-4 last:pr-0"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {historyData.map((row) => (
              <>
                <tr
                  key={row.id}
                  onClick={() => toggle(row.id)}
                  className="cursor-pointer hover:bg-slate-50 transition-colors group"
                >
                  <td className="py-3.5 pr-4 font-medium text-slate-700 whitespace-nowrap">{row.date}</td>
                  <td className="py-3.5 pr-4 text-slate-500 whitespace-nowrap">
                    {row.sleepStart} – {row.sleepEnd}
                  </td>
                  <td className="py-3.5 pr-4">
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {row.totalSleep}
                    </div>
                  </td>
                  <td className="py-3.5 pr-4">
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Activity className="w-3.5 h-3.5 text-slate-400" />
                      {row.snoreDuration}
                    </div>
                  </td>
                  <td className="py-3.5 pr-4 text-slate-500">{row.eventCount} ครั้ง</td>
                  <td className="py-3.5 pr-4">
                    <RiskBadge level={row.riskLevel} />
                  </td>
                  <td className="py-3.5 text-slate-400 group-hover:text-sky-500 transition-colors">
                    {expanded === row.id
                      ? <ChevronDown className="w-4 h-4" />
                      : <ChevronRight className="w-4 h-4" />
                    }
                  </td>
                </tr>

                {/* แถวขยาย — ผลวิเคราะห์ AI */}
                {expanded === row.id && (
                  <tr key={`${row.id}-detail`} className="bg-sky-50/60">
                    <td colSpan={7} className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <div className="p-1.5 bg-sky-100 rounded-lg mt-0.5">
                          <Activity className="w-3.5 h-3.5 text-sky-600" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-sky-700 mb-0.5">ผลการวิเคราะห์ AI</p>
                          <p className="text-sm text-slate-700">{row.aiAnalysis}</p>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </>
            ))}
          </tbody>
        </table>
      </div>

      {/* รายการการ์ด — มือถือ */}
      <div className="md:hidden space-y-3">
        {historyData.map((row) => (
          <div
            key={row.id}
            onClick={() => toggle(row.id)}
            className="border border-slate-100 rounded-xl p-4 cursor-pointer hover:border-sky-200 transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-700 text-sm">{row.date}</p>
                <p className="text-xs text-slate-400 mt-0.5">{row.sleepStart} – {row.sleepEnd}</p>
              </div>
              <RiskBadge level={row.riskLevel} />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-500">
              <span>นอนหลับ: <b className="text-slate-700">{row.totalSleep}</b></span>
              <span>การกรน: <b className="text-slate-700">{row.snoreDuration}</b></span>
              <span>เหตุการณ์: <b className="text-slate-700">{row.eventCount} ครั้ง</b></span>
            </div>
            {expanded === row.id && (
              <p className="mt-3 text-xs text-slate-600 bg-sky-50 rounded-lg p-3 border border-sky-100">
                {row.aiAnalysis}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
