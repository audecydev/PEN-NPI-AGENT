"""Compares every part's volume built by JSCAD (test/cad_check.cjs) with the same operations built by CadQuery (tools/step.py)."""
import json, subprocess, sys, pathlib
HERE = pathlib.Path(__file__).parent.parent
d = json.load(open("/tmp/cad_cases.json")); worst = 0
for case in d:
    res = subprocess.run([sys.executable, str(HERE / "tools/step.py"), "--volumes"], input=json.dumps(case), capture_output=True, text=True)
    if res.returncode: print(res.stderr[-600:]); sys.exit(1)
    r = json.loads(res.stdout)
    for p in case["parts"]:
        cq = r[p["name"]]; js = p["jscad_mm3"]; dev = abs(cq - js) / cq * 100; worst = max(worst, dev)
        print(f"{case['name']:9} {p['name']:8} CadQuery {cq:>11} mm3  JSCAD {js:>11} mm3  diff {dev:.2f}%")
print("largest difference", round(worst, 2), "%"); sys.exit(0 if worst < 1.0 else 1)
