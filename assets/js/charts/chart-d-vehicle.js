/* File: assets/js/charts/chart-d-vehicle.js
 * Purpose: Chart D (Story 2, heavier vehicles, RQ5) – average bed days per pedestrian admission by the vehicle that
 *          hit them, 2016–2021, as a lollipop chart (a stem from zero and a point), for all ages or one age group
 *          chosen in a select menu. A toggle turns it into a dumbbell chart: each vehicle's share of pedestrian
 *          admissions (blue point) joined to its share of bed days (orange point), so a vehicle that causes few cases
 *          but long stays shows as a long gap (SPEC.md §4.D). The points move between the two forms.
 * Project: COS30045 · Team MienTayDuo · "Few cases, long stays"
 */

// The two measures (SPEC §4.D): days per case (one orange lollipop per vehicle) or shares (a blue–orange dumbbell)
const MEASURES_D = {
  perCase: {
    subtitle: "Average bed days per pedestrian admission by the vehicle that hit them, 2016–2021",
    axisTitle: "Average bed days per admission",
    tableCaption:
      "Average bed days per pedestrian admission (number of admissions) by vehicle and age group, 2016–2021 (KNIME part 7)",
  },
  share: {
    subtitle: "Share of pedestrian admissions and bed days by the vehicle that hit them, 2016–2021",
    axisTitle: "Share of pedestrian admissions or bed days (%)",
    tableCaption:
      "Share of pedestrian admissions / share of bed days by vehicle and age group, 2016–2021 (KNIME part 7; shares within each age group computed in the browser)",
  },
};
const DOT_RADIUS_D = 7; // px: the points of the lollipops and dumbbells (larger than line points, as they carry values)
const LABEL_GAP_D = 8; // px between a point and its value label

// Totals over every counterparty of one age group: the denominators of the within-group shares (SPEC §2.2)
const ageTotalsD = (ageGroup) => {
  const rows = chartData.vehicleByAge.filter((row) => row["Age group"] === ageGroup);
  return { cases: sumOf(rows, "Hospitalisations"), bedDays: sumOf(rows, "Bed days") };
};

// Rows for the chosen age group, in VEHICLES order; cells below MIN_CELL are marked as not shown.
// All ages uses KNIME's shares; one age group uses shares within that group.
const vehicleRowsFor = (ageGroup) => {
  const allAges = ageGroup === ALL_AGES;
  const totals = allAges ? null : ageTotalsD(ageGroup);
  return VEHICLES.map((vehicle) => {
    const source = allAges
      ? chartData.vehicle.find((row) => row.Counterparty === vehicle.key)
      : chartData.vehicleByAge.find((row) => row.Counterparty === vehicle.key && row["Age group"] === ageGroup);
    const cases = source ? source.Hospitalisations : null;
    const bedDays = source ? source["Bed days"] : null;
    const shareOf = (value, total) => (value !== null && total ? (value / total) * 100 : null);
    return {
      key: vehicle.key,
      label: vehicle.label,
      allAges,
      cases,
      bedDays,
      perCase: source ? source.bed_days_per_case : null,
      caseShare: allAges ? (source ? source.case_share_pct : null) : shareOf(cases, totals.cases),
      bedShare: allAges ? (source ? source.bed_day_share_pct : null) : shareOf(bedDays, totals.bedDays),
      shown: cases !== null && cases >= MIN_CELL,
    };
  });
};

// One sentence for the reading box above the chart: trucks and buses against cars for the chosen age group
const readingD = (share, ageText, truck, car) => {
  if (!truck || !truck.shown) return `${ageText}: fewer than 20 pedestrians hit by a truck or bus, so no comparison is shown.`;
  if (share) {
    return `${ageText}: trucks and buses caused ${formatters.pct1(truck.caseShare)} of pedestrian admissions but ${formatters.pct1(truck.bedShare)} of their bed days.`;
  }
  const days = `${ageText}: a pedestrian hit by a truck or bus stayed ${formatters.dec1(truck.perCase)} days per admission`;
  if (!car || !car.shown) return `${days}.`;
  return `${days}, ${formatters.ratio1(truck.perCase / car.perCase)} times as long as one hit by a car, ute or van (${formatters.dec1(car.perCase)}).`;
};

