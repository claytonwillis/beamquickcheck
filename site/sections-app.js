/* BeamQuickCheck v1.2: Section Properties Explorer UI (uses sections.js + column.js). */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var CHECKOUT_URL = "https://payhip.com/b/hG8ZF";
  var SVGNS = "http://www.w3.org/2000/svg";
  var sys = "SI";
  var cat = "all";
  var query = "";
  var sort = { key: "order", dir: 1 };
  var shape = "rect";
  var dims = { SI: { b: 140, h: 241, d: 303, bf: 203, tw: 7.5, tf: 13.1, t: 8 }, US: { b: 5.5, h: 9.5, d: 11.93, bf: 7.99, tw: 0.295, tf: 0.516, t: 0.315 } };
  var SHAPE_DIMS = { rect: [["b", "Width b"], ["h", "Depth h"]], ibeam: [["d", "Depth d"], ["bf", "Flange width bf"], ["tw", "Web thickness tw"], ["tf", "Flange thickness tf"]],
                     box: [["b", "Width b"], ["h", "Height h"], ["t", "Wall thickness t"]], circle: [["d", "Diameter d"]] };
  var COLS = [["name", "Section"], ["d", "d"], ["bf", "bf"], ["A", "A"], ["Ix", "Ix"], ["Sx", "Sx"], ["Zx", "Zx"], ["rx", "rx"], ["Iy", "Iy"], ["ry", "ry"]];

  function fmt(v, n) {
    if (v == null || !isFinite(v)) return "-";
    var a = Math.abs(v);
    if (a !== 0 && a < 0.001) return v.toExponential(3);
    return v.toLocaleString("en-US", { maximumFractionDigits: n == null ? 2 : n });
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function U() { return sys === "US" ? { len: "in" } : { len: "mm" }; }
  function svgEl(name, attrs, text) {
    var e = document.createElementNS(SVGNS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function unitsFor(key) {
    var L = sys === "US" ? "in" : "mm";
    if (key === "d" || key === "bf" || key === "rx" || key === "ry") return L;
    if (key === "A") return L + "²";
    if (key === "Ix" || key === "Iy") return L + "⁴";
    if (key === "Sx" || key === "Zx") return L + "³";
    return "";
  }
  function digits(key) {
    if (sys === "US") return key === "d" || key === "bf" || key === "rx" || key === "ry" || key === "A" ? 3 : 2;
    return key === "rx" || key === "ry" || key === "d" || key === "bf" ? 1 : 0;
  }

  function rows() {
    var all = SectionData.list(sys).map(function (x, i) { x._order = i; return x; });
    if (cat === "steelSI") all = all.filter(function (x) { return x.family === "steel" && x.group === "SI"; });
    else if (cat === "steelUS") all = all.filter(function (x) { return x.family === "steel" && x.group === "US"; });
    else if (cat === "wood") all = all.filter(function (x) { return x.family === "wood"; });
    var q = query.trim().toLowerCase().replace(/\s+/g, "");
    if (q) all = all.filter(function (x) { return x.name.toLowerCase().replace(/\s+/g, "").indexOf(q) >= 0; });
    var key = sort.key;
    all.sort(function (a, b) {
      var c;
      if (key === "order") c = a._order - b._order;
      else if (key === "name") c = a.name.localeCompare(b.name, "en", { numeric: true, sensitivity: "base" });
      else c = a[key] - b[key];
      return c * sort.dir || (a._order - b._order);
    });
    return all;
  }

  function renderTable() {
    var list = rows(), u = sys === "US" ? "US" : "SI";
    var head = "<thead><tr>" + COLS.map(function (c) {
      var un = unitsFor(c[0]);
      var arrow = sort.key === c[0] ? (sort.dir === 1 ? " ▲" : " ▼") : "";
      return '<th scope="col" data-key="' + c[0] + '" aria-sort="' + (sort.key === c[0] ? (sort.dir === 1 ? "ascending" : "descending") : "none") + '"><button type="button" class="sort-btn" data-key="' + c[0] + '">' + c[1] + (un ? ' <span class="unit">(' + un + ")</span>" : "") + arrow + "</button></th>";
    }).join("") + '<th scope="col" class="act">Open in</th></tr></thead>';
    var body = "<tbody>" + list.map(function (x) {
      var q = "?section=" + encodeURIComponent(x.name) + "&units=" + u;
      return '<tr data-name="' + esc(x.name) + '" data-family="' + x.family + '"><td class="nm" data-label="Section">' + esc(x.name) + (x.family === "wood" ? ' <span class="tag">' + (x.material === "lvl" ? "LVL" : "lumber") + "</span>" : "") + "</td>" +
        COLS.slice(1).map(function (c) { return '<td data-label="' + c[1] + " (" + unitsFor(c[0]) + ')">' + fmt(x[c[0]], digits(c[0])) + "</td>"; }).join("") +
        '<td class="act" data-label="Open in"><a class="lnk beam-link" href="index.html' + q + '">Beam →</a> <a class="lnk col-link" href="column-buckling-calculator.html' + q + '">Column →</a></td></tr>';
    }).join("") + "</tbody>";
    $("secTable").innerHTML = head + body;
    $("secCount").textContent = list.length + " of " + SectionData.list(sys).length + " sections" + (sys === "US" ? " (US units)" : " (SI units)");
    $("secEmpty").hidden = list.length > 0;
    Array.prototype.forEach.call($("secTable").querySelectorAll(".sort-btn"), function (btn) {
      btn.addEventListener("click", function () {
        var k = btn.getAttribute("data-key");
        if (sort.key === k) sort.dir = -sort.dir; else { sort.key = k; sort.dir = 1; }
        renderTable();
      });
    });
    window.__bqcSections = { sys: sys, cat: cat, query: query, sort: { key: sort.key, dir: sort.dir }, names: list.map(function (x) { return x.name; }) };
  }

  // ---------- custom section ----------
  function renderDims() {
    var box = $("csDims"); box.innerHTML = "";
    SHAPE_DIMS[shape].forEach(function (dd) {
      var lab = document.createElement("label");
      lab.innerHTML = dd[1] + ' <span class="unit">(' + U().len + ")</span>";
      var inp = document.createElement("input");
      inp.type = "number"; inp.step = "any"; inp.id = "cs_" + dd[0]; inp.value = dims[sys][dd[0]];
      inp.addEventListener("input", function () { dims[sys][dd[0]] = parseFloat(inp.value); renderCustom(); });
      lab.appendChild(inp); box.appendChild(lab);
    });
  }
  function renderCustom() {
    var c = ColumnEngine.calcCustomSection(shape, dims[sys]);
    var warn = $("csWarn"), L = U().len;
    if (!c.valid) {
      warn.hidden = false; warn.textContent = c.error;
      $("csProps").innerHTML = ""; drawShape(null); window.__bqcCustom = c; return;
    }
    warn.hidden = true;
    var props = [["Area A", c.A, L + "²", "A"], ["Ix (strong axis)", c.Ix, L + "⁴", "Ix"], ["Iy (weak axis)", c.Iy, L + "⁴", "Iy"],
      ["Sx = Ix / (h/2)", c.Sx, L + "³", "Sx"], ["Sy = Iy / (b/2)", c.Sy, L + "³", "Sy"], ["Zx (plastic)", c.Zx, L + "³", "Zx"],
      ["rx = √(Ix/A)", c.rx, L, "rx"], ["ry = √(Iy/A)", c.ry, L, "ry"], ["Shape factor Zx/Sx", c.shapeFactor, "", "sf"]];
    $("csProps").innerHTML = props.map(function (p) {
      return '<div class="kpi" data-prop="' + p[3] + '"><div class="l">' + p[0] + '</div><div><span class="v">' + fmt(p[1], p[3] === "sf" ? 3 : sys === "US" ? 3 : 2) + '</span><span class="u">' + p[2] + "</span></div></div>";
    }).join("");
    drawShape(c);
    window.__bqcCustom = c;
  }

  function drawShape(c) {
    var svg = $("shapeSvg"); svg.innerHTML = "";
    if (!c) return;
    var d = dims[sys], W = 420, H = 320, pad = 58;
    var bw, bh;
    if (shape === "rect" || shape === "box") { bw = d.b; bh = d.h; }
    else if (shape === "ibeam") { bw = d.bf; bh = d.d; }
    else { bw = d.d; bh = d.d; }
    var sc = Math.min((W - 2 * pad) / bw, (H - 2 * pad) / bh);
    var cx = W / 2, cy = H / 2;
    var X = function (x) { return cx + x * sc; }, Y = function (y) { return cy - y * sc; };
    var fill = "#bfdbfe", stroke = "#1f3a5f";
    function rect(x, y, w, h, f) { svg.appendChild(svgEl("rect", { x: X(x), y: Y(y + h), width: w * sc, height: h * sc, fill: f || fill, stroke: stroke, "stroke-width": 1.6 })); }
    if (shape === "rect") rect(-d.b / 2, -d.h / 2, d.b, d.h);
    else if (shape === "circle") svg.appendChild(svgEl("circle", { cx: cx, cy: cy, r: d.d / 2 * sc, fill: fill, stroke: stroke, "stroke-width": 1.6 }));
    else if (shape === "ibeam") {
      rect(-d.bf / 2, d.d / 2 - d.tf, d.bf, d.tf);
      rect(-d.bf / 2, -d.d / 2, d.bf, d.tf);
      rect(-d.tw / 2, -d.d / 2 + d.tf, d.tw, d.d - 2 * d.tf);
    } else if (shape === "box") {
      var p = "M" + X(-d.b / 2) + "," + Y(-d.h / 2) + " h" + d.b * sc + " v" + (-d.h * sc) + " h" + (-d.b * sc) + " Z " +
              "M" + X(-d.b / 2 + d.t) + "," + Y(-d.h / 2 + d.t) + " h" + (d.b - 2 * d.t) * sc + " v" + (-(d.h - 2 * d.t) * sc) + " h" + (-(d.b - 2 * d.t) * sc) + " Z";
      svg.appendChild(svgEl("path", { d: p, fill: fill, stroke: stroke, "stroke-width": 1.6, "fill-rule": "evenodd" }));
    }
    // centroid axes
    svg.appendChild(svgEl("line", { x1: 14, x2: W - 14, y1: cy, y2: cy, stroke: "#b45309", "stroke-dasharray": "7 4", "class": "axis-x" }));
    svg.appendChild(svgEl("line", { x1: cx, x2: cx, y1: 14, y2: H - 14, stroke: "#0f766e", "stroke-dasharray": "7 4", "class": "axis-y" }));
    svg.appendChild(svgEl("text", { x: W - 16, y: cy - 5, "text-anchor": "end", "font-size": 12, fill: "#b45309", "font-weight": 700 }, "x"));
    svg.appendChild(svgEl("text", { x: cx + 5, y: 26, "font-size": 12, fill: "#0f766e", "font-weight": 700 }, "y"));
    svg.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 3, fill: "#1f3a5f" }));
    // dimension labels
    var Lu = U().len;
    var wLab = shape === "ibeam" ? "bf = " + fmt(d.bf, 3) : shape === "circle" ? "d = " + fmt(d.d, 3) : "b = " + fmt(d.b, 3);
    var hLab = shape === "ibeam" ? "d = " + fmt(d.d, 3) : shape === "circle" ? "" : "h = " + fmt(d.h, 3);
    svg.appendChild(svgEl("text", { x: cx, y: Y(-bh / 2) + 22, "text-anchor": "middle", "font-size": 12, fill: "#334155" }, wLab + " " + Lu));
    if (hLab) svg.appendChild(svgEl("text", { x: X(-bw / 2) - 8, y: cy + 4, "text-anchor": "end", "font-size": 12, fill: "#334155", transform: "rotate(-90 " + (X(-bw / 2) - 8) + " " + (cy + 4) + ")" }, hLab + " " + Lu));
    if (shape === "box") svg.appendChild(svgEl("text", { x: cx, y: Y(d.h / 2) - 8, "text-anchor": "middle", "font-size": 12, fill: "#334155" }, "t = " + fmt(d.t, 3) + " " + Lu));
    if (shape === "ibeam") svg.appendChild(svgEl("text", { x: cx, y: Y(d.d / 2) - 8, "text-anchor": "middle", "font-size": 12, fill: "#334155" }, "tf = " + fmt(d.tf, 3) + ", tw = " + fmt(d.tw, 3) + " " + Lu));
    svg.setAttribute("data-shape", shape);
  }

  // ---------- events ----------
  $("secSearch").addEventListener("input", function () { query = $("secSearch").value; renderTable(); });
  $("secCat").addEventListener("change", function () { cat = $("secCat").value; renderTable(); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-cat-btn]"), function (btn) {
    btn.addEventListener("click", function () { cat = btn.getAttribute("data-cat-btn"); $("secCat").value = cat; syncCatBtns(); renderTable(); });
  });
  function syncCatBtns() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-cat-btn]"), function (btn) {
      var on = btn.getAttribute("data-cat-btn") === cat;
      btn.classList.toggle("on", on); btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  $("secSys").addEventListener("change", function () { sys = $("secSys").value === "US" ? "US" : "SI"; renderTable(); renderDims(); renderCustom(); });
  $("csShape").addEventListener("change", function () { shape = $("csShape").value; renderDims(); renderCustom(); });
  if (CHECKOUT_URL) { var b = $("buyBtn"); if (b) { b.href = CHECKOUT_URL; b.target = "_blank"; b.rel = "noopener"; } }
  (function () {
    try {
      var q = new URLSearchParams(location.search), qu = (q.get("units") || "").toUpperCase();
      if (qu === "SI" || qu === "US") { sys = qu; $("secSys").value = qu; }
    } catch (e) {}
  })();
  syncCatBtns(); renderTable(); renderDims(); renderCustom();
})();
