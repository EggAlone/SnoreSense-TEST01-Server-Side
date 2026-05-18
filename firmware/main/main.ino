/* ════════════════════════════════════════════════════════════════════
 *  SnoreSense ESP32 Firmware — main.ino  (v4.0)
 *  ────────────────────────────────────────────────────────────────────
 *  รวมทุกหน้าที่ของอุปกรณ์ไว้ในไฟล์เดียว:
 *    1) อ่านเสียงจากไมโครโฟน INMP441 ผ่าน I2S
 *       คุณภาพ 16 kHz × 16-bit × mono  (1 ช่อง)
 *
 *    2) ส่ง PCM ดิบออก Serial port (baud 921600)
 *       เพื่อให้ tools/serial_audio_recorder.py อัดเป็นไฟล์ .wav ได้พร้อมกัน
 *       โปรโตคอลฝั่ง Serial ยังเป็นแบบเดิม (text หัวด้วย "# " + magic 'SNRS')
 *
 *    3) เปิด Soft AP "SnoreSense-Setup" ให้คอมพิวเตอร์ที่รัน Nginx/Mosquitto
 *       เข้ามาเชื่อมต่อในวงเดียวกัน
 *         ESP32  → 192.168.4.1   (gateway)
 *         PC     → 192.168.4.2   (client ตัวแรกที่เข้ามา)
 *
 *    4) เป็น MQTT client ผ่าน WSS (WebSocket Secure)
 *       ปลายทาง: wss://192.168.4.2:443/mqtt
 *       (Nginx รับ TLS แล้ว forward ไปให้ Mosquitto ที่ ws://mosquitto:9001/mqtt)
 *       เนื่องจาก cert เป็น self-signed → เปิด skip_cert_common_name_check
 *
 *    5) ทุกๆ 2 วินาที สร้างไฟล์ WAV ในหน่วยความจำ → encode base64
 *       → ห่อใน JSON → publish ที่หัวข้อ snoresense/audio/upload
 *       (รูปแบบ payload ตรงกับ backend/src/services/mqttSubscriber.js)
 *
 *    6) Auto-Discovery: เมื่อต่อ MQTT สำเร็จ ส่ง JSON ที่หัวข้อ
 *       snoresense/discovery ทันที (มี mac + ip + ssid + firmware)
 *
 *    7) LWT (Last Will and Testament): ตั้งให้โบรกเกอร์ส่งสถานะ "offline"
 *       อัตโนมัติที่หัวข้อ snoresense/status เมื่อ ESP32 หลุดการเชื่อมต่อ
 *       เมื่อกลับมาต่อได้สำเร็จ firmware จะส่ง "online" เองทันที (retained)
 *
 *  ────────────────────────────────────────────────────────────────────
 *  ไลบรารีที่ต้องติดตั้งเพิ่มจาก Arduino Library Manager:
 *    - ArduinoJson  (โดย Benoit Blanchon — v6.x)
 *
 *  ไลบรารีที่มากับ ESP32 Arduino Core อยู่แล้ว (ไม่ต้องลงเพิ่ม):
 *    - WiFi.h
 *    - driver/i2s.h
 *    - esp_mac.h
 *    - mqtt_client.h        (esp-mqtt จาก ESP-IDF — รองรับ wss:// แบบเนทีฟ)
 *    - mbedtls/base64.h     (encoder สำหรับ base64)
 *
 *  ────────────────────────────────────────────────────────────────────
 *  หมายเหตุสำคัญเรื่อง Serial Protocol:
 *  ────────────────────────────────────────────────────────────────────
 *  หลังจาก setup() ส่ง magic 4 byte "SNRS" ออก Serial แล้ว
 *  Serial จะกลายเป็น "ไบนารี PCM ล้วน" ตลอดเวลา
 *  >>> ห้ามมี Serial.print()/Serial.println() ในส่วน runtime <<<
 *  ไม่เช่นนั้นไฟล์ .wav ที่ฝั่ง PC อัดจะมีตัวอักษรขยะปนเข้ามา
 *
 *  log ของ MQTT runtime events (connect/publish/error) จะ "เงียบ" บน Serial
 *  ถ้าต้องการตรวจสอบ ใช้ docker compose logs ของ mosquitto/backend แทน
 * ════════════════════════════════════════════════════════════════════ */

