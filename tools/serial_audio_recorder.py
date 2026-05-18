#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
═══════════════════════════════════════════════════════════════════════
  serial_audio_recorder.py
  สคริปต์ฝั่ง PC สำหรับอ่าน PCM stream จาก ESP32 ผ่าน Serial Port
  แล้วบันทึกเป็นไฟล์ .wav ที่เล่นได้จริง
───────────────────────────────────────────────────────────────────────
  ใช้คู่กับ firmware: firmware/main/main.ino (v3 — Serial Streaming)

  การใช้งานทั่วไป:
    python serial_audio_recorder.py --port COM5 --seconds 10 \
        --out recording.wav

  ดูรายการพอร์ตที่มีในเครื่อง:
    python serial_audio_recorder.py --list

  พึ่งพา:
    pip install -r tools/requirements.txt   (pyserial)
═══════════════════════════════════════════════════════════════════════
"""
from __future__ import annotations

import argparse
import sys
import time
import wave
from pathlib import Path

try:
    import serial
    from serial.tools import list_ports
except ImportError:
    print("❌ ต้องติดตั้ง pyserial ก่อน:  pip install pyserial", file=sys.stderr)
    sys.exit(1)


# ── ค่าคงที่ ต้องตรงกับ firmware ───────────────────────────────────────
SAMPLE_RATE      = 16000
BITS_PER_SAMPLE  = 16
NUM_CHANNELS     = 1
BAUD_DEFAULT     = 921600
MAGIC            = b"SNRS"
HANDSHAKE_LINE   = b"# SNRS_BEGIN_STREAM"


def list_serial_ports() -> None:
    """แสดงรายการ Serial Port ที่ระบบมองเห็น"""
    ports = list(list_ports.comports())
    if not ports:
        print("ℹ️  ไม่พบ Serial Port — ตรวจว่าเสียบ ESP32 แล้ว และไดรเวอร์ติดตั้งครบ")
        return
    print("พอร์ตที่พบ:")
    for p in ports:
        print(f"  {p.device:<12}  {p.description}")


def wait_for_magic(ser: "serial.Serial", timeout_s: float = 15.0) -> bool:
    """
    อ่าน serial จนกว่าจะเจอ magic 'SNRS' หรือ timeout

    กลยุทธ์:
      1) ข้ามบรรทัด text debug (ขึ้นต้นด้วย '# ') ของ firmware ตอน boot
      2) เมื่อเจอ HANDSHAKE_LINE ให้เริ่มมองหา magic 4 byte
      3) ใช้ sliding window 4 byte จับ magic ได้แม้บางครั้งจะมี garbage นำหน้า
    """
    deadline = time.time() + timeout_s
    saw_handshake = False
    window = bytearray()

    while time.time() < deadline:
        b = ser.read(1)
        if not b:
            continue

        # เก็บเป็น sliding window ขนาด len(MAGIC)
        window.extend(b)
        if len(window) > len(MAGIC):
            del window[0]

        # ตรวจ handshake บรรทัด text
        if not saw_handshake:
            # ถ้าเจอ '# SNRS_BEGIN_STREAM' (ตามด้วย \n) แปลว่า firmware
            # กำลังจะส่ง magic 4 byte ถัดไป
            if window.endswith(HANDSHAKE_LINE[-len(window):]) and HANDSHAKE_LINE in _line_buffer(ser, b):
                saw_handshake = True
                window.clear()
                continue

        if window == MAGIC:
            return True

    return False


# ใช้บัฟเฟอร์บรรทัดเล็ก ๆ สำหรับช่วยตรวจ handshake (ไม่ใช่หัวใจของ sync)
_line_buf = bytearray()


def _line_buffer(ser: "serial.Serial", new_byte: bytes) -> bytes:
    """เก็บ byte ล่าสุดต่อท้ายบรรทัดปัจจุบัน reset เมื่อขึ้นบรรทัดใหม่"""
    global _line_buf
    _line_buf.extend(new_byte)
    if new_byte in (b"\n", b"\r"):
        snapshot = bytes(_line_buf)
        _line_buf = bytearray()
        return snapshot
    if len(_line_buf) > 256:  # กันบวม
        _line_buf = bytearray()
    return b""


def record(port: str, baud: int, seconds: float, out_path: Path) -> None:
    """อ่าน PCM ตามเวลาที่กำหนด แล้วเขียนเป็น WAV"""
    print(f"📡 เปิด Serial: {port} @ {baud}")
    try:
        ser = serial.Serial(port, baud, timeout=1)
    except serial.SerialException as e:
        print(f"❌ เปิดพอร์ตไม่สำเร็จ: {e}", file=sys.stderr)
        sys.exit(2)

    # ล้างบัฟเฟอร์ฝั่ง driver กันมี garbage ค้าง
    ser.reset_input_buffer()

    print("🔎 รอ handshake + magic 'SNRS' จาก ESP32 (timeout 15s)...")
    if not wait_for_magic(ser, timeout_s=15.0):
        print("❌ ไม่พบ magic — ตรวจสาย/baud/firmware (ต้องเป็น v3 ขึ้นไป)", file=sys.stderr)
        sys.exit(3)
    print("✅ sync สำเร็จ — เริ่มบันทึก")

    target_bytes = int(SAMPLE_RATE * NUM_CHANNELS * (BITS_PER_SAMPLE // 8) * seconds)
    pcm = bytearray()
    t0 = time.time()
    last_progress = t0

    while len(pcm) < target_bytes:
        remaining = target_bytes - len(pcm)
        chunk = ser.read(min(4096, remaining))
        if chunk:
            pcm.extend(chunk)

        # โชว์ progress ทุก 1 วินาที
        now = time.time()
        if now - last_progress >= 1.0:
            pct = 100.0 * len(pcm) / target_bytes
            print(f"   ⏳ {len(pcm):>8} / {target_bytes} byte  ({pct:5.1f}%)")
            last_progress = now

    elapsed = time.time() - t0

    out_path.parent.mkdir(parents=True, exist_ok=True)
    print(f"💾 เขียนไฟล์ WAV: {out_path}")
    with wave.open(str(out_path), "wb") as w:
        w.setnchannels(NUM_CHANNELS)
        w.setsampwidth(BITS_PER_SAMPLE // 8)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(bytes(pcm[:target_bytes]))

    ser.close()
    print(
        f"✅ เสร็จสิ้น  ขนาด={target_bytes} byte  ความยาว={seconds:.1f}s  "
        f"ใช้เวลา={elapsed:.1f}s"
    )


def main() -> None:
    ap = argparse.ArgumentParser(
        description="บันทึก PCM จาก ESP32 (ส่งผ่าน Serial) ลงเป็นไฟล์ WAV"
    )
    ap.add_argument("--list",    action="store_true", help="แสดงรายการ Serial Port แล้วออก")
    ap.add_argument("--port",    help="ชื่อพอร์ต เช่น COM5, /dev/ttyUSB0")
    ap.add_argument("--baud",    type=int, default=BAUD_DEFAULT, help="baud rate (default 921600)")
    ap.add_argument("--seconds", type=float, default=10.0,        help="ระยะเวลาที่จะอัด (วินาที)")
    ap.add_argument("--out",     default="recording.wav",         help="path ไฟล์ WAV ปลายทาง")
    args = ap.parse_args()

    if args.list:
        list_serial_ports()
        return

    if not args.port:
        print("❌ ต้องระบุ --port  (ดูรายการพอร์ตด้วย --list)", file=sys.stderr)
        sys.exit(1)

    record(args.port, args.baud, args.seconds, Path(args.out))


if __name__ == "__main__":
    main()
