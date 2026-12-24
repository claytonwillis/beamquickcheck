/* BeamQuickCheck v1.2: Column Buckling Calculator UI (uses sections.js + column.js). */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var CHECKOUT_URL = "https://payhip.com/b/hG8ZF";
  var SVGNS = "http://www.w3.org/2000/svg";
  var sys = "SI";
  var sec = { src: "library", name: "W310x60", shape: "rect", dims: { SI: { b: 140, h: 140, d: 303, bf: 203, tw: 7.5, tf: 13.1, t: 8 }, US: { b: 5.5, h: 5.5, d: 11.93, bf: 7.99, tw: 0.295, tf: 0.516, t: 0.315 } } };
  var vals = { SI: { L: 4, P: 800, E: 200000 }, US: { L: 14, P: 100, E: 29000 } };
  var fyChoice = { SI: "350", US: "50" };
  var fyCustom = { SI: 350, US: 50 };
  var Kcustom = 1.0;
  var last = null;

  var FY_OPTS = { SI: [["300", "300 MPa (CSA G40.21 300W)"], ["345", "345 MPa (ASTM A992 / A572 Gr. 50)"], ["350", "350 MPa (CSA G40.21 350W)"]],
                  US: [["36", "36 ksi (ASTM A36)"], ["50", "50 ksi (ASTM A992 / A572 Gr. 50)"]] };
  var SHAPE_DIMS = { rect: [["b", "Width b"], ["h", "Depth h"]], ibeam: [["d", "Depth d"], ["bf", "Flange width bf"], ["tw", "Web thickness tw"], ["tf", "Flange thickness tf"]],
                     box: [["b", "Width b"], ["h", "Height h"], ["t", "Wall thickness t"]], circle: [["d", "Diameter d"]] };

  function fmt(v, n) {
    if (v == null || !isFinite(v)) return v === Infinity ? "∞" : "-";
    var a = Math.abs(v);
    if (a !== 0 && a < 0.001) return v.toExponential(3);
    return v.toLocaleString("en-US", { maximumFractionDigits: n == null ? 2 : n });
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function round(v, n) { var f = Math.pow(10, n); return Math.round(v * f) / f; }
  function U() {
    return sys === "US"
      ? { F: "kip", L: "ft", len: "in", A: "in&sup2;", I: "in&#8308;", S: "in&sup3;", E: "ksi" }
      : { F: "kN", L: "m", len: "mm", A: "mm&sup2;", I: "mm&#8308;", S: "mm&sup3;", E: "MPa" };
  }
  function svgEl(name, attrs, text) {
    var e = document.createElementNS(SVGNS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function badge(pass, txt) { return '<span class="badge ' + (pass ? "pass" : "fail") + '">' + (txt || (pass ? "PASS" : "FAIL")) + '</span>'; }

  // ---------- section selection ----------
  function fillSectionList() {
    var sel = $("colSec"); sel.innerHTML = "";
    var all = SectionData.list(sys);
    [["SI", "CISC / SI W-shapes"], ["US", "AISC / US W-shapes"]].forEach(function (g) {
      var og = document.createElement("optgroup"); og.label = g[1];
      all.filter(function (x) { return x.family === "steel" && x.group === g[0]; }).forEach(function (x) { og.appendChild(new Option(x.name, x.name)); });
      sel.appendChild(og);
    });
    var ow = document.createElement("optgroup"); ow.label = "Lumber & LVL";
    all.filter(function (x) { return x.family === "wood"; }).forEach(function (x) { ow.appendChild(new Option(x.name, x.name)); });
    sel.appendChild(ow);
    if (SectionData.find(sec.name, sys)) sel.value = sec.name;
  }
  function renderCustomDims() {
    var box = $("custDims"); box.innerHTML = "";
    SHAPE_DIMS[sec.shape].forEach(function (dd) {
      var lab = document.createElement("label");
      lab.innerHTML = dd[1] + ' <span class="unit">(' + U().len + ")</span>";
      var inp = document.createElement("input");
      inp.type = "number"; inp.step = "any"; inp.id = "cd_" + dd[0]; inp.value = sec.dims[sys][dd[0]];
      inp.addEventListener("input", function () { sec.dims[sys][dd[0]] = parseFloat(inp.value); compute(); });
      lab.appendChild(inp); box.appendChild(lab);
    });
  }
  function currentSection() {
    if (sec.src === "library") {
      var x = SectionData.find(sec.name, sys);
      if (!x) return null;
      return { name: x.name, family: x.family, A: x.A, Ix: x.Ix, Iy: x.Iy, rx: x.rx, ry: x.ry, E: x.E, lib: x };
    }
    var c = ColumnEngine.calcCustomSection(sec.shape, sec.dims[sys]);
    if (!c.valid) return { error: c.error };
    var names = { rect: "Custom rectangle", ibeam: "Custom I-beam", box: "Custom hollow box", circle: "Custom solid circle" };
    return { name: names[sec.shape], family: "custom", A: c.A, Ix: c.Ix, Iy: c.Iy, rx: c.rx, ry: c.ry, custom: c };
  }
  function showSectionInfo(s) {
    var box = $("colSecInfo"), u = U();
    if (!s) { box.innerHTML = ""; return; }
    if (s.error) { box.innerHTML = '<p class="warn" style="display:block">' + esc(s.error) + "</p>"; return; }
    var rows = [["Area A", s.A, u.A], ["Ix (strong)", s.Ix, u.I], ["Iy (weak)", s.Iy, u.I], ["rx (strong)", s.rx, u.len], ["ry (weak)", s.ry, u.len]];
    box.innerHTML = '<div class="sec-name">' + esc(s.name) + '</div><table>' + rows.map(function (r) {
      return "<tr><td>" + r[0] + "</td><td>" + fmt(r[1], sys === "US" ? 3 : 2) + "</td><td>" + r[2] + "</td></tr>";
    }).join("") + "</table>" + (s.family === "steel" ? '<p class="hint">A, Ix: published CISC/AISC values. Iy, rx, ry: computed from d, bf, tw, tf.</p>' : s.family === "wood" ? '<p class="hint">Dressed size; properties computed exactly. Wood: use the Euler check (or enter the design values you need).</p>' : "");
  }

  function fillFy() {
    var sel = $("colFy"); sel.innerHTML = "";
    FY_OPTS[sys].forEach(function (o) { sel.appendChild(new Option(o[1], o[0])); });
    sel.appendChild(new Option("Custom Fy", "custom"));
    sel.value = fyChoice[sys];
    $("colFyCustom").value = fyCustom[sys];
    $("colFyCustomLab").hidden = sel.value !== "custom";
  }
  function fyValue() { return $("colFy").value === "custom" ? parseFloat($("colFyCustom").value) : parseFloat($("colFy").value); }

  function Kvalue() { var v = $("colK").value; return v === "custom" ? parseFloat($("colKcustom").value) : parseFloat(v); }

  function setUnitsLabels() {
    var u = U();
    $("colLUnit").textContent = "(" + u.L + ")";
    $("colPUnit").textContent = "(" + u.F + ")";
    $("colEUnit").textContent = "(" + u.E + ")";
    $("colL").value = vals[sys].L; $("colP").value = vals[sys].P; $("colE").value = vals[sys].E;
  }

  // ---------- compute ----------
  function compute() {
    var u = U(), code = $("colCode").value, axis = $("colAxis").value;
    var s = currentSection();
    showSectionInfo(s);
    var warn = $("colWarn");
    $("colFy").disabled = code === "EULER";
    $("colFyCustomLab").hidden = !(code !== "EULER" && $("colFy").value === "custom");
    $("colKcustomLab").hidden = $("colK").value !== "custom";
    if (!s || s.error) {
      warn.hidden = false; warn.textContent = s ? s.error : "Section not found.";
      $("colCards").innerHTML = ""; $("colTable").innerHTML = ""; last = null; drawCurve(null); renderPrint(null, null); return;
    }
    var r = axis === "strong" ? s.rx : s.ry;
    var inp = { code: code, P: vals[sys].P, L: vals[sys].L, K: Kvalue(), A: s.A, r: r, E: vals[sys].E, Fy: fyValue() };
    var res = ColumnEngine.solveColumn(inp, sys);
    if (!res.valid) {
      warn.hidden = false; warn.textContent = res.errors.join(" ");
      $("colCards").innerHTML = ""; $("colTable").innerHTML = ""; last = null; drawCurve(null); renderPrint(null, null); return;
    }
    warn.hidden = true;
    last = { res: res, sec: s, axis: axis, inp: inp };
    var su = res.stressUnit;
    var cards = [];
    cards.push('<div class="kpi" id="kpiKLr"><div class="l">Slenderness KL/r</div><div><span class="v">' + fmt(res.KLr, 1) + '</span></div><div class="kpi-sub">limit 200: ' + badge(res.slendernessPass, res.slendernessPass ? "OK ≤ 200" : "> 200") + "</div></div>");
    cards.push('<div class="kpi" id="kpiPe"><div class="l">Euler buckling load Pe</div><div><span class="v">' + fmt(res.Pe, 1) + '</span><span class="u">' + u.F + '</span></div><div class="kpi-sub">Fe = ' + fmt(res.Fe, 1) + " " + su + "</div></div>");
    cards.push('<div class="kpi" id="kpiCap"><div class="l">Design capacity ' + (code === "ASD" ? "(allowable)" : code === "EULER" ? "(Euler)" : "(factored)") + '</div><div><span class="v">' + fmt(res.cap, 1) + '</span><span class="u">' + u.F + '</span></div><div class="kpi-sub">Fcr = ' + fmt(res.Fcr, 1) + " " + su + "</div></div>");
    cards.push('<div class="kpi" id="kpiUtil"><div class="l">Utilization P / capacity</div><div><span class="v">' + fmt(res.util * 100, 1) + '%</span></div><div class="kpi-sub">' + badge(res.allPass) + (res.strengthPass && !res.allPass ? " slenderness" : "") + "</div></div>");
    $("colCards").innerHTML = cards.join("");

    var rows = [];
    rows.push(["Section", esc(s.name) + " &middot; " + (axis === "strong" ? "strong axis (rx)" : "weak axis (ry)"), ""]);
    rows.push(["Area A", fmt(s.A, sys === "US" ? 3 : 0), sys === "US" ? "in²" : "mm²"]);
    rows.push(["Radius of gyration r", fmt(r, sys === "US" ? 3 : 2), sys === "US" ? "in" : "mm"]);
    rows.push(["Effective length KL", fmt(res.K * res.L_u, sys === "US" ? 2 : 0) + "  (K = " + fmt(res.K, 2) + ")", sys === "US" ? "in" : "mm"]);
    rows.push(["Slenderness KL/r", fmt(res.KLr, 2), res.slendernessPass ? "≤ 200 OK" : "> 200 exceeds limit"]);
    rows.push(["Euler stress Fe = π²E/(KL/r)²", fmt(res.Fe, 2), su]);
    rows.push(["Euler load Pe = Fe·A", fmt(res.Pe, 2), u.F]);
    if (code === "CSA") {
      rows.push(["Non-dimensional slenderness λ", fmt(res.lambda, 3), "n = 1.34"]);
      rows.push(["Nominal stress Cr/A", fmt(res.Fcr_nom, 2), su]);
      rows.push(["Factored stress Fcr = 0.90 × ...", fmt(res.Fcr, 2), su]);
    } else if (code === "LRFD" || code === "ASD") {
      rows.push(["Limit 4.71√(E/Fy)", fmt(res.lim, 2), res.regime === "inelastic" ? "KL/r ≤ limit: inelastic" : "KL/r > limit: elastic"]);
      rows.push(["Nominal stress Fcr", fmt(res.Fcr_nom, 2), su]);
      rows.push([code === "LRFD" ? "Design stress φFcr (φ = 0.90)" : "Allowable stress Fcr/Ω (Ω = 1.67)", fmt(res.Fcr, 2), su]);
    } else {
      rows.push(["Euler stress (no code factors)", fmt(res.Fcr, 2), su]);
    }
    rows.push(["Capacity", fmt(res.cap, 2), u.F]);
    rows.push(["Axial load P", fmt(res.P, 2), u.F]);
    rows.push(["Utilization", fmt(res.util * 100, 1) + "%", res.strengthPass ? "PASS" : "FAIL"]);
    $("colTable").innerHTML = "<thead><tr><th>Item</th><th>Value</th><th>Unit / note</th></tr></thead><tbody>" + rows.map(function (rw) {
      return "<tr><td>" + rw[0] + "</td><td>" + rw[1] + "</td><td>" + rw[2] + "</td></tr>";
    }).join("") + "</tbody>";
    var note = $("colNote");
    note.innerHTML = "<strong>Overall:</strong> " + badge(res.allPass) + " " + (res.allPass ? "Axial compression check satisfied" : "Check not satisfied") +
      " &middot; " + esc(res.label) + (code === "EULER" ? ". " + esc(res.note) : "") +
      (code !== "EULER" && !res.slendernessPass ? " KL/r exceeds 200 (CSA S16 Cl. 10.4.2.1 / AISC recommended limit for compression members)." : "");
    drawCurve(last);
    renderPrint(last);
    window.__bqcColumn = last;
  }

  function drawCurve(st) {
    var svg = $("bucklingCurve"); svg.innerHTML = "";
    if (!st) return;
    var res = st.res, u = U();
    var pts = ColumnEngine.curvePoints(st.inp, sys);
    var W = 640, H = 340, ml = 64, mr = 18, mt = 34, mb = 46;
    var xmax = Math.max(250, Math.ceil(res.KLr / 10) * 10 + 10);
    var ymax = 0;
    pts.forEach(function (p) { if (p.klr >= 10) ymax = Math.max(ymax, p.fCode); });
    ymax = Math.max(ymax, res.Fcr) * 1.15;
    if (!(ymax > 0)) ymax = 1;
    var X = function (k) { return ml + k / xmax * (W - ml - mr); };
    var Y = function (f) { return H - mb - Math.min(f, ymax) / ymax * (H - mt - mb); };
    // grid
    for (var i = 0; i <= 5; i++) {
      var fv = ymax * i / 5, yy = Y(fv);
      svg.appendChild(svgEl("line", { x1: ml, x2: W - mr, y1: yy, y2: yy, stroke: "#e5ebf2" }));
      svg.appendChild(svgEl("text", { x: ml - 6, y: yy + 4, "text-anchor": "end", "font-size": 11, fill: "#5b6775" }, fmt(fv, fv < 10 ? 1 : 0)));
    }
    for (var k = 0; k <= xmax; k += 50) {
      svg.appendChild(svgEl("text", { x: X(k), y: H - mb + 18, "text-anchor": "middle", "font-size": 11, fill: "#5b6775" }, String(k)));
    }
    svg.appendChild(svgEl("line", { x1: ml, x2: W - mr, y1: H - mb, y2: H - mb, stroke: "#334155", "stroke-width": 1.4 }));
    svg.appendChild(svgEl("line", { x1: ml, x2: ml, y1: mt, y2: H - mb, stroke: "#334155", "stroke-width": 1.4 }));
    svg.appendChild(svgEl("text", { x: (ml + W - mr) / 2, y: H - 8, "text-anchor": "middle", "font-size": 12, fill: "#334155" }, "Slenderness KL/r"));
    svg.appendChild(svgEl("text", { x: 8, y: 16, "font-size": 11, fill: "#5b6775" }, "Stress (" + res.stressUnit + ")"));
    // slenderness limit 200
    if (200 <= xmax) {
      svg.appendChild(svgEl("line", { x1: X(200), x2: X(200), y1: mt, y2: H - mb, stroke: "#94a3b8", "stroke-dasharray": "3 4" }));
      svg.appendChild(svgEl("text", { x: X(200) - 4, y: H - mb - 6, "text-anchor": "end", "font-size": 10, fill: "#64748b" }, "KL/r = 200"));
    }
    function path(key, color, dash, cls) {
      var d = "", started = false;
      pts.forEach(function (p) {
        if (p.klr < 10 || p.klr > xmax) return;
        var x = X(p.klr), y = Y(p[key]);
        if (p[key] > ymax && !started) return;
        d += (started ? " L" : "M") + x.toFixed(1) + "," + y.toFixed(1); started = true;
      });
      var a = { d: d, fill: "none", stroke: color, "stroke-width": 2.2, "class": cls };
      if (dash) a["stroke-dasharray"] = dash;
      svg.appendChild(svgEl("path", a));
    }
    path("fEuler", "#b45309", "6 4", "curve-euler");
    path("fCode", "#1f3a5f", null, "curve-code");
    // operating point
    var ox = X(res.KLr), oy = Y(res.Fcr);
    svg.appendChild(svgEl("line", { x1: ox, x2: ox, y1: oy, y2: H - mb, stroke: "#6d28d9", "stroke-dasharray": "2 3", "class": "op-guide" }));
    svg.appendChild(svgEl("circle", { cx: ox, cy: oy, r: 6, fill: res.allPass ? "#16a34a" : "#dc2626", stroke: "#fff", "stroke-width": 2, "class": "op-marker" }));
    var lab = "KL/r = " + fmt(res.KLr, 1) + ", Fcr = " + fmt(res.Fcr, 1);
    var right = ox > W - mr - 150;
    svg.appendChild(svgEl("text", { x: right ? ox - 10 : ox + 10, y: Math.max(mt + 12, oy - 10), "text-anchor": right ? "end" : "start", "font-size": 11, fill: "#6d28d9", "font-weight": 700 }, lab));
    // legend
    var lx = ml + 12, ly = mt - 16;
    svg.appendChild(svgEl("line", { x1: lx, x2: lx + 26, y1: ly, y2: ly, stroke: "#1f3a5f", "stroke-width": 2.2 }));
    svg.appendChild(svgEl("text", { x: lx + 32, y: ly + 4, "font-size": 11, fill: "#1f3a5f" }, "Code curve (" + (res.code === "EULER" ? "Euler" : res.code === "CSA" ? "CSA S16" : "AISC " + res.code) + ", design stress)"));
    svg.appendChild(svgEl("line", { x1: lx + 250, x2: lx + 276, y1: ly, y2: ly, stroke: "#b45309", "stroke-width": 2.2, "stroke-dasharray": "6 4" }));
    svg.appendChild(svgEl("text", { x: lx + 282, y: ly + 4, "font-size": 11, fill: "#b45309" }, "Euler hyperbola Fe"));
    svg.setAttribute("data-points", String(pts.length));
  }

  function renderPrint(st) {
    var el = $("printHead"); if (!el) return;
    var t = new Date();
    var hd = [["Project", $("hProject").value], ["Column ID", $("hBeam").value], ["Designer", $("hDesigner").value], ["Date", $("hDate").value || t.toLocaleDateString("en-CA")]];
    el.innerHTML = '<div class="ph-brand">BeamQuickCheck &middot; Column Buckling Calculation Sheet</div><table><tr>' + hd.map(function (h) { return "<th>" + h[0] + "</th>"; }).join("") + "</tr><tr>" +
      hd.map(function (h) { return "<td>" + (h[1] ? esc(h[1]) : "&mdash;") + "</td>"; }).join("") + "</tr></table>";
    if (!st) { $("printInputs").innerHTML = ""; return; }
    var u = U(), res = st.res;
    var items = [["Code", res.label, ""], ["Units", sys === "US" ? "US (kip, ft, ksi, in)" : "SI (kN, m, MPa, mm)", ""], ["Section", st.sec.name, ""],
      ["Buckling axis", st.axis === "strong" ? "Strong (rx)" : "Weak (ry)", ""], ["Unbraced length L", fmt(res.L, 4), u.L], ["Effective length factor K", fmt(res.K, 2), ""],
      ["Axial compression P", fmt(res.P, 4), u.F], ["E", fmt(res.E, 0), u.E]];
    if (res.code !== "EULER") items.push(["Fy", fmt(res.Fy, 1), u.E]);
    $("printInputs").innerHTML = '<h3>Input summary</h3><table class="pi-table">' + items.map(function (it) { return "<tr><td>" + esc(it[0]) + "</td><td>" + it[1] + "</td><td>" + it[2] + "</td></tr>"; }).join("") + "</table>";
  }

  // ---------- events ----------
  function syncSourceUI() {
    $("libSecLab").hidden = sec.src !== "library";
    $("custShapeLab").hidden = sec.src !== "custom";
    $("custDims").hidden = sec.src !== "custom";
  }
  $("colSys").addEventListener("change", function () {
    var ns = $("colSys").value === "US" ? "US" : "SI";
    sys = ns; setUnitsLabels(); fillSectionList(); renderCustomDims(); fillFy(); compute();
  });
  $("colSrc").addEventListener("change", function () { sec.src = $("colSrc").value; syncSourceUI(); compute(); });
  $("colSec").addEventListener("change", function () {
    sec.name = $("colSec").value;
    var x = SectionData.find(sec.name, sys);
    if (x) vals[sys].E = x.E;
    $("colE").value = vals[sys].E;
    compute();
  });
  $("custShape").addEventListener("change", function () { sec.shape = $("custShape").value; renderCustomDims(); compute(); });
  ["colCode", "colAxis", "colK"].forEach(function (id) { $(id).addEventListener("change", compute); });
  $("colKcustom").addEventListener("input", function () { Kcustom = parseFloat($("colKcustom").value); compute(); });
  $("colFy").addEventListener("change", function () { fyChoice[sys] = $("colFy").value; compute(); });
  $("colFyCustom").addEventListener("input", function () { fyCustom[sys] = parseFloat($("colFyCustom").value); compute(); });
  [["colL", "L"], ["colP", "P"], ["colE", "E"]].forEach(function (pr) {
    $(pr[0]).addEventListener("input", function () { vals[sys][pr[1]] = parseFloat($(pr[0]).value); compute(); });
  });
  ["hProject", "hBeam", "hDesigner", "hDate"].forEach(function (id) { $(id).addEventListener("input", function () { renderPrint(last); }); });
  $("printBtn").addEventListener("click", function () { compute(); window.print(); });
  window.addEventListener("beforeprint", function () { compute(); });
  (function () { var d = new Date(); $("hDate").value = d.toLocaleDateString("en-CA"); })();
  var ph = document.createElement("div"); ph.id = "printHead"; ph.className = "print-head";
  var calc = $("calculator"); calc.insertBefore(ph, calc.firstChild);

  // deep links: ?section=<name>&units=<SI|US>
  (function () {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var qu = (q.get("units") || "").toUpperCase();
    if (qu === "SI" || qu === "US") { sys = qu; $("colSys").value = qu; }
    var qs = q.get("section");
    if (qs) {
      var all = SectionData.list(sys), hit = null;
      for (var i = 0; i < all.length; i++) if (all[i].name === qs || all[i].name.toLowerCase() === qs.toLowerCase()) hit = all[i];
      if (hit) {
        sec.src = "library"; sec.name = hit.name; $("colSrc").value = "library";
        vals.SI.E = SectionData.find(hit.name, "SI").E; vals.US.E = SectionData.find(hit.name, "US").E;
        if (hit.family === "wood") $("colCode").value = "EULER";
        else $("colCode").value = sys === "US" ? "LRFD" : "CSA";
      }
    }
  })();
  setUnitsLabels(); fillSectionList(); renderCustomDims(); fillFy(); syncSourceUI();
  if (CHECKOUT_URL) { var b = $("buyBtn"); if (b) { b.href = CHECKOUT_URL; b.target = "_blank"; b.rel = "noopener"; } }
  compute();
  window.__bqcColumnCompute = compute;
})();