#include <Arduino.h>
#include <WiFi.h>
#include <driver/i2s.h>
#include <esp_mac.h>
#include <ArduinoJson.h>
#include <mbedtls/base64.h>

extern "C" {
  #include "mqtt_client.h"
}

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 1: ค่าที่ผู้ใช้แก้ไขได้   (>>> EDIT ME <<<)
 * ════════════════════════════════════════════════════════════════════ */

/* ── Soft AP: ESP32 จะปล่อย Wi-Fi ในชื่อนี้ ───────────────────────── */
static const char*   AP_SSID         = "SnoreSense-Setup";
static const char*   AP_PASSWORD     = "snore12345";   // อย่างน้อย 8 ตัวอักษร
static const uint8_t AP_CHANNEL      = 6;
static const bool    AP_HIDDEN       = false;
static const uint8_t AP_MAX_CONNS    = 4;

/* ── Wi-Fi STA (เผื่อใช้คู่กับ Wi-Fi ภายในบ้าน):
 *      ถ้าไม่ต้องการเชื่อมต่อ STA ปล่อย SSID เป็นค่าว่าง ""
 *      ในโหมด AP_STA นี้ ESP32 ยังเปิด Soft AP ตลอดเวลา                 */
static const char*   STA_SSID        = "";
static const char*   STA_PASSWORD    = "";

/* ── MQTT broker (WSS ผ่าน Nginx reverse proxy):
 *      Nginx ที่เครื่อง PC รับ TLS ที่ port 443 แล้ว forward
 *      ไปยัง Mosquitto WebSocket listener (port 9001) ใน docker network
 *      สาเหตุที่ใช้ IP ไม่ใช่ cpe.local: ESP32 ไม่ resolve mDNS
 *      โดยปริยาย — เครื่อง PC เป็น client แรกใน AP จึงได้ 192.168.4.2     */
static const char*   MQTT_BROKER_URI = "wss://192.168.4.2:443/mqtt";

/* ── หัวข้อ MQTT (ต้องตรงกับฝั่ง backend) ────────────────────────── */
static const char*   TOPIC_AUDIO     = "snoresense/audio/upload";
static const char*   TOPIC_DISCOVERY = "snoresense/discovery";
static const char*   TOPIC_STATUS    = "snoresense/status";

/* ── เวอร์ชันของ firmware (แจ้งใน discovery payload) ─────────────── */
static const char*   FIRMWARE_VERSION = "v4.0";

/* ── Baud rate และขนาด TX buffer ของ Serial ──────────────────────── */
static const uint32_t SERIAL_BAUD      = 921600;
static const size_t   SERIAL_TX_BUFFER = 2048;

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 2: ขา I2S ของไมโครโฟน INMP441
 *
 *    INMP441         ESP32
 *    ────────────────────────
 *    VDD       →     3V3
 *    GND       →     GND
 *    L/R       →     GND      (เลือกช่อง left)
 *    SD  DOUT  →     GPIO 32
 *    SCK BCLK  →     GPIO 14
 *    WS  LRCL  →     GPIO 15
 * ════════════════════════════════════════════════════════════════════ */
#define I2S_SCK_PIN    14
#define I2S_WS_PIN     15
#define I2S_SD_PIN     32
#define I2S_PORT       I2S_NUM_0

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 3: คุณภาพเสียงและขนาดบัฟเฟอร์
 * ════════════════════════════════════════════════════════════════════ */
static const uint32_t SAMPLE_RATE     = 16000;
static const uint16_t BITS_PER_SAMPLE = 16;
static const uint16_t NUM_CHANNELS    = 1;

/* ── อ่าน I2S ครั้งละ 512 sample = 32 ms ที่ 16 kHz ──────────────── */
static const size_t   I2S_CHUNK_SAMPLES = 512;

