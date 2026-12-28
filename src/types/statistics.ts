import type { SensorSettings } from "./types";

export class Statistics {
  count = 0;
  min = Infinity;
  max = -Infinity;
  avg = 0;
  unit = "";

  record(value: number, unit: string) {
    if (!Number.isFinite(value)) return;
    if (unit !== this.unit) this.reset();
    this.unit = unit;
    this.min = Math.min(this.min, value);
    this.max = Math.max(this.max, value);
    this.count++;
    this.avg += (value - this.avg) / this.count;
  }

  reset() {
    this.count = 0;
    this.min = Infinity;
    this.max = -Infinity;
    this.avg = 0;
  }

  format(key: "min" | "max" | "avg", settings: SensorSettings) {
    if (!this.count) return "—";
    const places = Math.max(0, Math.min(10, Number(settings.numberOfDecimalPlaces) || 0));
    const suffix = settings.customSuffix;
    const unit = !suffix || suffix === "<default>" ? this.unit : suffix.trim() ? suffix : "";
    // Match the live reading's truncation so a displayed minimum cannot exceed it.
    const [whole, fraction = ""] = String(this[key]).split(".");
    if (String(this[key]).includes("e")) return this[key].toFixed(places) + unit;
    const decimals = places ? "." + fraction.slice(0, places).padEnd(places, "0") : "";
    return whole + decimals + unit;
  }
}

type Reading = "current" | "min" | "max" | "avg";

export function selectedRows(s: SensorSettings): Reading[] {
  const rows = [s.statRow1, s.statRow2, s.statRow3, s.statRow4].filter(
    (key): key is Reading => key === "current" || key === "min" || key === "max" || key === "avg"
  );
  return rows.length ? [...new Set(rows)] : ["current"];
}

function escapeXml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

// Fit the selected rows into the key, leaving the gauge ring clear.
export function renderRows(s: SensorSettings, stats: Statistics, current: string): string | undefined {
  const keys = selectedRows(s);
  if (keys.length === 1 && keys[0] === "current") return undefined;
  const gauge = s.graphType === "Gauge";
  const titleSize = Math.min(Number(s.titleFontSize) || 26, 26);
  const titleHeight = s.title ? titleSize + 5 : 0;
  const top = gauge ? 34 : 4 + titleHeight;
  const height = gauge ? 78 : 140 - top;
  const entries = keys.map(key => {
    const live = key === "current";
    const prefix = !live && s.statLabels !== "off" ? key.toUpperCase() + " " : "";
    return {
      text: live ? current : prefix + stats.format(key, s),
      font: live ? s.fontName : s[`${key}Font`] || s.fontName,
      size: Number(live ? s.sensorFontSize : s[`${key}FontSize`]) || 24,
      color: live ? s.sensorColor : s[`${key}Color`],
    };
  });
  const total = entries.reduce((sum, row) => sum + row.size, 0);
  const spaces = entries.length - 1;
  // A blank field preserves the original automatic spacing on existing keys.
  const gapValue = s.statGap ? Number(s.statGap) : NaN;
  const requested = Number.isInteger(gapValue) && Math.abs(gapValue) <= 12 ? gapValue : undefined;
  // Negative gaps bring rows closer without increasing the auto-fitted font sizes.
  const scale = Math.min(1, (height - Math.max(0, requested ?? 3) * spaces) / (total * 1.1));
  const spare = height - total * scale * 1.1;
  const gap = requested ?? (spaces ? Math.min(8, spare / spaces) : 0);
  let y = top + (spare - gap * spaces) / 2;

  function text(value: string, font: string, size: number, center: number, color: string, width: number, title = false) {
    const fitted = Math.min(size, width / Math.max(1, value.length * 0.58));
    const stroke = title ? s.titleOutlineColor : s.sensorOutlineColor;
    const outline = title ? s.titleOutlineWidth : s.sensorOutlineWidth;
    return `<text x="72" y="${center + fitted * 0.34}" text-anchor="middle" font-family="${escapeXml(font)}"
      font-size="${fitted}" font-weight="${s.fontWeight}" fill="${color}" stroke="${stroke}" stroke-width="${outline}">${escapeXml(value)}</text>`;
  }
  let svg = s.title ? text(s.title, s.fontName, titleSize, gauge ? 127 : titleHeight / 2 + 2, s.titleColor, 134, true) : "";
  for (const row of entries) {
    const size = row.size * scale;
    const center = y + size * 0.55;
    const width = gauge ? (Math.abs(center - 74) > 18 ? 72 : 92) : 136;
    svg += text(row.text, row.font, size, center, row.color, width);
    y += size * 1.1 + gap;
  }
  return svg;
}
