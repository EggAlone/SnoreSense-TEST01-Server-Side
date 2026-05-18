# SnoreSense — เอกสารสรุปสถาปัตยกรรม

เอกสารฉบับนี้สรุปภาพรวมของระบบ SnoreSense ในระดับสถาปัตยกรรม
ใช้เป็น "แผนที่" ให้ผู้ที่เพิ่งเข้ามาในโปรเจกต์เข้าใจว่าแต่ละชิ้นส่วนคืออะไร
ทำหน้าที่อะไร และส่งข้อมูลให้กันด้วยช่องทางใด

สำหรับขั้นตอนติดตั้งและทดสอบรายละเอียด ดู `README.md` และ `LOCAL_TESTING_GUIDE.md`

---

## 1. วัตถุประสงค์ของระบบ

SnoreSense เป็นแพลตฟอร์มตรวจจับและวิเคราะห์เสียงกรนตอนนอน ประกอบด้วย:

- อุปกรณ์ฮาร์ดแวร์ (ESP32 + INMP441) ติดตั้งไว้ในห้องนอน
- โครงสร้างพื้นฐานในเครื่องคอมพิวเตอร์ (Nginx + Mosquitto + PostgreSQL) ที่รันผ่าน Docker
- เซิร์ฟเวอร์ Node.js/Express ที่บันทึกเหตุการณ์ลง PostgreSQL และ broadcast แบบ real-time
- หน้าเว็บ React (Vite) ที่แสดงสถิติ กราฟ และรายการการแจ้งเตือนรายคืน

---

## 2. เส้นทางข้อมูล (Data Flow)

ระบบมี 2 เส้นทางที่ทำงานพร้อมกันได้:

### 2.1 เส้นทาง Serial (สำหรับเก็บข้อมูล/เทรนโมเดล)

```
INMP441 --I2S--> ESP32 --USB Serial (921600 baud, PCM)--> serial_audio_recorder.py --> *.wav
```

ใช้ตอน dev เพื่อพิสูจน์ว่าฮาร์ดแวร์ทำงาน และเก็บไฟล์ WAV ไว้ใช้ฝึก AI

### 2.2 เส้นทาง Network (runtime หลัก)

```
INMP441 --I2S--> ESP32 --WSS (MQTT)--> Nginx :443 --WS plain--> Mosquitto :9001
                                                                       |
                                                                       v
                                                              Node.js / Express
                                                            (mqttSubscriber.js)
                                                                       |
                                                       +---------------+---------------+
                                                       |               |               |
                                                       v               v               v
                                                  PostgreSQL      Disk (.wav)     Socket.IO --> React
```

ESP32 เผยแพร่ข้อมูล 3 ประเภทผ่าน MQTT:

| Topic | จุดประสงค์ | จังหวะ |
|---|---|---|
| `snoresense/audio/upload` | WAV ความยาว 2 วินาที (base64) + metadata | ทุก 2 วินาที |
| `snoresense/discovery`    | MAC, IP, firmware version ตอนต่อสำเร็จ | ครั้งเดียวต่อการเชื่อมต่อ |
| `snoresense/status`       | online / offline (LWT) | ตอน connect และตอน disconnect อัตโนมัติ |

---

## 3. โทโพโลยีเครือข่าย

ในสภาพแวดล้อม dev ESP32 ทำตัวเป็นเครื่องปล่อย Wi-Fi (Soft AP) คอมพิวเตอร์ที่รัน Docker จะเข้ามาเชื่อมต่อในวงเดียวกัน:

```
                   +--------------------+
                   |  ESP32 (firmware)  |
                   |  192.168.4.1       |
                   |  AP: SnoreSense-Setup
                   +---------+----------+
                             |
                             | Wi-Fi 2.4 GHz
                             |
                   +---------v----------+
                   |  PC                |
                   |  192.168.4.2       |
                   |  - Nginx :443      |
                   |  - Mosquitto       |
                   |  - PostgreSQL      |
                   |  - Express backend |
                   |  - Vite dev server |
                   +--------------------+
```

ชื่อโฮสต์ `cpe.local` ผูกกับ `127.0.0.1` ในไฟล์ hosts ของ PC เพื่อให้ใบรับรอง self-signed ตรงกับ CN/SAN เวลาเบราว์เซอร์หรือ MQTTX เปิด `https://cpe.local/`

ESP32 ไม่ resolve `.local` ได้เอง จึงเชื่อมต่อด้วย IP `192.168.4.2:443` ตรงๆ และตั้ง `skip_cert_common_name_check = true` เพื่อข้ามการตรวจ CN

---

## 4. ส่วนประกอบและไฟล์สำคัญ

### 4.1 Firmware (`firmware/main/main.ino`)

- ESP32 + INMP441 ผ่าน I2S (16 kHz, 16-bit, mono)
- Soft AP + STA (optional)
- ส่ง PCM ดิบออก Serial 921600 baud (โปรโตคอลเดียวกับ `serial_audio_recorder.py`)
- MQTT over WSS ผ่าน `esp_mqtt_client` ของ ESP-IDF
- Auto-Discovery: publish `snoresense/discovery` ตอน connect
- LWT: ตั้งให้โบรกเกอร์ส่ง `offline` ที่ `snoresense/status` อัตโนมัติ
- เก็บบัฟเฟอร์ WAV 2 วินาทีใน `.bss` (64 KB) และ encode base64 ใน publish task บน core 0 เพื่อไม่ block I2S บน core 1