/* ── ความยาว 1 chunk ที่จะ publish ผ่าน MQTT (2 วินาที) ──────────── */
static const uint32_t CHUNK_DURATION_MS  = 2000;
static const size_t   SAMPLES_PER_CHUNK  = (SAMPLE_RATE * CHUNK_DURATION_MS) / 1000;  // = 32,000
static const size_t   PCM_BYTES_PER_CHUNK = SAMPLES_PER_CHUNK * sizeof(int16_t);       // = 64,000
static const size_t   WAV_HEADER_SIZE    = 44;
static const size_t   WAV_TOTAL_SIZE     = WAV_HEADER_SIZE + PCM_BYTES_PER_CHUNK;       // = 64,044

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 4: บัฟเฟอร์และ state แบบ global
 * ════════════════════════════════════════════════════════════════════ */

/* I2S read buffer (32-bit จาก DMA → shift เป็น 16-bit) */
static int32_t  g_i2sChunk[I2S_CHUNK_SAMPLES];
static int16_t  g_pcmChunk[I2S_CHUNK_SAMPLES];

/* WAV buffer 2 วินาที — global static อยู่ใน .bss ไม่กิน heap */
static uint8_t  g_wavBuffer[WAV_TOTAL_SIZE];
static volatile size_t   g_wavOffset = WAV_HEADER_SIZE;        // ตำแหน่งเขียนปัจจุบัน
static volatile bool     g_publishInFlight = false;            // กำลังส่ง MQTT อยู่
static volatile uint64_t g_publishCount    = 0;                // นับจำนวนครั้ง publish

/* ค่าระดับเสียงสะสม (ใช้คำนวณ volumeLevel เฉลี่ยของ 2 วินาที) */
static volatile uint64_t g_sumAbsSample = 0;
static volatile uint32_t g_numSamples   = 0;

/* MQTT client + state */
static esp_mqtt_client_handle_t g_mqttClient    = NULL;
static volatile bool             g_mqttConnected = false;

/* MAC address (ใช้เป็น espDeviceId ในทุก payload) */
static char g_macStr[18] = {0};

/* Semaphore สำหรับปลุก publish task เมื่อ buffer เต็ม */
static SemaphoreHandle_t g_publishSem = NULL;

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 5: ฟังก์ชันสำหรับเขียน WAV header
 *  ────────────────────────────────────────────────────────────────────
 *  รูปแบบ WAV ที่ใช้: PCM (uncompressed) — 44 byte header มาตรฐาน
 *  เขียน little-endian ตามที่ ESP32 เป็นโดยกำเนิด
 * ════════════════════════════════════════════════════════════════════ */
static inline void writeUint16LE(uint8_t* p, uint16_t v) {
  p[0] = (uint8_t)(v & 0xFF);
  p[1] = (uint8_t)((v >> 8) & 0xFF);
}
static inline void writeUint32LE(uint8_t* p, uint32_t v) {
  p[0] = (uint8_t)(v & 0xFF);
  p[1] = (uint8_t)((v >> 8) & 0xFF);
  p[2] = (uint8_t)((v >> 16) & 0xFF);
  p[3] = (uint8_t)((v >> 24) & 0xFF);
}

static void writeWavHeader(uint8_t* buf, uint32_t pcmBytes) {
  const uint32_t byteRate   = SAMPLE_RATE * NUM_CHANNELS * (BITS_PER_SAMPLE / 8);
  const uint16_t blockAlign = NUM_CHANNELS * (BITS_PER_SAMPLE / 8);

  memcpy(buf + 0, "RIFF", 4);
  writeUint32LE(buf + 4,  36 + pcmBytes);   // file size - 8
  memcpy(buf + 8, "WAVE", 4);
  memcpy(buf + 12, "fmt ", 4);
  writeUint32LE(buf + 16, 16);              // fmt chunk size
  writeUint16LE(buf + 20, 1);               // PCM
  writeUint16LE(buf + 22, NUM_CHANNELS);
  writeUint32LE(buf + 24, SAMPLE_RATE);
  writeUint32LE(buf + 28, byteRate);
  writeUint16LE(buf + 32, blockAlign);
  writeUint16LE(buf + 34, BITS_PER_SAMPLE);
  memcpy(buf + 36, "data", 4);
  writeUint32LE(buf + 40, pcmBytes);        // data chunk size
}

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 6: MQTT event handler
 *  ────────────────────────────────────────────────────────────────────
 *  callback ที่ esp-mqtt เรียกมาเมื่อมีเหตุการณ์ (connect/disconnect/error)
 *  หมายเหตุ: ห้าม Serial.print() ในนี้หลัง stream เริ่มแล้ว (ดูคำเตือนต้นไฟล์)
 * ════════════════════════════════════════════════════════════════════ */
