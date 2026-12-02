"""Scripted stand in for the Anthropic Messages API, to test the agents' plumbing without
a real model or key. It speaks the Messages API format (system, tools, tool_use,
tool_result), answers CORS preflight for the browser key path, and plays each agent by the
'AGENT: <id>' line of the system prompt. It proves the loop works end to end: the
orchestrator choosing agents, tools running in the page, the part design agent failing a
check and fixing it. It says nothing about the quality of a real model's judgement.

    python3 test/mock_anthropic.py 8901
"""
import json, os, re, sys, math
from http.server import BaseHTTPRequestHandler, HTTPServer

def tu(i, name, inp): return {"type": "tool_use", "id": f"tu_{i}_{name}", "name": name, "input": inp}
def results(msgs):
    out = {}
    for m in msgs:
        if m["role"] == "user" and isinstance(m["content"], list):
            for b in m["content"]:
                if b.get("type") == "tool_result":
                    name = b["tool_use_id"].split("_", 2)[2]
                    try: out.setdefault(name, []).append(json.loads(b["content"]))
                    except Exception: out.setdefault(name, []).append(b["content"])
    return out
ORDER = ["requirements", "archive", "bom", "partdesign", "review", "cad", "dfx", "manufacturing", "costing", "quality", "release"]

def gland(b):
    # engagement must fit inside the gland, so length covers both
    i = b["interfaces"]; d, p = re.match(r"M(\d+)x([\d.]+)", i["suggested_thread"]).groups(); d = int(d); p = float(p)
    rs, wp = i["rod_seal_housing"], i["wiper_housing"]; need = 0.6 * b["rod"] if b["stroke"] / b["rod"] > 15 else 0.4 * b["rod"]
    gw = math.ceil(need) + 4; L = max(rs["L_min"] + wp["L_min"] + gw + 9 + 4, math.ceil(0.65 * d) + 10)
    return {"thread_d": d, "thread_p": p, "engagement": math.ceil(0.65 * d), "length": math.ceil(L), "guide_width": gw, "rod_seal": {"D": rs["D"], "L": rs["L_min"]}, "wiper": {"D": wp["D"], "L": wp["L_min"]}, "material": "C45"}
def piston(b):
    i = b["interfaces"]; h = i["piston_seal_housing"]; d, p = re.match(r"M(\d+)x([\d.]+)", i["suggested_thread"]).groups()
    return {"width": math.ceil(h["L_min"] + 2 * 9.7 + 7), "seal": {"groove_d": h["groove_d"], "L": h["L_min"]}, "wear_rings": [9.7, 9.7], "thread_d": int(d), "thread_p": float(p), "material": "C45", "rod_material": "20MnV6"}
def eye(b, fixed):
    pin = b["pin"]; br = b.get("bearing") or {}; hb = br.get("housing_bore") or pin + 5
    od = max(2 * pin + 24, hb + 24); F = b["loads_N"]["eye"]
    width = br.get("width") or 30
    if b["mounting"] == "trunnion":
        tp = pin if not fixed else next(d for d in range(pin, 200, 5) if (F / 2) * (max(30, math.ceil(F / (2 * d * 28))) / 2) / (math.pi * d ** 3 / 32) <= 320)
        w = max(30, math.ceil(F / (2 * tp * 28)))
        return {"eye_od": max(od, tp + 40), "eye_width": w, "trunnion_pin_d": tp, "housing_bore": b["bore"], "centre_to_shoulder": math.ceil(max(od, tp + 40) / 2 + 6), "weld_throat": 8, "material": "42CrMo4"}
    elif fixed and b["mounting"] not in ("sph",): width = max(width, math.ceil(F / (pin * 28)))
    return {"eye_od": od, "eye_width": width, "housing_bore": hb, "centre_to_shoulder": math.ceil(od / 2 + 6), "weld_throat": 8, "material": "S355", "welded": True}
def sealkit(b):
    h = b["housings"]; items = [{"position": "rod seal", "profile": "U-cup PU", "size": f"{h['rod_seal']['d']} x {h['rod_seal']['D']} x {h['rod_seal']['L']}", "compound": "PU"},
             {"position": "wiper", "profile": "double lip wiper", "size": f"{h['wiper']['d']} x {h['wiper']['D']} x {h['wiper']['L']}", "compound": "PU"}]
    if h.get("piston_seal"): items.append({"position": "piston seal", "profile": "compact seal", "size": f"{h['piston_seal']['D']} x {h['piston_seal']['d']} x {h['piston_seal']['L']}", "compound": "PU and NBR"})
    return {"items": items}
