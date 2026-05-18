# SnoreSense — คู่มือทดสอบในเครื่อง (Local Testing Guide)

เอกสารฉบับนี้พาเดินผ่านการทดสอบระบบ SnoreSense ตั้งแต่ฮาร์ดแวร์ไปจนถึงแดชบอร์ด ทีละขั้น
มุ่งเน้นว่า "อะไรต้องทำงาน อะไรจะเห็น และทำอย่างไรเมื่อไม่เห็น"

ใช้เอกสารนี้คู่กับ `README.md` (รายละเอียดการติดตั้ง) และ `SNORESENSE_SUMMARY.md` (ภาพรวมสถาปัตยกรรม)

---

## 0. ตรวจของให้พร้อมก่อนเริ่ม

ก่อนเริ่ม ต้องมีของในเครื่อง dev ดังนี้

- Docker Desktop / Docker Engine + Compose v2 (`docker compose version` ต้องสำเร็จ)
- Node.js 18+ และ npm
- Python 3.9+ พร้อม pip
- OpenSSL อยู่ใน PATH (`openssl version` สำเร็จ)
- Arduino IDE 2.x หรือ PlatformIO + ESP32 board package
- ไดรเวอร์ USB-to-Serial (CP210x หรือ CH340)
- บอร์ด ESP32 + ไมโครโฟน INMP441 + สายไฟต่อตามคู่มือใน `README.md`

ใน `/etc/hosts` (หรือ `C:\Windows\System32\drivers\etc\hosts`) ต้องมีบรรทัด:

```
127.0.0.1   cpe.local
```

---

## 1. สร้าง self-signed certificate

จาก root ของโปรเจกต์:

```powershell
# Windows
powershell -ExecutionPolicy Bypass -File tools\generate-certs.ps1
```

```bash
# macOS / Linux
bash tools/generate-certs.sh
```

ผลที่ควรเห็น: ไฟล์ `cpe.local.key` และ `cpe.local.crt` ปรากฏใน `docker/nginx/certs/`

แนะนำให้ trust cert ในระบบเพื่อไม่ต้องกด "advanced" ทุกครั้ง:

```powershell
# Windows (PowerShell แบบ Run as Administrator)
Import-Certificate -FilePath docker\nginx\certs\cpe.local.crt `
  -CertStoreLocation Cert:\LocalMachine\Root
```

---

## 2. เปิด infrastructure ผ่าน Docker

```bash
docker compose up -d
docker compose ps
```

ทุก service ต้องเป็น `running (healthy)` หรือ `Up`:

```
NAME                   STATUS
snoresense-postgres    Up (healthy)
snoresense-mosquitto   Up (healthy)
snoresense-nginx       Up (healthy)
```

ทดสอบทีละชั้น:

| สิ่งที่ทดสอบ | คำสั่ง | สิ่งที่ควรเห็น |
|---|---|---|
| Nginx + cert | `curl -k https://cpe.local/` | `SnoreSense Nginx OK — cpe.local WSS reverse proxy` |
| Mosquitto TCP | `docker compose exec mosquitto mosquitto_sub -t 'test' -C 1 -W 2 -v` หรือเปิด MQTTX ต่อ `mqtt://localhost:1883` | เชื่อมต่อสำเร็จ ไม่หลุด |
| Mosquitto WSS ผ่าน Nginx | เปิด MQTTX ต่อ `wss://cpe.local:443/mqtt` (เปิด insecure mode) | สถานะเป็น Connected |
| PostgreSQL | `docker compose exec postgres psql -U postgres -d snoresense_db -c '\l'` | เห็นฐานข้อมูล `snoresense_db` |

ถ้ามี service ไหนไม่ขึ้น ดู log:

```bash
docker compose logs -f nginx
docker compose logs -f mosquitto
docker compose logs -f postgres
```

---

## 3. เตรียม backend

