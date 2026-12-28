import type { WillAppearEvent } from "@elgato/streamdeck";
import type { Buttons, SensorSettings, SensorState } from "../types/types";

export function updateScreen(
  ev: Pick<WillAppearEvent<SensorSettings>, "action">,
  buttons: Buttons
) {
  const button = buttons[ev.action.id];
  const sensor = button.sensors[button.activeIndex];
  const { settings, graph } = sensor;
  const value = getSensorValue(settings, sensor);
  return ev.action.setImage(settings.graphType === "Gauge"
    ? graph.generateArcSvg(settings, value)
    : graph.generateSvg(settings, value));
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
