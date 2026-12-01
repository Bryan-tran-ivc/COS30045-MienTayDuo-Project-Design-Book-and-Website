/* File: assets/js/charts/chart-home-beds.js
 * Purpose: The data figures on the Home page, all drawn from the 2021 row of pedestrian_share_by_year.csv and the
 *          all-road-injury totals: (1) the opening picture, one bed icon per hospital bed filled every day; (2) the
 *          widths of the blue and orange fields follow the pedestrian shares of admissions and bed days, shown after
 *          the reader's guess; (3) "where do the beds come from?" drawn as three picture panels, each named by a
 *          plain question rather than an arithmetic sign: how many people (one person figure = 20 admissions), how long
 *          each stays (one square = one day, pedestrians against all road injuries) and the beds filled every day
 *          (one bed icon = one bed). Sizes are in HOME_BEDS (shared-constants.js).
 * Project: COS30045 · Team MienTayDuo · "Few cases, long stays"
 */

// Lays out the people as a loose crowd: a grid whose cells match a person's tall shape, each figure at a fixed
// random place inside its cell (the seed keeps the crowd the same on every visit)
const casePeople = (count, panelWidth, panelHeight) => {
  const ratio = ICONS.person.ratio;
  const columns = Math.max(1, Math.round(Math.sqrt((ratio * count * panelWidth) / panelHeight)));
  const rows = Math.ceil(count / columns);
  const cellWidth = panelWidth / columns;
  const cellHeight = Math.min(panelHeight / rows, cellWidth * ratio * 1.25);
  const height = Math.max(10, cellHeight * HOME_BEDS.caseFill);
  const width = height / ratio;
  const random = d3.randomLcg(HOME_BEDS.scatterSeed);
  const offsetY = (panelHeight - cellHeight * rows) / 2;
  return d3.range(count).map((i) => ({
    x: (i % columns) * cellWidth + random() * (cellWidth - width),
    y: offsetY + Math.floor(i / columns) * cellHeight + random() * (cellHeight - height),
    width,
    height,
  }));
};

// One square per day for each of the two stays; the last square of a stay is cut to its fraction of a day
const dayRows = (pedDays, allDays, panelWidth, panelHeight) => {
  const longest = Math.ceil(Math.max(pedDays, allDays));
  const size = Math.max(8, Math.min(32, Math.floor((panelWidth - HOME_BEDS.dayGap * (longest - 1)) / longest)));
  const rowGap = size * 1.9;
  const top = (panelHeight - (size * 2 + rowGap)) / 2;
  const row = (days, y, key) =>
    d3
      .range(Math.ceil(days))
      .map((i) => ({ key, x: i * (size + HOME_BEDS.dayGap), y, width: size * Math.min(1, days - i), size }))
      // A last part-day thinner than a tenth of a square would read as a stray line, so it is left out of the drawing
      .filter((d) => d.width >= size * 0.1);
  return {
    size,
    pedestrian: row(pedDays, top + size * 0.9, "ped"),
    all: row(allDays, top + size * 0.9 + size + rowGap, "all"),
    labelY: { ped: top + size * 0.9 - 8, all: top + size * 0.9 + size + rowGap - 8 },
  };
};

// The ward: one bed per icon, in rows of HOME_BEDS.bedColumns
const bedIcons = (count, panelWidth, panelHeight) => {
  const columns = HOME_BEDS.bedColumns;
  const rows = Math.ceil(count / columns);
  const ratio = ICONS.bed.ratio;
  const rowGap = HOME_BEDS.bedGap * 2;
  const byWidth = (panelWidth - HOME_BEDS.bedGap * (columns - 1)) / columns;
  const byHeight = (panelHeight - rowGap * (rows - 1)) / rows / ratio;
  const width = Math.max(8, Math.min(byWidth, byHeight));
  const height = width * ratio;
  const offsetY = (panelHeight - (rows * height + (rows - 1) * rowGap)) / 2;
  return d3.range(count).map((i) => ({
    x: (i % columns) * (width + HOME_BEDS.bedGap),
    y: offsetY + Math.floor(i / columns) * (height + rowGap),
    width,
    height,
  }));
};