```bash
cd backend
cp .env.example .env       # แก้ JWT_SECRET ก่อนใช้จริง
npm install
npm run db:generate
npm run db:migrate         # สร้างตาราง + PendingDevice ครั้งแรก
npm run db:seed            # (ไม่บังคับ) สร้างบัญชีตัวอย่าง
npm run dev
```

ใน terminal จะเห็น (ตัวอย่างย่อ):

```
SnoreSense Backend พร้อมใช้งานบนพอร์ต 3001
   Local → http://localhost:3001
   LAN (Wi-Fi) → http://192.168.x.x:3001
[MQTT] กำลังเชื่อม broker: wss://cpe.local/mqtt
[MQTT] connect สำเร็จ
[MQTT] subscribed: snoresense/audio/upload (QoS 1)
[MQTT] subscribed: snoresense/discovery (QoS 1)
[MQTT] subscribed: snoresense/status (QoS 1)
```

ถ้า MQTT log บอก `connect ECONNREFUSED` ให้กลับไปดูข้อ 2

ตรวจ API health:
```bash
curl http://localhost:3001/api/health
# → {"status":"ok","ts":"..."}
```

---

## 4. เปิด frontend

terminal ใหม่:
```bash
cd frontend
npm install
npm run dev
```

เปิดเบราว์เซอร์ `http://localhost:5173` แล้ว register บัญชีใหม่ (อย่าใส่ MAC ในตอนนี้ — จะ claim ผ่าน flow Auto-Discovery)

---

## 5. ทดสอบเส้นทาง Serial (ESP32 ↔ Python)

### 5.1 Flash firmware

1. เปิด `firmware/main/main.ino` ใน Arduino IDE
2. Tools → Board → ESP32 Dev Module
3. Tools → Port → เลือกพอร์ตที่ ESP32 ต่ออยู่ (เช่น COM5)
4. Upload speed: 921600
5. กด Upload

หลัง flash เสร็จ เปิด Serial Monitor ที่ baud 921600 ดู debug message (ทุกบรรทัดเริ่มด้วย `# `) ตรวจให้แน่ใจว่าเห็นบรรทัด `# SNRS_BEGIN_STREAM` ก่อน

**สำคัญ: ปิด Serial Monitor ก่อนทำขั้นถัดไป** เพราะ pyserial เปิดพอร์ตทับไม่ได้

### 5.2 บันทึก WAV ด้วยสคริปต์ Python

```bash
cd tools
pip install -r requirements.txt
python serial_audio_recorder.py --list                       # ดูพอร์ตที่มี
python serial_audio_recorder.py --port COM5 --seconds 10 --out test.wav
```

ผลที่ควรเห็น:
```
เปิด Serial: COM5 @ 921600
รอ handshake + magic 'SNRS' จาก ESP32 (timeout 15s)...
sync สำเร็จ — เริ่มบันทึก
   8192 / 320000 byte  (  2.6%)
   ...
   320000 / 320000 byte  (100.0%)
เขียนไฟล์ WAV: test.wav
เสร็จสิ้น  ขนาด=320000 byte  ความยาว=10.0s  ใช้เวลา=10.0s
```

เปิด `test.wav` ในเครื่องเล่นเสียงต้องได้ยินเสียงจริงจากไมโครโฟน

---

## 6. ทดสอบเส้นทาง Network (Auto-Discovery + Claim + Audio)

### 6.1 ให้คอมพิวเตอร์เชื่อม Wi-Fi ของ ESP32

1. ปิด Serial Monitor และสคริปต์ Python (ESP32 ต้องไม่ถูก reset)
2. ใน Wi-Fi setting ของ PC ค้นหา SSID `SnoreSense-Setup`
3. เชื่อมต่อด้วยรหัส `snore12345`
4. ตรวจ IP ของ PC ต้องได้ `192.168.4.x` (เครื่องแรกได้ `192.168.4.2`)

ถ้า IP ไม่ใช่ `192.168.4.2` ให้แก้ `MQTT_BROKER_URI` ใน `firmware/main/main.ino` แล้ว flash ใหม่

