#!/usr/bin/env bash
# Search Console'daki eski/yeni adresleri sunucudaki siteye (yerel 3000 portu) sorar.
# Yönlendirmeleri takip eder; sonunda 200 dönmeyenleri listeler. Siteye/veritabanına hiçbir şey yazmaz.
cd "$(dirname "$0")"
OUT=/root/eski-adres-sonuc.txt
: > "$OUT"
toplam=0; sorun=0
while IFS=$'\t' read -r path gosterim; do
  [ -z "$path" ] && continue
  toplam=$((toplam+1))
  res=$(curl -s -o /dev/null -L --max-redirs 5 --max-time 20 -w '%{http_code} %{url_effective}' "http://127.0.0.1:3000${path}")
  kod=${res%% *}; son=${res#* }; son=${son#http://127.0.0.1:3000}
  if [ "$kod" != "200" ]; then
    sorun=$((sorun+1))
    printf '%s\t%s\t%s\t%s\n' "$kod" "$gosterim" "$path" "$son" >> "$OUT"
  fi
done < eski-adresler.txt
echo "Kontrol edilen: $toplam  |  Sorunlu: $sorun"
echo "Sorunlu adresler (kod, gösterim, eski adres, gittiği yer) → $OUT"
head -40 "$OUT"
