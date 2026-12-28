import { GraphHistoryEntry, SensorSettings } from "./types";
import { Statistics, renderRows } from "./statistics";

export const historySize = 73;

export class Graph {
  readonly stats = new Statistics();
  graphHistory: GraphHistoryEntry[] = [];

  addSensorValue(
    sensorValue: number,
    graphMinValue: number,
    graphMaxValue: number
  ) {
    if (this.graphHistory.length >= historySize) {
      this.graphHistory.shift();
    }

    let yCoordinate =
      144 -
      ((sensorValue - graphMinValue) / (graphMaxValue - graphMinValue)) * 144;

    let gaugePixels =
      272 * ((sensorValue - graphMinValue) / (graphMaxValue - graphMinValue));
    //add new entry
    this.graphHistory.push({
      y: yCoordinate,
      gaugePixels: gaugePixels,
    });
  }

  private renderHistory(settings: SensorSettings): string {
    // A window of N one-second intervals needs N + 1 samples, including both ends.
    const requested = Number(settings.graphHistorySeconds);
    const seconds = requested === 18 || requested === 36 ? requested : historySize - 1;
    const samples = this.graphHistory.slice(-(seconds + 1));
    const opacity = boundedNumber(settings.graphFillOpacity, 0, 100, 100) / 100;
    const gradient = settings.graphFill === "Gradient";
    const showFill = settings.graphFill !== "None" && opacity > 0;
    const fill = gradient ? "url(#fade)" : settings.graphColor;
    let svg = "";
    if (gradient && showFill) {
      svg += `<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${settings.graphColor}"/>
        <stop offset="1" stop-color="${settings.graphColor}" stop-opacity="0.04"/>
      </linearGradient></defs>`;
    }

    // Draw each continuous run separately so missing readings leave gaps.
    let line = "";
    let startX = 0;
    for (let i = 0; i < samples.length; i++) {
      const y = samples[i].y;
      if (!Number.isFinite(y)) continue;
      const x = i * 144 / seconds;
      if (!line) {
        startX = x;
        line = `M ${x} ${y}`;
      } else {
        const mid = (i - 0.5) * 144 / seconds;
        line += ` Q ${mid} ${samples[i - 1].y}, ${x} ${y}`;
      }
      if (Number.isFinite(samples[i + 1]?.y)) continue;
      if (x > startX) {
        if (showFill) {
          const area = line + ` L ${x} 144 L ${startX} 144 Z`;
          const alpha = opacity === 1 ? "" : ` fill-opacity="${opacity}"`;
          svg += `<path d="${area}" fill="${fill}"${alpha} stroke="none" />`;
          // Preserve the original under-stroke for opaque solid fills.
          if (!gradient && opacity === 1) {
            svg += `<path d="${line}" fill="none" stroke="${settings.graphColor}" stroke-width="2" />`;
          }
        }
        svg += `<path d="${line}" fill="none" stroke="${settings.graphHighlightColor}" stroke-width="3" />`;
      }
      line = "";
    }
    return svg;
  }

  generateSvg(
	settings: SensorSettings,
	sensorValue: string
  ) {
    let svgBuilder = `<svg
        height="144"
        width="144"
        xmlns="http://www.w3.org/2000/svg"
        xmlns:xlink="http://www.w3.org/1999/xlink"
      >
        <rect height="144" width="144" fill="${settings.backgroundColor}"></rect>`;

    if (this.graphHistory.length > 1) {
      svgBuilder += this.renderHistory(settings);
    }

    const rows = renderRows(settings, this.stats, sensorValue);
    if (rows !== undefined) return `data:image/svg+xml;,${encodeURIComponent(svgBuilder + rows + "</svg>")}`;

	// If outline width is 0, set the stroke to the same color as fill
	let titleStrokeColor = settings.titleOutlineWidth == "0" ? settings.titleColor : settings.titleOutlineColor;
	let sensorStrokeColor = settings.sensorOutlineWidth == "0" ? settings.sensorColor : settings.sensorOutlineColor;

    svgBuilder += `<text
        x="72"
        y="${getYValue(settings.titleFontSize, settings.titleAlignment)}"
        font-family="${settings.fontName}"
        font-size="${settings.titleFontSize}"
        font-weight="${settings.fontWeight}"
        fill="${settings.titleColor}"
		stroke="${titleStrokeColor}"
		stroke-width="${settings.titleOutlineWidth}"
        text-anchor="middle"
      >${settings.title}</text>`;

    svgBuilder += `<text
        x="72"
        y="${getYValue(settings.sensorFontSize, settings.sensorAlignment)}"
        font-family="${settings.fontName}"
        font-size="${settings.sensorFontSize}"
		font-weight="${settings.fontWeight}"
		stroke-width="${settings.sensorOutlineWidth}"
        stroke="${sensorStrokeColor}"
        fill="${settings.sensorColor}"
        text-anchor="middle"
      >${sensorValue}</text>`;

    svgBuilder += `</svg>`;

    let svgImage = `data:image/svg+xml;,${encodeURIComponent(svgBuilder)}`;
    return svgImage;
  }

