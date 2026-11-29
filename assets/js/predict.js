/* File: assets/js/predict.js
 * Purpose: "Make a guess first": one short question before a story's chart. The reader answers (a choice between
 *          categories, or a percentage on a slider), then sees the real values from the data beside their guess.
 *          Predicting before looking helps readers notice and remember the gap between what they expected and what
 *          the data show (Kim, Reinecke & Hullman, 2017). Each question loads the one CSV it needs (paths from
 *          DATA_FILES) and computes its answer, so the answer always matches the data. Markup on the page:
 *          <section class="predict" data-predict="key"> with an <h2> (the question) and an empty .predict-body.
 *          Revealing fires a "predictreveal" event, which the Home page uses to show the two colour fields.
 * Project: COS30045 · Team MienTayDuo · "Few cases, long stays"
 */

// Blank or "n.p." cells are missing (null), never 0, as in load-data.js
const predictNumber = (value) => {
  const text = String(value ?? "").trim().replace(/,/g, "");
  if (text === "" || text.toLowerCase() === "n.p.") return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
};
const predictText = (value) => String(value ?? "").trim().replace(/\s+/g, " ");

// Loads one data file and converts its columns by the same contract as load-data.js (text columns stay text)
const loadPredictFile = (key) =>
  d3.csv(DATA_FILES[key].path).then((rawRows) =>
    rawRows.map((raw) => {
      const row = {};
      Object.entries(raw).forEach(([column, value]) => {
        const name = column.trim();
        row[name] = DATA_FILES[key].text.includes(name) ? predictText(value) : predictNumber(value);
      });
      return row;
    }),
  );

// The questions. "choice": items(rows) → [{ label, value }], the highest value is the answer.
// "slider": setup(rows) → { start, actual, context }, the reader guesses `actual` as a percentage; result(d) states it.
const PREDICT_QUESTIONS = {
  "home-share": {
    type: "slider",
    file: "shares",
    color: COLORS.bedDays,
    range: { min: 0, max: 30, step: 0.5 },
    setup: (rows) => {
      const row = rows.find((r) => r["Calendar year"] === LATEST_YEAR);
      return { start: row.admission_share_pct, actual: row.bed_day_share_pct, context: row.admission_share_pct };
    },
    prompt: (d) =>
      `Pedestrians were ${formatters.pct1(d.context)} of road-injury admissions in ${LATEST_YEAR}. ` +
      "What share of the days those patients spent in hospital do you think was theirs?",
    actualLabel: "Pedestrians' share of bed days",
    result: (d) =>
      `${formatters.pct1(d.actual)} of the bed days: ${formatters.ratio1(d.actual / d.context)} times their share of admissions.`,
  },
  "young-share": {
    type: "slider",
    file: "age",
    color: COLORS.admissions,
    range: { min: 0, max: 40, step: 0.5 },
    setup: (rows) => {
      const young = rows.find((r) => r["Age group"] === AGE_ORDER[0]);
      const ages = rows.filter((r) => AGE_ORDER.includes(r["Age group"]));
      const allShare = (100 * d3.sum(ages, (r) => r.ped_admissions)) / d3.sum(ages, (r) => r.Hospitalisations);
      return { start: allShare, actual: young.ped_share_of_age_pct, context: allShare };
    },
    prompt: (d) =>
      `Across all ages, ${formatters.pct1(d.context)} of road-injury admissions in ${LATEST_YEAR} were pedestrians. ` +
      "For children aged 0–7, what share do you think it was?",
    actualLabel: "Children aged 0–7",
    result: (d) => `${formatters.pct1(d.actual)}: ${formatters.ratio1(d.actual / d.context)} times the all-ages share.`,
  },
  "age-rate": {
    type: "choice",
    file: "age",
    color: COLORS.bedDays,
    items: (rows) =>
      AGE_ORDER.map((age) => rows.find((r) => r["Age group"] === age))
        .filter((r) => r && r.ped_bed_days_per_100k !== null)
        .map((r) => ({ label: AGE_LABELS[r["Age group"]], value: r.ped_bed_days_per_100k })),
    format: (v) => formatters.dec0(v),
    unit: "pedestrian bed days per 100,000 people, 2021",
  },
  "vehicle-days": {
    type: "choice",
    file: "vehicle",
    color: COLORS.bedDays,
    items: (rows) =>
      VEHICLES.map((v) => ({ v, row: rows.find((r) => r.Counterparty === v.key) }))
        // Small-numbers rule (SPEC §2.3): a vehicle with fewer than MIN_CELL admissions is not offered
        .filter(({ row }) => row && row.Hospitalisations !== null && row.Hospitalisations >= MIN_CELL)
        .map(({ v, row }) => ({ label: v.label, value: row.bed_days_per_case })),
    format: (v) => formatters.dec1(v),
    unit: "days in hospital per admission, 2016–2021",
  },
  "season-peak": {
    type: "choice",
    file: "seasonAverage",
    color: COLORS.admissions,
    items: (rows) =>
      SEASON_ORDER.map((season) => rows.find((r) => r.season === season))
        .filter((r) => r && r.ped_index !== null)
        .map((r) => ({ label: r.season, value: r.ped_index })),
    format: (v) => formatters.dec1(v),
    unit: "pedestrian admissions index, where 100 is an average season, 2011–2019",
  },
};