### 6.2 เปิด Docker + backend อีกครั้ง (ถ้าเพิ่งเชื่อม Wi-Fi ใหม่)

```bash
docker compose ps        # ตรวจว่ายังรันอยู่
# ถ้าไม่ — `docker compose up -d`
```

### 6.3 เปิด MQTTX subscribe เพื่อดู event เรียลไทม์

ในหน้าต่าง MQTTX ให้ subscribe topic ทั้ง 3:
- `snoresense/audio/upload`
- `snoresense/discovery`
- `snoresense/status`

โดย connect ที่ `wss://cpe.local:443/mqtt` (เปิด insecure mode)

### 6.4 รอ ESP32 ประกาศตัวเอง

หลัง ESP32 boot และต่อ MQTT สำเร็จ MQTTX จะเห็น message:

ที่ `snoresense/discovery` (retained):
```json
{
  "mac": "AA:BB:CC:DD:EE:FF",
  "ip_ap": "192.168.4.1",
  "ip_sta": "",
  "ap_ssid": "SnoreSense-Setup",
  "firmware": "v4.0",
  "sample_rate": 16000,
  "bit_depth": 16,
  "chunk_ms": 2000
}
```

ที่ `snoresense/status` (retained):
```json
{ "mac": "AA:BB:CC:DD:EE:FF", "status": "online", "ip_ap": "192.168.4.1" }
```

backend ควร log ตอบกลับ:
```
[MQTT discovery] upsert PendingDevice mac=AA:BB:CC:DD:EE:FF  fw=v4.0
[MQTT status] mac=AA:BB:CC:DD:EE:FF  status=online
```

### 6.5 Claim อุปกรณ์ผ่าน API

```bash
# ต้อง login ก่อนเพื่อเอา JWT
TOKEN=$(curl -s http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"yourpass"}' \
  | jq -r .token)

# ดูรายการ pending devices
curl http://localhost:3001/api/pending-devices \
  -H "Authorization: Bearer $TOKEN"

# Claim อุปกรณ์
curl -X POST http://localhost:3001/api/pending-devices/AA:BB:CC:DD:EE:FF/claim \
  -H "Authorization: Bearer $TOKEN"
```

หลัง claim สำเร็จ:
- response ส่ง user object พร้อม `espDeviceId` ใหม่กลับมา
- `PendingDevice` row ถูกลบ (GET รายการอีกครั้งจะไม่เห็น MAC นี้)

### 6.6 ทดสอบ audio path

หลังจาก claim แล้ว ESP32 จะส่ง audio chunk ทุก 2 วินาทีต่อไป MQTTX จะเห็น message ที่ `snoresense/audio/upload` ขนาด ~88 KB (base64 ของ WAV 2 วินาที)

backend ควร log:
```
[MQTT audio] บันทึก SnoreLog id=1  user=1  bytes=64044  vol=12.50  risk=NORMAL
[MQTT audio] บันทึก SnoreLog id=2  user=1  bytes=64044  vol=8.30   risk=NORMAL
...
```

ตรวจไฟล์ที่บันทึก:
```bash
ls -la backend/storage/audios/
# ควรเห็นไฟล์ชื่อ <timestamp>-<hex>-snore.wav เพิ่มขึ้นทุก ~2 วินาที
```

เปิดแดชบอร์ดที่ `http://localhost:5173` ต้องเห็น event ใหม่ขึ้นบนกราฟ real-time โดยไม่ต้อง refresh หน้า

### 6.7 ทดสอบ LWT (offline)

ดึงสายไฟ ESP32 ออก รอ ~30 วินาที (เกิน MQTT keep-alive) MQTTX จะเห็น message ใหม่ที่ `snoresense/status`:
```json
{ "mac": "AA:BB:CC:DD:EE:FF", "status": "offline" }
```

backend ควร log:
```
[MQTT status] mac=AA:BB:CC:DD:EE:FF  status=offline
```

หน้า dashboard ควรได้รับ event `deviceStatus` และอัปเดต indicator เป็น offline

