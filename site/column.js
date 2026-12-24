/* BeamQuickCheck v1.2: column buckling engine (Euler, CSA S16-19 Cl. 13.3.1, AISC 360-22 E3 LRFD/ASD)
   and custom cross-section properties (rectangle, I-beam, hollow box, solid circle).
   Browser global ColumnEngine and Node module.exports.

   Units
     SI: P kN, L m, A mm^2, I mm^4, r mm, Fy & E MPa, section dims mm.
     US: P kip, L ft, A in^2, I in^4, r in, Fy & E ksi, section dims in.
*/
(function (root) {
  "use strict";
  var PI = Math.PI;

  var CODES = {
    CSA: { label: "CSA S16-19 Cl. 13.3.1 (Canada)", n: 1.34, phi: 0.90 },
    LRFD: { label: "AISC 360-22 E3 LRFD (US)", phi: 0.90 },
    ASD: { label: "AISC 360-22 E3 ASD (US)", omega: 1.67 },
    EULER: { label: "Euler elastic buckling (service / wood)" }
  };

  function num(v) { v = typeof v === "string" ? parseFloat(v) : v; return typeof v === "number" && isFinite(v) ? v : NaN; }

  // Nominal code compressive stress (no resistance / safety factor) at slenderness klr.
  function nominalStress(code, klr, Fy, E) {
    var Fe = PI * PI * E / (klr * klr);
    if (code === "CSA") {
      var lam = klr * Math.sqrt(Fy / (PI * PI * E));
      return { Fe: Fe, lambda: lam, F: Fy * Math.pow(1 + Math.pow(lam, 2 * 1.34), -1 / 1.34), regime: lam <= 1 ? "inelastic" : "elastic" };
    }
    if (code === "LRFD" || code === "ASD") {
      var lim = 4.71 * Math.sqrt(E / Fy);
      var inelastic = klr <= lim;
      return { Fe: Fe, lim: lim, F: inelastic ? Math.pow(0.658, Fy / Fe) * Fy : 0.877 * Fe, regime: inelastic ? "inelastic" : "elastic" };
    }
    return { Fe: Fe, F: Fe, regime: "elastic" };
  }
  function factor(code) { return code === "CSA" || code === "LRFD" ? 0.90 : code === "ASD" ? 1 / 1.67 : 1; }

  /* inp: { code: "CSA"|"LRFD"|"ASD"|"EULER", P, L, K, A, r, E, Fy } */
  function solveColumn(inp, sys) {
    sys = sys === "US" ? "US" : "SI";
    inp = inp || {};
    var code = CODES[inp.code] ? inp.code : "CSA";
    var P = num(inp.P), L = num(inp.L), K = num(inp.K), A = num(inp.A), r = num(inp.r), E = num(inp.E), Fy = num(inp.Fy);
    var errors = [];
    if (!(L > 0)) errors.push("Unbraced length L must be greater than zero.");
    if (!(K > 0)) errors.push("Effective length factor K must be greater than zero.");
    if (!(A > 0)) errors.push("Area A must be greater than zero.");
    if (!(r > 0)) errors.push("Radius of gyration r must be greater than zero.");
    if (!(E > 0)) errors.push("Modulus E must be greater than zero.");
    if (code !== "EULER" && !(Fy > 0)) errors.push("Yield strength Fy must be greater than zero.");
    if (!(P >= 0)) errors.push("Axial load P must be zero or positive (compression).");
    var out = { code: code, label: CODES[code].label, sys: sys, P: P, L: L, K: K, A: A, r: r, E: E, Fy: Fy, errors: errors, valid: errors.length === 0,
                stressUnit: sys === "US" ? "ksi" : "MPa", forceUnit: sys === "US" ? "kip" : "kN" };
    if (!out.valid) {
      out.KLr = NaN; out.Fe = NaN; out.Pe = NaN; out.Fcr = NaN; out.cap = NaN; out.util = NaN;
      out.slendernessPass = false; out.strengthPass = false; out.allPass = false;
      return out;
    }
    var L_u = sys === "US" ? L * 12 : L * 1000;
    var KLr = (K * L_u) / r;
    var Fe = (PI * PI * E) / (KLr * KLr);
    var kF = sys === "US" ? 1 : 1e-3;
    var Pe = Fe * A * kF;
    out.L_u = L_u; out.KLr = KLr; out.Fe = Fe; out.kF = kF; out.Pe = Pe;
    var ns = nominalStress(code, KLr, Fy, E);
    var f = factor(code);
    out.Fcr_nom = ns.F;
    out.regime = ns.regime;
    if (code === "CSA") { out.lambda = ns.lambda; out.n = 1.34; out.phi = 0.90; }
    if (code === "LRFD") { out.lim = ns.lim; out.phi = 0.90; }
    if (code === "ASD") { out.lim = ns.lim; out.Omega = 1.67; }
    if (code === "EULER") out.note = "Euler buckling is an elastic, service-level check. Real columns also require crushing limits and code resistance / safety factors.";
    out.Fcr = f * ns.F;            // design stress (factored / allowable)
    out.cap = out.Fcr * A * kF;    // design capacity
    out.slendernessLimit = 200;
    out.slendernessPass = KLr <= 200;
    out.util = out.cap > 0 ? P / out.cap : Infinity;
    out.strengthPass = out.util <= 1 + 1e-9;
    out.allPass = out.strengthPass && (code === "EULER" || out.slendernessPass);
    return out;
  }

  /* Buckling curve: { klr, fCode, fEuler } for klr = 10..240 step 5, plus the operating point (sorted by klr).
     fCode = design stress of the selected code (with phi / Omega), fEuler = pi^2 E / (KL/r)^2. */
  function curvePoints(inp, sys) {
    inp = inp || {};
    var code = CODES[inp.code] ? inp.code : "CSA";
    var E = num(inp.E), Fy = num(inp.Fy);
    if (!(E > 0)) E = sys === "US" ? 29000 : 200000;
    if (!(Fy > 0)) Fy = sys === "US" ? 50 : 350;
    var f = factor(code), pts = [];
    function pt(klr, op) {
      return { klr: klr, fCode: f * nominalStress(code, klr, Fy, E).F, fEuler: PI * PI * E / (klr * klr), operating: !!op };
    }
    for (var k = 10; k <= 240 + 1e-9; k += 5) pts.push(pt(k, false));
    var res = solveColumn(inp, sys);
    if (res.valid && res.KLr > 0 && isFinite(res.KLr)) {
      var dup = pts.some(function (p) { return Math.abs(p.klr - res.KLr) < 1e-9; });
      if (dup) pts.forEach(function (p) { if (Math.abs(p.klr - res.KLr) < 1e-9) p.operating = true; });
      else pts.push(pt(res.KLr, true));
    }
    pts.sort(function (a, b) { return a.klr - b.klr; });
    return pts;
  }

  /* Custom cross-sections, exact closed-form formulas.
     rect  { b, h }            A = b h;  Ix = b h^3/12; Iy = h b^3/12; Sx = b h^2/6; Sy = h b^2/6; Zx = b h^2/4
     ibeam { d, bf, tw, tf }   A = 2 bf tf + (d - 2 tf) tw
                               Ix = [bf d^3 - (bf - tw)(d - 2 tf)^3]/12;  Iy = 2 tf bf^3/12 + (d - 2 tf) tw^3/12
                               Zx = bf tf (d - tf) + tw (d - 2 tf)^2/4
     box   { b, h, t }         A = b h - bi hi;  Ix = (b h^3 - bi hi^3)/12; Iy = (h b^3 - hi bi^3)/12; Zx = (b h^2 - bi hi^2)/4
                               (bi = b - 2t, hi = h - 2t)
     circle{ d }               A = pi d^2/4; I = pi d^4/64; S = pi d^3/32; Zx = d^3/6
     returns { A, Ix, Iy, Sx, Sy, Zx, rx, ry, shapeFactor, Zy, Sy... } or { error } / throws? -> returns { error: "..." } when invalid. */
  function calcCustomSection(shape, dims) {
    dims = dims || {};
    var d = {};
    for (var k in dims) d[k] = num(dims[k]);
    function pos(keys) { for (var i = 0; i < keys.length; i++) if (!(d[keys[i]] > 0)) return keys[i] + " must be greater than zero."; return null; }
    var err = null, A, Ix, Iy, Zx, Zy, cx, cy;
    if (shape === "rect") {
      err = pos(["b", "h"]);
      if (!err) {
        var b = d.b, h = d.h;
        A = b * h; Ix = b * h * h * h / 12; Iy = h * b * b * b / 12; Zx = b * h * h / 4; Zy = h * b * b / 4; cx = h / 2; cy = b / 2;
      }
    } else if (shape === "ibeam") {
      err = pos(["d", "bf", "tw", "tf"]);
      if (!err && !(d.d > 2 * d.tf)) err = "Depth d must be greater than 2 x flange thickness tf.";
      if (!err && !(d.bf > d.tw)) err = "Flange width bf must be greater than web thickness tw.";
      if (!err) {
        var dd = d.d, bf = d.bf, tw = d.tw, tf = d.tf, hw = dd - 2 * tf;
        A = 2 * bf * tf + hw * tw;
        Ix = (bf * dd * dd * dd - (bf - tw) * hw * hw * hw) / 12;
        Iy = 2 * (tf * bf * bf * bf / 12) + hw * tw * tw * tw / 12;
        Zx = bf * tf * (dd - tf) + tw * hw * hw / 4;
        Zy = 2 * (tf * bf * bf / 4) + hw * tw * tw / 4;
        cx = dd / 2; cy = bf / 2;
      }
    } else if (shape === "box") {
      err = pos(["b", "h", "t"]);
      if (!err && !(d.b > 2 * d.t)) err = "Width b must be greater than 2 x wall thickness t.";
      if (!err && !(d.h > 2 * d.t)) err = "Height h must be greater than 2 x wall thickness t.";
      if (!err) {
        var bb = d.b, hh = d.h, bi = bb - 2 * d.t, hi = hh - 2 * d.t;
        A = bb * hh - bi * hi;
        Ix = (bb * hh * hh * hh - bi * hi * hi * hi) / 12;
        Iy = (hh * bb * bb * bb - hi * bi * bi * bi) / 12;
        Zx = (bb * hh * hh - bi * hi * hi) / 4;
        Zy = (hh * bb * bb - hi * bi * bi) / 4;
        cx = hh / 2; cy = bb / 2;
      }
    } else if (shape === "circle") {
      err = pos(["d"]);
      if (!err) {
        var dc = d.d;
        A = PI * dc * dc / 4; Ix = PI * dc * dc * dc * dc / 64; Iy = Ix; Zx = dc * dc * dc / 6; Zy = Zx; cx = dc / 2; cy = dc / 2;
      }
    } else {
      err = "Unknown shape: " + shape;
    }
    if (err) return { error: err, valid: false, shape: shape };
    var Sx = Ix / cx, Sy = Iy / cy;
    return { shape: shape, valid: true, A: A, Ix: Ix, Iy: Iy, Sx: Sx, Sy: Sy, Zx: Zx, Zy: Zy,
             rx: Math.sqrt(Ix / A), ry: Math.sqrt(Iy / A), shapeFactor: Zx / Sx };
  }

  var api = { solveColumn: solveColumn, curvePoints: curvePoints, calcCustomSection: calcCustomSection, CODES: CODES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ColumnEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
