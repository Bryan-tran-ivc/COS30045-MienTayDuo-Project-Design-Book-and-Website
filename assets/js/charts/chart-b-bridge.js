/* File: assets/js/charts/chart-b-bridge.js
 * Purpose: Chart B (the bridge between Part A and Part B, RQ4 and RQ7) as a slope chart: for each age group, a line
 *          from its share of pedestrian admissions (left, blue point) to its share of pedestrian bed days (right,
 *          orange point), 2021. Lines that fall belong to groups that make more of the cases than of the bed days
 *          (the young); lines that rise belong to groups that fill more of the beds (the old). Both ends use one
 *          percentage scale, so this is not a dual-axis chart. Marks the reader's age group (SPEC §3.0.4); selecting
 *          a group opens the story about it.
 * Project: COS30045 · Team MienTayDuo · "Few cases, long stays"
 */

// Tooltip lines and the matching aria-label for one age group
const tooltipLinesB = (d) => [
  { text: `${formatters.pct1(d.caseShare)} of pedestrian admissions (${formatters.count(d.cases)})`, color: COLORS.admissions },
  { text: `${formatters.pct1(d.bedShare)} of pedestrian bed days (${formatters.count(d.bedDays)})`, color: COLORS.bedDays },
];
// The story page about an age group, with the group in the URL so it is marked there (SPEC §4.B, task 2.3)
const storyForAgeB = (age) => STORIES[STORY_FOR_AGE[age]];
const storyUrlB = (age) => `${storyForAgeB(age).page}?${AGE_PARAM}=${encodeURIComponent(age)}`;

// A11Y: the label says when this is the reader's own age group (the emphasis alone is only visual) and where it leads
const labelB = (d) =>
  `${AGE_LABELS[d.age]}${d.age === siteState.ageGroup ? " (your age group)" : ""}: ${tooltipLinesB(d)
    .map((l) => l.text)
    .join(", ")}. Opens ${storyForAgeB(d.age).label}.`;

// Spreads labels apart vertically so none overlap: sorted by position, each at least `gap` below the one above,
// then the whole column is shifted back up if it ran past the bottom
const dodgeLabels = (items, gap, maxY) => {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  sorted.forEach((item, i) => {
    item.labelY = i === 0 ? item.y : Math.max(item.y, sorted[i - 1].labelY + gap);
  });
  const overflow = sorted.length ? sorted[sorted.length - 1].labelY - maxY : 0;
  if (overflow > 0) sorted.forEach((item) => (item.labelY -= overflow));
  return items;
};

// Marks the reader's age group (SPEC §4.B, task 2.1): its line and labels are drawn in the full ink and bold.
// Called after drawing and on every "agechange" event (interactions.js).
const highlightAgeB = () => {
  const inner = d3.select("#chart-b .inner-chart");
  const ageGroup = siteState.ageGroup;
  inner.selectAll(".slope").classed("is-yours", (d) => d.age === ageGroup);
  inner.selectAll(".hit").attr("aria-label", labelB);
};

