# Data sources and assumptions

## From the Wipro final inspection drawings

| Part | Read from drawing | Assumed |
|---|---|---|
| P19110 rev G | Closed 210 ± 1.5, stroke 80 ± 1, bore 40, tube OD 55, Ø32 read as the rod, pins 20, G1/4 ports, gland 150 Nm, piston 90 Nm, set screw 5 Nm with Loctite 245, marking YYWW 198212 / seal kit 198216 | Bore and rod tolerances (H8, f7 typical), chrome 20 micron, 210 bar, application |
| P19112 rev 0 | Closed 335 ± 1.7, stroke 110 ± 2, bore 50, rod 25, tube OD 65, GE 20 ES 2RS both ends, grease nipples, G1/4, gland 200 Nm, piston 150 Nm, marking YYWW 181988 / seal kit 182764 | As above; year 2018 |
| P19113 rev A | Closed 280 ± 1.4, stroke 105 ± 0.8, tube OD 75, bore 55, plunger 50, G1/2 port, gland 250 Nm with Loctite 243, marking YYWW 478273 / seal kit 478274 | One pin field holds 22.5 (base eye); the 20.5 rod cross hole is not modelled separately |

When the engine reuses one of these, the inspection sheet takes closed length and stroke tolerances, torques, tube OD and marking from the drawing.

## Engine formulas (planning level)

- Forces: pressure × area; pull on the annulus.
- Buckling: Euler on the rod over the extended pin to pin length, E = 206 GPa, K = 1 pinned both ends, 0.7 one end fixed, 0.5 both fixed. Warn below 3, block below 2. With no load given, checked against full push at working pressure.
- Tube wall: Barlow, E355, yield / 2.5 at working pressure. Auto OD also keeps a weldable minimum wall and rounds to 5 mm.
- Closed length: rod end + gland + piston + cushions + base + stroke. End part lengths are fitted to the three drawings (P19110 within 2 mm).
- Port oil speed: rod speed × bore area over port bore area, warn above 8 m/s.
- Bearing: GE static rating estimated as 0.365 × pin² kN, warn above half.
- Gland torque estimate 5 × bore − 50 Nm, piston 3.2 × rod + 20 Nm, unless a drawing gives it.
- Proof test 1.5 × working pressure.

## Sample data, replace before quoting

- Plant model: 16 machines with free hours, rates and ranges, taken from the earlier Audecy NPI Engine (skiving 40 to 125, grinder 16 to 80, nutrunner 40 to 220 Nm, test bench 315 bar, lathes 1000 and 1500 mm).
- Material, plating, seal, bearing and machine rates; overhead 15 percent, margin 12 percent.
- 1,417 archive records generated from a fixed seed, plus five named trap records (P20431 exclusive to CUST-021, P18822 failed PPAP, P17655 scrapped die, P21018 discontinued seal supplier, P18240).
- Failure lessons are illustrative, not Wipro history.