static void publishDiscovery();
static void publishStatusOnline();

static void onMqttEvent(void* handler_args, esp_event_base_t base,
                        int32_t event_id, void* event_data) {
  esp_mqtt_event_handle_t event = (esp_mqtt_event_handle_t) event_data;

  switch ((esp_mqtt_event_id_t) event_id) {
    case MQTT_EVENT_CONNECTED:
      g_mqttConnected = true;
      // ส่ง discovery + status online ทันทีที่ต่อสำเร็จ
      publishDiscovery();
      publishStatusOnline();
      break;

    case MQTT_EVENT_DISCONNECTED:
      g_mqttConnected = false;
      // ไม่ต้องทำอะไรเพิ่ม — esp-mqtt จะ reconnect อัตโนมัติ
      // และโบรกเกอร์จะส่ง LWT ("offline") ให้ subscriber ของ topic status
      break;

    case MQTT_EVENT_ERROR:
      // เงียบในช่วง runtime เพื่อรักษา Serial stream ให้สะอาด
      break;

    default:
      break;
  }
}

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 7: ตั้งค่า MQTT client (WSS + LWT)
 *  ────────────────────────────────────────────────────────────────────
 *  - URI:                    wss://192.168.4.2:443/mqtt
 *  - skip cert verification: เปิด เพราะใช้ self-signed cert
 *  - buffer.size / out_size: 100 KB รองรับ payload 2-sec WAV + base64
 *  - LWT:                    publish "offline" ที่ snoresense/status (retained)
 * ════════════════════════════════════════════════════════════════════ */
static void initMqtt() {
  // สร้าง LWT payload (offline status)
  static char lwtPayload[96];
  int lwtLen = snprintf(lwtPayload, sizeof(lwtPayload),
    "{\"mac\":\"%s\",\"status\":\"offline\"}", g_macStr);

  esp_mqtt_client_config_t cfg = {};
  cfg.broker.address.uri = MQTT_BROKER_URI;

  // self-signed cert ในวง dev: ปิดการตรวจ CN (ตรงกับ setInsecure() ฝั่ง Arduino)
  cfg.broker.verification.skip_cert_common_name_check = true;
  // หมายเหตุ: ESP-TLS จะ "accept all" เมื่อไม่มี CA bundle และ skip CN check
  //         พฤติกรรมนี้เทียบเท่ากับ WiFiClientSecure::setInsecure()

  cfg.credentials.client_id   = g_macStr;        // ใช้ MAC เป็น client id

  cfg.session.last_will.topic    = TOPIC_STATUS;
  cfg.session.last_will.msg      = lwtPayload;
  cfg.session.last_will.msg_len  = lwtLen;
  cfg.session.last_will.qos      = 1;
  cfg.session.last_will.retain   = 1;            // retained ให้ subscriber รุ่นถัดมาเห็นด้วย

  cfg.session.keepalive          = 30;
  cfg.network.reconnect_timeout_ms = 5000;       // retry ทุก 5 วินาทีถ้าหลุด

  // buffer ใหญ่พอสำหรับ payload 2-sec WAV หลัง base64 (~88 KB)
  cfg.buffer.size      = 100 * 1024;
  cfg.buffer.out_size  = 100 * 1024;

  g_mqttClient = esp_mqtt_client_init(&cfg);
  esp_mqtt_client_register_event(g_mqttClient, (esp_mqtt_event_id_t)ESP_EVENT_ANY_ID,
                                 onMqttEvent, NULL);
  esp_mqtt_client_start(g_mqttClient);
}

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 8: Helper publish payloads (discovery / status online)
 * ════════════════════════════════════════════════════════════════════ */
