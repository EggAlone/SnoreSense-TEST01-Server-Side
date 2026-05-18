# ═══════════════════════════════════════════════════════════════════════
#  generate-certs.ps1
#  สร้างใบรับรอง self-signed สำหรับ cpe.local เพื่อใช้กับ Nginx (WSS)
# ─────────────────────────────────────────────────────────────────────
#  ความต้องการ:
#    - OpenSSL อยู่ใน PATH  (ติดตั้งผ่าน Git Bash หรือ
#      `winget install ShiningLight.OpenSSL.Light`)
#
#  วิธีใช้ (รันจาก root ของโปรเจกต์):
#    powershell -ExecutionPolicy Bypass -File tools\generate-certs.ps1
#
#  ผลลัพธ์:
#    docker\nginx\certs\cpe.local.key   (RSA 2048 private key)
#    docker\nginx\certs\cpe.local.crt   (X.509 certificate, 10 ปี)
# ═══════════════════════════════════════════════════════════════════════
$ErrorActionPreference = "Stop"

# โฟลเดอร์ที่เก็บ cert (อิงตาม path ของสคริปต์นี้)
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$certDir  = Join-Path $repoRoot "docker\nginx\certs"
New-Item -ItemType Directory -Force -Path $certDir | Out-Null

# ── สร้าง openssl config ที่มี Subject Alternative Names ──────────────
$cnfContent = @'
[req]
default_bits       = 2048
prompt             = no
default_md         = sha256
distinguished_name = dn
x509_extensions    = v3_req

[dn]
C  = TH
ST = Chiang Mai
L  = Chiang Mai
O  = SnoreSense Dev
CN = cpe.local

[v3_req]
keyUsage         = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName   = @alt_names

[alt_names]
DNS.1 = cpe.local
DNS.2 = *.cpe.local
IP.1  = 127.0.0.1
'@

$cnfPath = Join-Path $certDir "openssl.cnf"
$keyPath = Join-Path $certDir "cpe.local.key"
$crtPath = Join-Path $certDir "cpe.local.crt"

# เขียน config ออกเป็น ASCII (openssl ไม่ชอบ UTF-16 BOM ของ PowerShell)
Set-Content -Path $cnfPath -Value $cnfContent -Encoding ascii

Write-Host ""
Write-Host "🔐 กำลังสร้างใบรับรอง self-signed สำหรับ cpe.local..."
Write-Host "   key: $keyPath"
Write-Host "   crt: $crtPath"
Write-Host ""

& openssl req -x509 -nodes -days 3650 `
    -newkey rsa:2048 `
    -keyout $keyPath `
    -out    $crtPath `
    -config $cnfPath `
    -extensions v3_req

if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "❌ openssl ล้มเหลว — ตรวจว่าได้ติดตั้ง OpenSSL และอยู่ใน PATH" -ForegroundColor Red
    Write-Host "   ทดสอบ:  openssl version" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "✅ ใบรับรองพร้อมใช้งาน" -ForegroundColor Green
Write-Host ""
Write-Host "ขั้นถัดไป (ทำครั้งเดียวบนเครื่องที่จะใช้):" -ForegroundColor Cyan
Write-Host "  1) เพิ่ม cpe.local ลงในไฟล์ hosts (ต้องสิทธิ์ Administrator)"
Write-Host "     เปิด Notepad แบบ Run as Administrator แล้วแก้:"
Write-Host "       C:\Windows\System32\drivers\etc\hosts"
Write-Host "     เติมบรรทัด:"
Write-Host "       127.0.0.1   cpe.local"
Write-Host ""
Write-Host "  2) (แนะนำ) Trust ใบรับรองในระบบ เพื่อให้ browser/MQTTX ไม่เตือน:"
Write-Host "       Import-Certificate -FilePath '$crtPath' \"
Write-Host "         -CertStoreLocation Cert:\LocalMachine\Root"
Write-Host "     หรือดับเบิลคลิก $crtPath → Install Certificate"
Write-Host "       → Local Machine → Trusted Root Certification Authorities"
Write-Host ""
Write-Host "  3) เริ่ม service:  docker compose up -d"
