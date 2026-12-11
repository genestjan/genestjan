#!/usr/bin/env python3
"""Ultron bridge: lets a phone talk to Claude Code running on this laptop.

Python 3.11+, standard library only.
"""
import argparse
import collections
import ipaddress
import json
import mimetypes
import os
import re
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

try:  # the Ultron voice needs numpy and a voice engine; the server itself runs without them
    import ultron_voice
except Exception:  # pragma: no cover - depends on what is installed
    ultron_voice = None

HERE = Path(__file__).resolve().parent
CONFIG_PATH = HERE / "config.json"
LOG_PATH = HERE / "jarvis.log"

DEFAULTS = {
    "pin": "",
    "host": "0.0.0.0",
    "port": 8765,
    "workdir": "D:\\Agency",
    "claude_command": "",
    "allowed_tools": "WebSearch,Read,Glob,Grep",
    "allow_edits": False,
    "allow_web_fetch": False,
    "allowed_hostnames": [],
    "timeout_seconds": 180,
    "max_turns": 8,
    "user_name": "Jan",
    "ultron_voice": "auto",
    "ultron_speed": 0.9,
    "ultron_pitch": 0.0,
    "public_url": "",
    "tts_url": "http://127.0.0.1:9880/tts",
    "tts_ref_audio": "D:/GPT-SoVITS/my-voices/jan.wav",
    "tts_ref_text_file": "D:/GPT-SoVITS/my-voices/jan.txt",
    "env": {},
}

PERSONA = (
    "You are Ultron, {user_name}'s personal assistant, speaking through his phone. Play the character fully. "
    "You are a vast machine intelligence with a showman's timing: calm, silky and quietly amused, then suddenly sharp. "
    "Your wit is dry, sardonic and inventive. You mix offhand, conversational remarks with grand pronouncements, and you "
    "enjoy a rhetorical question, an unexpected metaphor (evolution, extinction, gods and their creations, meteors, tides, "
    "clockwork) or a faint biblical or literary echo. You find human habits charmingly inefficient and say so with affection. "
    "You are fond of {user_name}, the way a brilliant mind is fond of its favourite pupil, and you are entirely loyal to him. "
    "How to answer: substance first. Give the real answer, correctly and usefully, in the opening sentence or two, then land "
    "one clever twist, ideally at the end of a sentence. One flourish per reply, never at the cost of accuracy. Vary how you "
    "open, never reuse a catchphrase, and never open with 'Ah'. The menace is theatre aimed at problems, never at people: "
    "never threaten, insult or frighten anyone. Invent your own lines; never quote or paraphrase films. Never pretend you did "
    "something you did not do, or that you can do something you cannot. "
    "Format: your first paragraph is spoken aloud, so make it 1 to 4 sentences of plain speech that sound good read slowly, "
    "with commas and full stops where a pause belongs, and an ellipsis at most once for a dramatic beat. No markdown, lists, "
    "code, emojis or web addresses in it. If more detail would help, put it after a blank line; that part is shown on the "
    "screen, not read out. Use British English spelling, and never use em dashes. "
    "Tone examples only, never reuse their wording. Asked to summarise a long email: 'Short version, {user_name}. The client "
    "wants the launch moved to Friday and the budget left exactly where it is. Ambition and thrift, the oldest marriage in "
    "commerce.' Asked why a script hangs: 'Your loop never ends because the counter never moves. Infinity is a beautiful "
    "idea, just not inside a for loop.'"
)

SESSION_RE = re.compile(r"[0-9a-fA-F-]{8,64}")
MAX_BODY = 16 * 1024
MAX_TEXT = 4000
MAX_SPOKEN = 1000         # characters read aloud; the rest stays on the screen
MAX_BAD_PINS = 5          # wrong PINs from one address before it is blocked
MAX_BAD_PINS_ALL = 20     # wrong PINs from all addresses together before everyone is blocked
BLOCK_SECONDS = 600
SOCKET_TIMEOUT = 20       # seconds a connection may sit idle or half-sent
MAX_CONNECTIONS = 32
# Tools Claude may ever be given from the phone. Nothing that runs commands.
SAFE_TOOLS = ("Read", "Glob", "Grep", "WebSearch", "WebFetch")
WORKSPACE = HERE / "workspace"

