"""Run reproducible in-memory Chromium checks without requiring browser navigation or download UI."""
from pathlib import Path
import subprocess,sys
root=Path(__file__).resolve().parent
for script in ['browser-smoke.py','export-smoke.py']:
    subprocess.run([sys.executable,str(root/script)],check=True,timeout=120)
