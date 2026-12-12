from abc import ABC, abstractmethod
from urllib.parse import quote

import httpx

from app.core.config import settings


class WhatsAppProvider(ABC):
    """Extensible provider interface supporting both wa.me links and Meta Cloud API."""

    @abstractmethod
    def build_click_to_chat_url(self, phone_digits: str, message: str) -> str:
        raise NotImplementedError


class ClickToChatWhatsAppProvider(WhatsAppProvider):
    """Click-to-chat provider using official wa.me deep links."""

    def build_click_to_chat_url(self, phone_digits: str, message: str) -> str:
        clean_digits = "".join(ch for ch in phone_digits if ch.isdigit())
        encoded = quote(message, safe="")
        return f"https://wa.me/{clean_digits}?text={encoded}"


class MetaCloudWhatsAppProvider:
    """Official Meta WhatsApp Business Cloud API sender reading credentials solely from .env."""

    def is_configured(self) -> bool:
        return bool(
            settings.WHATSAPP_PHONE_NUMBER_ID.strip()
            and settings.effective_whatsapp_token
        )

    def masked_phone_id(self) -> str | None:
        pid = settings.WHATSAPP_PHONE_NUMBER_ID.strip()
        if not pid:
            return None
        if len(pid) <= 4:
            return "****"
        return f"***{pid[-4:]}"

    def send_message(
        self,
        *,
        phone_digits: str,
        message_body: str,
        meta_template_name: str | None = None,
        use_meta_template: bool = False,
        template_params: list[str] | None = None,
    ) -> tuple[bool, str | None, str | None]:
        if not self.is_configured():
            return False, None, "Meta WhatsApp Cloud API credentials are not configured in .env."

        url = (
            f"https://graph.facebook.com/{settings.WHATSAPP_API_VERSION}/"
            f"{settings.WHATSAPP_PHONE_NUMBER_ID.strip()}/messages"
        )
        headers = {
            "Authorization": f"Bearer {settings.effective_whatsapp_token}",
            "Content-Type": "application/json",
        }

        clean_phone = "".join(ch for ch in phone_digits if ch.isdigit())
        if use_meta_template and meta_template_name:
            components = []
            if template_params:
                components.append(
                    {
                        "type": "body",
                        "parameters": [{"type": "text", "text": val} for val in template_params],
                    }
                )
            payload = {
                "messaging_product": "whatsapp",
                "to": clean_phone,
                "type": "template",
                "template": {
                    "name": meta_template_name,
                    "language": {"code": "en"},
                    **({"components": components} if components else {}),
                },
            }
        else:
            payload = {
                "messaging_product": "whatsapp",
                "recipient_type": "individual",
                "to": clean_phone,
                "type": "text",
                "text": {"preview_url": False, "body": message_body},
            }

        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(url, headers=headers, json=payload)
            data = resp.json()
            if resp.is_success:
                msg_id = None
                msgs = data.get("messages")
                if isinstance(msgs, list) and msgs:
                    msg_id = msgs[0].get("id")
                return True, msg_id, None
            err_msg = (
                data.get("error", {}).get("message")
                if isinstance(data, dict)
                else resp.text
            )
            return False, None, err_msg or f"Meta API HTTP {resp.status_code}"
        except Exception as exc:
            return False, None, str(exc)
