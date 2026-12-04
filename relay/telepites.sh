#!/bin/bash
# gyovaiadam.hu ajánlatkérő végpont telepítése / frissítése a VPS-re (ssh alias: vps, root). Idempotens.
# Titok NEM megy át a gépek között és nem íródik ki: a Brevo-kulcsot, a feladót és a címzettet
# a VPS-en már meglévő /etc/nova-feedback.env-ből veszi át (az is Brevón küld Ádámnak).
# Első futáskor létrehozza a GlitchTip-projektet (csapat: sonia, riasztás 1 esemény / 1 perc → email).
# Futtatás (Ádám): ! bash ~/Projektek/gyovai-adam/kod/relay/telepites.sh
set -euo pipefail
cd "$(dirname "$0")"
HOSZT="ajanlat.72-60-135-159.sslip.io"   # ideiglenes; ha az api.gyovaiadam.hu A-rekordja él, ide az kerül

scp -q ajanlat.py requirements.txt gyovai-ajanlat.service vps:/tmp/
ssh vps "HOSZT=$HOSZT bash -s" <<'TAVOLI'
set -euo pipefail
id gyovai-ajanlat >/dev/null 2>&1 || useradd --system --home /opt/gyovai-ajanlat --shell /usr/sbin/nologin gyovai-ajanlat
mkdir -p /opt/gyovai-ajanlat /var/lib/gyovai-ajanlat /var/log/gyovai-ajanlat
cp /tmp/ajanlat.py /tmp/requirements.txt /opt/gyovai-ajanlat/
[ -d /opt/gyovai-ajanlat/venv ] || python3 -m venv /opt/gyovai-ajanlat/venv
/opt/gyovai-ajanlat/venv/bin/pip -q install -r /opt/gyovai-ajanlat/requirements.txt
chown -R gyovai-ajanlat:gyovai-ajanlat /opt/gyovai-ajanlat /var/lib/gyovai-ajanlat /var/log/gyovai-ajanlat

ENV=/etc/gyovai-ajanlat.env
if [ ! -f "$ENV" ]; then
  umask 077
  {
    grep -E '^(BREVO_API_KEY|MAIL_FROM|MAIL_TO)=' /etc/nova-feedback.env
    echo "MAIL_FROM_NAME=gyovaiadam.hu"
    echo "TESZT_TOKEN=$(openssl rand -hex 16)"
    echo "STORE_DIR=/var/lib/gyovai-ajanlat"
    echo "LOG_FILE=/var/log/gyovai-ajanlat/ajanlat.log"
    echo "ENGEDETT_ORIGIN=https://gyovaiadam.hu,https://www.gyovaiadam.hu,https://gyovaiadam97.github.io"
  } > "$ENV"
  echo "env létrehozva (értékek nélkül kiírva): $(cut -d= -f1 "$ENV" | tr '\n' ' ')"
fi
if ! grep -q '^SENTRY_DSN=' "$ENV"; then
  DSN=$(cd /opt/glitchtip && docker compose exec -T web python manage.py shell </dev/null -c "
from apps.projects.models import Project, ProjectKey
from apps.alerts.models import ProjectAlert, AlertRecipient
minta = Project.objects.get(id=12)
p, _ = Project.objects.get_or_create(slug='gyovai-ajanlat', organization_id=minta.organization_id, defaults={'name': 'gyovai-ajanlat', 'platform': 'python'})
p.teams.set(minta.teams.all())
a, _ = ProjectAlert.objects.get_or_create(project=p, name='1 esemény / 1 perc → email', defaults={'timespan_minutes': 1, 'quantity': 1})
AlertRecipient.objects.get_or_create(alert=a, recipient_type='email')
k = ProjectKey.objects.filter(project=p).first() or ProjectKey.objects.create(project=p)
print('DSN=' + k.get_dsn())
" 2>/dev/null | grep '^DSN=' | cut -d= -f2-)
  [ -n "$DSN" ] || { echo "HIBA: nem jött DSN a GlitchTipből" >&2; exit 1; }
  echo "SENTRY_DSN=$DSN" >> "$ENV"
  echo "GlitchTip-projekt kész (gyovai-ajanlat)"
fi
chown root:gyovai-ajanlat "$ENV"; chmod 640 "$ENV"

cp /tmp/gyovai-ajanlat.service /etc/systemd/system/gyovai-ajanlat.service
systemctl daemon-reload
systemctl enable --now gyovai-ajanlat >/dev/null
systemctl restart gyovai-ajanlat

CADDY=/etc/caddy/sites/gyovai-ajanlat.caddy
UJ=$(printf '%s {\n\tencode gzip\n\theader -Server\n\thandle /ajanlat/* {\n\t\treverse_proxy 127.0.0.1:8796\n\t}\n\thandle {\n\t\trespond 404\n\t}\n\tlog {\n\t\toutput file /var/log/caddy/gyovai-ajanlat.log\n\t}\n}\n' "$HOSZT")
if [ ! -f "$CADDY" ] || [ "$(cat "$CADDY")" != "$UJ" ]; then
  mkdir -p /etc/caddy/backup
  [ -f "$CADDY" ] && cp "$CADDY" "/etc/caddy/backup/gyovai-ajanlat.caddy.bak-$(date +%Y%m%d-%H%M%S)"
  printf '%s\n' "$UJ" > "$CADDY"
fi
# A naplófájl a caddy felhasználóé legyen: a rootként futó validate különben root-tulajdonban
# hozza létre, és a caddy-szolgáltatás újratöltéskor nem tudja megnyitni (2026-12-04-i hiba).
touch /var/log/caddy/gyovai-ajanlat.log
chown caddy:caddy /var/log/caddy/gyovai-ajanlat.log
if ! caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
  # hibás blokk ne maradjon bent, mert minden más app Caddy-újratöltését is elbuktatná
  cp "$CADDY" "/etc/caddy/backup/gyovai-ajanlat.caddy.hibas-$(date +%Y%m%d-%H%M%S)"
  printf '' > "$CADDY"
  echo "HIBA: érvénytelen Caddy-beállítás, a blokk kiürítve (mentés: /etc/caddy/backup/)" >&2
  exit 1
fi
chown caddy:caddy /var/log/caddy/gyovai-ajanlat.log
systemctl reload caddy
sleep 2
systemctl is-active gyovai-ajanlat
curl -fsS http://127.0.0.1:8796/ajanlat/health; echo
TAVOLI
echo "→ külső próba (az első tanúsítvány pár másodperc):"
for i in 1 2 3 4 5 6; do curl -fsS "https://$HOSZT/ajanlat/health" && break; sleep 5; done; echo
