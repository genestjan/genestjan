import http.client
import json
import socket
import sys
import tempfile
import threading
import unittest
from pathlib import Path

import ultron_server as js

HERE = Path(__file__).resolve().parent
PIN = "123456"


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        tmp = Path(cls.tmp.name)
        js.LOG_PATH = tmp / "test.log"        # keep test logs out of the source folder
        js.WORKSPACE = tmp / "workspace"
        (tmp / "index.html").write_text("<h1>hi</h1>", encoding="utf-8")
        (tmp / "manifest.webmanifest").write_text("{}", encoding="utf-8")
        (tmp / "ref.txt").write_text("hello", encoding="utf-8")
        cfg = dict(js.DEFAULTS)
        cfg.update({
            "pin": PIN, "workdir": str(tmp), "timeout_seconds": 3,
            "claude_command": [sys.executable, str(HERE / "fake_claude.py")],
            "tts_url": "http://127.0.0.1:%d/tts" % free_port(),
            "tts_ref_audio": str(tmp / "ref.wav"), "tts_ref_text_file": str(tmp / "ref.txt"),
        })
        cls.srv = js.make_server(cfg, app_dir=tmp, host="127.0.0.1", port=0)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        cls.tmp.cleanup()

    def setUp(self):
        self.srv.bridge.reset_limits()

    def req(self, method, path, body=None, raw=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        h = {"Content-Type": "application/json"}
        h.update(headers or {})
        c.request(method, path, body=data, headers=h)
        r = c.getresponse()
        payload = r.read()
        hdrs = dict(r.getheaders())
        c.close()
        return r.status, payload, hdrs

    def chat(self, text, session=None, pin=PIN):
        b = {"text": text, "pin": pin}
        if session:
            b["session"] = session
        st, p, _ = self.req("POST", "/api/chat", b)
        return st, json.loads(p)

    def test_health(self):
        st, p, _ = self.req("GET", "/api/health")
        d = json.loads(p)
        self.assertEqual(st, 200)
        self.assertTrue(d["ok"] and d["claude_found"])
        self.assertEqual(d["version"], "9.9.9 (Claude Code)")

    def test_wrong_pin(self):
        st, d = self.chat("hi", pin="000000")
        self.assertEqual(st, 401)
        self.assertEqual(d, {"ok": False, "error": "Wrong PIN."})

    def test_rate_limit(self):
        for _ in range(5):
            self.assertEqual(self.chat("hi", pin="bad")[0], 401)
        st, d = self.chat("hi")  # correct PIN, but blocked
        self.assertEqual(st, 429)
        self.assertFalse(d["ok"])

    def test_chat_and_session(self):
        st, d = self.chat("hello there")
        self.assertEqual(st, 200)
        self.assertTrue(d["ok"])
        self.assertEqual(d["reply"], "Echo: hello there")
        sid = d["session"]
        self.assertTrue(sid)
        st, d2 = self.chat("again", session=sid)
        self.assertEqual(d2["session"], sid)

    def test_stdin_exact(self):
        text = 'say "hi" & echo | x\nline2 $(x) `y` %PATH% ^ \'q\' é'
        st, d = self.chat(text)
        self.assertEqual(d["reply"], "Echo: " + text)

    def test_new(self):
        self.assertEqual(self.req("POST", "/api/new", {"pin": PIN})[0], 200)
        self.assertEqual(self.req("POST", "/api/new", {"pin": "x"})[0], 401)

    def test_auth_error(self):
        st, d = self.chat("FAIL_AUTH")
        self.assertFalse(d["ok"])
        self.assertEqual(d["error"], js.MSG_AUTH)

    def test_credits(self):
        st, d = self.chat("CREDITS")
        self.assertEqual(d["error"], js.MSG_CREDITS)

    def test_timeout(self):
        st, d = self.chat("SLEEP")
        self.assertEqual(d["error"], js.MSG_TIMEOUT)

    def test_bad_text(self):
        self.assertEqual(self.chat("")[0], 400)
        self.assertEqual(self.chat("x" * 4001)[0], 400)
        self.assertEqual(self.chat("x" * 4000)[0], 200)
        st, _, _ = self.req("POST", "/api/chat", raw=b"x" * 20000)
        self.assertEqual(st, 413)

    def test_static(self):
        st, p, h = self.req("GET", "/")
        self.assertEqual(st, 200)
        self.assertEqual(p, b"<h1>hi</h1>")
        self.assertEqual(h["Cache-Control"], "no-cache")
        st, _, h = self.req("GET", "/manifest.webmanifest")
        self.assertEqual(st, 200)
        self.assertIn("manifest+json", h["Content-Type"])

    def test_traversal(self):
        for path in ("/../server/config.json", "/%2e%2e/server/ultron_server.py",
                     "/%2e%2e%2fserver/ultron_server.py", "/..%5cserver/ultron_server.py",
                     "/../../../../etc/passwd"):
            st, p, _ = self.req("GET", path)
            self.assertIn(st, (400, 403, 404), path)
            self.assertNotIn(b"ultron_server", p.lower())

    def test_tts_off(self):
        st, p, _ = self.req("POST", "/api/tts", {"text": "hello", "pin": PIN})
        self.assertEqual(st, 503)
        self.assertEqual(json.loads(p)["error"], "Voice server is off")
        self.assertEqual(self.req("POST", "/api/tts", {"text": "hello", "pin": "no"})[0], 401)

    def test_busy(self):
        out = {}
        t = threading.Thread(target=lambda: out.update(d=self.chat("SLEEP")[1]))
        t.start()
        import time
        time.sleep(0.8)
        st, d = self.chat("hello")
        t.join()
        self.assertEqual(d["error"], js.MSG_BUSY)


    # ---- lock-down checks added after the security review

    def test_claude_is_locked_down(self):
        args = js.build_args(dict(js.DEFAULTS, allowed_tools="WebSearch,WebFetch,Read,Glob,Grep,Bash"), None)
        tools = args[args.index("--tools") + 1].split(",")
        self.assertEqual(tools, ["Read", "Glob", "Grep", "WebSearch"])  # no Bash, no WebFetch
        self.assertEqual(args[args.index("--permission-mode") + 1], "dontAsk")
        self.assertIn("--strict-mcp-config", args)
        self.assertEqual(args[args.index("--setting-sources") + 1], "")
        self.assertEqual(args[args.index("--allowedTools") + 1], "WebSearch")
        self.assertNotIn("Read", args[args.index("--allowedTools") + 1])  # no bare Read rule

    def test_edits_stay_in_folder_and_never_bash(self):
        args = js.build_args(dict(js.DEFAULTS, allow_edits=True, allow_web_fetch=True,
                                  allowed_tools="WebSearch,WebFetch,Read"), None)
        tools = args[args.index("--tools") + 1].split(",")
        self.assertEqual(tools, ["Read", "WebSearch", "WebFetch", "Edit", "Write"])
        self.assertEqual(args[args.index("--allowedTools") + 1], "WebSearch,WebFetch,Edit(./**)")
        self.assertNotIn("Bash", " ".join(args))

    def test_workdir_never_home(self):
        b = js.Bridge(dict(js.DEFAULTS, workdir="Z:/does/not/exist"))
        self.assertNotEqual(b.workdir(), str(Path.home()))
        self.assertEqual(Path(b.workdir()), js.WORKSPACE)

    def test_foreign_host_refused(self):
        for host in ("evil.example", "evil.example:8765", "192.168.1.5.nip.io"):
            self.assertEqual(self.req("GET", "/", headers={"Host": host})[0], 403, host)
            self.assertEqual(self.req("POST", "/api/new", {"pin": PIN}, headers={"Host": host})[0], 403, host)
        for host in ("192.168.1.5:8765", "laptop:8765", "laptop.tail1234.ts.net", "[::1]:8765", "localhost"):
            self.assertEqual(self.req("GET", "/", headers={"Host": host})[0], 200, host)

    def test_other_web_pages_refused(self):
        st, _, _ = self.req("POST", "/api/new", {"pin": PIN}, headers={"Content-Type": "text/plain"})
        self.assertEqual(st, 403)
        st, _, _ = self.req("POST", "/api/new", {"pin": PIN}, headers={"Origin": "https://evil.example"})
        self.assertEqual(st, 403)
        st, _, _ = self.req("POST", "/api/new", {"pin": PIN},
                            headers={"Origin": "http://127.0.0.1:%d" % self.port})
        self.assertEqual(st, 200)
        # wrong PINs sent from another site must not lock the owner out
        for _ in range(6):
            self.req("POST", "/api/new", {"pin": "bad"}, headers={"Content-Type": "text/plain"})
        self.assertEqual(self.chat("hi")[0], 200)

    def test_lockout_across_addresses(self):
        b = self.srv.bridge
        for i in range(js.MAX_BAD_PINS_ALL):
            b.check_pin("10.0.0.%d" % i, "nope")
        self.assertTrue(b.blocked("10.0.0.250"))  # a fresh address is blocked too
        self.assertEqual(self.chat("hi")[0], 429)

    def test_old_mistakes_are_forgotten(self):
        b = self.srv.bridge
        for _ in range(js.MAX_BAD_PINS - 1):
            b.check_pin("10.1.1.1", "nope")
        b.bad["10.1.1.1"][2] -= js.BLOCK_SECONDS + 1  # pretend they were long ago
        b.check_pin("10.1.1.1", "nope")
        self.assertFalse(b.blocked("10.1.1.1"))

    def test_session_must_match_exactly(self):
        st, d = self.chat("hello", session="abcdef12\n--tools")
        self.assertTrue(d["ok"])
        self.assertNotEqual(d["session"], "abcdef12\n--tools")

    def test_stalled_connection_is_dropped(self):
        old = js.SOCKET_TIMEOUT
        s = socket.create_connection(("127.0.0.1", self.port))
        s.sendall(b"POST /api/new HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\n"
                  b"Content-Length: 500\r\n\r\n")
        s.settimeout(old + 10)
        t0 = __import__("time").time()
        data = s.recv(100)  # the server should hang up on its own
        s.close()
        self.assertEqual(data, b"")
        self.assertLess(__import__("time").time() - t0, old + 9)


    def test_ultron_voice(self):
        calls = []

        class FakeVoice:
            def available(self):
                return True

            def choices(self):
                return [("designed", "Ultron"), ("stock", "Backup voice"), ("3", "Kokoro 3")]

            def speak(self, text, preset, speed, pitch=0.0):
                calls.append((text, preset, speed))
                if preset == "stock":
                    raise js.ultron_voice.VoiceError("Copying this voice needs the sign-in")
                return b"RIFFfake"

        b = self.srv.bridge
        old = b.voice
        b.voice = FakeVoice()
        try:
            st, p, h = self.req("POST", "/api/tts", {"text": "Hello Jan.\n\nDetails on screen.", "pin": PIN,
                                                     "engine": "ultron", "preset": "3"})
            st2, p2, _ = self.req("POST", "/api/tts", {"text": "Hi", "pin": PIN, "engine": "ultron", "preset": "9"})
            st3, p3, _ = self.req("POST", "/api/tts", {"text": "Hi", "pin": PIN, "engine": "ultron", "preset": "stock"})
            health = json.loads(self.req("GET", "/api/health")[1])
        finally:
            b.voice = old
        self.assertEqual((st, p, h["Content-Type"]), (200, b"RIFFfake", "audio/wav"))
        self.assertEqual(calls[0], ("Hello Jan.", "3", 0.9))     # only the first paragraph is spoken
        self.assertEqual(calls[1][1], "designed")                # unknown voice -> the best one available
        self.assertEqual((st3, json.loads(p3)["error"]), (503, "Copying this voice needs the sign-in"))
        self.assertTrue(health["voice"])
        self.assertEqual(health["voices"][0], {"id": "designed", "label": "Ultron"})
        self.assertEqual(health["voice_default"], "designed")

    def test_ultron_voice_missing(self):
        b = self.srv.bridge
        old = b.voice
        b.voice = None
        try:
            st, p, _ = self.req("POST", "/api/tts", {"text": "Hello", "pin": PIN, "engine": "ultron"})
            health = json.loads(self.req("GET", "/api/health")[1])
        finally:
            b.voice = old
        self.assertEqual(st, 503)
        self.assertEqual(json.loads(p)["error"], "Ultron voice is not installed")
        self.assertFalse(health["voice"])

    def test_spoken_part(self):
        self.assertEqual(js.spoken_part("One. Two.\n\nThree."), "One. Two.")
        long = "This is a sentence. " * 100
        s = js.spoken_part(long)
        self.assertLessEqual(len(s), js.MAX_SPOKEN + 40)
        self.assertTrue(s.endswith("The rest is on your screen."))

    def test_funnel_traffic_refused(self):
        h = {"Tailscale-Funnel-Request": "?1"}
        self.assertEqual(self.req("GET", "/", headers=h)[0], 403)
        self.assertEqual(self.req("POST", "/api/new", {"pin": PIN}, headers=h)[0], 403)

    def test_tailscale_serve_request(self):
        # What Tailscale Serve sends: Host kept, the phone's address in X-Forwarded-For.
        h = {"Host": "laptop.tail1234.ts.net", "Origin": "https://laptop.tail1234.ts.net",
             "X-Forwarded-For": "100.101.102.103", "X-Forwarded-Proto": "https"}
        self.assertEqual(self.req("POST", "/api/new", {"pin": PIN}, headers=h)[0], 200)
        for _ in range(js.MAX_BAD_PINS):
            self.req("POST", "/api/new", {"pin": "bad"}, headers=h)
        self.assertEqual(self.req("POST", "/api/new", {"pin": PIN}, headers=h)[0], 429)  # that phone is blocked
        h2 = dict(h, **{"X-Forwarded-For": "100.64.0.9"})
        self.assertEqual(self.req("POST", "/api/new", {"pin": PIN}, headers=h2)[0], 200)  # another device is not
        # A blocked phone cannot dodge the block by sending its own X-Forwarded-For: the proxy's
        # entry (the last one) is the one that counts.
        h3 = dict(h, **{"X-Forwarded-For": "1.2.3.4, 100.101.102.103"})
        self.assertEqual(self.req("POST", "/api/new", {"pin": PIN}, headers=h3)[0], 429)

    def test_configure_and_check(self):
        path = Path(self.tmp.name) / "cfg-test.json"
        cfg = js.configure(["host=127.0.0.1", "public_url=https://laptop.tail1234.ts.net/", "ultron_voice=\"stock\""], path)
        saved = json.loads(path.read_text())
        self.assertEqual((saved["host"], saved["public_url"], saved["ultron_voice"]),
                         ("127.0.0.1", "https://laptop.tail1234.ts.net/", "stock"))
        self.assertRegex(saved["pin"], r"^\d{6}$")
        with self.assertRaises(SystemExit):
            js.configure(["nonsense=1"], path)
        ok, msg = js.check_claude(dict(self.srv.bridge.cfg))
        self.assertTrue(ok, msg)
        bad = dict(self.srv.bridge.cfg, claude_command=["/nonexistent/claude"])
        self.assertEqual(js.check_claude(bad), (False, js.MSG_NOT_FOUND))


class LanIpsTest(unittest.TestCase):
    """The address on the phone page must be the home-network one, not WSL's or Tailscale's."""

    def run_with(self, route, host_ips):
        from unittest import mock

        class FakeSock:
            def __init__(self, *a): pass
            def connect(self, addr):
                if route is None:
                    raise OSError("no route")
            def getsockname(self): return (route, 50000)
            def close(self): pass

        infos = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, 0)) for ip in host_ips]
        with mock.patch.object(js.socket, "socket", FakeSock), \
                mock.patch.object(js.socket, "getaddrinfo", return_value=infos):
            return js.lan_ips()

    def test_route_first_then_home_ranges(self):
        self.assertEqual(self.run_with("192.168.1.23", ["172.25.48.1", "100.101.102.103", "192.168.1.23", "10.0.0.5"]),
                         ["192.168.1.23", "10.0.0.5", "172.25.48.1"])

    def test_without_a_route(self):
        self.assertEqual(self.run_with(None, ["172.25.48.1", "169.254.3.4", "127.0.0.1", "10.0.0.5", "192.168.0.9"]),
                         ["192.168.0.9", "10.0.0.5", "172.25.48.1"])

    def test_tailscale_route_is_skipped(self):
        self.assertEqual(self.run_with("100.101.102.103", ["100.101.102.103", "192.168.1.23"]), ["192.168.1.23"])


if __name__ == "__main__":
    unittest.main()
