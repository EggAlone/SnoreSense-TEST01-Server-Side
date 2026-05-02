// ─── Mock data — Ahmed's personal sleep health records ───────────────────────
// NOTE: All variable/key names remain in English per project convention.

export const mockUser = {
  id:    1,
  name:  'Ahmed Rasyid',
  email: 'ahmed@snoresense.com',
};

export const tonightSummary = {
  date:              'วันศุกร์ที่ 2 พฤษภาคม 2569',
  sleepStart:        '22:45 น.',
  sleepEnd:          '06:15 น.',
  totalSleepMinutes: 450,   // 7 ชม. 30 นาที
  totalSnoreMinutes: 45,
  snorePercent:      10,
  riskLevel:         'WARNING',
  eventCount:        14,
};

// นาทีที่กรนต่อชั่วโมง — กราฟเส้น
export const hourlySnoreData = [
  { time: '22:00', snoring: 0  },
  { time: '23:00', snoring: 8  },
  { time: '00:00', snoring: 15 },
  { time: '01:00', snoring: 22 },
  { time: '02:00', snoring: 35 },
  { time: '03:00', snoring: 18 },
  { time: '04:00', snoring: 12 },
  { time: '05:00', snoring: 5  },
  { time: '06:00', snoring: 2  },
];

// สรุปรายวันย้อนหลัง 7 วัน — กราฟแท่ง
export const weeklySnoreData = [
  { day: 'จ.',  date: '26 เม.ย.', duration: 18, riskLevel: 'NORMAL'    },
  { day: 'อ.',  date: '27 เม.ย.', duration: 42, riskLevel: 'WARNING'   },
  { day: 'พ.',  date: '28 เม.ย.', duration: 75, riskLevel: 'HIGH_RISK' },
  { day: 'พฤ.', date: '29 เม.ย.', duration: 31, riskLevel: 'WARNING'   },
  { day: 'ศ.',  date: '30 เม.ย.', duration: 10, riskLevel: 'NORMAL'    },
  { day: 'ส.',  date: '1 พ.ค.',   duration: 55, riskLevel: 'WARNING'   },
  { day: 'อา.', date: '2 พ.ค.',   duration: 45, riskLevel: 'WARNING'   },
];

// ประวัติการนอนหลับย้อนหลัง — ตารางประวัติ
export const historyData = [
  {
    id: 1,
    date: '2 พฤษภาคม 2569',
    sleepStart: '22:45 น.',
    sleepEnd:   '06:15 น.',
    totalSleep: '7 ชม. 30 นาที',
    snoreDuration: '45 นาที',
    eventCount: 14,
    riskLevel:  'WARNING',
    aiAnalysis: 'ตรวจพบการกรนระดับปานกลาง เหตุการณ์กรนส่วนใหญ่เกิดในช่วงเวลา 01:00–03:00 น. แนะนำให้ลองนอนตะแคงเพื่อช่วยลดการกรน',
  },
  {
    id: 2,
    date: '1 พฤษภาคม 2569',
    sleepStart: '23:30 น.',
    sleepEnd:   '05:45 น.',
    totalSleep: '6 ชม. 15 นาที',
    snoreDuration: '55 นาที',
    eventCount: 19,
    riskLevel:  'WARNING',
    aiAnalysis: 'ระยะเวลาการกรนสูงกว่าค่าเฉลี่ย ตรวจพบความถี่การกรนเพิ่มขึ้นในช่วงหลับลึก ควรสังเกตอาการต่อเนื่อง',
  },
  {
    id: 3,
    date: '30 เมษายน 2569',
    sleepStart: '22:00 น.',
    sleepEnd:   '06:00 น.',
    totalSleep: '8 ชม.',
    snoreDuration: '10 นาที',
    eventCount: 4,
    riskLevel:  'NORMAL',
    aiAnalysis: 'พบการกรนน้อยมาก รูปแบบการนอนหลับอยู่ในเกณฑ์ปกติ คุณภาพการนอนหลับดีเยี่ยม',
  },
  {
    id: 4,
    date: '29 เมษายน 2569',
    sleepStart: '23:00 น.',
    sleepEnd:   '06:30 น.',
    totalSleep: '7 ชม. 30 นาที',
    snoreDuration: '31 นาที',
    eventCount: 11,
    riskLevel:  'WARNING',
    aiAnalysis: 'การกรนระดับเล็กน้อยถึงปานกลาง ไม่พบรูปแบบการหยุดหายใจขณะหลับในคืนนี้',
  },
  {
    id: 5,
    date: '28 เมษายน 2569',
    sleepStart: '22:30 น.',
    sleepEnd:   '05:30 น.',
    totalSleep: '7 ชม.',
    snoreDuration: '75 นาที',
    eventCount: 28,
    riskLevel:  'HIGH_RISK',
    aiAnalysis: 'ตรวจพบการกรนรุนแรงร่วมกับการหยุดหายใจไม่สม่ำเสมอ อาจเป็นสัญญาณของภาวะหยุดหายใจขณะหลับ (Sleep Apnea) กรุณาพบแพทย์เพื่อรับการตรวจวินิจฉัย',
  },
  {
    id: 6,
    date: '27 เมษายน 2569',
    sleepStart: '23:15 น.',
    sleepEnd:   '06:45 น.',
    totalSleep: '7 ชม. 30 นาที',
    snoreDuration: '42 นาที',
    eventCount: 15,
    riskLevel:  'WARNING',
    aiAnalysis: 'การกรนระดับปานกลาง ตรวจพบความถี่เพิ่มขึ้นในช่วงเวลา 00:00–02:00 น.',
  },
  {
    id: 7,
    date: '26 เมษายน 2569',
    sleepStart: '22:45 น.',
    sleepEnd:   '06:15 น.',
    totalSleep: '7 ชม. 30 นาที',
    snoreDuration: '18 นาที',
    eventCount: 7,
    riskLevel:  'NORMAL',
    aiAnalysis: 'พบกิจกรรมการกรนน้อย รูปแบบการนอนหลับอยู่ในเกณฑ์ปกติ',
  },
];