const drawChartD = () => {
  const size = getChartSize("chart-d", "d");
  const truck = vehicleRowsFor(ALL_AGES).find((d) => d.key === "Heavy transport vehicle or bus");
  const car = vehicleRowsFor(ALL_AGES).find((d) => d.key === "Car, pick-up truck or van");

  const { inner } = createChartSvg(
    "chart-d",
    size,
    "Lollipop chart of average bed days per pedestrian admission, or dumbbell chart of shares of admissions and bed days, by the vehicle that hit them, 2016 to 2021",
    `Stays get longer as vehicles get heavier: ${car ? formatters.dec1(car.perCase) : "–"} days after being hit by a car, ute or van and ${truck ? formatters.dec1(truck.perCase) : "–"} days after a truck or bus.`,
  );

  // Fixed x domains, one per measure: the largest valid value over all ages and every age group, so bars can be
  // compared when the age group changes (a rescaling axis would make every age group look the same)
  const validRows = [ALL_AGES, ...AGE_ORDER].flatMap((age) => vehicleRowsFor(age).filter((d) => d.shown));
  const xPerCase = d3
    .scaleLinear()
    .domain([0, d3.max(validRows, (d) => d.perCase)])
    .nice()
    .range([0, size.innerWidth]);
  const xShare = d3
    .scaleLinear()
    .domain([0, d3.max(validRows, (d) => Math.max(d.caseShare, d.bedShare))])
    .nice()
    .range([0, size.innerWidth]);
  const y = d3
    .scaleBand()
    .domain(VEHICLES.map((v) => v.label))
    .range([0, size.innerHeight])
    .paddingInner(0.5)
    .paddingOuter(0.2);
  chartScales.d = { x: { perCase: xPerCase, share: xShare }, y, size };

  const xAxis = inner
    .append("g")
    .attr("class", "axis x-axis axis--no-domain")
    .attr("transform", `translate(0, ${size.innerHeight})`);
  xAxis
    .append("text")
    .attr("class", "axis-title")
    .attr("x", size.innerWidth / 2)
    .attr("y", 34)
    .attr("text-anchor", "middle");
  inner
    .append("g")
    .attr("class", "axis y-axis axis--no-ticks")
    .call(d3.axisLeft(y).tickPadding(10))
    .select(".domain")
    .attr("stroke", COLORS.ink2);

  inner.append("g").attr("class", "vehicle-marks");
  inner.append("g").attr("class", "labels");
  inner.append("text").attr("class", "chart-annotation annotation-truck");
  inner.append("g").attr("class", "hits");

  populateSelectD();

  if (revealed.d) {
    updateChartD(true);
  } else {
    updateChartD(true, true);
    revealOnce("chart-d", () => {
      revealed.d = true;
      updateChartD(prefersReducedMotion());
    });
  }
};

// Fills the age-group <select> once (All ages + seven age groups)
const populateSelectD = () => {
  const select = d3.select("#select-d");
  select
    .selectAll("option")
    .data([ALL_AGES, ...AGE_ORDER])
    .join("option")
    .attr("value", (d) => d)
    .property("selected", (d) => d === chartState.d.ageGroup)
    .text((d) => (d === ALL_AGES ? ALL_AGES : AGE_LABELS[d]));
};

