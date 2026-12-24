/* Beam engine: shared by the web calculator. Units: consistent (SI: kN, m, MPa, mm^4, mm / US: kip, ft, ksi, in^4, in). */
(function (root) {
  "use strict";
  function kDef(sys) { return sys === "US" ? 12 : 1000; } // FEM displacements are in ft (US) or m (SI)

  function solve(K, F, fixed) {
    var n = F.length, free = [];
    for (var i = 0; i < n; i++) if (fixed.indexOf(i) < 0) free.push(i);
    var m = free.length, A = [], b = [];
    for (var r = 0; r < m; r++) {
      A.push(new Float64Array(m)); b.push(F[free[r]]);
      for (var c = 0; c < m; c++) A[r][c] = K[free[r]][free[c]];
    }
    for (var p = 0; p < m; p++) {
      var piv = p;
      for (var rr = p + 1; rr < m; rr++) if (Math.abs(A[rr][p]) > Math.abs(A[piv][p])) piv = rr;
      var t = A[p]; A[p] = A[piv]; A[piv] = t; var tb = b[p]; b[p] = b[piv]; b[piv] = tb;
      for (var r2 = p + 1; r2 < m; r2++) {
        var f = A[r2][p] / A[p][p];
        if (f === 0) continue;
        for (var c2 = p; c2 < m; c2++) A[r2][c2] -= f * A[p][c2];
        b[r2] -= f * b[p];
      }
    }
    var x = new Float64Array(m);
    for (var q = m - 1; q >= 0; q--) {
      var s = b[q];
      for (var c3 = q + 1; c3 < m; c3++) s -= A[q][c3] * x[c3];
      x[q] = s / A[q][q];
    }
    var u = new Float64Array(n);
    for (var k = 0; k < m; k++) u[free[k]] = x[k];
    return u;
  }

  /* Generic Euler-Bernoulli FEM.
     supports: array of x positions with vertical restraint (fixed rotation at x=0 if cantilever)
     loads: {w: full UDL, q, a, b: partial UDL, points: [{P, d}]}
  */
  function fem(L, EI, supports, loads, clampLeft, n) {
    n = n || 400;
    var xs = [], h = L / n;
    for (var i = 0; i <= n; i++) xs.push(L * i / n);
    // ensure supports, partial-load ends and point loads fall on nodes by snapping (grid is fine enough)
    var nd = 2 * (n + 1), K = [], F = new Float64Array(nd);
    for (var z = 0; z < nd; z++) K.push(new Float64Array(nd));
    var ke = [[12, 6 * h, -12, 6 * h], [6 * h, 4 * h * h, -6 * h, 2 * h * h], [-12, -6 * h, 12, -6 * h], [6 * h, 2 * h * h, -6 * h, 4 * h * h]];
    var wAt = function (xm) {
      var w = loads.w || 0;
      if (loads.q && loads.b > loads.a && xm >= loads.a && xm <= loads.b) w += loads.q;
      return w;
    };
    var feStore = [];
    for (var e = 0; e < n; e++) {
      var idx = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3];
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) K[idx[r]][idx[c]] += EI / (h * h * h) * ke[r][c];
      var wl = wAt((xs[e] + xs[e + 1]) / 2);
      var fe = [wl * h / 2, wl * h * h / 12, wl * h / 2, -wl * h * h / 12];
      feStore.push(fe);
      for (var j = 0; j < 4; j++) F[idx[j]] += fe[j];
    }
    (loads.points || []).forEach(function (pt) {
      if (!pt.P) return;
      // consistent nodal loads via Hermite shape functions so the point load need not sit on a node
      var dd = Math.max(0, Math.min(L, pt.d));
      var ee = Math.min(n - 1, Math.floor(dd / h));
      var xi = (dd - ee * h) / h;
      var N1 = 1 - 3 * xi * xi + 2 * xi * xi * xi, N2 = h * (xi - 2 * xi * xi + xi * xi * xi);
      var N3 = 3 * xi * xi - 2 * xi * xi * xi, N4 = h * (xi * xi * xi - xi * xi);
      F[2 * ee] += pt.P * N1; F[2 * ee + 1] += pt.P * N2; F[2 * ee + 2] += pt.P * N3; F[2 * ee + 3] += pt.P * N4;
    });
    var fixed = supports.map(function (s) { return 2 * Math.round(s / h); });
    if (clampLeft) fixed.push(1);
    var u = solve(K, F, fixed);
    var reactions = supports.map(function (s) {
      var dof = 2 * Math.round(s / h), rv = -F[dof];
      for (var c = 0; c < nd; c++) rv += K[dof][c] * u[c];
      return -rv;
    });
    var clampMoment = null;
    if (clampLeft) {
      var cm = -F[1];
      for (var c4 = 0; c4 < nd; c4++) cm += K[1][c4] * u[c4];
      clampMoment = cm;
    }
    // internal forces at nodes
    var xsO = [], M = [], V = [], D = [];
    for (var e2 = 0; e2 < n; e2++) {
      var id = [2 * e2, 2 * e2 + 1, 2 * e2 + 2, 2 * e2 + 3];
      var f = [];
      for (var r3 = 0; r3 < 4; r3++) {
        var s3 = 0;
        for (var c5 = 0; c5 < 4; c5++) s3 += EI / (h * h * h) * ke[r3][c5] * u[id[c5]];
        f.push(s3 - feStore[e2][r3]);
      }
      // left end of element: shear = f[0] (upward on left face positive...), moment
      if (e2 === 0) { xsO.push(xs[0]); V.push(-f[0]); M.push(f[1]); D.push(u[0]); }
      xsO.push(xs[e2 + 1]); V.push(f[2]); M.push(-f[3]); D.push(u[2 * (e2 + 1)]);
    }
    return { x: xsO, M: M, V: V, defl: D.map(function (d) { return d; }), reactions: reactions, clampMoment: clampMoment, n: n, h: h };
  }

  function summarize(res, sys) {
    var Mmax = 0, Mmin = 0, Vmax = 0, dmax = 0, xM = 0, xd = 0;
    for (var i = 0; i < res.x.length; i++) {
      if (res.M[i] > Mmax) { Mmax = res.M[i]; xM = res.x[i]; }
      if (res.M[i] < Mmin) Mmin = res.M[i];
      if (Math.abs(res.V[i]) > Vmax) Vmax = Math.abs(res.V[i]);
      if (res.defl[i] > dmax) { dmax = res.defl[i]; xd = res.x[i]; }
      if (-res.defl[i] > dmax) { dmax = -res.defl[i]; xd = res.x[i]; }
    }
    return { Mmax: Mmax, Mmin: Mmin, Vmax: Vmax, deflMax: dmax * kDef(sys), xM: xM, xd: xd };
  }

  function analyze(kind, p, sys) {
    var E = p.E, I = p.I; // E in MPa or ksi, I in mm^4 or in^4
    // EI in kN*m^2 (SI) or kip*ft^2 (US)
    var EI = sys === "US" ? E * I / 144 : E * I * 1e-9;
    var L = p.L, res, supports;
    if (kind === "simple") {
      supports = [0, L];
      res = fem(L, EI, supports, { w: p.w, q: p.q, a: p.a, b: p.b, points: [{ P: p.P, d: p.d }] }, false);
    } else if (kind === "cantilever") {
      supports = [0];
      res = fem(L, EI, supports, { w: p.w, points: [{ P: p.P, d: L }] }, true);
      // sign convention: sagging positive -> cantilever moments negative; report magnitudes
    } else if (kind === "twospan") {
      supports = [0, L, 2 * L];
      // element loads differ per span: handle by splitting w into partials
      res = fem(2 * L, EI, supports, { w: 0, q: 0 }, false, 400);
      // redo with per-span UDL using custom loader
      res = femSpans(L, EI, p.w1, p.w2);
    }
    var s = summarize(res, sys);
    s.reactions = res.reactions; s.clampMoment = res.clampMoment;
    s.x = res.x; s.M = res.M; s.V = res.V; s.defl = res.defl.map(function (d) { return d * kDef(sys); });
    return s;
  }

  function femSpans(L, EI, w1, w2) {
    var n = 400, Lt = 2 * L, h = Lt / n, nd = 2 * (n + 1);
    var K = [], F = new Float64Array(nd);
    for (var z = 0; z < nd; z++) K.push(new Float64Array(nd));
    var ke = [[12, 6 * h, -12, 6 * h], [6 * h, 4 * h * h, -6 * h, 2 * h * h], [-12, -6 * h, 12, -6 * h], [6 * h, 2 * h * h, -6 * h, 4 * h * h]];
    var fes = [];
    for (var e = 0; e < n; e++) {
      var idx = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3];
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) K[idx[r]][idx[c]] += EI / (h * h * h) * ke[r][c];
      var xm = Lt * (e + 0.5) / n, wl = xm <= L ? w1 : w2;
      var fe = [wl * h / 2, wl * h * h / 12, wl * h / 2, -wl * h * h / 12];
      fes.push(fe);
      for (var j = 0; j < 4; j++) F[idx[j]] += fe[j];
    }
    var u = solve(K, F, [0, 2 * (n / 2), 2 * n]);
    var reactions = [0, n / 2, n].map(function (nd2) {
      var dof = 2 * nd2, rv = -F[dof];
      for (var c = 0; c < nd; c++) rv += K[dof][c] * u[c];
      return -rv;
    });
    var xsO = [], M = [], V = [], D = [];
    for (var e2 = 0; e2 < n; e2++) {
      var id = [2 * e2, 2 * e2 + 1, 2 * e2 + 2, 2 * e2 + 3], f = [];
      for (var r3 = 0; r3 < 4; r3++) {
        var s3 = 0;
        for (var c5 = 0; c5 < 4; c5++) s3 += EI / (h * h * h) * ke[r3][c5] * u[id[c5]];
        f.push(s3 - fes[e2][r3]);
      }
      if (e2 === 0) { xsO.push(0); V.push(-f[0]); M.push(f[1]); D.push(u[0]); }
      xsO.push(Lt * (e2 + 1) / n); V.push(f[2]); M.push(-f[3]); D.push(u[2 * (e2 + 1)]);
    }
    return { x: xsO, M: M, V: V, defl: D, reactions: reactions, clampMoment: null };
  }

  var api = { analyze: analyze };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BeamEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
