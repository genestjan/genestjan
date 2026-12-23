#!/usr/bin/env python3
"""Copy the project documents for a size into a folder. Existing files are never changed.
The folder must be private: the brief holds money, rights and names.

start_project.py --name "My shop" --size S|M|L --type landing-page|website|app|software --dir <folder>
"""
import argparse
import datetime
from pathlib import Path

TEMPLATES = Path(__file__).resolve().parent.parent / "assets" / "templates"
FILES = {"S": {"BRIEF.md": "docs/BRIEF.md"}}
FILES["M"] = {
    **FILES["S"],
    **{f: f"docs/{f}" for f in ("DECISIONS.md", "STATUS.md", "RELEASE.md", "OWNER_CHECKS.md")},
    "CLAUDE.template.md": "CLAUDE.md",
}
FILES["L"] = {
    **FILES["M"],
    **{f: f"docs/{f}" for f in ("BUILD_PLAN.md", "PRD.md", "ARCHITECTURE.md", "TEST_PLAN.md", "KICKOFF.md")},
    **{f"agents/{a}.md": f".claude/agents/{a}.md" for a in ("explorer", "researcher", "worker", "reviewer")},
}


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("--name", required=True)
    ask.add_argument("--size", required=True, choices=FILES)
    ask.add_argument("--type", required=True, choices=["landing-page", "website", "app", "software"])
    ask.add_argument("--dir", required=True, type=Path)
    args = ask.parse_args()
    words = {
        "{{NAME}}": args.name,
        "{{SIZE}}": args.size,
        "{{TYPE}}": args.type,
        "{{DATE}}": datetime.date.today().isoformat(),
    }
    for source, target in FILES[args.size].items():
        path = args.dir / target
        if path.exists():
            print(f"kept    {target} (was already there)")
            continue
        text = (TEMPLATES / source).read_text(encoding="utf-8")
        for mark, value in words.items():
            text = text.replace(mark, value)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        print(f"created {target}")


if __name__ == "__main__":
    main()