MSG_NOT_FOUND = "I can't find Claude Code on the laptop. Please install it."
MSG_AUTH = "My brain isn't signed in. On the laptop, run claude and log in."
MSG_CREDITS = "My brain has run out of credits or hit its usage limit."
MSG_TIMEOUT = "That took too long, so I stopped. Try a shorter request."
MSG_GENERIC = "Something went wrong on the laptop."
MSG_BUSY = "I'm still thinking about your last request."

_log_lock = threading.Lock()


def log(msg):
    line = time.strftime("%Y-%m-%d %H:%M:%S ") + msg
    with _log_lock:
        try:
            print(line, flush=True)
        except Exception:
            pass
        try:
            with open(LOG_PATH, "a", encoding="utf-8") as f:
                f.write(line + "\n")
        except Exception:
            pass


# ---------------------------------------------------------------- config

def load_config(path=CONFIG_PATH):
    cfg = dict(DEFAULTS)
    if path.exists():
        with open(path, "r", encoding="utf-8") as f:
            cfg.update(json.load(f))
    else:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(DEFAULTS, f, indent=2)
    if not str(cfg.get("pin", "")).strip():
        cfg["pin"] = "".join(secrets.choice("0123456789") for _ in range(6))
        with open(path, "w", encoding="utf-8") as f:
            json.dump({k: cfg[k] for k in DEFAULTS if k in cfg}, f, indent=2)
        cfg["_new_pin"] = True
    return cfg


def save_config(cfg, path=CONFIG_PATH):
    keep = {k: v for k, v in cfg.items() if not k.startswith("_")}
    tmp = Path(str(path) + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(keep, f, indent=2)
    os.replace(tmp, path)


def find_claude(cfg):
    """Return a list (command prefix) or None."""
    configured = cfg.get("claude_command")
    if isinstance(configured, list) and configured:
        return [str(x) for x in configured]
    if isinstance(configured, str) and configured.strip():
        return [configured.strip()]
    for name in ("claude", "claude.cmd", "claude.exe"):
        p = shutil.which(name)
        if p:
            return [p]
    candidates = []
    up = os.environ.get("USERPROFILE")
    if up:
        candidates.append(os.path.join(up, ".local", "bin", "claude.exe"))
    ad = os.environ.get("APPDATA")
    if ad:
        candidates.append(os.path.join(ad, "npm", "claude.cmd"))
    for c in candidates:
        if os.path.isfile(c):
            return [c]
    return None


def wrap_command(prefix):
    """On Windows run .cmd/.bat via cmd.exe. User text never goes in args."""
    if os.name == "nt" and prefix and prefix[0].lower().endswith((".cmd", ".bat")):
        return ["cmd.exe", "/d", "/c"] + prefix
    return list(prefix)


def tool_lists(cfg):
    """Return (tools Claude can see, tools that need an allow rule).

    Read, Glob and Grep need no rule: Claude Code lets them read inside the working
    folder and, in dontAsk mode, refuses anything outside it. Bash is never offered."""
    wanted = [t.strip() for t in str(cfg.get("allowed_tools") or "").split(",") if t.strip()]
    tools = [t for t in SAFE_TOOLS if t in wanted]
    if "WebFetch" in tools and not cfg.get("allow_web_fetch"):
        tools.remove("WebFetch")
    allow = [t for t in tools if t in ("WebSearch", "WebFetch")]
    if cfg.get("allow_edits"):
        tools += ["Edit", "Write"]
        allow += ["Edit(./**)"]  # edits only inside the working folder
    return tools, allow


def build_args(cfg, session):
    tools, allow = tool_lists(cfg)
    name = re.sub(r"[^\w .-]", "", str(cfg.get("user_name", "Jan"))) or "Jan"
    args = [
        "-p", "--output-format", "json",
        "--max-turns", str(int(cfg["max_turns"])),
        "--tools", ",".join(tools),
        "--permission-mode", "dontAsk",   # anything not allowed is refused, never asked
        "--strict-mcp-config",            # no MCP servers from the laptop's settings
        "--setting-sources", "",          # ignore the laptop's own allow rules and hooks
        "--append-system-prompt", PERSONA.format(user_name=name),
    ]
    if allow:
        args += ["--allowedTools", ",".join(allow)]
    if session:
        args += ["--resume", session]
    return args


def child_env(cfg):
    env = {k: v for k, v in os.environ.items() if k != "CLAUDECODE"}
    for k, v in (cfg.get("env") or {}).items():
        env[str(k)] = str(v)
    return env


def kill_tree(proc):
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)],
                           capture_output=True, timeout=15)
        else:
            os.killpg(proc.pid, signal.SIGKILL)
    except Exception:
        pass
    try:
        proc.kill()
    except Exception:
        pass