// The opening picture: one bed with a patient in it for every bed filled on an average day, drawn in rows like a ward
const drawHeroBeds = (bedCount) => {
  const container = d3.select("#hero-beds");
  if (container.empty()) return;
  const width = Math.max(240, Math.floor(container.node().getBoundingClientRect().width));
  const columns = HOME_BEDS.bedColumns;
  const gap = Math.max(4, Math.round(width / 60));
  const bedWidth = (width - gap * (columns - 1)) / columns;
  const bedHeight = bedWidth * ICONS.bed.ratio;
  const rowGap = gap * 1.8;
  const rows = Math.ceil(bedCount / columns);
  const height = Math.ceil(rows * bedHeight + (rows - 1) * rowGap);
  const href = iconHref("bed");
  container.select("svg").remove();
  // A11Y: a picture of the number in the caption next to it, so it has a short text alternative
  const svg = container
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("role", "img")
    .attr("aria-label", `${bedCount} hospital beds, one for each bed filled on an average day in ${LATEST_YEAR}`);
  const beds = svg
    .selectAll("use")
    .data(d3.range(bedCount))
    .join("use")
    .attr("class", "hero-bed")
    .attr("href", href)
    .attr("x", (i) => (i % columns) * (bedWidth + gap))
    .attr("y", (i) => Math.floor(i / columns) * (bedHeight + rowGap))
    .attr("width", bedWidth)
    .attr("height", bedHeight)
    .attr("fill", COLORS.bedDays);
  // Entrance: the beds fill one by one, as on a ward (only the first time, and not with reduced motion)
  if (revealed.hero || !duration()) return;
  revealed.hero = true;
  beds
    .attr("opacity", 0)
    .transition()
    .delay((i) => HOME_BEDS.heroDelay + i * HOME_BEDS.heroStagger)
    .duration(duration(HOME_BEDS.heroFade))
    .attr("opacity", 1);
};

// The two colour fields: widths follow the two shares (5.9 : 11.4). If the page asks the reader to guess first
// (predict.js, "home-share"), the fields stay equal and the bed-day share stays hidden until the guess is revealed.
const sizeInkBands = (latest) => {
  const bands = d3.select(".ink-bands");
  if (bands.empty()) return;
  const show = () => {
    bands.classed("is-revealed", true);
    d3.select(".ink-band--cases").style("--share", latest.admission_share_pct);
    d3.select(".ink-band--days").style("--share", latest.bed_day_share_pct);
  };
  const guess = document.querySelector('[data-predict="home-share"]');
  if (!guess || guess.classList.contains("is-revealed") || bands.classed("is-revealed")) {
    show();
    return;
  }
  document.addEventListener("predictreveal", (event) => {
    if (event.detail.id === "home-share") show();
  });
};