// One row of the answer: label, bar, value. Bars are drawn in HTML (no axis needed: the value is written beside it).
const predictBar = (parent, { label, value, max, color, note }) => {
  const row = parent.append("div").attr("class", "predict-bar");
  row.append("span").attr("class", "predict-bar-label").text(label);
  const track = row.append("span").attr("class", "predict-bar-track").attr("aria-hidden", "true");
  track
    .append("i")
    .style("background", color)
    .style("width", "0%")
    .transition()
    .duration(duration())
    .ease(d3.easeCubicOut)
    .style("width", `${Math.max(1, (100 * value) / max)}%`);
  row.append("span").attr("class", "predict-bar-value").text(note);
  return row;
};

const markRevealed = (section, id) => {
  section.classed("is-revealed", true);
  document.dispatchEvent(new CustomEvent("predictreveal", { detail: { id } }));
};

// ---------- Choice: pick one category ----------
const buildChoice = (section, body, question, rows, id) => {
  const items = question.items(rows);
  const top = items.reduce((best, item) => (item.value > best.value ? item : best), items[0]);
  const max = d3.max(items, (d) => d.value);
  body.append("p").attr("class", "predict-prompt").text("Pick one, then compare it with the data.");
  // A11Y: the options are real buttons in a labelled group; after the pick they show their values as text, and the
  // result is announced in a status region that also takes focus
  const options = body
    .append("div")
    .attr("class", "predict-options")
    .attr("role", "group")
    .attr("aria-label", "Your guess");
  const result = body.append("p").attr("class", "predict-result").attr("role", "status").attr("tabindex", -1);
  options
    .selectAll("button")
    .data(items)
    .join("button")
    .attr("type", "button")
    .attr("class", "predict-option")
    .text((d) => d.label)
    .on("click", (event, pick) => {
      options.selectAll("button").attr("disabled", true);
      options.remove();
      const answer = body.insert("div", ".predict-result").attr("class", "predict-answer");
      items.forEach((item) => {
        const tags = [item === top ? "highest" : null, item === pick ? "your pick" : null].filter(Boolean);
        predictBar(answer, {
          label: item.label,
          value: item.value,
          max,
          color: item === top || item === pick ? question.color : COLORS.comparison,
          note: `${question.format(item.value)}${tags.length ? ` · ${tags.join(" · ")}` : ""}`,
        }).classed("is-top", item === top);
      });
      result.text(
        `${top.label}: ${question.format(top.value)} ${question.unit}. ` +
          (pick === top ? "You picked it." : `You picked ${pick.label} (${question.format(pick.value)}).`),
      );
      result.node().focus({ preventScroll: true });
      markRevealed(section, id);
    });
};

// ---------- Slider: guess a percentage ----------
const buildSlider = (section, body, question, rows, id) => {
  const d = question.setup(rows);
  const inputId = `guess-${id}`;
  body.append("p").attr("class", "predict-prompt").text(question.prompt(d));
  // A11Y: a native range input with a visible label and a live output of the current guess
  const controls = body.append("div").attr("class", "controls predict-controls");
  const label = controls.append("label").attr("for", inputId).text("Your guess ");
  const output = label.append("output").attr("for", inputId).text(formatters.pct1(d.start));
  const input = controls
    .append("input")
    .attr("type", "range")
    .attr("id", inputId)
    .attr("min", question.range.min)
    .attr("max", question.range.max)
    .attr("step", question.range.step)
    .property("value", d.start)
    .on("input", function () {
      output.text(formatters.pct1(+this.value));
    });
  const answer = body.append("div").attr("class", "predict-answer");
  const result = body.append("p").attr("class", "predict-result").attr("role", "status").attr("tabindex", -1);
  const reveal = (guess) => {
    controls.selectAll("input, button").attr("disabled", true);
    const max = Math.max(d.actual, guess ?? 0) * 1.15;
    if (guess !== null) {
      predictBar(answer, { label: "Your guess", value: guess, max, color: COLORS.comparison, note: formatters.pct1(guess) });
    }
    predictBar(answer, { label: question.actualLabel, value: d.actual, max, color: question.color, note: formatters.pct1(d.actual) });
    result.text(question.result(d) + (guess === null ? "" : ` You guessed ${formatters.pct1(guess)}.`));
    result.node().focus({ preventScroll: true });
    markRevealed(section, id);
  };
  controls
    .append("button")
    .attr("type", "button")
    .attr("class", "predict-reveal")
    .text("Reveal")
    .on("click", () => reveal(+input.property("value")));
  controls
    .append("button")
    .attr("type", "button")
    .attr("class", "link-button predict-skip")
    .text("Skip, show me")
    .on("click", () => reveal(null));
};

const initPredict = () => {
  d3.selectAll("[data-predict]").each(function () {
    const section = d3.select(this);
    const id = this.dataset.predict;
    const question = PREDICT_QUESTIONS[id];
    const body = section.select(".predict-body");
    if (!question || body.empty()) return;
    loadPredictFile(question.file)
      .then((rows) => (question.type === "choice" ? buildChoice : buildSlider)(section, body, question, rows, id))
      .catch((error) => {
        console.error(`Question "${id}" could not load its data:`, error);
        body.append("p").attr("class", "chart-message").attr("role", "status").text("The data for this question could not be loaded.");
        markRevealed(section, id); // whatever waits for the answer (the Home colour fields) is shown anyway
      });
  });
};

initPredict();
