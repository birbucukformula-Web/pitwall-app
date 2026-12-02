import json
import logging
import sys
import urllib.error
import urllib.request
from email.utils import parseaddr
from html import escape
from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def is_email_delivery_configured():
    """
    E-posta gönderim altyapısının hazır olup olmadığını döner.
    Test ve DEBUG modunda yerel/console backend kullanılır.
    """
    if 'test' in sys.argv or settings.DEBUG:
        return True
    return bool(
        getattr(settings, 'RESEND_API_KEY', '')
        or getattr(settings, 'BREVO_API_KEY', '')
        or getattr(settings, 'EMAIL_HOST', '')
    )


def resolve_frontend_base_url(request):
    """
    Şifre sıfırlama bağlantısı için güvenli frontend taban adresini çözer.
    Yalnızca yapılandırılmış FRONTEND_URL veya CORS_ALLOWED_ORIGINS içindeki origin kabul edilir.
    """
    configured_url = getattr(settings, 'FRONTEND_URL', '')
    if configured_url:
        return configured_url.rstrip('/')

    allowed_origins = [
        origin.strip().rstrip('/')
        for origin in getattr(settings, 'CORS_ALLOWED_ORIGINS', [])
        if origin and origin.strip()
    ]
    request_origin = (request.headers.get('Origin') or '').strip().rstrip('/')
    if request_origin and request_origin in allowed_origins:
        return request_origin

    if allowed_origins:
        return allowed_origins[0]

    return 'http://localhost:5173'


def _post_json_email(url, headers, payload):
    data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(
        url,
        data=data,
        headers={'Content-Type': 'application/json', **headers},
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=10) as response:
        if response.status < 200 or response.status >= 300:
            raise RuntimeError(f"Email API returned HTTP {response.status}")


def _parse_sender(from_email):
    name, addr = parseaddr(from_email)
    return (name or 'PitWall', addr or 'noreply@pitwall.app')


def send_password_reset_email(user, reset_url):
    """
    Kullanıcıya tek kullanımlık şifre sıfırlama bağlantısını e-posta ile gönderir.
    """
    full_name = user.get_full_name().strip() or user.username
    safe_name = escape(full_name)
    safe_url = escape(reset_url)
    subject = "PitWall — Şifre Sıfırlama Bağlantısı"
    text_body = (
        f"Merhaba {full_name},\n\n"
        f"PitWall hesabınız için şifre sıfırlama talebinde bulundunuz.\n"
        f"Yeni şifrenizi belirlemek için aşağıdaki bağlantıya tıklayın (30 dakika geçerlidir):\n\n"
        f"{reset_url}\n\n"
        f"Bu talebi siz oluşturmadıysanız bu e-postayı görmezden gelebilirsiniz."
    )
    html_body = f"""
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #18181b;">
      <h2 style="margin: 0 0 12px; color: #e21d2c;">PitWall Şifre Sıfırlama</h2>
      <p style="margin: 0 0 12px; line-height: 1.6;">Merhaba <strong>{safe_name}</strong>,</p>
      <p style="margin: 0 0 20px; line-height: 1.6;">
        PitWall hesabınız için şifre sıfırlama talebinde bulundunuz. Yeni şifrenizi belirlemek için aşağıdaki butona tıklayın:
      </p>
      <p style="margin: 0 0 20px;">
        <a href="{safe_url}" style="display: inline-block; padding: 12px 22px; background: #e21d2c; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 700;">
          Şifremi Sıfırla
        </a>
      </p>
      <p style="margin: 0 0 8px; font-size: 12px; color: #52525b;">
        Buton çalışmazsa bu bağlantıyı tarayıcınıza yapıştırın (30 dakika geçerlidir):
      </p>
      <p style="margin: 0 0 18px; font-size: 12px; word-break: break-all; color: #2563eb;">
        {safe_url}
      </p>
      <p style="margin: 0; font-size: 12px; color: #71717a;">
        Bu talebi siz oluşturmadıysanız herhangi bir işlem yapmanız gerekmez.
      </p>
    </div>
    """.strip()

    from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'PitWall <noreply@pitwall.app>')
    resend_key = getattr(settings, 'RESEND_API_KEY', '')
    brevo_key = getattr(settings, 'BREVO_API_KEY', '')

    if 'test' in sys.argv:
        send_mail(
            subject=subject,
            message=text_body,
            from_email=from_email,
            recipient_list=[user.email],
            html_message=html_body,
            fail_silently=False,
        )
        return

    if resend_key:
        _post_json_email(
            'https://api.resend.com/emails',
            {'Authorization': f'Bearer {resend_key}'},
            {
                'from': from_email,
                'to': [user.email],
                'subject': subject,
                'text': text_body,
                'html': html_body,
            },
        )
        return

    if brevo_key:
        sender_name, sender_email = _parse_sender(from_email)
        _post_json_email(
            'https://api.brevo.com/v3/smtp/email',
            {'api-key': brevo_key},
            {
                'sender': {'name': sender_name, 'email': sender_email},
                'to': [{'email': user.email, 'name': full_name}],
                'subject': subject,
                'textContent': text_body,
                'htmlContent': html_body,
            },
        )
        return

    send_mail(
        subject=subject,
        message=text_body,
        from_email=from_email,
        recipient_list=[user.email],
        html_message=html_body,
        fail_silently=False,
    )
