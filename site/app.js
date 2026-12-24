(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var CHECKOUT_URL = ""; // set to the live checkout link (Polar / Payhip) once the store account exists
  var kindSel = $("kind"), sysSel = $("sys"), fields = $("fields");
  var state = {
    simple: { L: 6, w: 10, q: 0, a: 2, b: 4, P: 20, d: 3, E: 200000, I: 500000000 },
    cantilever: { L: 2.5, w: 8, P: 5, E: 200000, I: 80000000 },
    twospan: { L: 5, w1: 12, w2: 12, E: 200000, I: 400000000 }
  };
  var usDefaults = {
    simple: { L: 20, w: 1, q: 0, a: 5, b: 10, P: 5, d: 10, E: 29000, I: 300 },
    cantilever: { L: 8, w: 0.5, P: 2, E: 29000, I: 100 },
    twospan: { L: 16, w1: 1.2, w2: 1.2, E: 29000, I: 500 }
  };
  var currentSys = "SI";

  function units(sys) {
    return sys === "US"
      ? { F: "kip", L: "ft", W: "kip/ft", M: "kip-ft", E: "ksi", I: "in^4", d: "in" }
      : { F: "kN", L: "m", W: "kN/m", M: "kN-m", E: "MPa", I: "mm^4", d: "mm" };
  }
  var LABELS = {
    L: ["Span L (each span for two-span)", "L"], w: ["Uniform load w over whole length", "W"],
    q: ["Partial uniform load q (0 = none)", "W"], a: ["Partial load start a", "L"], b: ["Partial load end b", "L"],
    P: ["Point load P", "F"], d: ["Point load position d from left", "L"], E: ["Modulus of elasticity E", "E"],
    I: ["Second moment of area I", "I"], w1: ["Uniform load on span 1, w1", "W"], w2: ["Uniform load on span 2, w2", "W"]
  };
  var ORDER = { simple: ["L", "w", "q", "a", "b", "P", "d", "E", "I"], cantilever: ["L", "w", "P", "E", "I"], twospan: ["L", "w1", "w2", "E", "I"] };

  function renderFields() {
    var kind = kindSel.value, sys = sysSel.value, u = units(sys), s = state[kind];
    fields.innerHTML = "";
    ORDER[kind].forEach(function (k) {
      var lab = document.createElement("label");
      lab.innerHTML = LABELS[k][0] + ' <span class="unit">(' + u[LABELS[k][1]] + ")</span>";
      var inp = document.createElement("input");
      inp.type = "number"; inp.step = "any"; inp.id = "f_" + k; inp.value = s[k];
      inp.addEventListener("input", function () { s[k] = parseFloat(inp.value); compute(); });
      lab.appendChild(inp); fields.appendChild(lab);
      if (kind === "cantilever" && k === "P") lab.childNodes[0].textContent = "Point load P at free end ";
      if (kind === "cantilever" && k === "L") lab.childNodes[0].textContent = "Cantilever length L ";
    });
  }

  function fmt(v, n) {
    if (!isFinite(v)) return "-";
    var a = Math.abs(v);
    if (a !== 0 && (a < 0.001 || a >= 1e7)) return v.toExponential(3);
    return v.toLocaleString("en-US", { maximumFractionDigits: n == null ? 2 : n });
  }

  function validate(kind, s) {
    var msgs = [];
    if (!(s.L > 0)) msgs.push("Span L must be greater than zero.");
    if (!(s.E > 0) || !(s.I > 0)) msgs.push("E and I must be greater than zero.");
    if (kind === "simple") {
      if (s.q && (s.a < 0 || s.b > s.L || s.b < s.a)) msgs.push("Partial load must satisfy 0 ≤ a ≤ b ≤ L.");
      if (s.P && (s.d < 0 || s.d > s.L)) msgs.push("Point load position d must be between 0 and L.");
    }
    return msgs;
  }

  function compute() {
    var kind = kindSel.value, sys = sysSel.value, s = state[kind], u = units(sys);
    var msgs = validate(kind, s), warn = $("warn");
    if (msgs.length) { warn.hidden = false; warn.textContent = msgs.join(" "); return; }
    warn.hidden = true;
    var p = {};
    Object.keys(s).forEach(function (k) { p[k] = isFinite(s[k]) ? s[k] : 0; });
    var r = BeamEngine.analyze(kind, p, sys);
    var total = kind === "twospan" ? 2 * s.L : s.L;
    var kpis = [];
    var names = kind === "twospan" ? ["Ra", "Rb", "Rc"] : kind === "simple" ? ["Ra (left)", "Rb (right)"] : ["Fixed-end reaction"];
    r.reactions.forEach(function (R, i) { kpis.push([names[i], R, u.F]); });
    if (kind === "cantilever") kpis.push(["Fixed-end moment", -Math.abs(r.clampMoment), u.M]);
    var mScale = Math.max(Math.abs(r.Mmax), Math.abs(r.Mmin), 1e-12);
    if (r.Mmax > 1e-6 * mScale || r.Mmin >= -1e-6 * mScale) kpis.push(["Max sagging moment", Math.abs(r.Mmax) < 1e-6 * mScale ? 0 : r.Mmax, u.M]);
    if (r.Mmin < -1e-9) kpis.push(["Max hogging moment", r.Mmin, u.M]);
    kpis.push(["Max shear |V|", r.Vmax, u.F]);
    kpis.push(["Max deflection", r.deflMax, u.d]);
    var Lt = kind === "cantilever" ? s.L : s.L;
    var ratio = r.deflMax > 1e-12 ? Lt * (sys === "US" ? 12 : 1000) / r.deflMax : Infinity;
    kpis.push([kind === "cantilever" ? "L / tip deflection" : "Span / deflection", ratio, ratio === Infinity ? "" : ""]);
    $("cards").innerHTML = kpis.map(function (k) {
      var v = k[0].indexOf("/") >= 0 ? (isFinite(k[1]) ? "L/" + fmt(k[1], 0) : "-") : fmt(k[1], k[0].indexOf("deflection") >= 0 ? 3 : 2);
      return '<div class="kpi"><div class="l">' + k[0] + '</div><div><span class="v">' + v + '</span><span class="u">' + k[2] + "</span></div></div>";
    }).join("");
    drawLoad(kind, s, u, total);
    plot($("dShear"), r.x, r.V, "#0f766e", u.F, false);
    plot($("dMoment"), r.x, r.M, "#b45309", u.M, true);
    plot($("dDefl"), r.x, r.defl, "#6d28d9", u.d, true);
  }

  function svgEl(name, attrs, text) {
    var e = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }

  function plot(svg, xs, ys, color, unit, flipDown) {
    svg.innerHTML = "";
    var W = 640, H = 190, ml = 62, mr = 20, mt = 16, mb = 30;
    var xmin = xs[0], xmax = xs[xs.length - 1];
    var ymin = Math.min.apply(null, ys.concat([0])), ymax = Math.max.apply(null, ys.concat([0]));
    if (ymax - ymin < 1e-12) { ymax = 1; ymin = -1; }
    var pad = (ymax - ymin) * 0.12; ymax += pad; ymin -= pad;
    var X = function (x) { return ml + (x - xmin) / (xmax - xmin) * (W - ml - mr); };
    var Y = function (y) { var t = (y - ymin) / (ymax - ymin); return flipDown ? mt + t * (H - mt - mb) : H - mb - t * (H - mt - mb); };
    // grid & y ticks
    for (var i = 0; i <= 4; i++) {
      var yv = ymin + (ymax - ymin) * i / 4, yy = Y(yv);
      svg.appendChild(svgEl("line", { x1: ml, x2: W - mr, y1: yy, y2: yy, stroke: "#e5ebf2" }));
      svg.appendChild(svgEl("text", { x: ml - 6, y: yy + 4, "text-anchor": "end", "font-size": 11, fill: "#5b6775" }, fmt(Math.abs(yv) < 1e-6 * Math.max(Math.abs(ymax), Math.abs(ymin)) ? 0 : yv, 2)));
    }
    for (var j = 0; j <= 4; j++) {
      var xv = xmin + (xmax - xmin) * j / 4;
      svg.appendChild(svgEl("text", { x: X(xv), y: H - 10, "text-anchor": "middle", "font-size": 11, fill: "#5b6775" }, fmt(xv, 2)));
    }
    var y0 = Y(0);
    var d = "M" + X(xs[0]) + "," + y0;
    for (var k = 0; k < xs.length; k++) d += " L" + X(xs[k]).toFixed(1) + "," + Y(ys[k]).toFixed(1);
    d += " L" + X(xs[xs.length - 1]) + "," + y0 + " Z";
    svg.appendChild(svgEl("path", { d: d, fill: color, "fill-opacity": 0.16, stroke: "none" }));
    var dl = "M" + X(xs[0]).toFixed(1) + "," + Y(ys[0]).toFixed(1);
    for (var k2 = 1; k2 < xs.length; k2++) dl += " L" + X(xs[k2]).toFixed(1) + "," + Y(ys[k2]).toFixed(1);
    svg.appendChild(svgEl("path", { d: dl, fill: "none", stroke: color, "stroke-width": 2 }));
    svg.appendChild(svgEl("line", { x1: ml, x2: W - mr, y1: y0, y2: y0, stroke: "#334155", "stroke-width": 1.4 }));
    svg.appendChild(svgEl("text", { x: 8, y: 14, "font-size": 11, fill: "#5b6775" }, unit));
    // annotate extremes
    var imax = 0, imin = 0;
    ys.forEach(function (v, i) { if (v > ys[imax]) imax = i; if (v < ys[imin]) imin = i; });
    [imax, imin].forEach(function (ix) {
      if (Math.abs(ys[ix]) < 1e-9) return;
      svg.appendChild(svgEl("circle", { cx: X(xs[ix]), cy: Y(ys[ix]), r: 3, fill: color }));
      var nearRight = X(xs[ix]) > W - mr - 50, nearLeft = X(xs[ix]) < ml + 30;
      svg.appendChild(svgEl("text", { x: nearRight ? X(xs[ix]) - 6 : X(xs[ix]) + 6, y: Y(ys[ix]) + (flipDown ? -7 : 13), "text-anchor": nearRight ? "end" : "start", "font-size": 11, fill: color, "font-weight": 700 }, fmt(ys[ix], 2)));
    });
  }

  function drawLoad(kind, s, u, total) {
    var svg = $("dLoad"); svg.innerHTML = "";
    var W = 640, ml = 62, mr = 20, yb = 105;
    var X = function (x) { return ml + x / total * (W - ml - mr); };
    svg.appendChild(svgEl("rect", { x: X(0), y: yb - 5, width: X(total) - X(0), height: 10, fill: "#94a3b8", rx: 2 }));
    function tri(x, fixed) {
      if (fixed) { svg.appendChild(svgEl("line", { x1: X(x), x2: X(x), y1: yb - 22, y2: yb + 26, stroke: "#1f3a5f", "stroke-width": 4 })); return; }
      svg.appendChild(svgEl("polygon", { points: X(x) + "," + (yb + 5) + " " + (X(x) - 11) + "," + (yb + 24) + " " + (X(x) + 11) + "," + (yb + 24), fill: "#1f3a5f" }));
    }
    function udl(x1, x2, label) {
      if (x2 <= x1) return;
      var top = 52;
      svg.appendChild(svgEl("rect", { x: X(x1), y: top, width: X(x2) - X(x1), height: yb - 8 - top, fill: "#2e5984", "fill-opacity": 0.12, stroke: "#2e5984" }));
      var n = Math.max(2, Math.round((X(x2) - X(x1)) / 28));
      for (var i = 0; i <= n; i++) {
        var xx = X(x1) + (X(x2) - X(x1)) * i / n;
        svg.appendChild(svgEl("line", { x1: xx, x2: xx, y1: top, y2: yb - 10, stroke: "#2e5984" }));
        svg.appendChild(svgEl("polygon", { points: xx + "," + (yb - 6) + " " + (xx - 3.5) + "," + (yb - 13) + " " + (xx + 3.5) + "," + (yb - 13), fill: "#2e5984" }));
      }
      svg.appendChild(svgEl("text", { x: (X(x1) + X(x2)) / 2, y: top - 6, "text-anchor": "middle", "font-size": 12, fill: "#2e5984", "font-weight": 700 }, label));
    }
    function point(x, label) {
      var xx = X(x);
      svg.appendChild(svgEl("line", { x1: xx, x2: xx, y1: 17, y2: yb - 10, stroke: "#b91c1c", "stroke-width": 2.5 }));
      svg.appendChild(svgEl("polygon", { points: xx + "," + (yb - 5) + " " + (xx - 5) + "," + (yb - 15) + " " + (xx + 5) + "," + (yb - 15), fill: "#b91c1c" }));
      svg.appendChild(svgEl("text", { x: xx, y: 12, "text-anchor": "middle", "font-size": 12, fill: "#b91c1c", "font-weight": 700 }, label));
    }
    if (kind === "simple") {
      tri(0); tri(s.L);
      if (s.w) udl(0, s.L, "w = " + fmt(s.w) + " " + u.W);
      if (s.q && s.b > s.a) udl(s.a, s.b, "q = " + fmt(s.q) + " " + u.W);
      if (s.P) point(s.d, "P = " + fmt(s.P) + " " + u.F);
    } else if (kind === "cantilever") {
      tri(0, true);
      if (s.w) udl(0, s.L, "w = " + fmt(s.w) + " " + u.W);
      if (s.P) point(s.L, "P = " + fmt(s.P) + " " + u.F);
    } else {
      tri(0); tri(s.L); tri(2 * s.L);
      if (s.w1) udl(0, s.L, "w1 = " + fmt(s.w1) + " " + u.W);
      if (s.w2) udl(s.L, 2 * s.L, "w2 = " + fmt(s.w2) + " " + u.W);
    }
    svg.appendChild(svgEl("text", { x: X(total), y: yb + 40, "text-anchor": "end", "font-size": 11, fill: "#5b6775" }, "length " + fmt(total) + " " + u.L));
  }

  kindSel.addEventListener("change", function () { renderFields(); compute(); });
  sysSel.addEventListener("change", function () {
    var ns = sysSel.value;
    if (ns !== currentSys) {
      ["simple", "cantilever", "twospan"].forEach(function (k) { state[k] = JSON.parse(JSON.stringify((ns === "US" ? usDefaults : null) && ns === "US" ? usDefaults[k] : siDefaults[k])); });
      currentSys = ns;
    }
    renderFields(); compute();
  });
  var siDefaults = JSON.parse(JSON.stringify(state));
  if (CHECKOUT_URL) { $("buyBtn").href = CHECKOUT_URL; $("buyNote").textContent = "Secure checkout. Instant download after purchase."; }
  renderFields(); compute();
  window.__bqcCompute = compute;
})();