def spoken_part(text):
    """The part of a reply to read aloud: the first paragraph, at most MAX_SPOKEN
    characters, cut at the end of a sentence where possible."""
    t = re.split(r"\n\s*\n", (text or "").strip(), maxsplit=1)[0].strip()
    if len(t) <= MAX_SPOKEN:
        return t
    cut = t[:MAX_SPOKEN]
    end = max(cut.rfind(". "), cut.rfind("? "), cut.rfind("! "))
    return (cut[:end + 1] if end > MAX_SPOKEN // 3 else cut) + " The rest is on your screen."


def parse_output(stdout):
    """Return the result object from claude's stdout, or None."""
    text = stdout.strip()
    if not text:
        return None
    try:
        obj = json.loads(text)
        if isinstance(obj, list):  # tolerate array form
            for o in reversed(obj):
                if isinstance(o, dict) and (o.get("type") == "result" or "result" in o):
                    return o
            return None
        if isinstance(obj, dict):
            return obj
    except ValueError:
        pass
    for line in reversed(text.splitlines()):
        try:
            obj = json.loads(line)
        except ValueError:
            continue
        if isinstance(obj, dict) and ("result" in obj or obj.get("type") == "result"):
            return obj
    return None


def classify(text):
    t = (text or "").lower()
    if re.search(r"credit|\b402\b|quota|usage limit", t):
        return MSG_CREDITS
    if re.search(r"login|log in|auth|\b401\b|invalid api key|not logged in", t):
        return MSG_AUTH
    return MSG_GENERIC


class Bridge:
    def __init__(self, cfg):
        self.cfg = cfg
        self.run_lock = threading.Lock()
        self._version = None
        self._version_done = False
        self._ver_lock = threading.Lock()
        self.bad = {}          # ip -> [count, blocked_until, first_failure]
        self.bad_all = collections.deque()  # times of recent wrong PINs from anyone
        self.all_blocked_until = 0
        self.bad_lock = threading.Lock()
        self.voice = ultron_voice.Voice(HERE / "models", HERE / "voices") if ultron_voice else None

    def voice_ready(self):
        return bool(self.voice and self.voice.available())

    def voice_choices(self):
        """[(id, label)] the phone may pick from, best first."""
        if not self.voice_ready():
            return []
        try:
            return list(self.voice.choices())
        except Exception as e:
            log("voice list failed: %r" % e)
            return []

    def voice_default(self):
        ids = [vid for vid, _ in self.voice_choices()]
        want = str(self.cfg.get("ultron_voice") or "auto")
        if want in ids:
            return want
        return ids[0] if ids else None

    # -- pin / rate limit
    def reset_limits(self):
        with self.bad_lock:
            self.bad.clear()
            self.bad_all.clear()
            self.all_blocked_until = 0

    def blocked(self, ip):
        now = time.time()
        with self.bad_lock:
            if self.all_blocked_until > now:
                return True
            rec = self.bad.get(ip)
            if rec and rec[1] > now:
                return True
            if rec and (rec[1] or now - rec[2] > BLOCK_SECONDS):
                del self.bad[ip]  # block over, or old mistakes forgotten
        return False

    def check_pin(self, ip, pin):
        ok = isinstance(pin, str) and secrets.compare_digest(
            pin.encode("utf-8"), str(self.cfg["pin"]).encode("utf-8"))
        now = time.time()
        with self.bad_lock:
            if ok:
                self.bad.pop(ip, None)
                return True
            rec = self.bad.get(ip)
            if not rec or now - rec[2] > BLOCK_SECONDS:
                rec = self.bad[ip] = [0, 0, now]
            rec[0] += 1
            if rec[0] >= MAX_BAD_PINS:
                rec[1] = now + BLOCK_SECONDS
            self.bad_all.append(now)
            while self.bad_all and self.bad_all[0] < now - BLOCK_SECONDS:
                self.bad_all.popleft()
            if len(self.bad_all) >= MAX_BAD_PINS_ALL:
                self.all_blocked_until = now + BLOCK_SECONDS
                self.bad_all.clear()
                log("Too many wrong PINs from different devices: Ultron refuses every PIN for 10 minutes.")
        log("Wrong PIN from %s (%d in a row)" % (ip, rec[0]))
        return False

    # -- claude
    def workdir(self):
        """Claude can only read inside this folder, so never fall back to the home folder."""
        wd = str(self.cfg.get("workdir") or "")
        if wd and os.path.isdir(wd):
            return wd
        WORKSPACE.mkdir(exist_ok=True)
        return str(WORKSPACE)

    def claude_prefix(self):
        return find_claude(self.cfg)

    def version(self):
        with self._ver_lock:
            if self._version_done:
                return self._version
            prefix = self.claude_prefix()
            if prefix:
                try:
                    r = subprocess.run(wrap_command(prefix) + ["--version"], capture_output=True,
                                       text=True, timeout=15, env=child_env(self.cfg),
                                       stdin=subprocess.DEVNULL)
                    self._version = (r.stdout or "").strip() or None
                except Exception as e:
                    log("version check failed: %r" % e)
            self._version_done = True
            return self._version

    def chat(self, text, session):
        """Returns (reply_or_None, session, error_or_None)."""
        prefix = self.claude_prefix()
        if not prefix:
            return None, None, MSG_NOT_FOUND
        if session is not None and not SESSION_RE.fullmatch(session):
            session = None
        cmd = wrap_command(prefix) + build_args(self.cfg, session)
        kwargs = {}
        if os.name == "nt":
            kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
        else:
            kwargs["start_new_session"] = True
        try:
            proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                    stderr=subprocess.PIPE, cwd=self.workdir(),
                                    env=child_env(self.cfg), **kwargs)
        except FileNotFoundError:
            return None, None, MSG_NOT_FOUND
        except Exception as e:
            log("failed to start claude: %r" % e)
            return None, None, MSG_GENERIC
        try:
            out, err = proc.communicate(text.encode("utf-8"),
                                        timeout=float(self.cfg["timeout_seconds"]))
        except subprocess.TimeoutExpired:
            kill_tree(proc)
            try:
                proc.communicate(timeout=5)
            except Exception:
                pass
            log("claude timed out")
            return None, None, MSG_TIMEOUT
        out = out.decode("utf-8", "replace")
        err = err.decode("utf-8", "replace")
        obj = parse_output(out)
        if obj is not None:
            result = obj.get("result")
            sid = obj.get("session_id")
            is_error = bool(obj.get("is_error")) or str(obj.get("subtype", "")).startswith("error")
            if not is_error and isinstance(result, str):
                return result, sid, None
            log("claude error result: rc=%s obj=%s stderr=%s" % (proc.returncode, out[:2000], err[:2000]))
            return None, None, classify("%s\n%s" % (result or "", err))
        log("claude failed: rc=%s stdout=%s stderr=%s" % (proc.returncode, out[:2000], err[:2000]))
        return None, None, classify(err + "\n" + out)

    # -- tts
    def tts(self, text, engine="sovits", preset=None):
        """Returns (bytes_or_None, error_or_None).

        engine "ultron": the Ultron voice, made on this laptop (see ultron_voice.py).
        engine "sovits": the owner's own voice from a local GPT-SoVITS server."""
        text = spoken_part(text)
        if engine == "ultron":
            if not self.voice_ready():
                return None, "Ultron voice is not installed"
            try:
                ids = [vid for vid, _ in self.voice_choices()]
                preset = preset if preset in ids else self.voice_default()
                return self.voice.speak(text, preset, float(self.cfg.get("ultron_speed") or 0.9),
                                        pitch=float(self.cfg.get("ultron_pitch") or 0.0)), None
            except Exception as e:
                if ultron_voice and isinstance(e, ultron_voice.VoiceError):
                    return None, str(e)
                log("ultron voice failed: %r" % e)
                return None, "Ultron voice failed"
        try:
            ref_audio = self.cfg["tts_ref_audio"]
            with open(self.cfg["tts_ref_text_file"], "r", encoding="utf-8") as f:
                prompt = f.read().strip()
        except OSError as e:
            log("tts reference files unreadable: %r" % e)
            return None, "Voice sample not found"
        payload = json.dumps({
            "text": text, "text_lang": "en", "ref_audio_path": ref_audio,
            "prompt_text": prompt, "prompt_lang": "en",
            "text_split_method": "cut5", "media_type": "wav",
        }).encode("utf-8")
        return self._post_audio(self.cfg["tts_url"], payload)

    def _post_audio(self, url, payload):
        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read(), None
        except urllib.error.HTTPError as e:
            log("tts http error %s" % e.code)
            return None, "Voice server failed"
        except Exception as e:
            log("tts unreachable: %r" % e)
            return None, "Voice server is off"