static void publishDiscovery() {
  if (!g_mqttClient || !g_mqttConnected) return;

  StaticJsonDocument<256> doc;
  doc["mac"]          = g_macStr;
  doc["ip_ap"]        = WiFi.softAPIP().toString();
  doc["ip_sta"]       = WiFi.localIP().toString();
  doc["ap_ssid"]      = AP_SSID;
  doc["firmware"]     = FIRMWARE_VERSION;
  doc["sample_rate"]  = SAMPLE_RATE;
  doc["bit_depth"]    = BITS_PER_SAMPLE;
  doc["chunk_ms"]     = CHUNK_DURATION_MS;

  char buf[320];
  size_t n = serializeJson(doc, buf, sizeof(buf));
  esp_mqtt_client_publish(g_mqttClient, TOPIC_DISCOVERY, buf, n, 1, 0);
}

static void publishStatusOnline() {
  if (!g_mqttClient || !g_mqttConnected) return;

  char buf[128];
  int n = snprintf(buf, sizeof(buf),
    "{\"mac\":\"%s\",\"status\":\"online\",\"ip_ap\":\"%s\"}",
    g_macStr, WiFi.softAPIP().toString().c_str());
  // retained = 1 เพื่อให้ subscriber เห็นสถานะล่าสุดเสมอ
  esp_mqtt_client_publish(g_mqttClient, TOPIC_STATUS, buf, n, 1, 1);
}

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 9: Wi-Fi setup (AP เสมอ, ถ้ามี SSID ก็เปิด STA ด้วย)
 * ════════════════════════════════════════════════════════════════════ */
static void initWifi() {
  // โหมด: ถ้ามี STA SSID → AP_STA, ถ้าไม่มี → AP เพียงอย่างเดียว
  bool hasSta = (STA_SSID && STA_SSID[0] != '\0');
  WiFi.mode(hasSta ? WIFI_AP_STA : WIFI_AP);

  bool apOk = WiFi.softAP(AP_SSID, AP_PASSWORD,
                          AP_CHANNEL, AP_HIDDEN ? 1 : 0, AP_MAX_CONNS);
  if (!apOk) {
    Serial.println("# X เปิด Soft AP ไม่สำเร็จ (รหัสผ่านต้องอย่างน้อย 8 ตัว)");
  } else {
    Serial.printf("# OK Soft AP พร้อม  SSID=%s  IP=%s  channel=%u\n",
                  AP_SSID, WiFi.softAPIP().toString().c_str(), AP_CHANNEL);
  }

  if (hasSta) {
    Serial.printf("# เริ่มเชื่อม STA: SSID=%s\n", STA_SSID);
    WiFi.begin(STA_SSID, STA_PASSWORD);
    // รอสูงสุด 10 วินาที (ไม่ block ตลอดไป — STA ไม่จำเป็นต้องสำเร็จ)
    const uint32_t deadline = millis() + 10000;
    while (WiFi.status() != WL_CONNECTED && millis() < deadline) {
      delay(200);
    }
    if (WiFi.status() == WL_CONNECTED) {
      Serial.printf("# OK STA ต่อแล้ว  IP=%s\n",
                    WiFi.localIP().toString().c_str());
    } else {
      Serial.println("# !  STA ต่อไม่ได้ในเวลาที่กำหนด — ใช้ AP อย่างเดียวต่อไป");
    }
  } else {
    Serial.println("# ข้าม STA (ไม่ได้ตั้ง STA_SSID)");
  }
}

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 10: I2S setup สำหรับ INMP441
 *  ────────────────────────────────────────────────────────────────────
 *  INMP441 ส่งข้อมูล 24-bit MSB-aligned ใน slot 32-bit
 *  จึงต้อง shift ขวา 16 bit ใน loop เพื่อให้ได้ int16 ที่สะอาด
 * ════════════════════════════════════════════════════════════════════ */
