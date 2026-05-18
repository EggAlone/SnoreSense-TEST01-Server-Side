import { useState, useEffect, useCallback } from 'react';
import {
  Cpu, UserPlus, BarChart2, HelpCircle, ChevronDown,
  MapPin, AlertTriangle, CheckCircle2, Info, Wifi,
  Shield, BookOpen, Volume2, Clock, X, ChevronRight,
} from 'lucide-react';

// ── Topic definitions ─────────────────────────────────────────────────────────

const TOPICS = [
  {
    id:          'hardware',
    icon:        Cpu,
    iconBg:      'bg-violet-100',
    iconColor:   'text-violet-600',
    headerBg:    'bg-violet-50',
    accentBorder:'border-violet-200',
    title:       'การติดตั้งและจัดวางอุปกรณ์',
    subtitle:    'วิธีวางเซนเซอร์ ESP32 ให้ได้ผลแม่นยำที่สุด',
    preview:     'เรียนรู้วิธีจัดวางอุปกรณ์ ESP32 ในตำแหน่งที่เหมาะสม เพื่อให้ได้ข้อมูลการกรนที่แม่นยำที่สุด',
  },
  {
    id:          'pairing',
    icon:        UserPlus,
    iconBg:      'bg-sky-100',
    iconColor:   'text-sky-600',
    headerBg:    'bg-sky-50',
    accentBorder:'border-sky-200',
    title:       'การลงทะเบียนและการเชื่อมต่ออุปกรณ์',
    subtitle:    'ขั้นตอนการสร้างบัญชีและผูกอุปกรณ์ ESP32 กับระบบ',
    preview:     'ขั้นตอนทีละขั้นในการสมัครสมาชิกและเชื่อมต่ออุปกรณ์ ESP32 กับบัญชีของคุณ',
  },
  {
    id:          'charts',
    icon:        BarChart2,
    iconBg:      'bg-emerald-100',
    iconColor:   'text-emerald-600',
    headerBg:    'bg-emerald-50',
    accentBorder:'border-emerald-200',
    title:       'วิธีการอ่านผลและกราฟ',
    subtitle:    'ทำความเข้าใจกราฟและระดับความเสี่ยงบนแดชบอร์ด',
    preview:     'อธิบายความหมายของกราฟ Histogram ระดับความเสี่ยง และวิธีตีความข้อมูลการนอนหลับ',
  },
  {
    id:          'faq',
    icon:        HelpCircle,
    iconBg:      'bg-amber-100',
    iconColor:   'text-amber-600',
    headerBg:    'bg-amber-50',
    accentBorder:'border-amber-200',
    title:       'คำถามที่พบบ่อย',
    subtitle:    'คำตอบสำหรับคำถามทั่วไปเกี่ยวกับการใช้งาน SnoreSense',
    preview:     'รวบรวมคำถามและคำตอบที่ผู้ใช้งานถามบ่อยที่สุดเกี่ยวกับระบบ SnoreSense',
  },
];

// ── Shared content primitives ─────────────────────────────────────────────────

const Step = ({ n, children }) => (
  <div className="flex gap-4">
    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-sky-500 text-white text-xs font-bold flex items-center justify-center mt-0.5">
      {n}
    </div>
    <div className="text-sm text-slate-700 leading-relaxed pt-0.5">{children}</div>
  </div>
);

const Tip = ({ type = 'info', children }) => {
  const styles = {
    info:    'bg-sky-50 border-sky-200 text-sky-800',
    warning: 'bg-amber-50 border-amber-200 text-amber-800',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    danger:  'bg-red-50 border-red-200 text-red-800',
  };
  const icons = {
    info:    <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />,
    warning: <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />,
    success: <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />,
    danger:  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />,
  };
  return (
    <div className={`flex gap-3 border rounded-xl px-4 py-3 text-sm ${styles[type]}`}>
      {icons[type]}
      <span className="leading-relaxed">{children}</span>
    </div>
  );
};

