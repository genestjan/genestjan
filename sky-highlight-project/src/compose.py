#!/usr/bin/env python
"""Entry point. Usage:
  python src/compose.py --prepare            # track + ball + overlay props + render Callout/Impact (once, or after changing framing)
  python src/compose.py --poster [silver|boom]  # output/SKY_poster.png, SKY_poster_boom.png
  python src/compose.py --preview            # 540x960 / 960x540 CRF 23
  python src/compose.py                      # final 1080x1920 + 1920x1080 (CRF 15, slow)
  python src/compose.py --stills work/comp/s --frames 355-365 --aspect 916
See src/compose/config.py for every tunable; override via --config my.json (deep-merged)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
if "--poster" in sys.argv:
    sys.argv.remove("--poster")
    from compose.poster import main as pm
    pm(sys.argv[1:])
elif "--prepare" in sys.argv:
    sys.argv.remove("--prepare")
    from compose.prepare import main as prep
    prep(sys.argv[1:])
else:
    from compose.render import main
    main()
