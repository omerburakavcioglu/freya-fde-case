"""LOCAL case bridge: in-call tools that run on an external case backend.

Enabled only when CASE_BACKEND_URL and CASE_BRIDGE_SECRET are set AND the call was started
with the `case_session` variable. The backend resolves the case from the Studio call id, so
the model never names a customer or a case. Every request carries the customer's turns taken
from the AgentSession history (the runtime's record, not a model argument): the backend
uses them to require a later, affirmative customer turn before it books.
"""

from __future__ import annotations

import logging
import os
import re
from typing import Any, Literal

import httpx
from livekit.agents import RunContext, function_tool

logger = logging.getLogger("volina.case")

TURN_WINDOW = 12
WITHHELD = "[vaka görüşmesi: metin saklanmaz]"
_NUMBERS = re.compile(
    r"\d|\b(sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on(?!ay|lar|un\b|a\b|dan)|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz|bin"
    r"|ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)",
    re.IGNORECASE,
)


def live_text(role: str, text: str) -> str:
    """What the people in the room may see live (never stored): a customer turn that may hold a
    date of birth is masked."""
    return "[sayı içeren söz gösterilmez]" if role == "user" and _NUMBERS.search(text) else text


def case_enabled(variables: dict[str, str]) -> bool:
    return bool(os.environ.get("CASE_BACKEND_URL") and os.environ.get("CASE_BRIDGE_SECRET") and variables.get("case_session"))


def customer_turns(ctx: RunContext) -> dict[str, Any]:
    """Number of customer turns so far and the text of the last few."""
    texts = [
        item.text_content or ""
        for item in ctx.session.history.items
        if getattr(item, "type", None) == "message" and item.role == "user"
    ]
    first = max(0, len(texts) - TURN_WINDOW)
    return {"count": len(texts), "recent": [{"n": i + 1, "text": texts[i][:500]} for i in range(first, len(texts))]}


async def _call(call_id: str, name: str, ctx: RunContext, args: dict[str, Any]) -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=3.0)) as http:
            response = await http.post(
                f"{os.environ['CASE_BACKEND_URL'].rstrip('/')}/api/voice/tools/{name}",
                json={"args": args, "turns": customer_turns(ctx)},
                headers={"Authorization": f"Bearer {os.environ['CASE_BRIDGE_SECRET']}", "X-Studio-Call-Id": call_id},
            )
        if response.status_code == 200:
            return dict(response.json())
        logger.warning("case tool %s: HTTP %s", name, response.status_code)
    except Exception as error:  # noqa: BLE001 - unreachable or timed out
        logger.warning("case tool %s failed: %s", name, type(error).__name__)
    # A booking whose outcome is not known must never read as booked.
    return {"status": "unknown" if name == "confirm_delivery" else "unavailable"}


def case_tools(call_id: str) -> list[Any]:
    @function_tool
    async def verify_identity(ctx: RunContext, spoken_date: str) -> dict[str, Any]:
        """Müşterinin söylediği doğum tarihini bankaya kontrol ettirir. matched: devam et. retry: bir kez daha sor. stop: doğrulamayı bırak, hiçbir bilgi verme, kibarca kapat.

        Args:
            spoken_date: Müşterinin söylediği tarih, duyduğun gibi (örn. "on iki mayıs bin dokuz yüz doksan" ya da "12.05.1990"). Tahmin etme, tamamlama.
        """
        return await _call(call_id, "verify_identity", ctx, {"spoken_date": spoken_date})

    @function_tool
    async def get_delivery_options(ctx: RunContext) -> dict[str, Any]:
        """Doğrulamadan sonra teslimat durumunu, kayıtlı adres türünü ve ŞU AN boş olan teslimat aralıklarını getirir. Yalnızca dönen aralıkları söyle."""
        return await _call(call_id, "get_delivery_options", ctx, {})

    @function_tool
    async def prepare_delivery(ctx: RunContext, slot_id: str) -> dict[str, Any]:
        """Müşterinin seçtiği aralık için teklif hazırlar; yer ayırmaz. Dönen özeti müşteriye oku, açık bir "evet" iste ve cevabını bekle. Müşteri fikrini değiştirirse yeni seçimle yeniden çağır.

        Args:
            slot_id: get_delivery_options'ın döndürdüğü slot_id.
        """
        return await _call(call_id, "prepare_delivery", ctx, {"slot_id": slot_id})

    @function_tool
    async def confirm_delivery(ctx: RunContext, proposal_id: str) -> dict[str, Any]:
        """Müşteri okunan teklife SONRAKİ sözünde açıkça evet dedikten sonra rezervasyonu yapar. Yalnızca status "booked" ise planlandı de. "unknown" ise booking_status çağır.

        Args:
            proposal_id: Son prepare_delivery sonucundaki proposal_id.
        """
        return await _call(call_id, "confirm_delivery", ctx, {"proposal_id": proposal_id})

    @function_tool
    async def booking_status(ctx: RunContext) -> dict[str, Any]:
        """confirm_delivery sonucu belirsiz kaldığında rezervasyonun gerçekten oluşup oluşmadığını sorgular."""
        return await _call(call_id, "booking_status", ctx, {})

    @function_tool
    async def record_outcome(
        ctx: RunContext,
        reason: Literal[
            "wrong_person",
            "verification_declined",
            "callback_requested",
            "declined_delivery",
            "address_review",
            "no_capacity",
            "slot_mismatch",
            "delivery_discrepancy",
        ],
        callback_at: str | None = None,
        permission: bool | None = None,
    ) -> dict[str, Any]:
        """Görüşme sonucunu kaydeder. Söz vermeden ÖNCE çağır; yalnızca "recorded" dönerse kaydedildiğini söyle.

        Args:
            reason: wrong_person (başka kişi), verification_declined (doğrulamayı istemiyor), callback_requested (sonra aransın), declined_delivery (kartı istemiyor), address_review (adres değişikliği talebi), no_capacity (ilçede yer yok), slot_mismatch (aralıklar uymuyor), delivery_discrepancy (gönderiyi bilmiyor ya da kartı aldığını söylüyor).
            callback_at: Yalnızca callback_requested için, yerel saat, YYYY-MM-DDTHH:MM.
            permission: no_capacity ve slot_mismatch için: yeni yer açılırsa aranmayı kabul etti mi. Müşteriye sormadan doldurma.
        """
        return await _call(
            call_id, "record_outcome", ctx, {"reason": reason, "callback_at": callback_at, "permission": permission}
        )

    return [verify_identity, get_delivery_options, prepare_delivery, confirm_delivery, booking_status, record_outcome]