// Redraws bars, axis, labels, annotation, tooltips and table for the age group and measure in chartState.d
const updateChartD = (instant = false, atBaseline = false) => {
  const { y, size } = chartScales.d;
  const measureKey = chartState.d.measure;
  const measure = MEASURES_D[measureKey];
  const x = chartScales.d.x[measureKey];
  const share = measureKey === "share";
  const ageGroup = chartState.d.ageGroup;
  const rows = vehicleRowsFor(ageGroup);
  const inner = d3.select("#chart-d .inner-chart");
  const t = d3.transition().duration(instant ? 0 : duration()).ease(d3.easeCubicInOut);
  const mobile = isMobile();
  const barHeight = y.bandwidth();
  const centre = (d) => y(d.label) + barHeight / 2;

  // Axis for the current measure (it changes only when the measure changes)
  const xAxis = inner.select(".x-axis");
  xAxis
    .transition(t)
    .call(
      d3
        .axisBottom(x)
        .ticks(mobile ? (share ? 2 : 4) : 7) // phones: 0%, 50%, 100% so the "%" labels do not touch
        .tickSize(-size.innerHeight)
        .tickPadding(8)
        .tickFormat(share ? (d) => `${d}%` : null),
    );
  xAxis.select(".axis-title").text(measure.axisTitle);

  // One keyed group per vehicle (a stem and two points), so switching measure moves the points instead of redrawing.
  // Days per case: a lollipop, the stem from zero to the orange point; the blue point waits at zero, hidden.
  // Shares: a dumbbell, the blue point at the share of admissions, the orange one at the share of bed days, joined by
  // a grey connector. Cells under MIN_CELL get no marks.
  // Emphasis: in days per case, the two longest stays keep their orange and the other vehicles turn grey; in the
  // share view, trucks and buses (the row the note describes) stay in full colour and the others fade
  const ranked = rows.filter((d) => d.shown).map((d) => d.perCase).sort((a, b) => b - a);
  const emphasised = (d) => (share ? d.key === "Heavy transport vehicle or bus" : d.shown && d.perCase >= ranked[Math.min(1, ranked.length - 1)]);
  const emphasisById = new Map(rows.map((d) => [d.key, emphasised(d)]));
  const markData = rows.map((d) => {
    if (!d.shown) return { id: d.key, cy: centre(d), shown: false };
    const low = share ? Math.min(d.caseShare, d.bedShare) : 0;
    const high = share ? Math.max(d.caseShare, d.bedShare) : d.perCase;
    return {
      id: d.key,
      cy: centre(d),
      shown: true,
      x1: x(low),
      x2: atBaseline ? x(low) : x(high),
      caseX: share ? x(d.caseShare) : x(0),
      bedX: atBaseline ? x(low) : x(share ? d.bedShare : d.perCase),
      caseOpacity: share ? 1 : 0,
    };
  });
  const marks = inner
    .select(".vehicle-marks")
    .selectAll("g.vehicle-mark")
    .data(markData, (m) => m.id)
    .join((enter) => {
      const g = enter.append("g").attr("class", "vehicle-mark");
      g.append("line").attr("class", "stem").attr("x1", 0).attr("x2", 0).attr("y1", (m) => m.cy).attr("y2", (m) => m.cy);
      g.append("circle").attr("class", "point dot-case").attr("r", DOT_RADIUS_D).attr("fill", COLORS.admissions).attr("cx", 0).attr("cy", (m) => m.cy).style("opacity", 0);
      g.append("circle").attr("class", "point dot-bed").attr("r", DOT_RADIUS_D).attr("fill", COLORS.bedDays).attr("cx", 0).attr("cy", (m) => m.cy);
      return g;
    })
    .style("display", (m) => (m.shown ? null : "none"))
    .classed("is-emphasis", (m) => emphasisById.get(m.id))
    .classed("is-muted", (m) => !emphasisById.get(m.id))
    .classed("is-share", share);
  marks
    .select(".stem")
    .classed("is-connector", share)
    .transition(t)
    .attr("x1", (m) => m.x1)
    .attr("x2", (m) => m.x2)
    .attr("y1", (m) => m.cy)
    .attr("y2", (m) => m.cy);
  marks
    .select(".dot-case")
    .transition(t)
    .attr("cx", (m) => m.caseX)
    .attr("cy", (m) => m.cy)
    .style("opacity", (m) => m.caseOpacity);
  marks
    .select(".dot-bed")
    .transition(t)
    .attr("cx", (m) => m.bedX)
    .attr("cy", (m) => m.cy);

  // Value labels: "22.0 days (n = 594)" after the lollipop point; "3.9% of cases → 8.0% of bed days" after the
  // dumbbell, or before it when the dumbbell reaches the right half (so the label never runs off the chart).
  // Small cells show "Fewer than 20 cases" instead of marks.
  const labelData = atBaseline
    ? []
    : rows.map((d) => {
        if (!d.shown) return { id: d.key, cls: "too-few", x: 4, y: centre(d), anchor: "start", text: "Fewer than 20 cases" };
        const emph = emphasisById.get(d.key) ? " is-emphasis" : " is-muted";
        if (!share) {
          const text = mobile ? `${formatters.dec1(d.perCase)} days` : `${formatters.dec1(d.perCase)} days (n = ${formatters.count(d.cases)})`;
          return { id: d.key, cls: `value-label${emph}`, x: x(d.perCase) + DOT_RADIUS_D + LABEL_GAP_D, y: centre(d), anchor: "start", text };
        }
        const low = Math.min(d.caseShare, d.bedShare);
        const high = Math.max(d.caseShare, d.bedShare);
        const text = mobile
          ? `${formatters.pct1(d.caseShare)} → ${formatters.pct1(d.bedShare)}`
          : `${formatters.pct1(d.caseShare)} of cases → ${formatters.pct1(d.bedShare)} of bed days`;
        const before = x(high) > size.innerWidth / 2;
        return before
          ? { id: d.key, cls: `value-label${emph}`, x: x(low) - DOT_RADIUS_D - LABEL_GAP_D, y: centre(d), anchor: "end", text }
          : { id: d.key, cls: `value-label${emph}`, x: x(high) + DOT_RADIUS_D + LABEL_GAP_D, y: centre(d), anchor: "start", text };
      });
  inner
    .select(".labels")
    .selectAll("text")
    .data(labelData, (l) => l.id)
    .join((enter) => enter.append("text").attr("x", (l) => l.x).attr("y", (l) => l.y))
    .attr("dy", "0.35em")
    .attr("class", (l) => l.cls)
    .attr("text-anchor", (l) => l.anchor)
    .text((l) => l.text)
    .transition(t)
    .attr("x", (l) => l.x)
    .attr("y", (l) => l.y);

  // Annotation just under the truck row (top of the gap, so it reads with the truck row and not the train row below),
  // computed from the data. Days per case: how many times longer than a car (both
  // groups must be large enough). Shares: how many times its share of cases its share of bed days is.
  const truck = rows.find((d) => d.key === "Heavy transport vehicle or bus");
  const car = rows.find((d) => d.key === "Car, pick-up truck or van");
  let note = "";
  if (!atBaseline && truck && truck.shown) {
    if (!share && car && car.shown) note = `${formatters.ratio1(truck.perCase / car.perCase)}× as long as a car`;
    if (share && truck.caseShare) {
      const ratio = formatters.ratio1(truck.bedShare / truck.caseShare);
      note = mobile ? `${ratio}× its share of cases` : `Bed-day share ${ratio}× its share of cases`;
    }
  }
  inner
    .select(".annotation-truck")
    .attr("x", 0)
    .attr("y", y("Truck or bus") + barHeight / 2 + 8)
    .attr("dy", "0.85em")
    .text(note);

  const ageText = ageGroup === ALL_AGES ? ALL_AGES : AGE_LABELS[ageGroup];
  d3.select("#chart-d-subtitle").text(`${measure.subtitle} · ${ageText}`);
  d3.select("#legend-d").attr("hidden", share ? null : true); // the colours need a key only in the share view
  d3.select("#legend-d-days").attr("hidden", share ? true : null);
  d3.select("#reading-d").text(readingD(share, ageText, truck, car));

  // One focusable row per vehicle with a tooltip for the current measure
  const hits = inner
    .select(".hits")
    .selectAll("rect")
    .data(rows, (d) => d.key)
    .join("rect")
    .attr("class", "hit")
    .attr("x", -size.margin.left + 4)
    .attr("width", size.innerWidth + size.margin.left - 4)
    .attr("y", (d) => y(d.label) - (y.step() - barHeight) / 2)
    .attr("height", y.step());
  const lines = (d) => {
    if (!d.shown) return [{ text: "Fewer than 20 admissions: not shown" }];
    if (share) {
      return [
        { text: `${formatters.pct1(d.caseShare)} of pedestrian admissions (${formatters.count(d.cases)})`, color: COLORS.admissions },
        { text: `${formatters.pct1(d.bedShare)} of pedestrian bed days (${formatters.count(d.bedDays)})`, color: COLORS.bedDays },
      ];
    }
    const out = [
      { text: `${formatters.dec1(d.perCase)} bed days per admission`, color: COLORS.bedDays },
      { text: `${formatters.count(d.cases)} admissions · ${formatters.count(d.bedDays)} bed days` },
    ];
    if (d.allAges) {
      out.push({ text: `${formatters.pct1(d.caseShare)} of pedestrian admissions, ${formatters.pct1(d.bedShare)} of bed days` });
    }
    return out;
  };
  makeInteractive(hits, {
    htmlFor: (d) => tooltipHtml(d.label, lines(d)),
    labelFor: (d) => `${d.label}: ${lines(d).map((l) => l.text).join(", ")}`,
  });

  buildTableD();
};

// Data table: vehicles × age groups for the current measure, with small cells written as "Fewer than 20"
const buildTableD = () => {
  const share = chartState.d.measure === "share";
  const ages = [ALL_AGES, ...AGE_ORDER];
  const cells = Object.fromEntries(ages.map((age) => [age, vehicleRowsFor(age)]));
  buildDataTable(
    "table-d",
    MEASURES_D[chartState.d.measure].tableCaption,
    [
      { label: "Vehicle", value: (vehicle) => vehicle.label },
      ...ages.map((age) => ({
        label: age === ALL_AGES ? ALL_AGES : AGE_LABELS[age],
        numeric: true,
        value: (vehicle) => {
          const cell = cells[age].find((d) => d.key === vehicle.key);
          if (!cell || !cell.shown) return "Fewer than 20";
          return share
            ? `${formatters.pct1(cell.caseShare)} / ${formatters.pct1(cell.bedShare)}`
            : `${formatters.dec1(cell.perCase)} (${formatters.count(cell.cases)})`;
        },
      })),
    ],
    VEHICLES,
  );
};