  generateArcSvg(
    settings: SensorSettings,
	sensorValue: string
  ) {
    let svgBuilder = `<svg
		height="144"
		width="144"
		xmlns="http://www.w3.org/2000/svg"
		xmlns:xlink="http://www.w3.org/1999/xlink"
		>
      	<rect height="144" width="144" fill="${settings.backgroundColor}"></rect>`;

    const rows = renderRows(settings, this.stats, sensorValue);
    if (this.graphHistory.length > 0 || rows !== undefined || settings.gaugePeak === "on") {
        const latest = this.graphHistory.at(-1)?.gaugePixels ?? 0;
        const arc = "M 117.96266658713867 112.56725658119235 A 60 60 0 1 0 26.037333412861322 112.56725658119235";
        function segment(value: number, color: string) {
          const pixels = Number.isFinite(value) ? Math.max(0, Math.min(272, value)) : 0;
          return `<path fill="none" stroke="${color}" stroke-dashoffset="${pixels - 273}" stroke-dasharray="${pixels} 1000" stroke-width="20" d="${arc}"/>`;
        }
        svgBuilder += `<path fill="none" stroke="#626464" stroke-width="20" d="${arc}"/>`;
        const min = parseFloat(settings.graphMinValue);
        const range = parseFloat(settings.graphMaxValue) - min;
        if (settings.gaugePeak === "on" && this.stats.count && range > 0) {
          svgBuilder += segment(272 * (this.stats.max - min) / range, settings.gaugePeakColor);
        }
        svgBuilder += segment(latest, settings.graphColor);
        if (rows !== undefined) return `data:image/svg+xml;,${encodeURIComponent(svgBuilder + rows + "</svg>")}`;

		// If outline width is 0, set the stroke to the same color as fill
		let titleStrokeColor = settings.titleOutlineWidth == "0" ? settings.titleColor : settings.titleOutlineColor;
		let sensorStrokeColor = settings.sensorOutlineWidth == "0" ? settings.sensorColor : settings.sensorOutlineColor;

		svgBuilder += `<text
					x="72"
					y="130"
					font-family="${settings.fontName}"
					font-size="${settings.titleFontSize}"
					font-weight="${settings.fontWeight}"
					stroke="${titleStrokeColor}"
					stroke-width="${settings.titleOutlineWidth}"
					fill="${settings.titleColor}"
					text-anchor="middle"
					>${settings.title}</text>`;

		svgBuilder += `<text
				x="72"
				y="83"
				font-family="${settings.fontName}"
				font-size="${settings.sensorFontSize}"
				font-weight="${settings.fontWeight}"
				stroke="${sensorStrokeColor}"
				stroke-width="${settings.sensorOutlineWidth}"
				fill="${settings.sensorColor}"
				text-anchor="middle"
				>${sensorValue}</text>`;

		svgBuilder += `</svg>`;

		let svgImage = `data:image/svg+xml;,${encodeURIComponent(svgBuilder)}`;
		return svgImage;
    }
  }
}

function boundedNumber(value: string, min: number, max: number, fallback: number) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

function getYValue(sensorFontSize: string, verticalAlign: string) {
  const sensorFontSizePx = parseInt(sensorFontSize, 10);
  let yPosition;
  switch (verticalAlign) {
	// Legacy behaviour for predefined alignments
    case "top":
      yPosition = sensorFontSizePx; // Adjust to ensure the text stays within bounds
      break;
    case "middle":
      yPosition = 72 + sensorFontSizePx / 2; // Adjust to ensure the text stays centered
      break;
    case "bottom":
      yPosition = 144 - sensorFontSizePx / 3; // Adjust to ensure the text stays within bounds
      break;
	default:
		// New behaviour, we are letting them choose specific pixel value, just let it through
		yPosition = parseInt(verticalAlign, 10);
  }
  return yPosition;
}