const drawHomeBeds = () => {
  const latest = chartData.shares.find((row) => row["Calendar year"] === LATEST_YEAR);
  const derived = chartData.derived;
  if (!latest || !derived.bedsPerDay || !derived.allBedDaysPerCase) throw new Error("2021 values are missing");

  drawHeroBeds(Math.round(derived.bedsPerDay));
  sizeInkBands(latest);

  // Where the beds come from: how many people, how long each stays, the beds that fills every day
  const container = d3.select("#ward");
  const width = Math.max(280, Math.floor(container.node().getBoundingClientRect().width));
  const stacked = width < BREAKPOINT_MOBILE;
  const panelHeight = HOME_BEDS.height[stacked ? "mobile" : "desktop"];
  const panelWidth = stacked ? width : (width - HOME_BEDS.panelGap * 2) / 3;
  const panelStep = panelHeight + HOME_BEDS.labelHeight;
  const height = stacked ? panelStep * 3 + HOME_BEDS.panelGap * 2 : panelStep;

  const caseCount = Math.round(latest.Hospitalisations / HOME_BEDS.casesPerSquare);
  const bedCount = Math.round(derived.bedsPerDay);

  // Only the chart itself (a direct child), not the icons in the legend below it
  container.selectAll(":scope > svg").remove();
  // A11Y: one picture with a text alternative that states every number in it (the numbers are also in the text below)
  const svg = container
    .insert("svg", "figcaption")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-labelledby", "ward-svg-title ward-svg-desc");
  svg.append("title").attr("id", "ward-svg-title").text(`Where the ${bedCount} beds come from, pedestrians, ${LATEST_YEAR}`);
  svg
    .append("desc")
    .attr("id", "ward-svg-desc")
    .text(
      `${formatters.count(latest.Hospitalisations)} pedestrians were admitted (one figure for every ${HOME_BEDS.casesPerSquare}). ` +
        `Each stayed ${formatters.dec1(latest.bed_days_per_case)} days in hospital on average, against ${formatters.dec1(derived.allBedDaysPerCase)} ` +
        `for all road injuries. Together they kept ${bedCount} hospital beds full on an average day.`,
    );

  const panel = (index) =>
    svg
      .append("g")
      .attr("class", "ward-panel")
      .attr(
        "transform",
        stacked
          ? `translate(0, ${index * (panelStep + HOME_BEDS.panelGap)})`
          : `translate(${index * (panelWidth + HOME_BEDS.panelGap)}, 0)`,
      );
  const label = (g, text) => g.append("text").attr("class", "ward-label").attr("x", 0).attr("y", 18).text(text);

  // Panel 1: how many people (the numbers themselves are in the three steps under the figure)
  const cases = panel(0);
  label(cases, "1 · How many people");
  cases
    .append("g")
    .attr("transform", `translate(0, ${HOME_BEDS.labelHeight})`)
    .selectAll("use")
    .data(casePeople(caseCount, panelWidth, panelHeight))
    .join("use")
    .attr("class", "ward-mark")
    .attr("href", iconHref("person"))
    .attr("x", (d) => d.x)
    .attr("y", (d) => d.y)
    .attr("width", (d) => d.width)
    .attr("height", (d) => d.height)
    .attr("fill", COLORS.admissions);

  // Panel 2: how long each stays, pedestrians against all road injuries
  const days = panel(1);
  label(days, "2 · How long each stays");
  const rows = dayRows(latest.bed_days_per_case, derived.allBedDaysPerCase, panelWidth, panelHeight);
  const daysBody = days.append("g").attr("transform", `translate(0, ${HOME_BEDS.labelHeight})`);
  daysBody
    .selectAll("rect")
    .data([...rows.pedestrian, ...rows.all])
    .join("rect")
    .attr("class", "ward-mark")
    .attr("x", (d) => d.x)
    .attr("y", (d) => d.y)
    .attr("width", (d) => d.width)
    .attr("height", (d) => d.size)
    .attr("fill", (d) => (d.key === "ped" ? COLORS.bedDays : COLORS.comparison));
  daysBody
    .append("text")
    .attr("class", "ward-row-label")
    .attr("y", rows.labelY.ped)
    .text(`Pedestrians: ${formatters.dec1(latest.bed_days_per_case)} days`);
  daysBody
    .append("text")
    .attr("class", "ward-row-label")
    .attr("y", rows.labelY.all)
    .text(`All road injuries: ${formatters.dec1(derived.allBedDaysPerCase)} days`);

  // Panel 3: the beds that fills, every day
  const beds = panel(2);
  label(beds, "3 · Beds filled every day");
  beds
    .append("g")
    .attr("transform", `translate(0, ${HOME_BEDS.labelHeight})`)
    .selectAll("use")
    .data(bedIcons(bedCount, panelWidth, panelHeight))
    .join("use")
    .attr("class", "ward-mark")
    .attr("href", iconHref("bed"))
    .attr("x", (d) => d.x)
    .attr("y", (d) => d.y)
    .attr("width", (d) => d.width)
    .attr("height", (d) => d.height)
    .attr("fill", COLORS.bedDays);

  // Entrance: the marks appear in turn the first time the figure scrolls into view (not with reduced motion)
  const marks = svg.selectAll(".ward-mark");
  if (revealed.home) return;
  marks.attr("opacity", 0);
  revealOnce("ward", () => {
    revealed.home = true;
    svg
      .selectAll(".ward-mark")
      .transition()
      .duration(duration())
      .delay((d, i) => (duration() ? i * HOME_BEDS.stagger : 0))
      .attr("opacity", 1);
  });
};