const RiskPill = ({ color, dot, label, desc }) => (
  <div className="flex items-start gap-3">
    <span className={`flex-shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${color}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {label}
    </span>
    <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>
  </div>
);

// ── FAQ Accordion ─────────────────────────────────────────────────────────────

const FAQ_ITEMS = [
  {
    q: 'ต้องเปิดแอปทิ้งไว้ตลอดคืนขณะนอนหลับหรือไม่?',
    a: 'ไม่จำเป็น อุปกรณ์ ESP32 จะทำงานอิสระและส่งข้อมูลการกรนไปยังเซิร์ฟเวอร์โดยอัตโนมัติตลอดคืน คุณสามารถปิดหน้าจอหรือปิดแอปได้ แล้วเปิดดูผลลัพธ์สรุปได้ในตอนเช้า',
  },
  {
    q: 'ข้อมูลเสียงและการกรนของฉันปลอดภัยหรือไม่?',
    a: 'ระบบจะวิเคราะห์เสียงผ่าน AI และลบไฟล์เสียงต้นฉบับทันทีหลังการวิเคราะห์เสร็จสิ้น เพื่อรักษาความเป็นส่วนตัวของคุณ ข้อมูลที่จัดเก็บในฐานข้อมูลมีเพียงผลการวิเคราะห์ (ระยะเวลา, ระดับเสี่ยง, ระดับเสียง) เท่านั้น',
  },
  {
    q: 'ทำไมกราฟ Histogram ถึงไม่แสดงข้อมูลระดับเสียง?',
    a: 'กราฟนี้จะแสดงผลก็ต่อเมื่ออุปกรณ์ ESP32 ส่งค่าระดับเสียง (volumeLevel) มาพร้อมกับข้อมูลการกรน กรุณาตรวจสอบว่าอุปกรณ์เชื่อมต่ออินเทอร์เน็ตและผูกกับบัญชีของคุณในหน้าการตั้งค่าแล้ว',
  },
  {
    q: 'ผลการวิเคราะห์ AI สามารถใช้เป็นการวินิจฉัยโรคได้หรือไม่?',
    a: 'ไม่ได้ ระบบ SnoreSense เป็นเพียงเครื่องมือช่วยติดตามและแจ้งเตือนรูปแบบการนอนหลับที่อาจเกี่ยวข้องกับความเสี่ยง ไม่ใช่การวินิจฉัยทางการแพทย์ หากคุณมีความกังวลเกี่ยวกับสุขภาพการนอนหลับ กรุณาปรึกษาแพทย์ผู้เชี่ยวชาญ',
  },
];

function FaqItem({ question, answer }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50 transition-colors"
      >
        <span className="text-sm font-semibold text-slate-800">{question}</span>
        <ChevronDown
          className={`w-4 h-4 flex-shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="px-5 pb-5 pt-1">
          <p className="text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-4">{answer}</p>
        </div>
      )}
    </div>
  );
}

// ── Per-topic modal content ───────────────────────────────────────────────────