def design(p, fixed):
    b = p["brief"]; k = p["kind"]
    if k == "gland": return gland(b)
    if k == "piston": return piston(b)
    if k in ("base", "rodEnd"): return eye(b, fixed)
    if k == "seal": return sealkit(b)
    if k == "tube": return {"od": b["tube_od"], "length": b["length"], "material": "E355"}
    return {"diameter": b["rod"], "length": b["length"], "material": "20MnV6"}

PLASTIC = {"abs", "pc", "rpet", "pom"}
def pen_part(k, b, fixed):
    """Pen part sizes that pass the page's checks; the first try (fixed False) leaves one
    deliberate miss per part so the check, fix and save loop is exercised."""
    pr = b["product"]; od, bore, tip = pr["od_mm"], pr["bore_mm"], pr["tip_dia_mm"]; mat = pr["material"]; pl = mat in PLASTIC
    if k == "barrel": return {"od": od, "bore": bore, "length": max(pr["barrel_len_mm"], pr["min_barrel_mm"]), "draft_deg": 1 if pl else 0, "thread_d": round(bore + 1), "thread_p": 0.5, "thread_len": 2.5 if fixed else 1, "material": mat}
    if k == "nose": return {"length": min(30, max(15, pr["nose_len_mm"])), "tip_hole_d": round(tip + 0.15, 2), "tip_od": round(tip + 1.2, 2), "thread_d": round(bore + 1), "thread_p": 0.5, "thread_len": 2.5, "wall": 0.8 if pl else 0.5, "material": mat}
    if k == "cap": return {"length": pr["nose_len_mm"] + 8, "inner_d": round(od + 0.15, 2), "wall": 1, "snap_beam_len": 6, "snap_thickness": 1.0 if fixed else 0.8, "snap_deflection": 0.3, "vent_area_mm2": 4, "material": "pc"}
    if k == "plunger": return {"od": round(bore - 0.4, 2), "length": 20, "travel": 6, "cam_teeth": 8, "material": "pom"}
    if k == "knob": return {"od": od, "length": 20, "travel": 6, "material": mat}
    if k == "clip": return {"length": 40, "width": 3, "thickness": 0.8 if fixed else 0.5, "deflection": 1.5, "gap": 0.3, "material": "sst_spring"}
    if k == "spring":
        d = 0.35; D = round(tip + 0.25 + d, 2); tr = 4; n = round(79300 * d ** 4 * tr / (8 * D ** 3 * 3.0), 1)
        return {"wire_d": d, "mean_d": D, "active_coils": n, "free_len": 10 if fixed else 20, "travel": tr, "material": "music"}
    if k == "grip": return {"thickness": 1.2, "length": 35, "material": "tpe"}
    return {}
PEN_SPEC = {"mech": "capless", "system": "fountain", "refill": "INT-L", "tip": "M", "mat": "tit", "finish": "bead", "barrelLen": 118, "clip": True, "write": 1000, "drop": 1.8, "tempMax": 55, "brand": "laser", "vol": 5000}

