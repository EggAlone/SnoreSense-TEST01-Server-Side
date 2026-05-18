# SnoreSense

SnoreSense is an end-to-end snoring detection and analytics platform. An ESP32 microcontroller paired with an INMP441 I2S MEMS microphone captures bedroom audio, streams it to a backend service, and stores the resulting episodes in a relational database. A web dashboard then presents per-night statistics, weekly trends, and individual snore events to the user.

This repository contains everything required to build, flash, and run the full system on a single development workstation: firmware, audio tooling, reverse-proxy and broker configuration, the REST/WebSocket API, and the React front end.

---

## Project Overview

The system has two distinct data paths:

1. **Serial capture path (development and dataset collection).** The ESP32 streams raw PCM audio over USB serial. A Python script on the workstation reads the stream and writes a playable WAV file. This path is used to verify hardware, tune microphone placement, and collect labeled training data.
2. **Network capture path (runtime path).** The ESP32 publishes short audio clips to an MQTT broker over TLS-terminated WebSockets. The backend subscribes to the topic, persists each clip and its metadata to PostgreSQL, and pushes a live event to any connected dashboard session through Socket.IO.

Both paths share the same firmware build; the serial path is the default while the MQTT path is enabled by the firmware variant that connects to a Wi-Fi network or by using the device's built-in Soft AP for provisioning.

---

## System Architecture

```
   INMP441 microphone
          |
          |  I2S  (16 kHz, 16-bit, mono)
          v
   ESP32 (firmware/main/main.ino)
          |
          +----------------------------------------------------+
          |                                                    |
          |  USB Serial (921600 baud, PCM stream)              |  Wi-Fi (Soft AP or station mode)
          v                                                    v
   tools/serial_audio_recorder.py                       Nginx reverse proxy (cpe.local:443)
          |                                                    |  TLS termination
          v                                                    v
   recording.wav  (local file)                          Mosquitto MQTT broker  (ws://mosquitto:9001/mqtt)
                                                              |
                                                              |  topic: snoresense/audio/upload
                                                              v
                                                       Node.js / Express API
                                                       (backend/src/services/mqttSubscriber.js)
                                                              |
                                                              +--> Prisma ORM --> PostgreSQL
                                                              |
                                                              +--> Socket.IO --> React dashboard
```

Key points:

- The ESP32 firmware always exposes a Soft AP (`SnoreSense-AP`) so the device can be reached on a known network during bring-up.
- Nginx terminates TLS at `wss://cpe.local/mqtt` and proxies the upgraded WebSocket connection to Mosquitto's WebSocket listener on port 9001. The plain MQTT TCP listener on port 1883 is available for desktop tools such as MQTTX.
- The backend's MQTT subscriber decodes the base64 audio field in each payload, writes the WAV to disk under `backend/storage/audios`, looks up the owning user by the device MAC address, inserts a `SnoreLog` row, and emits a `newSnoreEvent` to that user's Socket.IO room.

---

## Tech Stack

### Hardware

- ESP32 development board (ESP32 Dev Module profile in the Arduino IDE)
- InvenSense INMP441 I2S MEMS microphone
- USB cable capable of data transfer
- Optional: 3.3 V regulated power supply for standalone operation

### Firmware

- Arduino core for ESP32
- ESP-IDF `driver/i2s` API (used through the Arduino wrapper)
- Built-in `WiFi.h` for Soft AP

### Workstation tooling

- Python 3.9 or newer
- `pyserial` (declared in `tools/requirements.txt`)
- OpenSSL (for generating the self-signed certificate used by Nginx)

### Infrastructure

- Docker Engine and Docker Compose
- Nginx (TLS-terminating reverse proxy for `cpe.local`)
- Eclipse Mosquitto (MQTT broker, TCP and WebSocket listeners)
- PostgreSQL 14 or newer

### Backend

- Node.js 18 or newer
- Express 4
- Prisma 5 (PostgreSQL data source)
- `mqtt` client (subscribes over WSS)
- Socket.IO server
- `jsonwebtoken`, `bcryptjs`, `express-rate-limit`, `multer`

### Frontend

- Vite 5
- React 18 with React Router 6
- Tailwind CSS 3
- Recharts (charting)
- Axios and `socket.io-client`

---

## Prerequisites

Install the following on the development machine before continuing:

- **Docker Desktop** (or Docker Engine plus the Compose v2 plugin)
- **Node.js** 18 LTS or newer, with `npm`
- **PostgreSQL** 14 or newer, either installed locally or run via Docker
- **OpenSSL** on the system `PATH` (`openssl version` should succeed)
- **Python** 3.9 or newer with `pip`
- **Arduino IDE** 2.x or **PlatformIO**, with the ESP32 board package installed
- A USB-to-serial driver appropriate for your ESP32 board (CP210x or CH340)

Optional but recommended:

- **MQTTX** (desktop or CLI) for verifying broker payloads end-to-end

---

## Installation and Setup

### 1. Hardware Setup

Wire the INMP441 to the ESP32 as follows. The pin assignments match the constants declared in `firmware/main/main.ino`.

| INMP441 pin | ESP32 pin    | Notes                                |
| ----------- | ------------ | ------------------------------------ |
| VDD         | 3V3          | Do not connect to 5 V                |
| GND         | GND          |                                      |
| L/R         | GND          | Selects the left channel             |
| SD (DOUT)   | GPIO 32      | I2S serial data input on ESP32       |
| SCK (BCLK)  | GPIO 14      | I2S bit clock                        |
| WS (LRCL)   | GPIO 15      | I2S word-select (frame sync)         |

To flash the firmware:

1. Open `firmware/main/main.ino` in the Arduino IDE.
2. Select **Tools > Board > ESP32 Dev Module**.
3. Select the correct serial port under **Tools > Port**.
4. Set the upload speed to 921600.
5. Click **Upload** and wait for the build and flash to complete.
6. Open the Serial Monitor at 921600 baud only if you want to confirm boot messages; close it before running the Python recorder, since a single port cannot be opened twice.

On boot, the firmware prints debug lines prefixed with `# `, then emits the literal handshake line `# SNRS_BEGIN_STREAM`, followed by the 4-byte magic `SNRS`. Everything after the magic is raw little-endian `int16` PCM at 16 kHz, mono.

### 2. Operating System Configuration

The Nginx server certificate is issued for the host name `cpe.local`. Map that name to the loopback address so the workstation, the firmware, and any MQTT tooling all resolve it consistently.

**Windows**

Open Notepad as Administrator and edit `C:\Windows\System32\drivers\etc\hosts`. Append:

```
127.0.0.1   cpe.local
```

**macOS and Linux**

```
sudo sh -c 'echo "127.0.0.1   cpe.local" >> /etc/hosts'
```

Verify with `ping cpe.local`. The host should resolve to `127.0.0.1`.

### 3. Infrastructure (TLS Certificates, Nginx, Mosquitto, PostgreSQL)

#### 3.1 Generate the self-signed certificate

From the repository root:

**Windows (PowerShell):**

```powershell
powershell -ExecutionPolicy Bypass -File tools\generate-certs.ps1
```

**macOS or Linux:**

```bash
bash tools/generate-certs.sh
```

The script writes `cpe.local.key` and `cpe.local.crt` into `docker/nginx/certs/`. To silence browser and client warnings, import `cpe.local.crt` into the workstation's trusted root store.

#### 3.2 Start the supporting services

A `docker-compose.yml` is expected at the repository root. If one is not yet present, create it with the following contents:

```yaml
services:
  nginx:
    image: nginx:1.27-alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./docker/nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./docker/nginx/certs:/etc/nginx/certs:ro
    depends_on:
      - mosquitto

  mosquitto:
    image: eclipse-mosquitto:2
    ports:
      - "1883:1883"
    volumes:
      - ./docker/mosquitto/mosquitto.conf:/mosquitto/config/mosquitto.conf:ro
      - mosquitto_data:/mosquitto/data

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
      POSTGRES_DB: snoresense_db
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  mosquitto_data:
  postgres_data:
```

Bring the stack up:

```bash
docker compose up -d
docker compose ps
```

Confirm each service:

- Open `https://cpe.local/` in a browser. The response body should read `SnoreSense Nginx OK`.
- Connect to `mqtt://localhost:1883` with MQTTX to verify the TCP listener.
- Connect to `wss://cpe.local/mqtt` with MQTTX to verify the WSS path. Disable certificate verification in the client if you did not trust the certificate at the OS level.
- Run `docker compose exec postgres psql -U postgres -d snoresense_db -c '\l'` to confirm the database exists.

### 4. Backend Setup

```bash
cd backend
cp .env.example .env
```

