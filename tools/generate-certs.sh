#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════
#  generate-certs.sh
#  สร้างใบรับรอง self-signed สำหรับ cpe.local (เวอร์ชัน bash —
#  ใช้ได้ทั้ง Linux/macOS และ Git Bash บน Windows)
# ─────────────────────────────────────────────────────────────────────
#  วิธีใช้ (รันจาก root ของโปรเจกต์):
#    bash tools/generate-certs.sh
# ═══════════════════════════════════════════════════════════════════════
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CERT_DIR="$SCRIPT_DIR/../docker/nginx/certs"
mkdir -p "$CERT_DIR"

# ── เขียน openssl config (มี SAN ครบ) ────────────────────────────────
cat > "$CERT_DIR/openssl.cnf" <<'EOF'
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
EOF

echo ""
echo "🔐 กำลังสร้างใบรับรอง self-signed สำหรับ cpe.local..."
echo "   key: $CERT_DIR/cpe.local.key"
echo "   crt: $CERT_DIR/cpe.local.crt"
echo ""

openssl req -x509 -nodes -days 3650 \
    -newkey rsa:2048 \
    -keyout "$CERT_DIR/cpe.local.key" \
    -out    "$CERT_DIR/cpe.local.crt" \
    -config "$CERT_DIR/openssl.cnf" \
    -extensions v3_req

echo ""
echo "✅ ใบรับรองพร้อมใช้งาน"
echo ""
echo "ขั้นถัดไป (ทำครั้งเดียวบนเครื่องที่จะใช้):"
echo "  1) เพิ่ม cpe.local ลงในไฟล์ hosts"
echo "     - Linux/macOS:  sudo nano /etc/hosts"
echo "     - Windows:      C:\\Windows\\System32\\drivers\\etc\\hosts (Administrator)"
echo "     เติมบรรทัด:"
echo "       127.0.0.1   cpe.local"
echo ""
echo "  2) (แนะนำ) Trust ใบรับรอง"
echo "     - macOS:  sudo security add-trusted-cert -d -r trustRoot \\"
echo "                 -k /Library/Keychains/System.keychain \\"
echo "                 $CERT_DIR/cpe.local.crt"
echo "     - Linux:  sudo cp $CERT_DIR/cpe.local.crt /usr/local/share/ca-certificates/cpe.local.crt"
echo "               sudo update-ca-certificates"
echo ""
echo "  3) เริ่ม service:  docker compose up -d"
