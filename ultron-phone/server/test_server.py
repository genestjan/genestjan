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
        self.srv.bridge.bad.clear()

    def req(self, method, path, body=None, raw=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        c.request(method, path, body=data, headers={"Content-Type": "application/json"})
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


if __name__ == "__main__":
    unittest.main()
