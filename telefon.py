"""termdeck – Brücke zu Telefon und WhatsApp. Wird über SSH in den laufenden TARVI-Container gereicht, dort nicht gespeichert
und endet mit der Verbindung. Eine Zeile JSON je Anfrage und Antwort. Es gelten dieselben Prüfungen wie in TARVI selbst; nur
die Wege aus ROUTES sind offen. Zugangsdaten von Leitung und WhatsApp verlassen den Server nie."""
import asyncio, base64, json, os, re, sys
from urllib.parse import urlencode

sys.path.insert(0, os.getcwd())
ORIGIN = "http://termdeck.local"
K = r"[A-Za-z0-9_.:@-]{1,300}"
ROUTES = [(m, re.compile(p)) for m, p in (
    ("GET", r"/calls/(overview|contacts)"), ("GET", rf"/calls/jobs/{K}"), ("POST", r"/calls/(jobs|contacts|profiles)"),
    ("PUT", rf"/calls/(contacts|profiles)/{K}"), ("DELETE", rf"/calls/(contacts|profiles)/{K}"), ("PUT", r"/calls/(inbound|preferences)"),
    ("POST", rf"/calls/jobs/{K}/(stop|decision|message|request|protocol)"), ("PUT", rf"/calls/jobs/{K}/protocol"), ("DELETE", rf"/calls/jobs/{K}"),
    ("GET", r"/calls/voices"), ("PUT", r"/calls/voices"), ("POST", r"/calls/voices"),
    ("GET", r"/whatsapp/(chats|chats/pictures|chat|chat/media)"), ("POST", r"/whatsapp/chat/(send|start|react|edit|delete|forward|typing|open|read|flags|star|history)"), ("POST", rf"/whatsapp/ops/{K}/drop"),
    ("GET", r"/whatsapp/(status|inbox|rules|callbacks)"), ("POST", r"/whatsapp/(prepare|link|rules|inbox/read|inbox/reply)"),
    ("POST", rf"/whatsapp/drafts/{K}/send"), ("POST", rf"/whatsapp/messages/{K}/(approve|discard)"),
    ("POST", rf"/whatsapp/rules/{K}/disable"), ("POST", rf"/whatsapp/callbacks/{K}/cancel"))]


def allowed(method, path):
    return any(m == method and p.fullmatch(path) for m, p in ROUTES)


def build():
    import branding
    from auth import require_principal
    from devices import principal
    from fastapi import FastAPI
    from telephony.api import router as calls
    from whatsapp.api import router as whatsapp
    who = principal.Principal("legacy", "termdeck", frozenset({"api", "actions.approve", "devices.manage"}), True, True, None, "main")

    async def owner():          # wer sich per SSH am Server anmelden darf, ist der Betreiber
        token = principal.set_current(who)
        try:
            with branding.context():
                yield who
        finally:
            principal.reset_current(token)
    app = FastAPI()
    app.include_router(calls); app.include_router(whatsapp)
    app.dependency_overrides[require_principal] = owner
    return app


async def ask(app, method, path, query=None, body=None):
    raw = b"" if body is None else json.dumps(body).encode()
    q = urlencode({k: str(v).lower() if isinstance(v, bool) else v for k, v in (query or {}).items()}).encode()
    scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": method, "scheme": "http", "path": path,
             "raw_path": path.encode(), "query_string": q, "root_path": "", "client": ("127.0.0.1", 0), "server": ("termdeck.local", 80),
             "headers": [(b"content-type", b"application/json"), (b"origin", ORIGIN.encode()), (b"x-jarvis-confirm-action", b"true")]}
    sent, out = False, {"status": 500, "data": b""}

    async def receive():
        nonlocal sent
        if sent:
            await asyncio.sleep(3600)
        sent = True
        return {"type": "http.request", "body": raw, "more_body": False}

    async def send(m):
        if m["type"] == "http.response.start":
            out["status"] = m["status"]
        elif m["type"] == "http.response.body":
            out["data"] += m.get("body", b"")
    await app(scope, receive, send)
    try:
        return out["status"], json.loads(out["data"] or b"null")
    except ValueError:
        return out["status"], None


def message(status, body):
    d = body.get("detail") if isinstance(body, dict) else None
    if isinstance(d, list):
        d = " ".join(str(x.get("msg", "")).removeprefix("Value error, ") for x in d[:3])
    if isinstance(d, dict):
        d = d.get("message") or d.get("detail")
    return str(d or f"Der Server meldet einen Fehler ({status}).")[:400]


