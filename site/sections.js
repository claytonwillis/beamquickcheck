/* BeamQuickCheck v1.1 (v1.2 adds Iy, Sy, rx, ry): standard section library + CSA S16 / AISC 360 / deflection code checks.
   Shared by the web calculator (browser global SectionData) and the Node test suite (module.exports).

   Steel W-shape properties are the published CISC / AISC tabulated values (rounded as in the tables).
   Each steel section stores SI values [d mm, bf mm, tw mm, tf mm, A mm^2, Ix mm^4, Sx mm^3, Zx mm^3]
   and US customary values [d in, bf in, tw in, tf in, A in^2, Ix in^4, Sx in^3, Zx in^3].
   Web shear area Aw = d * tw (overall depth x web thickness), as used by CSA S16 Cl. 13.4.1.1 and AISC 360 G2.1.
   v1.2 weak-axis / radius of gyration: steel Iy = 2 (tf bf^3/12) + (d - 2 tf) tw^3/12, Sy = 2 Iy/bf; wood Iy = h b^3/12, Sy = h b^2/6; rx = sqrt(Ix/A), ry = sqrt(Iy/A).
   Lumber / LVL: dressed (dry) sizes; properties computed exactly: Ix = b h^3/12, Sx = b h^2/6, Zx = b h^2/4, A = Aw = b h.
*/
(function (root) {
  "use strict";
  var IN = 25.4;
  // name, group, SI[d,bf,tw,tf,A,Ix,Sx,Zx], US[d,bf,tw,tf,A,Ix,Sx,Zx]
  var STEEL = [
    ["W150x24", "SI", [160, 102, 6.6, 10.3, 3050, 13.4e6, 168e3, 191e3], [6.30, 4.02, 0.260, 0.406, 4.73, 32.19, 10.25, 11.66]],
    ["W200x36", "SI", [201, 165, 6.2, 10.2, 4570, 34.4e6, 342e3, 379e3], [7.91, 6.50, 0.244, 0.402, 7.08, 82.65, 20.87, 23.13]],
    ["W250x49", "SI", [247, 202, 7.4, 11.0, 6250, 70.6e6, 572e3, 633e3], [9.72, 7.95, 0.291, 0.433, 9.69, 169.62, 34.91, 38.63]],
    ["W310x60", "SI", [303, 203, 7.5, 13.1, 7530, 128e6, 842e3, 933e3], [11.93, 7.99, 0.295, 0.516, 11.67, 307.52, 51.38, 56.94]],
    ["W310x97", "SI", [308, 305, 9.9, 15.4, 12300, 222e6, 1440e3, 1590e3], [12.13, 12.01, 0.390, 0.606, 19.07, 533.36, 87.87, 97.03]],
    ["W360x79", "SI", [354, 205, 9.4, 16.8, 10100, 226e6, 1280e3, 1430e3], [13.94, 8.07, 0.370, 0.661, 15.66, 542.97, 78.11, 87.26]],
    ["W410x85", "SI", [417, 181, 10.9, 18.2, 10800, 315e6, 1510e3, 1720e3], [16.42, 7.13, 0.429, 0.717, 16.74, 756.79, 92.15, 104.96]],
    ["W460x106", "SI", [469, 194, 12.6, 20.6, 13500, 488e6, 2080e3, 2390e3], [18.46, 7.64, 0.496, 0.811, 20.93, 1172.42, 126.93, 145.85]],
    ["W530x123", "SI", [544, 212, 13.1, 21.2, 15700, 761e6, 2800e3, 3210e3], [21.42, 8.35, 0.516, 0.835, 24.34, 1828.31, 170.87, 195.89]],
    ["W610x155", "SI", [611, 324, 12.7, 19.0, 19700, 1290e6, 4220e3, 4730e3], [24.06, 12.76, 0.500, 0.748, 30.54, 3099.24, 257.52, 288.64]],
    ["W8x18", "US", [207, 133, 5.84, 8.38, 3390, 25.8e6, 249e3, 279e3], [8.14, 5.25, 0.230, 0.330, 5.26, 61.9, 15.2, 17.0]],
    ["W10x22", "US", [259, 146, 6.10, 9.14, 4190, 49.1e6, 380e3, 426e3], [10.2, 5.75, 0.240, 0.360, 6.49, 118, 23.2, 26.0]],
    ["W12x26", "US", [310, 165, 5.84, 9.65, 4940, 84.9e6, 547e3, 610e3], [12.2, 6.49, 0.230, 0.380, 7.65, 204, 33.4, 37.2]],
    ["W14x30", "US", [351, 171, 6.86, 9.78, 5710, 121e6, 688e3, 775e3], [13.8, 6.73, 0.270, 0.385, 8.85, 291, 42.0, 47.3]],
    ["W16x36", "US", [404, 178, 7.49, 10.9, 6840, 186e6, 926e3, 1050e3], [15.9, 6.99, 0.295, 0.430, 10.6, 448, 56.5, 64.0]],
    ["W18x40", "US", [455, 153, 8.00, 13.3, 7610, 255e6, 1120e3, 1280e3], [17.9, 6.02, 0.315, 0.525, 11.8, 612, 68.4, 78.4]],
    ["W21x50", "US", [528, 166, 9.65, 13.6, 9480, 410e6, 1550e3, 1800e3], [20.8, 6.53, 0.380, 0.535, 14.7, 984, 94.5, 110]],
    ["W24x68", "US", [602, 228, 10.5, 14.9, 13000, 762e6, 2520e3, 2900e3], [23.7, 8.97, 0.415, 0.585, 20.1, 1830, 154, 177]]
  ];
  // name, b (in), h (in), material
  var WOOD = [
    ["2x6", 1.5, 5.5, "lumber"], ["2x8", 1.5, 7.25, "lumber"], ["2x10", 1.5, 9.25, "lumber"], ["2x12", 1.5, 11.25, "lumber"],
    ["Dbl 2x10", 3.0, 9.25, "lumber"], ["Dbl 2x12", 3.0, 11.25, "lumber"],
    ["4x8", 3.5, 7.25, "lumber"], ["4x10", 3.5, 9.25, "lumber"], ["6x10", 5.5, 9.25, "lumber"],
    ["LVL 1.75x11.875", 1.75, 11.875, "lvl"]
  ];
  // Typical default moduli (user can edit E): steel 200 000 MPa / 29 000 ksi; sawn lumber ~ SPF No.1/No.2 E = 9 500 MPa;
  // LVL ~ 2.0E (published E for common 2.0E LVL products).
  var E_STEEL = { SI: 200000, US: 29000 };
  var E_LUMBER = { SI: 9500, US: 1400 };
  var E_LVL = { SI: 13800, US: 2000 };

  function steelProps(row, sys) {
    var v = sys === "US" ? row[3] : row[2];
    var Iy = 2 * (v[3] * Math.pow(v[1], 3) / 12) + (v[0] - 2 * v[3]) * Math.pow(v[2], 3) / 12; // v1.2: weak-axis I (sharp-corner idealisation)
    return { name: row[0], family: "steel", group: row[1], d: v[0], bf: v[1], tw: v[2], tf: v[3], A: v[4], Ix: v[5], Sx: v[6], Zx: v[7], Aw: v[0] * v[2],
             E: E_STEEL[sys === "US" ? "US" : "SI"],
             Iy: Iy, Sy: 2 * Iy / v[1], rx: Math.sqrt(v[5] / v[4]), ry: Math.sqrt(Iy / v[4]) };
  }
  function woodProps(w, sys) {
    var b = sys === "US" ? w[1] : w[1] * IN, h = sys === "US" ? w[2] : w[2] * IN;
    var e = (w[3] === "lvl" ? E_LVL : E_LUMBER)[sys === "US" ? "US" : "SI"];
    return { name: w[0], family: "wood", material: w[3], b: b, h: h, d: h, bf: b, A: b * h, Ix: b * h * h * h / 12, Sx: b * h * h / 6, Zx: b * h * h / 4, Aw: b * h, E: e,
             bIn: w[1], hIn: w[2],
             Iy: h * b * b * b / 12, Sy: h * b * b / 6, rx: Math.sqrt(b * h * h * h / 12 / (b * h)), ry: Math.sqrt(h * b * b * b / 12 / (b * h)) };
  }
  function list(sys) {
    return STEEL.map(function (r) { return steelProps(r, sys); }).concat(WOOD.map(function (w) { return woodProps(w, sys); }));
  }
  function find(name, sys) {
    var all = list(sys);
    for (var i = 0; i < all.length; i++) if (all[i].name === name) return all[i];
    return null;
  }

  /* Code check.
     inp: { code: "CSA"|"LRFD"|"ASD"|"SERVICE", Fy (MPa or ksi), Zx (mm^3 or in^3), Aw (mm^2 or in^2),
            limit: 180|240|360|480, Mmax (kN-m or kip-ft, magnitude), Vmax (kN or kip), defl (mm or in), Lspan (m or ft) }
     returns capacities in the active force/moment units and utilizations. */
  var CODES = {
    CSA: { label: "CSA S16-19 (Canada)", flex: "Mr = 0.9 Zx Fy", shear: "Vr = 0.9 x 0.66 Aw Fy", kf: 0.9, kv: 0.9 * 0.66 },
    LRFD: { label: "AISC 360-22 LRFD (US)", flex: "phi Mn = 0.9 Zx Fy", shear: "phi Vn = 1.0 x 0.6 Aw Fy", kf: 0.9, kv: 1.0 * 0.6 },
    ASD: { label: "AISC 360-22 ASD (US)", flex: "Mn / Omega = Zx Fy / 1.67", shear: "Vn / Omega = 0.6 Aw Fy / 1.50", kf: 1 / 1.67, kv: 0.6 / 1.5 },
    SERVICE: { label: "Serviceability Only (Wood/Custom)", flex: "", shear: "", kf: 0, kv: 0 }
  };
  function codeCheck(inp, sys) {
    var code = CODES[inp.code] ? inp.code : "SERVICE";
    var c = CODES[code];
    var kM = sys === "US" ? 1 / 12 : 1e-6;   // stress x section modulus -> moment units
    var kV = sys === "US" ? 1 : 1e-3;        // stress x area -> force units
    var kL = sys === "US" ? 12 : 1000;       // span -> deflection units
    var limit = inp.limit > 0 ? inp.limit : 360;
    var out = { code: code, label: c.label, flexFormula: c.flex, shearFormula: c.shear, limit: limit, strength: code !== "SERVICE" };
    var dAllow = inp.Lspan * kL / limit;
    out.deflAllow = dAllow;
    out.deflUtil = dAllow > 0 ? inp.defl / dAllow : Infinity;
    out.ratio = inp.defl > 1e-12 ? inp.Lspan * kL / inp.defl : Infinity;
    out.deflPass = out.deflUtil <= 1 + 1e-9;
    if (out.strength) {
      out.Mcap = c.kf * inp.Zx * inp.Fy * kM;
      out.Vcap = c.kv * inp.Aw * inp.Fy * kV;
      out.flexUtil = out.Mcap > 0 ? inp.Mmax / out.Mcap : Infinity;
      out.shearUtil = out.Vcap > 0 ? inp.Vmax / out.Vcap : Infinity;
      out.flexPass = out.flexUtil <= 1 + 1e-9;
      out.shearPass = out.shearUtil <= 1 + 1e-9;
    }
    out.allPass = out.deflPass && (!out.strength || (out.flexPass && out.shearPass));
    return out;
  }

  var api = { list: list, find: find, codeCheck: codeCheck, CODES: CODES, STEEL_COUNT: STEEL.length, WOOD_COUNT: WOOD.length,
              E_STEEL: E_STEEL, E_LUMBER: E_LUMBER, E_LVL: E_LVL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SectionData = api;
})(typeof window !== "undefined" ? window : globalThis);
