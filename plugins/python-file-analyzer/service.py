#!/usr/bin/env python3
"""
HR Modular Cloud Systems - Python Plugin Microservice (Port 8101)
Keine externen Pakete noetig (reine Python-3-Standardbibliothek).
Start: python3 plugins/python-file-analyzer/service.py
"""

import base64
import hashlib
import html
import json
import os
import platform
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = os.environ.get("PYTHON_PLUGIN_HOST", "127.0.0.1")
PORT = int(os.environ.get("PYTHON_PLUGIN_PORT", "8101"))
APP_URL = os.environ.get("APP_URL", "http://localhost:3000")


def detect_magic_type(raw: bytes) -> str:
    if raw.startswith(b"%PDF-"):
        return "PDF Document"
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "PNG Image"
    if raw.startswith(b"\xff\xd8\xff"):
        return "JPEG Image"
    if raw.startswith(b"PK\x03\x04"):
        return "ZIP / OpenDocument / Office Container"
    if raw.startswith(b"GIF87a") or raw.startswith(b"GIF89a"):
        return "GIF Image"
    if b"\x00" not in raw[:2048]:
        return "Plain Text / UTF-8 Source"
    return "Binary Data"


class PluginHandler(BaseHTTPRequestHandler):
    def _send_json(self, code: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_html(self, code: int, content: str):
        body = content.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/" or self.path == "":
            py_ver = html.escape(platform.python_version())
            app_url = html.escape(APP_URL)
            page = f"""<!DOCTYPE html>
<html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HR Python File Analyzer - Status</title>
<style>
body{{font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:32px;display:flex;justify-content:center;align-items:center;min-height:100vh;box-sizing:border-box}}
.card{{background:#1e293b;border:1px solid #334155;border-radius:16px;padding:28px;max-width:540px;width:100%;box-shadow:0 20px 40px rgba(0,0,0,.35)}}
.badge{{display:inline-flex;align-items:center;gap:8px;background:#064e3b;color:#6ee7b7;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600}}
.dot{{width:8px;height:8px;border-radius:50%;background:#10b981}}
h1{{margin:14px 0 6px;font-size:22px;color:#fff}}
p{{margin:0 0 18px;color:#94a3b8;font-size:14px;line-height:1.5}}
code{{background:#0f172a;padding:2px 6px;border-radius:6px;color:#fbbf24}}
.actions{{display:flex;gap:10px;flex-wrap:wrap;margin-top:20px}}
a.btn{{display:inline-block;padding:10px 16px;border-radius:10px;text-decoration:none;font-size:13px;font-weight:600}}
a.primary{{background:#0082c9;color:#fff}}
a.secondary{{background:#334155;color:#e2e8f0}}
</style></head><body>
<div class="card">
<span class="badge"><span class="dot"></span>Online &amp; Bereit</span>
<h1>HR Python File Analyzer</h1>
<p>Python <strong>{py_ver}</strong> Microservice aktiv auf Port <code>{PORT}</code>. Endpunkte: <code>GET /health</code> und <code>POST /analyze</code>.</p>
<div class="actions">
<a class="btn primary" href="{app_url}">Zur HR Modular Cloud (Port 3000)</a>
<a class="btn secondary" href="/health">JSON /health ansehen</a>
</div></div></body></html>"""
            self._send_html(200, page)
            return

        if self.path.startswith("/health"):
            self._send_json(200, {
                "service": "HR Python File Analyzer",
                "status": "online",
                "pythonVersion": platform.python_version(),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            })
            return
        self._send_json(404, {"error": "Endpoint nicht gefunden"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Ungueltiges JSON"})
            return

        if self.path.startswith("/analyze"):
            file_info = payload.get("file")
            if not file_info or not file_info.get("contentBase64"):
                self._send_json(200, {
                    "status": "ok",
                    "message": "Python-Service aktiv. Waehle eine Cloud-Datei fuer eine vollstaendige Analyse.",
                    "pythonVersion": platform.python_version(),
                })
                return

            raw = base64.b64decode(file_info["contentBase64"])
            sha256 = hashlib.sha256(raw).hexdigest()
            md5 = hashlib.md5(raw).hexdigest()
            magic = detect_magic_type(raw)

            text_stats = None
            if magic == "Plain Text / UTF-8 Source":
                try:
                    decoded = raw.decode("utf-8", errors="replace")
                    lines = decoded.splitlines()
                    words = decoded.split()
                    text_stats = {
                        "lines": len(lines),
                        "words": len(words),
                        "characters": len(decoded),
                    }
                except Exception:
                    text_stats = None

            self._send_json(200, {
                "status": "analyzed",
                "engine": f"Python {platform.python_version()}",
                "fileName": file_info.get("name"),
                "bytes": len(raw),
                "detectedSignature": magic,
                "sha256": sha256,
                "md5": md5,
                "textStats": text_stats,
                "requestedBy": payload.get("requestedBy"),
                "analyzedAt": datetime.now(timezone.utc).isoformat(),
            })
            return

        self._send_json(404, {"error": f"Unbekannte Aktion: {self.path}"})

    def log_message(self, fmt, *args):
        print(f"[Python-Plugin] {self.address_string()} - {fmt % args}")


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), PluginHandler)
    print(f"HR Python File Analyzer laeuft auf http://{HOST}:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nPython-Plugin beendet.")
