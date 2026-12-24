(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var CHECKOUT_URL = "https://payhip.com/b/hG8ZF"; // live Payhip checkout (PayPal connected 2026-12-24)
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
  // v1.1: section properties for the code check. Stored in SI (mm3, mm2) and converted for the active units.
  var secProps = { simple: { S: 0, Z: 0, Aw: 0 }, cantilever: { S: 0, Z: 0, Aw: 0 }, twospan: { S: 0, Z: 0, Aw: 0 } };
  var preset = { cat: "custom", name: "" };
  var fyCustom = { SI: 345, US: 50 };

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
    if (r.Mmin < -1e-6 * Math.max(mScale, 1e-9)) kpis.push(["Max hogging moment", r.Mmin, u.M]);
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
    renderCodeCheck(kind, sys, s, r, u);
    renderPrintInputs(kind, sys, s, u);
  }

  // ---------------- v1.1 section presets, code check, print header ----------------
  function fmtN(v, n) { return isFinite(v) ? v.toLocaleString("en-US", { maximumFractionDigits: n == null ? 2 : n }) : "-"; }
  function round(v, n) { var f = Math.pow(10, n); return Math.round(v * f) / f; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var Z_FROM_SI = function (sys) { return sys === "US" ? 1 / 16387.064 : 1; };  // mm3 -> in3
  var A_FROM_SI = function (sys) { return sys === "US" ? 1 / 645.16 : 1; };     // mm2 -> in2

  function fillSectionList() {
    var cat = $("presetCat").value, sel = $("presetSec"), sys = sysSel.value;
    sel.innerHTML = "";
    if (cat === "custom") { $("presetSecLab").hidden = true; return; }
    $("presetSecLab").hidden = false;
    var all = SectionData.list(sys).filter(function (x) { return cat === "steel" ? x.family === "steel" : x.family === "wood"; });
    if (cat === "steel") {
      [["SI", "CISC / SI designations"], ["US", "AISC / US designations"]].forEach(function (g) {
        var og = document.createElement("optgroup"); og.label = g[1];
        all.filter(function (x) { return x.group === g[0]; }).forEach(function (x) { og.appendChild(new Option(x.name, x.name)); });
        sel.appendChild(og);
      });
    } else {
      all.forEach(function (x) { sel.appendChild(new Option(x.name + " (" + fmt(x.bf, 2) + " x " + fmt(x.d, 2) + " " + (sys === "US" ? "in" : "mm") + ")", x.name)); });
    }
    if (preset.name && all.some(function (x) { return x.name === preset.name; })) sel.value = preset.name;
  }

  function applyPreset(name, switchCode) {
    var sys = sysSel.value, kind = kindSel.value, x = SectionData.find(name, sys);
    if (!x) return;
    preset.name = name;
    state[kind].E = x.E;
    state[kind].I = round(x.Ix, sys === "US" ? 3 : 0);
    secProps[kind] = { S: x.Sx * (sys === "US" ? 16387.064 : 1), Z: x.Zx * (sys === "US" ? 16387.064 : 1), Aw: x.Aw * (sys === "US" ? 645.16 : 1) };
    if (switchCode) {
      if (x.family === "wood") $("ccCode").value = "SERVICE";
      else if ($("ccCode").value === "SERVICE") $("ccCode").value = sys === "US" ? "LRFD" : "CSA";
    }
    syncSectionInputs();
  }

  function syncSectionInputs() {
    var sys = sysSel.value, kind = kindSel.value, sp = secProps[kind];
    $("ccZ").value = sp.Z > 0 ? round(sp.Z * Z_FROM_SI(sys), sys === "US" ? 3 : 0) : "";
    $("ccAw").value = sp.Aw > 0 ? round(sp.Aw * A_FROM_SI(sys), sys === "US" ? 3 : 0) : "";
  }

  function showSectionInfo() {
    var box = $("secInfo"), sys = sysSel.value;
    if (preset.cat === "custom" || !preset.name) { box.hidden = true; box.innerHTML = ""; return; }
    var x = SectionData.find(preset.name, sys); if (!x) { box.hidden = true; return; }
    var L3 = sys === "US" ? "in" : "mm";
    var rows;
    if (x.family === "steel") {
      rows = [["Depth d", x.d, L3], ["Flange width bf", x.bf, L3], ["Web tw / flange tf", fmt(x.tw, 3) + " / " + fmt(x.tf, 3), L3],
              ["Area A", x.A, L3 + "&sup2;"], ["Ix", x.Ix, L3 + "&#8308;"], ["Sx", x.Sx, L3 + "&sup3;"], ["Zx", x.Zx, L3 + "&sup3;"], ["Aw = d&middot;tw", x.Aw, L3 + "&sup2;"]];
    } else {
      rows = [["Dressed size", fmt(x.bIn, 3) + " x " + fmt(x.hIn, 3) + " in", ""], ["Dressed size (SI)", fmt(x.bIn * 25.4, 1) + " x " + fmt(x.hIn * 25.4, 1), "mm"],
              ["Area A = b&middot;h", x.A, L3 + "&sup2;"], ["Ix = bh&sup3;/12", x.Ix, L3 + "&#8308;"], ["Sx = bh&sup2;/6", x.Sx, L3 + "&sup3;"],
              ["Zx = bh&sup2;/4", x.Zx, L3 + "&sup3;"], ["Aw = b&middot;h", x.Aw, L3 + "&sup2;"]];
    }
    rows.push(["Default E (editable)", x.E, sys === "US" ? "ksi" : "MPa"]);
    box.hidden = false;
    box.innerHTML = '<div class="sec-name">' + esc(x.name) + '</div><table>' + rows.map(function (r) {
      return '<tr><td>' + r[0] + '</td><td>' + (typeof r[1] === "number" ? fmt(r[1], x.family === "wood" ? 3 : 3) : r[1]) + '</td><td>' + r[2] + '</td></tr>';
    }).join("") + '</table>' + (x.family === "wood" ? '<p class="hint">Default E is typical (sawn lumber 9,500 MPa &asymp; 1,400 ksi; LVL 13,800 MPa &asymp; 2,000 ksi). Adjust E for your species/grade.</p>' : '<p class="hint">Published CISC/AISC tabulated properties. Applied to the current beam type.</p>');
  }

  var FY_OPTS = { SI: [["300", "300 MPa (CSA G40.21 300W)"], ["345", "345 MPa (ASTM A992 / A572 Gr. 50)"], ["350", "350 MPa (CSA G40.21 350W)"]],
                  US: [["36", "36 ksi (ASTM A36)"], ["50", "50 ksi (ASTM A992 / A572 Gr. 50)"]] };
  function fillFy(keep) {
    var sys = sysSel.value, sel = $("ccFy"), prev = keep || sel.value;
    sel.innerHTML = "";
    FY_OPTS[sys].forEach(function (o) { sel.appendChild(new Option(o[1], o[0])); });
    sel.appendChild(new Option("Custom Fy", "custom"));
    sel.value = sys === "US" ? "50" : "350";
    if (prev && Array.prototype.some.call(sel.options, function (o) { return o.value === prev; })) sel.value = prev;
    $("ccFyUnit").textContent = sys === "US" ? "(ksi)" : "(MPa)";
  }
  function fyValueRaw() {
    var v = $("ccFy").value;
    return v === "custom" ? parseFloat($("ccFyCustom").value) : parseFloat(v);
  }
  function convertFy(oldFy, ns) {
    if (!isFinite(oldFy)) return;
    var sel = $("ccFy");
    var conv = ns === "US" ? oldFy / 6.894757293168 : oldFy * 6.894757293168;
    // common grade mapping: 345 MPa <-> 50 ksi
    var match = null;
    Array.prototype.forEach.call(sel.options, function (o) {
      if (o.value !== "custom" && Math.abs(parseFloat(o.value) - conv) / conv < 0.005) match = o.value;
    });
    // 345 MPa and 350 MPa (350W) are both treated as the 50 ksi grade when switching to US; 50 ksi -> 345 MPa
    if (ns === "US" && (Math.abs(oldFy - 345) < 0.5 || Math.abs(oldFy - 350) < 0.5)) match = "50";
    if (ns === "SI" && Math.abs(oldFy - 50) < 0.05) match = "345";
    if (match) sel.value = match;
    else { sel.value = "custom"; fyCustom[ns] = round(conv, 2); $("ccFyCustom").value = fyCustom[ns]; }
  }

  function badge(pass) { return '<span class="badge ' + (pass ? "pass" : "fail") + '">' + (pass ? "PASS" : "FAIL") + '</span>'; }
  function pct(u) { return isFinite(u) ? fmt(u * 100, 1) + "%" : "-"; }

  var CC_LABELS = ["Check", "Basis", "Demand", "Capacity / allowable", "Utilization", "Status"];
  function renderCodeCheck(kind, sys, s, r, u) {
    var code = $("ccCode").value, strength = code !== "SERVICE";
    $("ccFy").disabled = !strength;
    $("ccFyCustomLab").hidden = !(strength && $("ccFy").value === "custom");
    $("ccZ").disabled = !strength; $("ccAw").disabled = !strength;
    $("ccZUnit").innerHTML = sys === "US" ? "(in&sup3;)" : "(mm&sup3;)";
    $("ccAwUnit").innerHTML = sys === "US" ? "(in&sup2;)" : "(mm&sup2;)";
    var Mmax = Math.max(Math.abs(r.Mmax), Math.abs(r.Mmin));
    var Fy = fyValueRaw();
    var Zx = parseFloat($("ccZ").value), Aw = parseFloat($("ccAw").value);
    var Lspan = s.L;
    var cc = SectionData.codeCheck({ code: code, Fy: Fy, Zx: Zx, Aw: Aw, limit: parseFloat($("ccLimit").value), Mmax: Mmax, Vmax: r.Vmax, defl: r.deflMax, Lspan: Lspan }, sys);
    var secName = preset.cat !== "custom" && preset.name ? preset.name : "Custom section";
    $("ccSection").innerHTML = "Section: <strong>" + esc(secName) + "</strong> &middot; E = " + fmtN(s.E, 0) + " " + u.E + ", I = " + fmtN(s.I, sys === "US" ? 2 : 0) + " " + u.I +
      (secProps[kind].S > 0 ? ", Sx = " + fmt(secProps[kind].S * Z_FROM_SI(sys), sys === "US" ? 2 : 0) + " " + (sys === "US" ? "in&sup3;" : "mm&sup3;") : "") +
      " &middot; Code: <strong>" + esc(cc.label) + "</strong>" + (strength ? " &middot; Fy = " + fmt(Fy, 1) + " " + (sys === "US" ? "ksi" : "MPa") : "") +
      (kind === "cantilever" ? " &middot; L = cantilever length" : kind === "twospan" ? " &middot; L = one span" : "");
    var mu = sys === "US" ? "kip-ft" : "kN-m", fu = u.F, du = u.d;
    var rows = [];
    var missing = strength && (!(Zx > 0) || !(Aw > 0) || !(Fy > 0));
    if (strength) {
      rows.push(["Flexure", cc.flexFormula, fmt(Mmax, 2) + " " + mu, Zx > 0 && Fy > 0 ? fmt(cc.Mcap, 2) + " " + mu : "-", Zx > 0 && Fy > 0 ? pct(cc.flexUtil) : "-", Zx > 0 && Fy > 0 ? badge(cc.flexPass) : '<span class="badge na">ENTER Zx</span>']);
      rows.push(["Shear", cc.shearFormula, fmt(r.Vmax, 2) + " " + fu, Aw > 0 && Fy > 0 ? fmt(cc.Vcap, 2) + " " + fu : "-", Aw > 0 && Fy > 0 ? pct(cc.shearUtil) : "-", Aw > 0 && Fy > 0 ? badge(cc.shearPass) : '<span class="badge na">ENTER Aw</span>']);
    }
    rows.push(["Deflection", "limit L/" + cc.limit + "; actual " + (isFinite(cc.ratio) ? "L/" + fmt(cc.ratio, 0) : "no deflection"), fmt(r.deflMax, 3) + " " + du, fmt(cc.deflAllow, 3) + " " + du, pct(cc.deflUtil), badge(cc.deflPass)]);
    $("ccTable").innerHTML = '<thead><tr><th>Check</th><th>Basis</th><th>Demand</th><th>Capacity / allowable</th><th>Utilization</th><th>Status</th></tr></thead><tbody>' +
      rows.map(function (rw) { return "<tr>" + rw.map(function (c, i) { return "<td" + (i === 5 ? ' class="st"' : "") + ' data-label="' + CC_LABELS[i] + '">'+ c + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody>";
    var overall;
    if (missing) overall = '<span class="badge na">INCOMPLETE</span> Enter Zx and Aw (or pick a Standard Section Preset) for the strength checks.';
    else overall = badge(cc.allPass) + " " + (cc.allPass ? "All checks satisfied" : "One or more checks not satisfied") + (strength ? "" : " (serviceability only)");
    $("ccOverall").innerHTML = '<span class="cc-overall-label">Overall:</span> ' + overall;
    window.__bqcLastCheck = cc;
  }

  function renderPrintInputs(kind, sys, s, u) {
    var names = { simple: "Simply supported (pin + roller)", cantilever: "Cantilever (fixed + free end)", twospan: "Two equal spans, continuous" };
    var items = [["Beam type", names[kind], ""], ["Units", sys === "US" ? "US (kip, ft, ksi, in)" : "SI (kN, m, MPa, mm)", ""]];
    ORDER[kind].forEach(function (k) { items.push([LABELS[k][0].replace(" (0 = none)", ""), fmt(s[k], 4), u[LABELS[k][1]]]); });
    items.push(["Section", preset.cat !== "custom" && preset.name ? preset.name : "Custom", ""]);
    $("printInputs").innerHTML = '<h3>Input summary</h3><table class="pi-table">' + items.map(function (it) {
      return "<tr><td>" + esc(it[0]) + "</td><td>" + esc(it[1]) + "</td><td>" + it[2] + "</td></tr>";
    }).join("") + "</table>";
    var t = new Date();
    var hd = [["Project", $("hProject").value], ["Beam ID", $("hBeam").value], ["Designer", $("hDesigner").value], ["Date", $("hDate").value || t.toLocaleDateString("en-CA")]];
    var el = $("printHead");
    if (el) el.innerHTML = '<div class="ph-brand">BeamQuickCheck &middot; Beam Calculation Sheet</div><table><tr>' + hd.map(function (h) { return "<th>" + h[0] + "</th>"; }).join("") + "</tr><tr>" +
      hd.map(function (h) { return "<td>" + (h[1] ? esc(h[1]) : "&mdash;") + "</td>"; }).join("") + "</tr></table>";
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
      var keepPreset = preset.cat !== "custom" && preset.name;
      var oldFy = fyValueRaw();
      ["simple", "cantilever", "twospan"].forEach(function (k) {
        var nd = JSON.parse(JSON.stringify(ns === "US" ? usDefaults[k] : siDefaults[k]));
        if (keepPreset) {
          // convert the user's span/loads/positions instead of resetting them
          var fL = ns === "US" ? 1 / 0.3048 : 0.3048;          // length
          var fF = ns === "US" ? 1 / 4.4482216152605 : 4.4482216152605; // force
          var fW = fF / fL;                                     // distributed load
          var old = state[k];
          Object.keys(nd).forEach(function (key) {
            if (!(key in old) || !isFinite(old[key])) return;
            if (key === "L" || key === "a" || key === "b" || key === "d") nd[key] = round(old[key] * fL, 4);
            else if (key === "P") nd[key] = round(old[key] * fF, 4);
            else if (key === "w" || key === "q" || key === "w1" || key === "w2") nd[key] = round(old[key] * fW, 4);
          });
        }
        state[k] = nd;
      });
      currentSys = ns;
      if (keepPreset) applyPreset(preset.name, false);
      fillFy();
      convertFy(oldFy, ns);
    }
    renderFields(); compute();
  });
  var siDefaults = JSON.parse(JSON.stringify(state));
  $("presetCat").addEventListener("change", function () {
    preset.cat = $("presetCat").value;
    if (preset.cat === "custom") { preset.name = ""; showSectionInfo(); compute(); return; }
    fillSectionList();
    var sys = sysSel.value;
    var def = preset.cat === "steel" ? (sys === "US" ? "W12x26" : "W310x60") : "2x10";
    if (!(preset.name && SectionData.find(preset.name, sys) && ((preset.cat === "steel") === (SectionData.find(preset.name, sys).family === "steel")))) preset.name = def;
    $("presetSec").value = preset.name;
    applyPreset(preset.name, true); showSectionInfo(); renderFields(); compute();
  });
  $("presetSec").addEventListener("change", function () { applyPreset($("presetSec").value, true); showSectionInfo(); renderFields(); compute(); });
  ["ccCode", "ccFy", "ccLimit"].forEach(function (id) { $(id).addEventListener("change", compute); });
  $("ccFyCustom").addEventListener("input", compute);
  ["ccZ", "ccAw"].forEach(function (id) {
    $(id).addEventListener("input", function () {
      var sys = sysSel.value, kind = kindSel.value, v = parseFloat($(id).value);
      var key = id === "ccZ" ? "Z" : "Aw", f = id === "ccZ" ? (sys === "US" ? 16387.064 : 1) : (sys === "US" ? 645.16 : 1);
      secProps[kind][key] = isFinite(v) ? v * f : 0;
      compute();
    });
  });
  // editing E or I by hand after choosing a preset -> mark as modified (properties no longer match the preset)
  fields.addEventListener("input", function (ev) {
    if (preset.cat !== "custom" && ev.target && (ev.target.id === "f_E" || ev.target.id === "f_I")) {
      $("secInfo").setAttribute("data-modified", "1");
    }
  });
  ["hProject", "hBeam", "hDesigner", "hDate"].forEach(function (id) { $(id).addEventListener("input", compute); });
  $("printBtn").addEventListener("click", function () { compute(); window.print(); });
  window.addEventListener("beforeprint", function () { compute(); });
  (function () { var d = new Date(); $("hDate").value = d.toLocaleDateString("en-CA"); })();
  var ph = document.createElement("div"); ph.id = "printHead"; ph.className = "print-head";
  var calc = $("calculator"); calc.insertBefore(ph, calc.firstChild);
  fillFy();
  sysSel.addEventListener("change", function () { fillSectionList(); showSectionInfo(); syncSectionInputs(); compute(); });
  kindSel.addEventListener("change", function () {
    // a chosen preset applies to whichever beam type is shown
    if (preset.cat !== "custom" && preset.name) applyPreset(preset.name, false);
    syncSectionInputs(); compute();
  });
  if (CHECKOUT_URL) { var b = $("buyBtn"); b.href = CHECKOUT_URL; b.target = "_blank"; b.rel = "noopener"; $("buyNote").textContent = "Secure checkout via Payhip (PayPal or card). Instant download after purchase."; }
  // v1.2 deep links: ?section=<name>&units=<SI|US> (from section-properties.html)
  (function () {
    var q;
    try { q = new URLSearchParams(window.location.search); } catch (e) { return; }
    var qu = (q.get("units") || "").toUpperCase();
    if ((qu === "SI" || qu === "US") && qu !== sysSel.value) {
      sysSel.value = qu;
      sysSel.dispatchEvent(new Event("change"));
    }
    var qs = q.get("section");
    if (qs && window.SectionData) {
      var all = SectionData.list(sysSel.value), hit = null;
      for (var i = 0; i < all.length; i++) if (all[i].name === qs || all[i].name.toLowerCase() === qs.toLowerCase()) hit = all[i];
      if (hit) {
        preset.cat = hit.family === "steel" ? "steel" : "wood";
        preset.name = hit.name;
        $("presetCat").value = preset.cat;
        fillSectionList();
        $("presetSec").value = hit.name;
        applyPreset(hit.name, true);
        $("secInfo").removeAttribute("data-modified");
        showSectionInfo();
      }
    }
  })();
  renderFields(); compute();
  window.__bqcCompute = compute;
})();