Edit `.env` and set, at minimum:

- `DATABASE_URL` – PostgreSQL connection string. Defaults to the local Docker container above.
- `JWT_SECRET` – any sufficiently long random string for development.
- `MQTT_BROKER_URL` – defaults to `wss://cpe.local/mqtt`. Leave empty to disable the subscriber.
- `MQTT_REJECT_UNAUTHORIZED` – set to `false` while using the self-signed certificate.

Install dependencies, generate the Prisma client, run migrations, and (optionally) seed the database:

```bash
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
```

Start the API in watch mode:

```bash
npm run dev
```

The server listens on port `3001` by default and prints the LAN URLs that the ESP32 can reach.

### 5. Frontend Setup

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Vite serves the dashboard at `http://localhost:5173`. The dev server proxies API requests to the backend on port 3001.

---

## Usage and Testing

### Capturing audio over Serial

With the ESP32 flashed and connected by USB:

```bash
cd tools
pip install -r requirements.txt
python serial_audio_recorder.py --list
python serial_audio_recorder.py --port COM5 --seconds 10 --out recording.wav
```

Replace `COM5` with the correct port (`/dev/ttyUSB0` or `/dev/ttyACM0` on Linux, `/dev/cu.SLAB_USBtoUART` on macOS). The script waits for the `SNRS` magic, reads the requested number of seconds of PCM, and writes a standard WAV file that any audio player can open.

### Publishing a test payload to MQTT

The backend expects JSON payloads of the form:

```json
{
  "espDeviceId":     "AA:BB:CC:DD:EE:FF",
  "recordedAt":      "2026-05-19T22:00:00Z",
  "volumeLevel":     63.5,
  "durationSeconds": 2,
  "audioBase64":     "UklGRiQAAAB..."
}
```

`audioBase64` must be the base64 encoding of a complete WAV file. Build a payload file from an existing recording and publish it using the MQTTX CLI:

```bash
mqttx pub \
  -t "snoresense/audio/upload" \
  -h cpe.local -p 443 \
  -l wss --path /mqtt --insecure \
  -f payload.json
```

A successful run should produce, in order:

- A `[MQTT] subscribed: snoresense/audio/upload` log line on backend startup.
- A `[MQTT] saved SnoreLog id=...` log line for each accepted payload.
- A new file under `backend/storage/audios/` matching the inserted row's `audioFileUrl`.
- A `newSnoreEvent` event delivered to any dashboard session logged in as the owner of `espDeviceId`.

### Verifying the dashboard end-to-end

1. Register a user through `POST /api/auth/register`, or use a seeded account from `npm run db:seed`.
2. Bind the device MAC to the account with `POST /api/users/device`.
3. Log in to the dashboard at `http://localhost:5173`.
4. Publish a payload as described above and confirm that the new event appears in the realtime chart without a page reload.

### Health checks

- `GET http://localhost:3001/api/health` returns `{ "status": "ok", ... }` when the API is up.
- `GET https://cpe.local/` returns the Nginx readiness banner.
- `docker compose logs -f mosquitto` shows connect, subscribe, and publish activity in real time.

---

## Repository Layout

```
backend/      Express API, Prisma schema, MQTT subscriber, audio storage
frontend/    Vite + React dashboard
firmware/    ESP32 sketch (Arduino IDE)
docker/      Nginx and Mosquitto configuration, TLS certificates
tools/       Serial recorder script and certificate generator
```

---

## Troubleshooting

- **`openssl: command not found`** – install OpenSSL and ensure it is on `PATH`. On Windows, `winget install ShiningLight.OpenSSL.Light` is sufficient.
- **Browser rejects `https://cpe.local/`** – import `docker/nginx/certs/cpe.local.crt` into the trusted root store, or accept the warning explicitly during development.
- **MQTT subscriber logs `connect ECONNREFUSED`** – confirm `docker compose ps` shows the broker and proxy as healthy, and that `cpe.local` resolves to `127.0.0.1`.
- **`No user matched MAC` warnings** – call `POST /api/users/device` for the logged-in user with the exact MAC printed by the firmware on boot.
- **`EADDRINUSE` on port 3001** – another process is bound to the API port; release it (`npx kill-port 3001`) or change `PORT` in `backend/.env`.
- **Serial recorder times out waiting for magic** – close any Serial Monitor that is holding the port and confirm the firmware version matches `v3` or later.