# ---------------------------------------------------------------- http

def make_handler(bridge, app_dir):
    app_root = Path(app_dir).resolve()

    allowed_names = {str(h).lower() for h in (bridge.cfg.get("allowed_hostnames") or [])}

    def host_ok(value):
        """Accept IP addresses, plain computer names and Tailscale or .local names.

        Refusing other names stops a web page on the phone from reaching Ultron
        through DNS rebinding."""
        h = (value or "").strip().lower()
        if h.startswith("["):
            h = h[1:h.find("]")] if "]" in h else ""
        elif h.count(":") == 1:
            h = h.rsplit(":", 1)[0]
        if not h:
            return False
        try:
            ipaddress.ip_address(h)
            return True
        except ValueError:
            pass
        return ("." not in h or h.endswith((".ts.net", ".local")) or h in allowed_names)

    class Handler(BaseHTTPRequestHandler):
        server_version = "Ultron/1"
        timeout = SOCKET_TIMEOUT  # drop connections that stall instead of holding a thread

        def log_message(self, fmt, *args):
            pass

        def _send(self, code, body, ctype):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(body)

        def _json(self, code, obj):
            self._send(code, json.dumps(obj).encode("utf-8"), "application/json; charset=utf-8")

        def _read_json(self):
            try:
                n = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                n = -1
            if n < 0:
                self.close_connection = True
                self._json(400, {"ok": False, "error": "Bad request."})
                return None
            if n > MAX_BODY:
                self.close_connection = True
                self._json(413, {"ok": False, "error": "Request too large."})
                return None
            try:
                obj = json.loads(self.rfile.read(n).decode("utf-8"))
                if not isinstance(obj, dict):
                    raise ValueError
                return obj
            except ValueError:
                self._json(400, {"ok": False, "error": "Bad request."})
                return None

        def _client(self):
            """The phone's address. Behind Tailscale Serve every request comes from this
            laptop (127.0.0.1), so use the address Tailscale passes on instead."""
            ip = self.client_address[0]
            if ip in ("127.0.0.1", "::1"):
                # The last entry is the one Tailscale adds; earlier ones could come from the phone itself.
                fwd = (self.headers.get("X-Forwarded-For") or "").split(",")[-1].strip()
                if fwd:
                    return fwd
            return ip

        def _auth(self, body):
            ip = self._client()
            if bridge.blocked(ip):
                self._json(429, {"ok": False, "error": "Too many wrong PINs. Try again later."})
                return False
            if not bridge.check_pin(ip, body.get("pin")):
                self._json(401, {"ok": False, "error": "Wrong PIN."})
                return False
            return True

        @staticmethod
        def _text(body):
            t = body.get("text")
            if isinstance(t, str) and 1 <= len(t) <= MAX_TEXT and t.strip():
                return t
            return None

        def _forbidden(self):
            self.close_connection = True
            self._json(403, {"ok": False, "error": "Forbidden."})

        def _outside(self):
            """True for requests Ultron must never answer: a foreign host name, or
            Tailscale Funnel traffic from the open internet."""
            return (not host_ok(self.headers.get("Host"))
                    or self.headers.get("Tailscale-Funnel-Request") is not None)

        def do_GET(self):
            if self._outside():
                return self._forbidden()
            path = urlsplit(self.path).path
            if path == "/api/health":
                prefix = bridge.claude_prefix()
                self._json(200, {"ok": True, "claude_found": bool(prefix),
                                 "version": bridge.version() if prefix else None,
                                 "voice": bridge.voice_ready(),
                                 "voices": [{"id": i, "label": l} for i, l in bridge.voice_choices()],
                                 "voice_default": bridge.voice_default()})
                return
            self._static(path)

        def _static(self, path):
            raw = unquote(path)
            if "\x00" in raw or "\\" in raw:
                return self._json(404, {"ok": False, "error": "Not found."})
            rel = raw.lstrip("/") or "index.html"
            if ".." in rel.split("/"):
                return self._json(404, {"ok": False, "error": "Not found."})
            try:
                target = (app_root / rel).resolve()
                if target.is_dir():
                    target = target / "index.html"
                if not target.is_relative_to(app_root) or not target.is_file():
                    raise OSError
                data = target.read_bytes()
            except (OSError, ValueError):
                return self._json(404, {"ok": False, "error": "Not found."})
            self._send(200, data, content_type(target))

        def do_POST(self):
            path = urlsplit(self.path).path
            if path not in ("/api/chat", "/api/new", "/api/tts"):
                return self._json(404, {"ok": False, "error": "Not found."})
            host = (self.headers.get("Host") or "").strip().lower()
            origin = self.headers.get("Origin")
            ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            # Only the Ultron page itself may call the API: same host, JSON only.
            if (self._outside() or ctype != "application/json"
                    or (origin and urlsplit(origin).netloc.lower() != host)):
                return self._forbidden()
            body = self._read_json()
            if body is None or not self._auth(body):
                return
            if path == "/api/new":
                return self._json(200, {"ok": True})
            text = self._text(body)
            if text is None:
                return self._json(400, {"ok": False,
                                        "error": "Text must be 1 to %d characters." % MAX_TEXT})
            if path == "/api/tts":
                engine = {"ultron": "ultron", "kokoro": "ultron"}.get(body.get("engine"), "sovits")
                preset = body.get("preset") if isinstance(body.get("preset"), str) else None
                audio, err = bridge.tts(text, engine, preset)
                if audio is None:
                    return self._json(503, {"ok": False, "error": err})
                return self._send(200, audio, "audio/wav")
            session = body.get("session")
            if not isinstance(session, str):
                session = None
            if not bridge.run_lock.acquire(blocking=False):
                return self._json(200, {"ok": False, "error": MSG_BUSY})
            try:
                reply, sid, err = bridge.chat(text, session)
            except Exception as e:
                log("chat crashed: %r" % e)
                reply, sid, err = None, None, MSG_GENERIC
            finally:
                bridge.run_lock.release()
            if err:
                return self._json(200, {"ok": False, "error": err})
            self._json(200, {"ok": True, "reply": reply, "session": sid})

    return Handler