static void initI2S() {
  i2s_config_t cfg = {
    .mode                 = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX),
    .sample_rate          = SAMPLE_RATE,
    .bits_per_sample      = I2S_BITS_PER_SAMPLE_32BIT,
    .channel_format       = I2S_CHANNEL_FMT_ONLY_LEFT,
    .communication_format = I2S_COMM_FORMAT_STAND_I2S,
    .intr_alloc_flags     = ESP_INTR_FLAG_LEVEL1,
    .dma_buf_count        = 8,
    .dma_buf_len          = 1024,
    .use_apll             = false,
    .tx_desc_auto_clear   = false,
    .fixed_mclk           = 0
  };

  i2s_pin_config_t pins = {
    .bck_io_num   = I2S_SCK_PIN,
    .ws_io_num    = I2S_WS_PIN,
    .data_out_num = I2S_PIN_NO_CHANGE,
    .data_in_num  = I2S_SD_PIN
  };

  esp_err_t err = i2s_driver_install(I2S_PORT, &cfg, 0, NULL);
  if (err != ESP_OK) {
    Serial.printf("# X i2s_driver_install error: %d\n", err);
    return;
  }
  err = i2s_set_pin(I2S_PORT, &pins);
  if (err != ESP_OK) {
    Serial.printf("# X i2s_set_pin error: %d\n", err);
    return;
  }
  i2s_zero_dma_buffer(I2S_PORT);
  Serial.println("# OK I2S พร้อมใช้งาน  (16 kHz / 16-bit / mono)");
}

/* ── อุ่นไมค์ ทิ้ง DC offset ช่วงต้น ───────────────────────────── */
static void warmupI2S(int chunks) {
  size_t br = 0;
  for (int s = 0; s < chunks; s++) {
    i2s_read(I2S_PORT, g_i2sChunk, sizeof(g_i2sChunk), &br, portMAX_DELAY);
  }
}

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 11: Publish task — รันบน core 0
 *  ────────────────────────────────────────────────────────────────────
 *  รอ semaphore → encode WAV เป็น base64 → ห่อ JSON → publish MQTT
 *  ทำงานคู่ขนานกับ I2S capture (core 1) เพื่อไม่ให้ติดบลีอก audio loop
 * ════════════════════════════════════════════════════════════════════ */