---

## 7. ตารางตรวจสอบสรุป

ใช้เป็น quick checklist ตอนทดสอบ:

| ขั้น | ผ่าน |
|---|:---:|
| Docker services 3 ตัวขึ้น healthy | [ ] |
| `https://cpe.local/` ตอบ 200 | [ ] |
| MQTTX ต่อ wss สำเร็จ | [ ] |
| backend log บอก subscribed ครบ 3 topic | [ ] |
| Frontend `http://localhost:5173` ขึ้นและ register ได้ | [ ] |
| ESP32 boot debug ปรากฏใน Serial Monitor | [ ] |
| `serial_audio_recorder.py` อัด WAV ได้สำเร็จ | [ ] |
| PC เชื่อม Wi-Fi `SnoreSense-Setup` ได้และได้ IP `192.168.4.2` | [ ] |
| MQTTX เห็น discovery + status retained | [ ] |
| backend log บอก upsert PendingDevice สำเร็จ | [ ] |
| API `GET /api/pending-devices` ส่ง MAC กลับมา | [ ] |
| Claim สำเร็จ — User.espDeviceId อัปเดต, PendingDevice หาย | [ ] |
| MQTTX เห็น audio chunk ทุก 2 วินาที | [ ] |
| backend log บอก SnoreLog บันทึกสำเร็จ | [ ] |
| Dashboard เห็น event ใหม่แบบ real-time | [ ] |
| ดึงไฟ ESP32 → status เปลี่ยนเป็น offline ผ่าน LWT | [ ] |

---

## 8. ปัญหาที่พบบ่อย

| อาการ | สาเหตุที่เป็นไปได้ | วิธีแก้ |
|---|---|---|
| `openssl: command not found` | ไม่มี OpenSSL ใน PATH | `winget install ShiningLight.OpenSSL.Light` (Windows) หรือ `brew install openssl` (mac) |
| `https://cpe.local/` browser warn | cert ยังไม่ trust | Import `cpe.local.crt` เข้า Trusted Root |
| backend `[MQTT] error: connect ECONNREFUSED` | docker compose ลง หรือ `cpe.local` ไม่ resolve เป็น 127.0.0.1 | `docker compose ps` + ตรวจไฟล์ hosts |
| `serial_audio_recorder.py` timeout รอ magic | Serial Monitor ค้างเปิดอยู่ หรือ firmware ไม่ใช่ v3+ | ปิด Serial Monitor + flash firmware ใหม่ |
| ESP32 publish discovery แต่ backend ไม่เห็น | URI ใน firmware ไม่ตรงกับ Nginx จริง | ตรวจ `MQTT_BROKER_URI` ใน `main.ino` + IP จริงของ PC |
| Audio publish แต่ backend log `ไม่พบ user ผูก MAC` | ยังไม่ได้ claim อุปกรณ์ | เรียก `POST /api/pending-devices/<mac>/claim` |
| EADDRINUSE port 3001 | backend ค้างจาก session ก่อน | `npx kill-port 3001` แล้วเริ่มใหม่ |
| MQTTX connect WSS แล้วหลุดทันที | cert verify ไม่ผ่าน | ในการตั้งค่า connection เปิด `SSL/TLS` + เปิด `Strict Validate Certificate = false` |

---

## 9. คำสั่งสำคัญสรุป

```bash
# Infrastructure
docker compose up -d
docker compose logs -f mosquitto
docker compose down

# Backend
cd backend && npm run dev
cd backend && npm run db:studio    # GUI ดูข้อมูลในตาราง

# Frontend
cd frontend && npm run dev

# Serial tools
cd tools && python serial_audio_recorder.py --list
cd tools && python serial_audio_recorder.py --port COM5 --seconds 10 --out test.wav

# ตรวจ MQTT จาก CLI (เครื่องที่มี mosquitto-clients)
mosquitto_sub -h cpe.local -p 1883 -t 'snoresense/#' -v
```