const drawChartB = () => {
  const size = getChartSize("chart-b", "b");
  const mobile = isMobile();
  const derived = chartData.derived;
  const layout = SLOPE_B[mobile ? "mobile" : "desktop"];

  // Each age group's share of all pedestrian admissions and bed days in 2021
  const rows = chartData.age.map((row) => ({
    age: row["Age group"],
    caseShare: (row.ped_admissions / derived.pedCasesTotal) * 100,
    bedShare: (row.ped_bed_days / derived.pedBedDaysTotal) * 100,
    cases: row.ped_admissions,
    bedDays: row.ped_bed_days,
  }));
  chartData.bridge = rows;

  const { inner } = createChartSvg(
    "chart-b",
    size,
    "Slope chart: each age group's share of pedestrian admissions and of pedestrian bed days, 2021",
    `Lines fall for people under 40, who make ${stats.under40_case_share} of admissions but ${stats.under40_bed_share} of bed days, and rise for people aged 65 and over (${stats.over65_case_share} of admissions, ${stats.over65_bed_share} of bed days).`,
  );

  // The two ends: the slope part stays at a readable width on wide screens, with the labels outside its ends
  const slopeWidth = Math.min(size.innerWidth, layout.maxWidth);
  const leftX = layout.labelWidth;
  const rightX = slopeWidth - layout.labelWidth;
  const y = d3
    .scaleLinear()
    .domain([0, d3.max(rows, (d) => Math.max(d.caseShare, d.bedShare))])
    .nice()
    .range([size.innerHeight, layout.headerHeight]);
  chartScales.b = { y, size, leftX, rightX };

  // Column heads and the two end lines
  const heads = inner.append("g").attr("class", "slope-heads").attr("aria-hidden", "true");
  heads.append("text").attr("class", "chart-label").attr("x", leftX).attr("y", 14).attr("text-anchor", "end").text(mobile ? "Admissions" : "Share of admissions");
  heads.append("text").attr("class", "chart-label").attr("x", rightX).attr("y", 14).attr("text-anchor", "start").text(mobile ? "Bed days" : "Share of bed days");
  [leftX, rightX].forEach((x) =>
    inner.append("line").attr("class", "slope-axis").attr("x1", x).attr("x2", x).attr("y1", y.range()[1] - 8).attr("y2", size.innerHeight),
  );

  const ageText = (age) => (mobile ? age : AGE_LABELS[age]);
  const left = dodgeLabels(rows.map((d) => ({ d, y: y(d.caseShare) })), layout.labelGap, size.innerHeight);
  const right = dodgeLabels(rows.map((d) => ({ d, y: y(d.bedShare) })), layout.labelGap, size.innerHeight);
  const leftLabelY = new Map(left.map((l) => [l.d.age, l.labelY]));
  const rightLabelY = new Map(right.map((l) => [l.d.age, l.labelY]));

  // One group per age group: the line, its two points and its two labels
  const slopes = inner
    .append("g")
    .attr("class", "slopes")
    .selectAll("g")
    .data(rows, (d) => d.age)
    .join("g")
    .attr("class", (d) => `slope ${d.bedShare > d.caseShare ? "is-rising" : "is-falling"}${OVER_65.includes(d.age) ? " is-older" : ""}`)
    // The older groups are drawn last, so their emphasised lines sit on top of the crossings
    .sort((a, b) => OVER_65.includes(a.age) - OVER_65.includes(b.age));
  const lines = slopes
    .append("line")
    .attr("class", "slope-line")
    .attr("x1", leftX)
    .attr("x2", rightX)
    .attr("y1", (d) => y(d.caseShare));
  const leftPoints = slopes
    .append("circle")
    .attr("class", "point")
    .attr("r", POINT_RADIUS + 1)
    .attr("cx", leftX)
    .attr("cy", (d) => y(d.caseShare))
    .attr("fill", COLORS.admissions);
  const rightPoints = slopes
    .append("circle")
    .attr("class", "point")
    .attr("r", POINT_RADIUS + 1)
    .attr("cx", rightX)
    .attr("fill", COLORS.bedDays);
  slopes
    .append("text")
    .attr("class", "chart-label slope-label")
    .attr("x", leftX - 12)
    .attr("y", (d) => leftLabelY.get(d.age))
    .attr("dy", "0.35em")
    .attr("text-anchor", "end")
    .text((d) => `${ageText(d.age)}  ${formatters.pct1(d.caseShare)}`);
  const rightLabels = slopes
    .append("text")
    .attr("class", "chart-label slope-label")
    .attr("x", rightX + 12)
    .attr("y", (d) => rightLabelY.get(d.age))
    .attr("dy", "0.35em")
    .attr("text-anchor", "start")
    .text((d) => `${formatters.pct1(d.bedShare)}  ${ageText(d.age)}`);

  // Desktop: one note beside the slopes for each half of the story, in the space to their right
  if (!mobile && size.innerWidth - slopeWidth > layout.noteMinWidth) {
    const notes = inner.append("g").attr("class", "slope-notes").attr("aria-hidden", "true").attr("transform", `translate(${slopeWidth + 32}, 0)`);
    const note = (top, lines, extraClass = "") =>
      notes
        .append("text")
        .attr("class", `chart-annotation ${extraClass}`)
        .attr("y", top)
        .selectAll("tspan")
        .data(lines)
        .join("tspan")
        .attr("x", 0)
        .attr("dy", (d, i) => (i === 0 ? 0 : "1.35em"))
        .text((d) => d);
    note(y(d3.max(rows.filter((d) => OVER_65.includes(d.age)), (d) => d.bedShare)), [
      "Orange lines: people aged 65 and over",
      `${stats.over65_case_share} of cases, but ${stats.over65_bed_share} of bed days`,
    ], "is-older-note");
    note(y(d3.max(rows.filter((d) => UNDER_40.includes(d.age)), (d) => d.caseShare)) + 54, [
      "Grey falling lines: under 40",
      `${stats.under40_case_share} of cases, ${stats.under40_bed_share} of bed days`,
    ]);
  }

  // Hover or focus a group: the other groups fade so its line can be followed. Each hit area is a wide invisible
  // stroke along the line.
  const hits = inner
    .append("g")
    .attr("class", "slope-hits")
    .selectAll("line")
    .data(rows, (d) => d.age)
    .join("line")
    .attr("class", "hit slope-hit")
    .attr("x1", leftX)
    .attr("x2", rightX)
    .attr("y1", (d) => y(d.caseShare))
    .attr("y2", (d) => y(d.bedShare));

  makeInteractive(hits, {
    htmlFor: (d) => tooltipHtml(AGE_LABELS[d.age], tooltipLinesB(d)),
    labelFor: labelB,
    onEnter: (event, d) => slopes.classed("is-dimmed", (g) => g.age !== d.age),
    onLeave: () => slopes.classed("is-dimmed", false),
  });

  // Open the age group's story: click, or Enter on the focused line. On a touch screen the first tap shows the
  // tooltip (so the numbers can be read) and a second tap on the same group opens the story.
  // A11Y: each line is a link for screen readers; its label ends with the story it opens
  let tappedAge = null;
  hits
    .attr("role", "link")
    .style("cursor", "pointer")
    .on("click", (event, d) => {
      if (event.pointerType === "touch" && tappedAge !== d.age) {
        tappedAge = d.age;
        return;
      }
      window.location.href = storyUrlB(d.age);
    })
    .on("keydown", (event, d) => {
      if (event.key === "Enter") window.location.href = storyUrlB(d.age);
    });
  highlightAgeB();

  // Reveal: every line starts flat at its share of admissions, then its right end moves to its share of bed days
  const settle = (instant) => {
    const t = (selection) => selection.transition().duration(instant ? 0 : duration()).ease(d3.easeCubicInOut);
    t(lines).attr("y2", (d) => y(d.bedShare));
    t(rightPoints).attr("cy", (d) => y(d.bedShare));
    t(rightLabels).style("opacity", 1);
  };
  if (revealed.b) {
    lines.attr("y2", (d) => y(d.bedShare));
    rightPoints.attr("cy", (d) => y(d.bedShare));
  } else {
    lines.attr("y2", (d) => y(d.caseShare));
    rightPoints.attr("cy", (d) => y(d.caseShare));
    rightLabels.style("opacity", 0);
    revealOnce("chart-b", () => {
      revealed.b = true;
      settle(prefersReducedMotion());
    });
  }

  buildDataTable(
    "table-b",
    "Share of pedestrian admissions and bed days by age group, 2021 (KNIME part 8)",
    [
      { label: "Age group", value: (d) => AGE_LABELS[d.age] },
      { label: "Pedestrian admissions", value: (d) => formatters.count(d.cases), numeric: true },
      { label: "Share of admissions", value: (d) => formatters.pct1(d.caseShare), numeric: true },
      { label: "Pedestrian bed days", value: (d) => formatters.count(d.bedDays), numeric: true },
      { label: "Share of bed days", value: (d) => formatters.pct1(d.bedShare), numeric: true },
    ],
    rows,
  );
};
