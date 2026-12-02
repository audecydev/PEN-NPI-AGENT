"""Builds exact STEP solids with CadQuery from the NPI agents' CAD operations.

    echo '{"name": "x", "parts": [{"name": "p", "ops": [...], "at": [0,0,0]}]}' | python3 tools/step.py > x.step
    python3 tools/step.py --volumes < parts.json      # prints part volumes in mm3 as JSON (used by the tests)

Operations (mm, Z along the product axis) are the same as in core/cad.js:
  revolve {profile [[r,z],...]}, cyl {d,h,at,axis}, box {size,at}, extrude {plane,polygon,thickness,offset}, each with mode add or cut.
"""
import json, sys, tempfile, os
import cadquery as cq

def clean(pts):
    out = []
    for p in pts:
        p = (round(max(0.0, float(p[0])), 6), round(float(p[1]), 6))
        if not out or abs(out[-1][0] - p[0]) > 1e-6 or abs(out[-1][1] - p[1]) > 1e-6: out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < 1e-6 and abs(out[0][1] - out[-1][1]) < 1e-6: out.pop()
    return out

def solid(o):
    if o["op"] == "revolve":
        return cq.Workplane("XZ").polyline(clean(o["profile"])).close().revolve(360, (0, 0, 0), (0, 1, 0))
    if o["op"] == "cyl":
        w = cq.Workplane("XY").cylinder(o["h"], o["d"] / 2)
        if o.get("axis") == "x": w = w.rotate((0, 0, 0), (0, 1, 0), 90)
        elif o.get("axis") == "y": w = w.rotate((0, 0, 0), (1, 0, 0), 90)
        return w.translate(tuple(o.get("at", [0, 0, 0])))
    if o["op"] == "box":
        return cq.Workplane("XY").box(*o["size"]).translate(tuple(o.get("at", [0, 0, 0])))
    if o["op"] == "extrude":
        t, off, pl = o["thickness"], o.get("offset", 0), o["plane"]
        w = cq.Workplane({"xy": "XY", "xz": "XZ", "yz": "YZ"}[pl]).polyline([(float(a), float(b)) for a, b in o["polygon"]]).close().extrude(t)
        return w.translate({"xy": (0, 0, off - t / 2), "xz": (0, off + t / 2, 0), "yz": (off - t / 2, 0, 0)}[pl])
    raise ValueError("unknown op " + str(o.get("op")))

def build(ops, at):
    out = None
    for o in ops:
        w = solid(o)
        if o.get("mode") == "cut":
            if out is not None: out = out.cut(w)
        else:
            out = w if out is None else out.union(w)
    return out.translate(tuple(at or [0, 0, 0]))

def main():
    req = json.load(sys.stdin)
    parts = [(p["name"], build(p["ops"], p.get("at")), p.get("color", "#b0b0b0")) for p in req["parts"]]
    if "--volumes" in sys.argv:
        print(json.dumps({n: round(w.val().Volume(), 1) for n, w, c in parts})); return
    asm = cq.Assembly(name=req.get("name", "npi"))
    for n, w, c in parts: asm.add(w, name=n, color=cq.Color(c))
    fd, path = tempfile.mkstemp(suffix=".step"); os.close(fd)
    try:
        (asm.export if hasattr(asm, "export") else asm.save)(path); sys.stdout.write(open(path).read())
    finally:
        os.remove(path)

if __name__ == "__main__":
    main()