def agent(aid, tools, msgs, prompt):
    pen = any(t.get("name") == "calc_pen" for t in tools) or "writing instruments" in prompt
    calc = "calc_pen" if pen else "calc_cylinder"
    rnd = sum(1 for m in msgs if m["role"] == "assistant"); got = results(msgs); last = lambda n: got[n][-1]
    if any(t.get("name") == "calc_wall" for t in tools):  # npm run selftest
        return [tu(0, "calc_wall", {"material": "aluminium", "drop_m": 1.5})] if rnd == 0 else "The wall needed is 0.6 mm."
    if aid == "orchestrator":
        st = json.loads(re.search(r"PROJECT STATUS: (\{.*?\})\n", prompt).group(1))
        for a in ORDER:
            if a == "partdesign" and not st["new_parts"]: continue
            if st["agents"][a]["status"] != "current":
                return json.dumps({"next": a, "instruction": f"Do the {a} work for the current state.", "reason": f"{st['agents'][a]['label']} is {st['agents'][a]['status']}."})
        return json.dumps({"next": "done", "instruction": "", "reason": "Every agent is current and the release agent has reviewed."})
    if aid == "chat" and pen:
        if rnd == 0: return [tu(0, "set_spec", {"fields": {"barrelLen": 122}, "notes": {"barrelLen": {"source": "assumed", "reason": "engineer asked for a 122 barrel"}}})]
        return "Barrel set to 122 mm as asked, checks rerun."
    if aid == "requirements" and pen:
        if rnd == 0: return [tu(0, "set_spec", {"fields": PEN_SPEC, "notes": {k: {"source": "stated", "reason": "brief"} for k in PEN_SPEC}})]
        if rnd == 1: return [tu(1, "calc_pen", {}), tu(1, "ask_engineer", {"question": "Is the cartridge converter in scope, or cartridges only?", "assumed": "cartridges only"})]
        return "Specification set from the brief; one question on the converter."
    if aid == "partdesign" and pen:
        if rnd == 0: return [tu(0, "new_parts", {})]
        np = got["new_parts"][0]
        if rnd == 1: return [tu(1, "check_part", {"kind": p["kind"], "params": pen_part(p["kind"], p["brief"], False)}) for p in np]
        if rnd == 2: return [tu(2, "save_part", {"kind": p["kind"], "params": pen_part(p["kind"], p["brief"], True), "notes": "Sized to the refill and bore; thread length, clip and snap thickened where the first check failed."}) for p in np]
        if rnd == 3: return [tu(3, "calc_pen", {})]
        return "Designed every new part; first checks failed on thread length, clip force and snap force, fixed and saved."
    if aid == "review" and pen:
        if rnd == 0: return [tu(0, "calc_pen", {})]
        if rnd == 1: c = last("calc_pen"); return [tu(1, "set_design_notes", {"notes": f"OD {c['od_mm']} mm, wall {c['wall_mm']} against {c['wall_needed_mm']} needed, overall {c['overall_mm']} mm.", "risks": ["Converter scope not confirmed"]})]
        return "Design reviewed."
    if aid == "chat":
        if rnd == 0: return [tu(0, "set_spec", {"fields": {"rod": 70}, "notes": {"rod": {"source": "assumed", "reason": "engineer asked for a 70 rod"}}})]
        return "Rod set to 70 mm as asked, checks rerun."
    if aid == "requirements":
        if rnd == 0:
            f = {"type": "double", "bore": 110, "rod": 63, "stroke": 620, "baseEnd": "trunnion", "rodEnd": "thread", "pressure": 250, "cushion": "both", "vol": 150, "app": "construction", "pin": 40, "port": "G1/2", "rodFinish": "ih_chrome", "seal": "std", "speed": 120, "tempMin": -20, "tempMax": 80}
            n = {k: {"source": "stated", "reason": "brief"} for k in ["type", "bore", "rod", "stroke", "baseEnd", "rodEnd", "pressure", "cushion", "vol", "app"]}
            n.update({k: {"source": "assumed", "reason": "typical for an excavator arm"} for k in ["pin", "port", "rodFinish", "seal", "speed", "tempMin", "tempMax"]})
            return [tu(0, "set_spec", {"fields": f, "notes": n})]
        if rnd == 1: return [tu(1, "calc_cylinder", {}), tu(1, "ask_engineer", {"question": "What side load does the arm put on the rod at full stroke?", "assumed": "none beyond pin friction"})]
        return "Specification set from the brief; assumptions noted; one question on side load."
    if aid == "archive":
        if rnd == 0: return [tu(0, "search_archive", {"limit": 5})]
        if rnd == 1:
            top = last("search_archive")["matches"][0]
            return [tu(1, "set_decision", {"verdict": "new" if top["score"] < 80 else "mix", "record_id": top["id"], "reasoning": f"Closest is {top['id']} at {top['score']}%; too far for reuse."})]
        return "Archive decision recorded."
    if aid == "bom":
        if rnd == 0: return [tu(0, "component_options", {})]
        if rnd == 1:
            parts = []
            for c in last("component_options")["components"]:
                if not c.get("needs_pn"): parts.append({"component": c["component"], "pn": c.get("note", ""), "decision": "bought out" if c.get("bought_out") else "carry over", "reason": "standard"}); continue
                hits = c.get("released_same_section") or []
                if hits and last("component_options")["decision"] != "new":
                    parts.append({"component": c["component"], "pn": c["needs_pn"], "decision": "carry over" if hits[0]["length_mm"] in (None, c["length_mm"]) else "modify", "source_record": hits[0]["record"], "reason": "released section"})
                else: parts.append({"component": c["component"], "pn": c["needs_pn"], "decision": "new", "reason": "nothing suitable released"})
            return [tu(1, "set_parts", {"parts": parts})]
        return "BOM decided."
    if aid == "partdesign":
        if rnd == 0: return [tu(0, "new_parts", {})]
        np = got["new_parts"][0]
        if rnd == 1: return [tu(1, "check_part", {"kind": p["kind"], "params": design(p, False)}) for p in np]
        if rnd == 2: return [tu(2, "save_part", {"kind": p["kind"], "params": design(p, True), "notes": "Sized from the catalogue housings; eye widened where bearing pressure failed."}) for p in np]
        if rnd == 3: return [tu(3, "calc_cylinder", {})]
        return "Designed every new part; first check of the eyes failed on bearing pressure, widened and saved."
    if aid == "review":
        if rnd == 0: return [tu(0, "calc_cylinder", {})]
        if rnd == 1: return [tu(1, "set_design_notes", {"notes": f"Buckling factor {last('calc_cylinder')['buckling']['safety_factor']}, closed {last('calc_cylinder')['closed_mm']} mm.", "risks": ["Side load not confirmed"]})]
        return "Design reviewed."
    if aid == "cad":
        if rnd == 0: return [tu(0, "cad_parts", {})]
        if rnd == 1:
            feats = {"gland": {"chamfer": 1, "spanner_holes": 4, "spanner_hole_d": 5}, "rodEnd": {"grease_hole_d": 3}, "base": {"grease_hole_d": 3}, "tube": {"port_boss_d": 26},
                     "barrel": {"chamfer": 0.3}, "cap": {"vent_slot": True}, "clip": {"bend": 1}, "nose": {"chamfer": 0.3}, "plunger": {"chamfer": 0.3}}
            return [tu(1, "build_cad", {"kind": p["kind"], "features": feats.get(p["kind"], {})}) for p in last("cad_parts")]
        if rnd == 2: return [tu(2, "build_assembly", {})]
        if rnd == 3:
            a = last("build_assembly")
            return [tu(3, "set_cad_notes", {"notes": f"Built {len(a['parts'])} parts, {a['mass_g']} g, {a['length_mm']} mm.", "issues": [f"{c['a']} and {c['b']} overlap {c['overlap_mm3']} mm3" for c in a["clashes"]]})]
        return "CAD model built and checked."
    if aid == "manufacturing":
        if rnd == 0: return [tu(0, "plant_fit", {})]
        if rnd == 1: return [tu(1, "set_plant_actions", {"actions": [{"issue": f, "action": "plan with Wipro ME", "owner": "Wipro manufacturing engineering"} for f in last("plant_fit")["findings"]] or [{"issue": "none", "action": "load Wipro data", "owner": "Audecy"}]})]
        return "Plant fit planned."
    if aid == "costing":
        if rnd == 0: return [tu(0, "cost_estimate", {})]
        if rnd == 1: return [tu(1, "set_quote", {"summary": "Quote", "price_rs": last("cost_estimate")["price_per_unit"], "risks": ["rates are estimates"], "assumptions": ["sample rates"]})]
        return "Quoted."
    if aid == "dfx":
        if rnd == 0: return [tu(0, "run_dfm", {}), tu(0, "run_dfa", {})]
        if rnd == 1:
            f = [x for x in last("run_dfm")["findings"] if x["level"] in ("fail", "warn")]
            cand = [x for x in last("run_dfa")["rows"] if not x["essential"]]
            return [tu(1, "set_dfx", {"dfm": [{"part": x["part"], "check": x["check"], "decision": "accept", "note": "Reviewed against the volume and process."} for x in f],
                    "essential": [{"key": x["key"], "essential": False, "reason": "Joined in manufacture"} for x in cand[:1]],
                    "suggestions": ["Combine where the three questions allow; keep service access."], "summary": f"{len(f)} DFM findings decided; DFA index {last('run_dfa')['index']}."})]
        return "DFM and DFA reviewed."
    if aid == "quality":
        if rnd == 0: return [tu(0, "fmea_context", {}), tu(0, "pfmea_context", {})]
        if rnd == 1:
            ch = last("fmea_context")["characteristics"]
            return [tu(1, "set_dfmea", {"rows": [{"item": "Rod", "mode": "Rod buckles", "effect": "Injury", "S": 10, "cause": "Side load", "O": 4, "prevention": "Euler check", "detection": "Review", "D": 4, "action": "Confirm side load"}, {"item": "Seal", "mode": "Leak", "effect": "Oil loss", "S": 6, "cause": "Wear", "O": 3, "D": 3}]}),
                    tu(1, "set_control_plan", {"rows": [{"op": c["op"], "characteristic": c["char"], "class": c["class"], "spec": str(c["nominal"]), "method": c["gauge"], "control": "Interlock" if c["class"] == "CC" else "Check sheet"} for c in ch]})]
        if rnd == 2:
            ops = last("pfmea_context")["operations"]
            return [tu(2, "set_pfmea", {"rows": [{"op": o["op"], "mode": f"{o['name']} out of specification", "effect": "Scrap or field failure", "S": 6, "cause": "Set up or tool wear", "O": 3, "prevention": "Locked process sheet", "detection": "First off and periodic check", "D": 4} for o in ops], "sop_notes": [{"op": ops[0]["op"], "note": "Use the colour coded fixture for this variant."}]})]
        return "DFMEA, PFMEA and control plan written."
    if aid == "release":
        if rnd == 0: return [tu(0, "release_checks", {})]
        if rnd == 1:
            rc = last("release_checks")
            return [tu(1, "set_review", {"ready": not rc["open_questions"] and not rc["blocking_findings"] and not rc["failing_part_designs"], "summary": "Reviewed.", "open_items": rc["open_questions"] + rc["failing_part_designs"]})]
        return "Release reviewed."
    if "ok" in prompt.lower(): return "ok"
    return "Nothing to do."

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def cors(self):
        self.send_header("access-control-allow-origin", "*"); self.send_header("access-control-allow-headers", "*"); self.send_header("access-control-allow-methods", "POST, OPTIONS")
    def do_OPTIONS(self): self.send_response(204); self.cors(); self.end_headers()
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["content-length"])); body = json.loads(raw)
        if os.environ.get("MOCK_LOG"): open(os.environ["MOCK_LOG"], "a").write(f"{len(raw)}\n")
        if not self.headers.get("x-api-key"):
            self.send_response(401); self.cors(); self.end_headers(); self.wfile.write(b'{"error":{"message":"missing key"}}'); return
        system = body.get("system", ""); system = "".join(b.get("text", "") for b in system) if isinstance(system, list) else system; m = re.match(r"AGENT: (\w+)", system); aid = m.group(1) if m else ""
        prompt = body["messages"][0]["content"]
        # real model hiccups, once each: an overloaded reply, and an orchestrator answer that is not JSON
        if aid in ("review", "orchestrator") and aid not in FLAKED:
            FLAKED.add(aid)
            if aid == "review":
                data = b'{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}'
                self.send_response(529); self.cors(); self.send_header("retry-after", "1"); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(data); return
            data = json.dumps({"content": [{"type": "text", "text": "Let me look at the status first."}], "stop_reason": "end_turn"}).encode()
            self.send_response(200); self.cors(); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(data); return
        r = agent(aid, body.get("tools") or [], body["messages"], prompt)
        resp = {"content": [{"type": "text", "text": r}], "stop_reason": "end_turn"} if isinstance(r, str) else {"content": [{"type": "text", "text": "Working."}] + r, "stop_reason": "tool_use"}
        data = json.dumps(resp).encode()
        self.send_response(200); self.cors(); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(data))); self.end_headers(); self.wfile.write(data)

FLAKED = set()
HTTPServer(("127.0.0.1", int(sys.argv[1] if len(sys.argv) > 1 else 8901)), H).serve_forever()
