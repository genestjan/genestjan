"""Test stub that imitates `claude -p --output-format json`."""
import json
import sys
import time
import uuid


def main():
    args = sys.argv[1:]
    if "--version" in args:
        print("9.9.9 (Claude Code)")
        return 0
    text = sys.stdin.buffer.read().decode("utf-8")
    if "FAIL_AUTH" in text:
        sys.stderr.write("Invalid API key \u00b7 Please run /login\n")
        return 1
    if "SLEEP" in text:
        time.sleep(10)
    if "CREDITS" in text:
        print(json.dumps({"type": "result", "subtype": "success", "is_error": True,
                          "result": "Credit balance is too low", "session_id": str(uuid.uuid4())}))
        return 1
    session = str(uuid.uuid4())
    if "--resume" in args:
        i = args.index("--resume")
        if i + 1 < len(args):
            session = args[i + 1]
    out = {"type": "result", "subtype": "success", "is_error": False,
           "result": "Echo: " + text, "session_id": session, "total_cost_usd": 0.0}
    sys.stdout.buffer.write((json.dumps(out) + "\n").encode("utf-8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
