"""Trusted delivery worker for the existing StudOS V2 chat push queue.

Run as a separate long-lived process: ``python -m backend.chat_push_worker``.
Only this server process uses SUPABASE_SERVICE_ROLE_KEY; never bundle it in Expo.
"""
from __future__ import annotations

import logging
import os
import time
from pathlib import Path
from typing import Any

import httpx
from dotenv import load_dotenv

log = logging.getLogger("studos.chat_push_worker")
EXPO_SEND = "https://exp.host/--/api/v2/push/send"
EXPO_RECEIPTS = "https://exp.host/--/api/v2/push/getReceipts"


class PushWorker:
    def __init__(self) -> None:
        self.base = os.environ["SUPABASE_URL"].rstrip("/")
        self.key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        self.client = httpx.Client(timeout=20, headers={
            "apikey": self.key,
            "Authorization": f"Bearer {self.key}",
            "Content-Type": "application/json",
        })
        self.expo_headers = {"Content-Type": "application/json"}
        access_token = os.getenv("EXPO_ACCESS_TOKEN")
        if access_token:
            self.expo_headers["Authorization"] = f"Bearer {access_token}"

    def rpc(self, name: str, args: dict[str, Any]) -> Any:
        response = self.client.post(f"{self.base}/rest/v1/rpc/{name}", json=args)
        response.raise_for_status()
        return response.json()

    def finish(self, job: dict[str, Any], outcome: str, ticket: str | None = None) -> None:
        self.rpc("finish_chat_push", {
            "job_message": job["message_id"], "job_device": job["device_id"],
            "job_lease": job["lease"], "outcome": outcome, "expo_ticket": ticket,
        })

    def receipt(self, job: dict[str, Any]) -> None:
        ticket_id = job.get("ticket")
        if not ticket_id:
            return
        response = httpx.post(EXPO_RECEIPTS, headers=self.expo_headers,
                              json={"ids": [ticket_id]}, timeout=20)
        response.raise_for_status()
        receipt = (response.json().get("data") or {}).get(ticket_id)
        if not receipt:
            return  # Expo has not produced a receipt; lease expiry retries it.
        details = receipt.get("details") or {}
        if receipt.get("status") == "ok":
            self.finish(job, "done")
        elif details.get("error") == "DeviceNotRegistered":
            self.finish(job, "invalid")
        elif receipt.get("status") == "error":
            # Keep the ticket and let the queue lease expire for another receipt check.
            log.warning("Expo receipt reported a temporary delivery error: %s", details.get("error", "unknown"))

    def deliver(self, job: dict[str, Any]) -> None:
        if job.get("ticket"):
            self.receipt(job)
            return
        payloads = self.rpc("get_chat_push_payload", {
            "job_message": job["message_id"], "job_device": job["device_id"], "job_lease": job["lease"],
        })
        if not payloads:
            self.finish(job, "done")  # Read, deleted, blocked, or no longer authorized.
            return
        payload = payloads[0]
        message = {
            "to": job["device_token"], "title": payload["sender_name"], "body": payload["preview"],
            "sound": "default", "channelId": "messages",
            "data": {"type": "chat", "recipientId": job["recipient_id"],
                     "conversationId": payload["conversation_id"]},
        }
        try:
            response = httpx.post(EXPO_SEND, headers=self.expo_headers, json=message, timeout=20)
            response.raise_for_status()
            ticket = (response.json().get("data") or {}).get("id")
            status = (response.json().get("data") or {}).get("status")
            details = (response.json().get("data") or {}).get("details") or {}
            if status == "ok" and ticket:
                self.finish(job, "ticket", ticket)
            elif details.get("error") == "DeviceNotRegistered":
                self.finish(job, "invalid")
            else:
                log.warning("Expo rejected a chat push; queue lease will retry: %s", details.get("error", "temporary error"))
        except (httpx.HTTPError, ValueError) as exc:
            log.warning("Expo send failed; queue lease will retry: %s", type(exc).__name__)

    def run_forever(self) -> None:
        poll = max(2, int(os.getenv("CHAT_PUSH_POLL_SECONDS", "5")))
        log.info("StudOS chat push worker started")
        while True:
            try:
                jobs = self.rpc("claim_chat_push", {}) or []
                for job in jobs:
                    try:
                        self.deliver(job)
                    except (httpx.HTTPError, KeyError, ValueError) as exc:
                        log.warning("Push job deferred for retry: %s", type(exc).__name__)
            except (httpx.HTTPError, ValueError) as exc:
                log.error("Push queue unavailable: %s", type(exc).__name__)
            time.sleep(poll)


if __name__ == "__main__":
    load_dotenv(Path(__file__).with_name(".env"))
    logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
    PushWorker().run_forever()
