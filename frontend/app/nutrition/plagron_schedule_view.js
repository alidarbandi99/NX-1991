import { plagronSchedules } from "./plagron_schedule_bank.js";

function element(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

export function mountPlagronSchedules(root) {
  if (root.childElementCount) return;
  for (const chart of plagronSchedules) {
    const heading = element("h2", chart.title);
    const paragraph = element("p");
    const link = element("a", "Manufacturer source");
    link.href = chart.source;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    paragraph.append(link);
    const table = element("table");
    const head = element("thead");
    const headers = element("tr");
    headers.append(element("th", "Week"), element("th", "Tank doses"));
    head.append(headers);
    const body = element("tbody");
    for (const week of chart.weeks) {
      const row = element("tr");
      const number = element("th", String(week.week));
      number.scope = "row";
      const doses = week.doses.map(dose => dose.material + " " + dose.ml_per_10_l).join(", ");
      row.append(number, element("td", doses || "Water only"));
      body.append(row);
    }
    table.append(head, body);
    root.append(heading, paragraph, table);
  }
}