class Audio:
    """Ton eines Gesprächs: Mikrofon und Hörer laufen über dieselbe SSH-Verbindung, es wird kein Port geöffnet."""

    def __init__(self, app, put, host):
        self.app, self.put, self.host, self.ws, self.task = app, put, host, None, None

    async def open(self, key, listen):
        await self.close()
        self.task = asyncio.create_task(self.run(key, listen))

    async def run(self, key, listen):
        from websockets.asyncio.client import connect
        error = ""
        try:
            status, body = await ask(self.app, "POST", f"/calls/jobs/{key}/" + ("monitor" if listen else "browser"))
            if status >= 400:
                raise RuntimeError(message(status, body))
            async with connect(f"ws://{self.host}:8000{body['path']}", origin=ORIGIN, max_size=65536, ping_interval=None, open_timeout=8) as ws:
                await ws.send(json.dumps({"ticket": body["ticket"]}))
                self.ws = ws
                async for m in ws:
                    if isinstance(m, bytes):
                        self.put({"a": "f", "k": key, "d": base64.b64encode(m).decode()})
                    else:
                        t = json.loads(m)
                        if t.get("type") == "error":
                            raise RuntimeError(str(t.get("message") or "Verbindung fehlgeschlagen."))
                        self.put({"a": "on", "k": key})
        except asyncio.CancelledError:
            raise
        except RuntimeError as e:
            error = str(e)
        except Exception as e:
            error = "Die Sprachverbindung ist abgebrochen." if self.ws else f"Die Sprachverbindung kam nicht zustande ({type(e).__name__})."
        finally:
            self.ws = None
            self.put({"a": "end", "k": key, "error": error})

    async def send(self, m):
        if not self.ws:
            return
        try:
            await self.ws.send(base64.b64decode(m["d"]) if "d" in m else json.dumps(m["t"]))
        except Exception:
            pass

    async def close(self):
        if self.ws:
            await self.send({"t": {"type": "stop"}})
            try:
                await self.ws.close()
            except Exception:
                pass
        if self.task and not self.task.done():
            try:
                await asyncio.wait_for(asyncio.shield(self.task), 2)
            except Exception:
                self.task.cancel()


LIVE = ("gpt-realtime-2.1-mini", "gpt-realtime-2.1")


def live(x):
    """Live-Gespräch mit der Zentrale: ein Zugang für eine Minute. Der Schlüssel selbst bleibt auf dem Server; der Verbrauch zählt bei TARVI mit."""
    if "verbrauch" in x:
        from usage import store
        v = dict(x["verbrauch"]); model = v.pop("model", "")
        return {"ok": model in LIVE and store.record("realtime", model, **{k: int(n) for k, n in v.items() if k in store.COUNTERS})}
    from voice.realtime import create_realtime_secret
    s = x["zugang"]["session"]
    if s.get("model") not in LIVE or s.get("type") != "realtime":
        raise ValueError("Modell nicht freigegeben")
    r = create_realtime_secret({"expires_after": {"anchor": "created_at", "seconds": 60}, "session": s})
    return {"value": r["value"]}


async def main(host):
    out = os.fdopen(os.dup(1), "w", buffering=1, encoding="utf-8")
    os.dup2(2, 1)               # Ausgaben fremder Module dürfen das Protokoll nicht stören

    def put(x):
        out.write(json.dumps(x, ensure_ascii=True, default=str) + "\n")
    app = build(); audio = Audio(app, put, host); gate = asyncio.Semaphore(6); tasks = set()
    put({"ready": 1})

    async def answer(m):
        async with gate:
            try:
                if "live" in m:
                    return put({"id": m["id"], "body": await asyncio.to_thread(live, m["live"])})
                method, path = str(m.get("m")), str(m.get("p"))
                if not allowed(method, path):
                    return put({"id": m["id"], "error": "Dieser Weg ist nicht freigegeben."})
                status, body = await ask(app, method, path, m.get("q"), m.get("b"))
                put({"id": m["id"], "error": message(status, body), "status": status} if status >= 400 else {"id": m["id"], "body": body})
            except Exception as e:
                code = getattr(e, "status_code", None)      # fachliche Ablehnung der Freigabeprüfung: Grund und Status weitergeben
                if isinstance(code, int) and getattr(e, "detail", None):
                    put({"id": m.get("id"), "error": str(e.detail)[:400], "status": code}); return
                put({"id": m.get("id"), "error": f"Der Server konnte die Anfrage nicht ausführen ({type(e).__name__})."})
    reader = asyncio.StreamReader(limit=2 ** 25)
    await asyncio.get_running_loop().connect_read_pipe(lambda: asyncio.StreamReaderProtocol(reader), sys.stdin)
    try:
        while line := await reader.readline():
            try:
                m = json.loads(line)
            except ValueError:
                continue
            if m.get("a") == "open" and re.fullmatch(K, str(m.get("k"))):
                await audio.open(m["k"], bool(m.get("listen")))
            elif m.get("a") == "send":
                await audio.send(m)
            elif m.get("a") == "close":
                await audio.close()
            elif "id" in m:
                t = asyncio.create_task(answer(m)); tasks.add(t); t.add_done_callback(tasks.discard)
    finally:
        await audio.close()

if "BRIDGE_HOST" in globals():
    asyncio.run(main(BRIDGE_HOST))  # noqa: F821
