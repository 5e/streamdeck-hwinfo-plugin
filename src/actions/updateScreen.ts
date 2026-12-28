import type { WillAppearEvent } from "@elgato/streamdeck";
import { thresholdTargets, type Buttons, type SensorSettings, type SensorState, type Threshold, type ThresholdColors } from "../types/types";

export function updateScreen(
  ev: Pick<WillAppearEvent<SensorSettings>, "action">,
  buttons: Buttons
) {
  const button = buttons[ev.action.id];
  const sensor = button.sensors[button.activeIndex];
  const { graph } = sensor;
  const settings = thresholdColors(sensor);
  const value = getSensorValue(settings, sensor);
  return ev.action.setImage(settings.graphType === "Gauge"
    ? graph.generateArcSvg(settings, value)
    : graph.generateSvg(settings, value));
}

// Apply the most extreme crossed threshold without changing the saved palette.
function thresholdColors({ settings, numericValue, isBoolean, booleanValue }: SensorState): SensorSettings {
  if (isBoolean) {
    if (settings.booleanMode !== "on" || booleanValue === undefined) return settings;
    return applyColors(settings, settings.booleanColors?.[booleanValue ? "yes" : "no"]);
  }
  const { thresholdMode, thresholds } = settings;
  if ((thresholdMode !== "above" && thresholdMode !== "below") ||
      numericValue === undefined || !Number.isFinite(numericValue) || !thresholds?.length) {
    return settings;
  }

  const above = thresholdMode === "above";
  let best = above ? -Infinity : Infinity;
  let match: Threshold | undefined;
  for (const rule of thresholds) {
    if (typeof rule.value !== "string" || !rule.value.trim()) continue;
    const limit = Number(rule.value);
    if (!Number.isFinite(limit)) continue;
    if (above ? limit <= numericValue && limit >= best : limit >= numericValue && limit <= best) {
      best = limit;
      match = rule;
    }
  }
  if (!match) return settings;

  // Only the winning rule overrides the normal colours. Never inherit a lower rule.
  if (match.colors) return applyColors(settings, match.colors);
  const legacyTargets = settings.thresholdTargets ?? ["sensorColor"];
  return applyColors(settings, Object.fromEntries(legacyTargets.map(key => [key, match.color])));
}

function applyColors(settings: SensorSettings, colors?: ThresholdColors): SensorSettings {
  if (!colors) return settings;
  const palette = { ...settings };
  for (const target of thresholdTargets) {
    const color = colors[target];
    if (color && /^#[0-9a-f]{6}$/i.test(color)) palette[target] = color;
  }
  return palette;
}

function getSensorValue(settings: SensorSettings, sensor: SensorState): string {
  if (settings["customSuffix"] == "" || settings["customSuffix"] == "<default>") {
    // If user hasn't put anything in the field, show default suffix
    // <default> is legacy compatibility
    return sensor["lastSensorValue"] ?? "ERROR";
  } else {
    // Check if customSuffix is only whitespace, if it is, don't add anything, user might want to remove the suffix.
    const sensorValueChecked = sensor["rawSensorValue"] ?? "ERROR";

    if (sensorValueChecked == "ERROR") {
      return "ERROR";
    } else {
      if (settings["customSuffix"].trim() == "") {
        return sensorValueChecked;
      } else {
        return sensorValueChecked + settings["customSuffix"];
      }
    }
  }
}