function HardwareContent() {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-violet-500" /> ตำแหน่งที่แนะนำ
        </h3>
        <div className="space-y-3">
          {[
            { icon: CheckCircle2, color: 'text-emerald-500', text: 'วางอุปกรณ์บนโต๊ะข้างเตียงหรือชั้นวางใกล้เคียง ห่างจากศีรษะของคุณ ไม่เกิน 1 เมตร' },
            { icon: CheckCircle2, color: 'text-emerald-500', text: 'จัดให้ไมโครโฟน (รูเล็กๆ บนบอร์ด) หันเข้าหาทิศทางที่คุณนอน' },
            { icon: CheckCircle2, color: 'text-emerald-500', text: 'เสียบสายไฟให้แน่นใจว่าอุปกรณ์จะมีไฟฟ้าตลอดทั้งคืน' },
            { icon: AlertTriangle, color: 'text-red-400',    text: 'ห้ามวางใต้หมอน ผ้าห่ม หรือสิ่งของที่จะบดบังไมโครโฟน เพราะจะทำให้ข้อมูลผิดพลาดอย่างมาก' },
            { icon: AlertTriangle, color: 'text-red-400',    text: 'อย่าวางใกล้แหล่งกำเนิดเสียงอื่น เช่น พัดลม แอร์ หรือทีวี' },
          ].map(({ icon: Icon, color, text }, i) => (
            <div key={i} className="flex items-start gap-3">
              <Icon className={`w-4 h-4 flex-shrink-0 mt-0.5 ${color}`} />
              <p className="text-sm text-slate-700 leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center py-8 gap-2">
        <div className="flex items-end gap-6">
          <div className="text-center">
            <div className="text-4xl mb-1">🛏️</div>
            <p className="text-[10px] text-slate-400">เตียงนอน</p>
          </div>
          <div className="flex flex-col items-center gap-1 mb-3">
            <div className="flex gap-1">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="w-1 h-1 rounded-full bg-sky-300 animate-pulse" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
            <p className="text-[10px] text-slate-400">≤ 1 เมตร</p>
          </div>
          <div className="text-center mb-3">
            <div className="text-3xl mb-1">📡</div>
            <p className="text-[10px] text-slate-400">ESP32</p>
          </div>
        </div>
        <p className="text-xs text-slate-400">แผนผังตำแหน่งการวางอุปกรณ์ที่แนะนำ</p>
      </div>

      <Tip type="warning">
        <strong>สำคัญมาก:</strong> ความแม่นยำของข้อมูลและแนวโน้มระดับเสียงขึ้นอยู่กับตำแหน่งการวางอุปกรณ์ที่ไม่เปลี่ยนแปลง
        หากย้ายอุปกรณ์ระหว่างคืน ค่าระดับเสียงที่วัดได้จะเปลี่ยนไปและทำให้การเปรียบเทียบข้อมูลข้ามวันไม่แม่นยำ
      </Tip>
    </div>
  );
}

function PairingContent() {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <Step n={1}>
          ไปที่หน้า <span className="font-semibold text-slate-800">สมัครสมาชิก</span> กรอกชื่อ-นามสกุล อีเมล รหัสผ่าน
          และข้อมูลเพิ่มเติม (อายุ น้ำหนัก) เพื่อให้ระบบวิเคราะห์ความเสี่ยงได้แม่นยำยิ่งขึ้น
        </Step>
        <Step n={2}>
          เข้าสู่ระบบด้วยบัญชีที่สร้างไว้ จากนั้นไปที่เมนู{' '}
          <span className="font-semibold text-slate-800">การตั้งค่า</span> ในแถบเมนูด้านซ้าย
        </Step>
        <Step n={3}>
          ค้นหา <span className="font-semibold text-slate-800">MAC Address</span> ของบอร์ด ESP32 ของคุณ
          โดยปกติจะพิมพ์อยู่ที่ด้านล่างของบอร์ด หรือดูได้จาก Serial Monitor
          ในโปรแกรม Arduino IDE (รูปแบบ:{' '}
          <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs font-mono">AA:BB:CC:DD:EE:FF</code>)
        </Step>
        <Step n={4}>
          กรอก MAC Address ในช่อง <span className="font-semibold text-slate-800">"รหัสอุปกรณ์ (MAC Address)"</span>{' '}
          ในหัวข้อ "เชื่อมต่ออุปกรณ์ ESP32" แล้วกดปุ่ม{' '}
          <span className="font-semibold text-violet-700">"เชื่อมต่ออุปกรณ์"</span>
        </Step>
        <Step n={5}>
          เมื่อเชื่อมต่อสำเร็จ สถานะ{' '}
          <span className="text-emerald-600 font-semibold">"เชื่อมต่ออยู่แล้ว"</span> จะปรากฏขึ้น
          และอุปกรณ์จะเริ่มส่งข้อมูลการกรนมาแสดงบนแดชบอร์ดโดยอัตโนมัติ
        </Step>
      </div>

      <Tip type="info">
        MAC Address ของอุปกรณ์แต่ละเครื่องจะไม่ซ้ำกัน รหัสนี้ใช้เพื่อระบุว่าข้อมูลที่ส่งมาเป็นของผู้ใช้คนใด
        ห้ามแชร์รหัสนี้กับผู้อื่น เพราะอาจทำให้ข้อมูลของคุณถูกรับโดยบัญชีอื่น
      </Tip>

      <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
        <Wifi className="w-4 h-4 text-emerald-500 flex-shrink-0" />
        <p className="text-sm text-emerald-700">
          <strong>ตรวจสอบการเชื่อมต่อ:</strong> หลังเชื่อมต่อแล้ว แบนเนอร์เตือนสีเหลืองบนแดชบอร์ดจะหายไป
          และกราฟ "เรียลไทม์" จะเริ่มแสดงข้อมูลเมื่ออุปกรณ์ตรวจจับการกรน
        </p>
      </div>
    </div>
  );
}

function ChartsContent() {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-emerald-500" /> กราฟ Histogram (การกรนตามระดับเสียง)
        </h3>
        <p className="text-sm text-slate-600 leading-relaxed mb-4">
          กราฟนี้แบ่งข้อมูลการกรนออกเป็น 3 ช่วงระดับเสียง และแสดงตัวเลข 2 ค่าสำหรับแต่ละช่วง:
        </p>
        <div className="grid grid-cols-3 gap-3 mb-4">
          {[
            { range: 'เบา',       db: '< 50 dB',   color: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700' },
            { range: 'ปานกลาง',  db: '50–70 dB',  color: 'bg-amber-50   border-amber-200',   text: 'text-amber-700'   },
            { range: 'ดัง',       db: '> 70 dB',   color: 'bg-red-50     border-red-200',     text: 'text-red-700'     },
          ].map(({ range, db, color, text }) => (
            <div key={range} className={`border rounded-xl p-3 text-center ${color}`}>
              <p className={`font-bold text-base ${text}`}>{range}</p>
              <p className={`text-xs mt-0.5 font-mono ${text} opacity-80`}>{db}</p>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-3 text-sm">
            <span className="w-3 h-3 rounded-sm bg-indigo-500 flex-shrink-0" />
            <span className="text-slate-700"><strong>แท่งสีม่วง (แกนซ้าย)</strong> = จำนวนครั้งที่กรนในช่วงระดับเสียงนั้น</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="w-3 h-3 rounded-sm bg-sky-400 flex-shrink-0" />
            <span className="text-slate-700"><strong>แท่งสีฟ้า (แกนขวา)</strong> = นาทีรวมที่กรนในช่วงระดับเสียงนั้น</span>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-5">
        <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-emerald-500" /> แท็บช่วงเวลา (รายสัปดาห์ / รายเดือน / รายปี)
        </h3>
        <p className="text-sm text-slate-600 leading-relaxed">
          ปุ่มด้านบนกราฟ Histogram ใช้กรองข้อมูลตามช่วงเวลา เพื่อให้เห็นแนวโน้มว่าระดับเสียงการกรน
          มีการเปลี่ยนแปลงเพิ่มขึ้นหรือลดลงตามเวลา
        </p>
      </div>

      <div className="border-t border-slate-100 pt-5">
        <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-500" /> ระดับความเสี่ยง (Risk Levels)
        </h3>
        <div className="space-y-4">
          <RiskPill
            color="bg-emerald-100 text-emerald-700"
            dot="bg-emerald-500"
            label="ปกติ"
            desc="การกรนอยู่ในระดับต่ำ AI ไม่พบรูปแบบที่น่ากังวล สุขภาพการนอนหลับของคุณอยู่ในเกณฑ์ดี"
          />
          <RiskPill
            color="bg-amber-100 text-amber-700"
            dot="bg-amber-500"
            label="เฝ้าระวัง"
            desc="ตรวจพบการกรนในระดับปานกลาง ควรสังเกตอาการและลองปรับท่านอน เช่น นอนตะแคงแทนการนอนหงาย"
          />
          <RiskPill
            color="bg-red-100 text-red-700"
            dot="bg-red-500"
            label="เสี่ยงสูง"
            desc="AI ตรวจพบสัญญาณที่อาจบ่งชี้ถึงภาวะหยุดหายใจขณะหลับ ควรพบแพทย์เพื่อรับการตรวจสอบอย่างเป็นทางการ"
          />
        </div>
      </div>

      <Tip type="danger">
        <strong>ข้อจำกัดความรับผิดชอบทางการแพทย์:</strong> ผลการวิเคราะห์ของระบบ SnoreSense
        เป็นเพียงการแจ้งเตือนเบื้องต้นเพื่อประกอบการตัดสินใจดูแลสุขภาพ ไม่ถือเป็นการวินิจฉัยโรคหรือคำแนะนำทางการแพทย์
        กรุณาปรึกษาแพทย์ผู้เชี่ยวชาญด้านการนอนหลับหากมีความกังวล
      </Tip>
    </div>
  );
}

function FaqContent() {
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        {FAQ_ITEMS.map((item) => (
          <FaqItem key={item.q} question={item.q} answer={item.a} />
        ))}
      </div>
      <Tip type="info">
        หากยังมีคำถามเพิ่มเติม กรุณาติดต่อทีมพัฒนาผ่านช่องทางที่ระบุในระบบ
        หรือตรวจสอบการอัปเดตคู่มือนี้เป็นประจำ
      </Tip>
    </div>
  );
}

const TOPIC_CONTENT = {
  hardware: <HardwareContent />,
  pairing:  <PairingContent />,
  charts:   <ChartsContent />,
  faq:      <FaqContent />,
};

// ── Topic Card ────────────────────────────────────────────────────────────────

function TopicCard({ topic, onOpen }) {
  const { icon: Icon, iconBg, iconColor, headerBg, accentBorder, title, subtitle, preview } = topic;
  return (
    <button
      onClick={() => onOpen(topic)}
      className={`group w-full text-left bg-white rounded-2xl border ${accentBorder} shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden focus:outline-none focus:ring-2 focus:ring-sky-400`}
    >
      <div className={`flex items-center gap-3 px-5 py-4 border-b ${accentBorder} ${headerBg}`}>
        <div className={`p-2.5 ${iconBg} rounded-xl flex-shrink-0`}>
          <Icon className={`w-5 h-5 ${iconColor}`} />
        </div>
        <div className="min-w-0">
          <p className="font-bold text-slate-800 text-sm leading-snug">{title}</p>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>
        </div>
      </div>
      <div className="px-5 py-4 flex items-end justify-between gap-3">
        <p className="text-sm text-slate-600 leading-relaxed">{preview}</p>
        <ChevronRight className={`w-4 h-4 flex-shrink-0 ${iconColor} opacity-0 group-hover:opacity-100 transition-opacity`} />
      </div>
      <div className={`px-5 pb-4`}>
        <span className={`inline-flex items-center gap-1 text-xs font-semibold ${iconColor}`}>
          คลิกเพื่ออ่านรายละเอียด →
        </span>
      </div>
    </button>
  );
}

// ── Modal ─────────────────────────────────────────────────────────────────────

function TopicModal({ topic, onClose }) {
  const { icon: Icon, iconBg, iconColor, headerBg, accentBorder, title, subtitle, id } = topic;

  // Close on Escape key
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  // Prevent body scroll while modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal header */}
        <div className={`flex items-start gap-4 px-6 py-5 border-b ${accentBorder} ${headerBg} flex-shrink-0`}>
          <div className={`p-2.5 ${iconBg} rounded-xl flex-shrink-0`}>
            <Icon className={`w-5 h-5 ${iconColor}`} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-slate-800 leading-snug">{title}</h2>
            <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="flex-shrink-0 p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white/70 transition-colors"
            aria-label="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="overflow-y-auto flex-1 px-6 py-6">
          {TOPIC_CONTENT[id]}
        </div>

        {/* Modal footer */}
        <div className="flex-shrink-0 px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            onClick={onClose}
            className="flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 px-4 py-2 rounded-xl transition-colors"
          >
            <X className="w-4 h-4" />
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function UserManual() {
  const [selectedTopic, setSelectedTopic] = useState(null);
  const isModalOpen = selectedTopic !== null;

  const openModal  = useCallback((topic) => setSelectedTopic(topic), []);
  const closeModal = useCallback(() => setSelectedTopic(null), []);

  return (
    <div className="flex-1 overflow-y-auto">

      {/* Page header */}
      <header className="sticky top-0 z-10 bg-slate-50/90 backdrop-blur border-b border-slate-100 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <div className="p-2 bg-sky-100 rounded-xl">
            <BookOpen className="w-5 h-5 text-sky-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">คู่มือการใช้งาน</h1>
            <p className="text-xs text-slate-400 mt-0.5">SnoreSense · ระบบติดตามสุขภาพการนอนหลับ</p>
          </div>
        </div>
      </header>

      <main className="px-6 py-8 max-w-3xl mx-auto">

        {/* Intro */}
        <div className="mb-8 text-center">
          <p className="text-slate-500 text-sm leading-relaxed max-w-xl mx-auto">
            เลือกหัวข้อที่ต้องการเรียนรู้ด้านล่างเพื่อดูรายละเอียดฉบับเต็ม
            ทุกหัวข้อมีคำแนะนำเป็นภาษาไทยพร้อมภาพประกอบ
          </p>
        </div>

        {/* Topic card grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {TOPICS.map((topic) => (
            <TopicCard key={topic.id} topic={topic} onOpen={openModal} />
          ))}
        </div>

        {/* Bottom note */}
        <div className="mt-8 flex items-start gap-3 bg-slate-50 border border-slate-200 rounded-xl px-5 py-4">
          <Info className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-slate-500 leading-relaxed">
            <strong className="text-slate-700">หมายเหตุ:</strong>{' '}
            ผลการวิเคราะห์ของระบบ SnoreSense เป็นเพียงการแจ้งเตือนเบื้องต้น
            ไม่ถือเป็นการวินิจฉัยโรคหรือคำแนะนำทางการแพทย์
            กรุณาปรึกษาแพทย์ผู้เชี่ยวชาญหากมีความกังวลเกี่ยวกับสุขภาพการนอนหลับ
          </p>
        </div>

        <div className="h-8" />
      </main>

      {/* Modal */}
      {isModalOpen && (
        <TopicModal topic={selectedTopic} onClose={closeModal} />
      )}
    </div>
  );
}