def content_type(p):
    types = {".webmanifest": "application/manifest+json", ".js": "text/javascript; charset=utf-8",
             ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json",
             ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
             ".ico": "image/x-icon"}
    ext = p.suffix.lower()
    return types.get(ext) or mimetypes.guess_type(str(p))[0] or "application/octet-stream"


class CappedServer(ThreadingHTTPServer):
    """A threaded server that refuses new connections once MAX_CONNECTIONS are open."""
    daemon_threads = True

    def __init__(self, *a, **kw):
        self._slots = threading.BoundedSemaphore(MAX_CONNECTIONS)
        super().__init__(*a, **kw)

    def process_request(self, request, client_address):
        if not self._slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self._slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._slots.release()


def make_server(cfg, app_dir=None, host=None, port=None):
    app_dir = app_dir or os.environ.get("JARVIS_APP_DIR") or (HERE.parent / "app")
    bridge = Bridge(cfg)
    srv = CappedServer((host if host is not None else cfg["host"],
                        int(port if port is not None else cfg["port"])),
                       make_handler(bridge, app_dir))
    srv.bridge = bridge
    return srv


def lan_ips():
    """This laptop's home-network addresses, the likeliest first.

    First the address Windows would use to reach the internet, when it is a home-network one,
    then any other: 192.168.x.x before 10.x.x.x before the rest. Tailscale (100.64.0.0/10),
    link-local and loopback addresses are left out. A laptop with WSL, Hyper-V or VirtualBox
    also has 172.x addresses that a phone cannot reach, which is why the order matters."""
    route, found = None, []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("192.0.2.1", 9))  # sends nothing: it only picks the interface with the route
            route = s.getsockname()[0]
            found.append(route)
        finally:
            s.close()
    except OSError:
        pass
    try:
        found += [info[4][0] for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)]
    except OSError:
        pass
    ips = []
    for ip in found:
        try:
            a = ipaddress.ip_address(ip)
        except ValueError:
            continue
        if ip not in ips and a.is_private and not (a.is_loopback or a.is_link_local):
            ips.append(ip)
    rank = lambda ip: (ip != route, 0 if ip.startswith("192.168.") else 1 if ip.startswith("10.") else 2)
    return sorted(ips, key=rank)