static void publishTask(void* arg) {
  // ขนาด output buffer:
  //   base64 ของ 64,044 byte = ceil(64044/3)*4 = 85,392 byte + null
  //   เผื่อ JSON prefix/suffix อีก ~256 byte
  const size_t OUT_CAP = 88 * 1024;

  for (;;) {
    // รอสัญญาณว่า buffer 2 วินาทีพร้อมแล้ว
    xSemaphoreTake(g_publishSem, portMAX_DELAY);

    if (!g_mqttConnected) {
      // โบรกเกอร์ยังไม่พร้อม — ทิ้ง chunk นี้ แล้วเริ่มเก็บใหม่
      g_wavOffset      = WAV_HEADER_SIZE;
      g_sumAbsSample   = 0;
      g_numSamples     = 0;
      g_publishInFlight = false;
      continue;
    }

    // เขียน WAV header ลงต้นบัฟเฟอร์
    writeWavHeader(g_wavBuffer, PCM_BYTES_PER_CHUNK);

    // คำนวณ volume เฉลี่ย (ค่า 0..32767 → 0..100 เชิงคร่าวๆ)
    float volume = 0.0f;
    if (g_numSamples > 0) {
      float meanAbs = (float)g_sumAbsSample / (float)g_numSamples;
      volume = (meanAbs / 32768.0f) * 100.0f;       // อัตราส่วน amplitude (%)
    }

    // จัดสรร output buffer (ลองใช้ PSRAM ก่อนเพื่อไม่กิน internal RAM)
    char* out = (char*) heap_caps_malloc(OUT_CAP, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (!out) {
      out = (char*) malloc(OUT_CAP);  // fallback internal heap
    }
    if (!out) {
      // หน่วยความจำเต็ม — ข้าม chunk นี้
      g_wavOffset      = WAV_HEADER_SIZE;
      g_sumAbsSample   = 0;
      g_numSamples     = 0;
      g_publishInFlight = false;
      continue;
    }

    // เขียน JSON prefix
    int prefixLen = snprintf(out, OUT_CAP,
      "{\"espDeviceId\":\"%s\",\"durationSeconds\":%u,\"volumeLevel\":%.2f,\"audioBase64\":\"",
      g_macStr, (unsigned)(CHUNK_DURATION_MS / 1000), volume);

    // encode WAV → base64 ต่อท้าย prefix
    size_t b64Len = 0;
    int rc = mbedtls_base64_encode(
      (unsigned char*)(out + prefixLen),
      OUT_CAP - prefixLen - 8,        // กันที่ไว้สำหรับ suffix
      &b64Len,
      g_wavBuffer,
      WAV_TOTAL_SIZE);

    if (rc == 0) {
      // เขียน JSON suffix
      int suffixLen = snprintf(out + prefixLen + b64Len,
                               OUT_CAP - prefixLen - b64Len,
                               "\"}");
      size_t totalLen = prefixLen + b64Len + suffixLen;

      // publish QoS 0 — ส่งครั้งเดียว ไม่ ack
      // (audio chunk หลุดหนึ่งครั้งไม่เสียหาย ดีกว่า block I2S)
      esp_mqtt_client_publish(g_mqttClient, TOPIC_AUDIO,
                              out, totalLen, 0, 0);
      g_publishCount++;
    }

    free(out);

    // เคลียร์ state เพื่อเริ่ม chunk ใหม่
    g_wavOffset       = WAV_HEADER_SIZE;
    g_sumAbsSample    = 0;
    g_numSamples      = 0;
    g_publishInFlight = false;
  }
}

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 12: setup() — รันครั้งเดียวตอนเปิดเครื่อง
 * ════════════════════════════════════════════════════════════════════ */
void setup() {
  // (1) ขยาย TX buffer + เปิด Serial
  Serial.setTxBufferSize(SERIAL_TX_BUFFER);
  Serial.begin(SERIAL_BAUD);
  delay(300);

  // (2) อ่าน MAC ของ STA interface (รูปแบบ AA:BB:CC:DD:EE:FF)
  uint8_t mac[6];
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
  snprintf(g_macStr, sizeof(g_macStr), "%02X:%02X:%02X:%02X:%02X:%02X",
           mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);

  // (3) พิมพ์ข้อมูลระบบ (text หัวด้วย "# " → ฝั่ง PC จะข้าม)
  Serial.println();
  Serial.println("# ════════════════════════════════════════════════════");
  Serial.println("# SnoreSense ESP32 — Streaming + MQTT WSS Mode (v4.0)");
  Serial.println("# ════════════════════════════════════════════════════");
  Serial.printf ("# Sample rate  : %u Hz\n", SAMPLE_RATE);
  Serial.printf ("# Bit depth    : %u-bit signed PCM (little-endian)\n", BITS_PER_SAMPLE);
  Serial.printf ("# Channels     : %u\n", NUM_CHANNELS);
  Serial.printf ("# Chunk length : %u ms (%u byte PCM ต่อ chunk)\n",
                 CHUNK_DURATION_MS, (unsigned)PCM_BYTES_PER_CHUNK);
  Serial.printf ("# Serial baud  : %u\n", SERIAL_BAUD);
  Serial.printf ("# MAC address  : %s\n", g_macStr);
  Serial.printf ("# MQTT broker  : %s\n", MQTT_BROKER_URI);
  Serial.printf ("# Topic audio  : %s\n", TOPIC_AUDIO);
  Serial.printf ("# Topic disc.  : %s\n", TOPIC_DISCOVERY);
  Serial.printf ("# Topic status : %s\n", TOPIC_STATUS);

  // (4) เปิด Wi-Fi (AP + optional STA)
  initWifi();

  // (5) เปิด I2S + อุ่นไมค์
  initI2S();
  warmupI2S(4);

  // (6) สร้าง semaphore + spawn publish task บน core 0
  g_publishSem = xSemaphoreCreateBinary();
  if (g_publishSem == NULL) {
    Serial.println("# X สร้าง semaphore ไม่สำเร็จ");
  }
  // stack 8 KB ก็พอ เพราะใช้ heap_caps_malloc ไม่ได้ใช้ stack-allocated buffer
  xTaskCreatePinnedToCore(
    publishTask, "publishTask",
    8 * 1024, NULL,
    1,          // priority ต่ำกว่า Wi-Fi/MQTT task
    NULL,
    0           // core 0
  );

  // (7) เริ่ม MQTT client (จะ connect/discover/status เองใน event handler)
  initMqtt();

  // (8) แจ้งฝั่ง PC ว่ากำลังจะเริ่ม binary stream แล้ว
  //     หลังบรรทัดนี้ ห้ามมี Serial.print() ใดๆ ในส่วน runtime
  Serial.println("# SNRS_BEGIN_STREAM");
  Serial.flush();
  Serial.write((const uint8_t*)"SNRS", 4);
  Serial.flush();
}

/* ════════════════════════════════════════════════════════════════════
 *  ส่วนที่ 13: loop() — runtime หลัก รันบน core 1
 *  ────────────────────────────────────────────────────────────────────
 *  หน้าที่ในแต่ละรอบ:
 *    1) อ่าน I2S 32 ms chunk (512 sample × 32-bit)
 *    2) shift เป็น int16 → g_pcmChunk
 *    3) เขียน g_pcmChunk เป็นไบนารีออก Serial (สำหรับ Python recorder)
 *    4) หากไม่กำลัง publish อยู่และยังไม่ครบ 2 วินาที
 *         - copy g_pcmChunk ต่อท้าย g_wavBuffer
 *         - สะสมค่า abs สำหรับคำนวณ volume
 *         - ถ้าครบ 2 วินาที → ปลุก publish task
 *    5) yield สั้นๆ ให้ watchdog ไม่เตือน
 *
 *  ❗ ห้ามใส่ Serial.print() ในฟังก์ชันนี้เด็ดขาด (จะทำลาย binary stream)
 * ════════════════════════════════════════════════════════════════════ */
void loop() {
  // (1) อ่านจาก I2S
  size_t bytesRead = 0;
  esp_err_t err = i2s_read(I2S_PORT, g_i2sChunk, sizeof(g_i2sChunk),
                           &bytesRead, portMAX_DELAY);
  if (err != ESP_OK || bytesRead == 0) return;

  // (2) shift เป็น int16 (arithmetic shift รักษา sign bit ให้อัตโนมัติ)
  const size_t n = bytesRead / sizeof(int32_t);
  for (size_t i = 0; i < n; i++) {
    g_pcmChunk[i] = (int16_t)(g_i2sChunk[i] >> 16);
  }

  // (3) ส่งออก Serial เป็นไบนารี (ตามโปรโตคอลเดิมของ serial_audio_recorder.py)
  Serial.write((const uint8_t*)g_pcmChunk, n * sizeof(int16_t));

  // (4) สะสมลง WAV buffer สำหรับ MQTT chunk ถัดไป
  //     ทำเฉพาะตอนที่ publish task ไม่ได้ถือบัฟเฟอร์อยู่
  if (!g_publishInFlight) {
    const size_t bytesToCopy = n * sizeof(int16_t);
    if (g_wavOffset + bytesToCopy <= WAV_TOTAL_SIZE) {
      memcpy(g_wavBuffer + g_wavOffset, g_pcmChunk, bytesToCopy);
      g_wavOffset += bytesToCopy;

      // สะสมค่า abs สำหรับคำนวณ volume (ทำในลูปเดียวกัน ประหยัด cache)
      uint64_t sum = g_sumAbsSample;
      for (size_t i = 0; i < n; i++) {
        int16_t s = g_pcmChunk[i];
        sum += (s < 0) ? -s : s;
      }
      g_sumAbsSample = sum;
      g_numSamples  += n;

      // ครบ 2 วินาทีพอดี → ปลุก publish task
      if (g_wavOffset >= WAV_TOTAL_SIZE) {
        g_publishInFlight = true;
        xSemaphoreGive(g_publishSem);
      }
    }
  }

  // (5) yield สั้นๆ เพื่อไม่ให้ idle task อด CPU (กัน task watchdog reset)
  //     i2s_read มี blocking อยู่แล้ว แต่บนบอร์ดบางตัว DMA เร็วมาก
  //     loop จะรันถี่จนกระทบ task อื่น
  taskYIELD();
}
