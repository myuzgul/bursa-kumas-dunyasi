#!/bin/bash
# Bursa Kumaş Dünyası — alan adını yeni sunucuya hazırlar (Cloudflare "Full" SSL modu ile).
# Kullanım (sunucuda):  bash scripts/canliya-al.sh
# Güvenli: önce nginx ayarlarını yedekler; test başarısız olursa eski ayarları geri yükler.
set -u
DOMAIN="bursakumasdunyasi.com"
APP_PORT="3000"
TS=$(date +%Y%m%d_%H%M%S)
BACKUP="/root/nginx-yedek-$TS"

if ! command -v nginx >/dev/null 2>&1; then
  echo "❌ nginx bulunamadı. Şu çıktının ekran görüntüsünü gönderin:"
  ss -ltnp | grep -E ':(80|443|5000) ' || true
  exit 1
fi

echo "1) nginx ayarları yedekleniyor → $BACKUP"
mkdir -p "$BACKUP" && cp -a /etc/nginx "$BACKUP/"

echo "2) Sunucu sertifikası (Cloudflare ↔ sunucu arası şifreleme)"
mkdir -p /etc/ssl/bkd
if [ ! -f /etc/ssl/bkd/origin.crt ]; then
  openssl req -x509 -nodes -newkey rsa:2048 -days 3650 \
    -keyout /etc/ssl/bkd/origin.key -out /etc/ssl/bkd/origin.crt \
    -subj "/CN=$DOMAIN" -addext "subjectAltName=DNS:$DOMAIN,DNS:www.$DOMAIN" >/dev/null 2>&1
  chmod 600 /etc/ssl/bkd/origin.key
fi

echo "3) Cloudflare gerçek ziyaretçi IP ayarı"
cat > /etc/nginx/conf.d/cloudflare-realip.conf <<'CF'
# Cloudflare arkasında gerçek ziyaretçi IP'si (CF-Connecting-IP)
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 104.24.0.0/14;
set_real_ip_from 172.64.0.0/13;
set_real_ip_from 131.0.72.0/22;
set_real_ip_from 2400:cb00::/32;
set_real_ip_from 2606:4700::/32;
set_real_ip_from 2803:f800::/32;
set_real_ip_from 2405:b500::/32;
set_real_ip_from 2405:8100::/32;
set_real_ip_from 2a06:98c0::/29;
set_real_ip_from 2c0f:f248::/32;
real_ip_header CF-Connecting-IP;
CF

echo "4) Site ayarı yazılıyor"
cat > /etc/nginx/sites-available/bursakumas <<NGX
map \$http_x_forwarded_proto \$bkd_proto {
  default \$scheme;
  https   https;
}
map \$http_upgrade \$bkd_connection {
  default upgrade;
  ''      close;
}
server {
  listen 80 default_server;
  listen [::]:80 default_server;
  listen 443 ssl default_server;
  listen [::]:443 ssl default_server;
  server_name $DOMAIN www.$DOMAIN _;

  ssl_certificate     /etc/ssl/bkd/origin.crt;
  ssl_certificate_key /etc/ssl/bkd/origin.key;

  client_max_body_size 25m;

  location / {
    proxy_pass http://127.0.0.1:$APP_PORT;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$remote_addr;
    proxy_set_header X-Forwarded-Proto \$bkd_proto;
    proxy_set_header Upgrade \$http_upgrade;
    proxy_set_header Connection \$bkd_connection;
    proxy_read_timeout 120s;
  }
}
NGX

mkdir -p /etc/nginx/sites-enabled
# Eski site bağlantıları yedekte duruyor; çakışma olmaması için etkin listeden çıkarılır
find /etc/nginx/sites-enabled -mindepth 1 -maxdepth 1 ! -name bursakumas -exec rm -f {} \;
ln -sf /etc/nginx/sites-available/bursakumas /etc/nginx/sites-enabled/bursakumas

echo "5) nginx test ediliyor"
if nginx -t; then
  systemctl reload nginx || nginx -s reload
else
  echo "❌ nginx testi başarısız. Eski ayarlar geri yükleniyor..."
  rm -rf /etc/nginx && cp -a "$BACKUP/nginx" /etc/nginx && (systemctl reload nginx || nginx -s reload)
  echo "Eski ayarlara dönüldü, site etkilenmedi. Yukarıdaki hatanın ekran görüntüsünü gönderin."
  exit 1
fi

echo "6) Güvenlik duvarı (80/443)"
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; echo "   ufw: 80 ve 443 açık"
else
  echo "   ufw kapalı / yok (sorun değil)"
fi

echo "7) Uygulama yeniden başlatmalarda otomatik açılsın"
pm2 save >/dev/null 2>&1 || true

echo "8) Test"
H=$(curl -s -o /dev/null -w '%{http_code}' -H "Host: $DOMAIN" http://127.0.0.1/)
S=$(curl -sk -o /dev/null -w '%{http_code}' --resolve $DOMAIN:443:127.0.0.1 https://$DOMAIN/)
F=$(curl -sk -o /dev/null -w '%{http_code}' --resolve $DOMAIN:443:127.0.0.1 https://$DOMAIN/wp-content/uploads/wpwoof-feed/xml/aktif-katalog.xml)
R=$(curl -sk -o /dev/null -w '%{http_code} %{redirect_url}' --resolve $DOMAIN:443:127.0.0.1 "https://$DOMAIN/product/dabil-krep/?attribute_pa_renk=13-pudra")
echo "   http ana sayfa: $H | https ana sayfa: $S | katalog: $F | eski ürün linki: $R"
if [ "$H" = "200" ] && [ "$S" = "200" ] && [ "$F" = "200" ]; then
  echo "✅ SUNUCU HAZIR. Cloudflare'de IP değiştirilebilir."
else
  echo "⚠️  Beklenmeyen sonuç var, ekran görüntüsünü gönderin."
fi