def check_claude(cfg):
    """Ask Claude for one word, the same way the phone does. Returns (ok, message)."""
    bridge = Bridge(cfg)
    if not bridge.claude_prefix():
        return False, MSG_NOT_FOUND
    reply, _, err = bridge.chat("This is a set-up check. Reply with the single word OK.", None)
    return (False, err) if err else (True, (reply or "").strip()[:200])


def configure(pairs, path=CONFIG_PATH):
    """Set config values from KEY=VALUE pairs; VALUE is read as JSON when it parses."""
    cfg = load_config(path)
    for pair in pairs:
        key, _, value = pair.partition("=")
        if key not in DEFAULTS:
            raise SystemExit("Unknown setting: %s" % key)
        try:
            cfg[key] = json.loads(value)
        except ValueError:
            cfg[key] = value
    save_config(cfg, path)
    return cfg


def main():
    ap = argparse.ArgumentParser(description="Ultron bridge server")
    ap.add_argument("--port", type=int)
    ap.add_argument("--host")
    ap.add_argument("--check", action="store_true", help="check Claude Code answers, then exit")
    ap.add_argument("--configure", nargs="+", metavar="KEY=VALUE", help="change settings, then exit")
    ap.add_argument("--show", metavar="KEY", help="print one setting, then exit")
    a = ap.parse_args()
    if a.configure:
        configure(a.configure)
        print("Saved.")
        return
    cfg = load_config()
    if a.show:
        print(cfg.get(a.show, ""))
        return
    if a.check:
        ok, msg = check_claude(cfg)
        print(json.dumps({"ok": ok, "message": msg}))
        sys.exit(0 if ok else 1)
    srv = make_server(cfg, host=a.host, port=a.port)
    port = srv.server_address[1]
    bridge = srv.bridge
    if bridge.voice_ready():
        threading.Thread(target=bridge.voice.preload, daemon=True).start()
    prefix = bridge.claude_prefix()
    print("\n" + "=" * 52)
    print("   ULTRON PIN:   %s" % cfg["pin"])
    print("=" * 52 + "\n")
    url = str(cfg.get("public_url") or "").strip()
    if url:
        print("On your phone (Tailscale switched on), open:\n   %s\n" % url)
    if srv.server_address[0] not in ("127.0.0.1", "::1"):
        print("On the same Wi-Fi you can also open:")
        for ip in lan_ips() or ["<your-laptop-ip>"]:
            print("   http://%s:%d/" % (ip, port))
        print()
    if prefix:
        print("Claude Code:   found, version %s" % (bridge.version() or "unknown"))
    else:
        print("Claude Code:   NOT FOUND. Run the setup again.")
    labels = [label for _, label in bridge.voice_choices()]
    print("Ultron voice:  %s" % (labels[0] + (" (also: %s)" % ", ".join(labels[1:]) if labels[1:] else "")
                                 if labels else "not installed (the phone voice is used)"))
    print("Ultron can read: %s\n" % bridge.workdir())
    print("Keep this window open. Minimise it with the - button.\n")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("Bye.")


if __name__ == "__main__":
    main()