### 4.2 โครงสร้างพื้นฐาน (`docker-compose.yml`)

| Service | Image | หน้าที่ | Port host |
|---|---|---|---|
| `postgres`  | `postgres:16-alpine`          | ฐานข้อมูลหลัก | 5432 |
| `mosquitto` | `eclipse-mosquitto:2`         | MQTT broker (TCP+WS) | 1883 |
| `nginx`     | `nginx:1.27-alpine`           | TLS termination + WSS reverse proxy | 80, 443 |

Config ไฟล์:
- `docker/nginx/nginx.conf` — รับ `wss://cpe.local:443/mqtt` → forward ไป `http://mosquitto:9001`
- `docker/mosquitto/mosquitto.conf` — listener 1883 (TCP MQTT) + 9001 (WebSocket)
- `docker/nginx/certs/` — self-signed cert (สร้างด้วย `tools/generate-certs.ps1` / `.sh`)

### 4.3 Backend (`backend/`)

```
backend/
├── src/
│   ├── server.js                Composition root (Express + Socket.IO + MQTT subscriber)
│   ├── config/
│   │   ├── database.js          Prisma client singleton
│   │   └── socket.js            Socket.IO setup (rooms ตาม user:<id>)
│   ├── controllers/
│   │   └── audioController.js   Multer parser + uploadAudio + saveSnoreLog
│   ├── middleware/
│   │   └── auth.js              JWT verification
│   ├── routes/
│   │   └── apiRoutes.js         REST endpoints ทั้งหมด (auth, users, sessions, snore-logs, pending-devices)
│   └── services/
│       └── mqttSubscriber.js    subscribe ทั้ง 3 topic + handler แยกตามชนิด
├── prisma/
│   └── schema.prisma            User, SleepSession, SnoreLog, AuthToken, PendingDevice
└── storage/
    └── audios/                  ไฟล์ .wav ที่ subscriber บันทึก (.gitignore)
```

โมเดลในฐานข้อมูล:

| Model | จุดประสงค์ |
|---|---|
| `User`          | บัญชีผู้ใช้ พร้อม `espDeviceId` (MAC ของอุปกรณ์ที่ claim แล้ว) |
| `SleepSession`  | หนึ่ง row = หนึ่งคืน (22:00–06:00) สรุป totalSnoreMin / overallRisk |
| `SnoreLog`      | หนึ่ง row = หนึ่งเหตุการณ์กรนที่ subscriber บันทึก |
| `AuthToken`     | refresh/revoke JWT (ใช้ในอนาคต) |
| `PendingDevice` | อุปกรณ์ที่ประกาศตัวเองแต่ยังไม่มี user อ้างสิทธิ์ (Auto-Discovery) |

### 4.4 Frontend (`frontend/`)

- Vite + React 18 + Tailwind 3 + Recharts
- ใช้ Socket.IO client เพื่อรับ event `newSnoreEvent`, `deviceStatus`, `pendingDeviceUpdated`
- ข้อความ UI ทั้งหมดเป็นภาษาไทย (ตาม convention โครงการ)

### 4.5 เครื่องมือฝั่ง PC (`tools/`)

| ไฟล์ | จุดประสงค์ |
|---|---|
| `serial_audio_recorder.py` | อ่าน PCM จาก Serial port → เขียนเป็น `.wav` |
| `requirements.txt`         | `pyserial` |
| `generate-certs.ps1`       | สร้าง self-signed cert บน Windows |
| `generate-certs.sh`        | สร้าง self-signed cert บน macOS/Linux |

---

## 5. Auto-Discovery Flow

ขั้นตอนการอ้างสิทธิ์อุปกรณ์ใหม่:

```
1) ESP32 boot → connect MQTT → publish snoresense/discovery (mac, ip, firmware, ...)
2) backend subscriber รับ → ถ้า MAC ยังไม่มีใน User.espDeviceId → upsert PendingDevice
3) ผู้ใช้ login → frontend เรียก GET /api/pending-devices → เห็น MAC พร้อม "Claim"
4) ผู้ใช้กด Claim → frontend เรียก POST /api/pending-devices/<mac>/claim
   - backend ตรวจว่ายังไม่ถูก user อื่น claim
   - ทำ transaction: update User.espDeviceId + delete PendingDevice
5) ESP32 ส่ง audio chunk ต่อ → backend findUserByMac() เจอ → บันทึก SnoreLog เป็นปกติ
```

ตอน ESP32 หลุดการเชื่อมต่อ:
- โบรกเกอร์ trigger LWT → publish `{status:"offline"}` retained ที่ `snoresense/status`
- backend handler อัปเดต `PendingDevice.online = false` หรือ broadcast `deviceStatus` event ให้ frontend ของเจ้าของ

---

## 6. ขอบเขตและข้อจำกัด

- โหมด dev เปิด `allow_anonymous true` ใน Mosquitto — production ต้องเปลี่ยนเป็น password_file + ACL
- ใช้ self-signed cert ที่ skip CN check — production ต้องใช้ cert จาก CA ที่น่าเชื่อถือ
- ไม่มี on-device AI model ปัจจุบันใช้ heuristic จากระดับเสียง (`riskFromVolume`) เป็นตัวจำแนกความเสี่ยง
- ESP32 ไม่มี RTC จึงไม่ใส่ `recordedAt` ใน payload — backend ใช้เวลาฝั่งเซิร์ฟเวอร์เป็นค่าตั้งต้น
- buffer ใน firmware ใช้ ~150 KB peak — แนะนำบอร์ดที่มี PSRAM
