import streamDeck, {
  DidReceiveSettingsEvent,
  WillAppearEvent,
} from "@elgato/streamdeck";
import { SensorSettings, SensorState, Button, Buttons, RegistryData } from "../types/types";
import { Graph } from "../types/graph";
import { applySnapshot } from "./populateSensorData";
import { updateScreen } from "./updateScreen";
import { getFonts2, IFontInfo } from 'font-list';

export async function onPopulateSensorList(
  registryData: RegistryData
) {
  //Filter global settings by only returning items where the name field has "Label" in it 
  let filteredRegistry = registryData.items.filter(
      (item) => item.name.includes("Label")
    ).map((item) => {
      return {
        label: item.value,
        value: item.value,
      };
  });

  //If the register is empty, return "You have not enabled sensors in HWiNFO Gadget, press help for setup instructions."
  if (filteredRegistry.length == 0) {
    filteredRegistry.push({
      label: "You have not enabled sensors in HWiNFO Gadget, press help for setup instructions.",
      value: "You have not enabled sensors in HWiNFO Gadget, press help for setup instructions.",
    });
  }

  await streamDeck.ui.sendToPropertyInspector({
    event: "populateSensorList",
    items: filteredRegistry
  });
}

export async function onPopulateFontList() {
	// Read system fonts and pass them to the property inspector
	let fonts: IFontInfo[] = await getFonts2({disableQuoting: true});

	// The SVG version used by stream deck has issues with font families with specific weights. 
	// e.g. Franklin Gothic Medium does not work, we have to set it to Frankilin Gothic with weight seperately

	let fontFamilies = fonts.map(font => font.familyName);
	
	// Remove duplicates
	fontFamilies = Array.from(new Set(fontFamilies));

	// Sort alphabetically
	fontFamilies.sort((a, b) => a.localeCompare(b));

	await streamDeck.ui.sendToPropertyInspector({
		event: "populateFontList",
		items: fontFamilies.map(font => ({ label: font, value: font }))
	});
}

function applySettings(button: Button, settings: SensorSettings, history: RegistryData["history"]) {
  const active = button.sensors[button.activeIndex]?.id;
  const previous = new Map(button.sensors.map(sensor => [sensor.id, sensor]));
  const profiles = { primary: settings, ...settings.additionalSensors };
  const sensors: SensorState[] = [];
  for (const [id, profile] of Object.entries(profiles)) {
    const next = mapSettings(profile);
    if (!next.registryName) continue;
    const existing = previous.get(id);
    if (existing && existing.settings.registryName !== next.registryName && id === active) {
      button.pressedAt = undefined;
    }
    if (existing && existing.settings.registryName === next.registryName) {
      existing.settings = next;
      sensors.push(existing);
      continue;
    }
    const sensor: SensorState = {
      id, settings: next, graph: new Graph(), lastSensorValue: undefined, rawSensorValue: undefined,
    };
    // First appearance can use cached readings. Reassigning a slot starts fresh.
    if (!existing) {
      for (const snapshot of history) applySnapshot(sensor, snapshot);
    }
    sensors.push(sensor);
  }
  if (!sensors.length) {
    sensors.push({ id: "primary", settings: mapSettings(settings), graph: new Graph(),
      lastSensorValue: undefined, rawSensorValue: undefined });
  }
  button.sensors = sensors;
  button.activeIndex = Math.max(0, sensors.findIndex(sensor => sensor.id === active));
}

export function handleDidReceiveSettings(
  ev: DidReceiveSettingsEvent<SensorSettings>,
  buttons: Buttons,
  data: RegistryData
) {
  const button = buttons[ev.action.id];
  if (button) applySettings(button, ev.payload.settings, data.history);
}

export function handleWillAppear(
  ev: WillAppearEvent<SensorSettings>,
  buttons: Buttons,
  registryData: RegistryData
) {
  const button = buttons[ev.action.id] ??= { sensors: [], activeIndex: 0 };
  applySettings(button, ev.payload.settings, registryData.history);
  button.graphInterval ??= setInterval(() => updateScreen(ev, buttons), 1000);
  return updateScreen(ev, buttons);
}

export function mapSettings(settings: SensorSettings) {
  return {
    booleanMode: settings.booleanMode ?? "off",
    booleanColors: settings.booleanColors,
    thresholdMode: settings.thresholdMode ?? "off",
    thresholdTargets: settings.thresholdTargets,
    thresholds: settings.thresholds,
    registryName: defaultIfEmpty(settings.registryName, ""),
    title: defaultIfEmpty(settings.title, ""),
    backgroundColor: defaultIfEmpty(settings.backgroundColor, "#000000"),
    graphColor: defaultIfEmpty(settings.graphColor, "#103B00"),
    graphFill: defaultIfEmpty(settings.graphFill, "Solid"),
    graphFillOpacity: defaultIfEmpty(settings.graphFillOpacity, "100"),
    graphHistorySeconds: defaultIfEmpty(settings.graphHistorySeconds, "72"),
    sensorFontSize: defaultIfEmpty(settings.sensorFontSize, "38"),
    titleFontSize: defaultIfEmpty(settings.titleFontSize, "26"),
    fontName: defaultIfEmpty(settings.fontName, "Franklin Gothic"),
	fontWeight: defaultIfEmpty(settings.fontWeight, "400"),
    graphMinValue: defaultIfEmpty(settings.graphMinValue, "0"),
    graphMaxValue: defaultIfEmpty(settings.graphMaxValue, "100"),
    graphType: defaultIfEmpty(settings.graphType, "Graph"),
    statRow1: defaultIfEmpty(settings.statRow1, "current"),
    statRow2: defaultIfEmpty(settings.statRow2, "off"),
    statRow3: defaultIfEmpty(settings.statRow3, "off"),
    statRow4: defaultIfEmpty(settings.statRow4, "off"),
    statGap: defaultIfEmpty(settings.statGap, ""),
    statLabels: defaultIfEmpty(settings.statLabels, "on"),
    minColor: defaultIfEmpty(settings.minColor, "#70CFFF"),
    maxColor: defaultIfEmpty(settings.maxColor, "#FF9966"),
    avgColor: defaultIfEmpty(settings.avgColor, "#8FE5B5"),
    minFontSize: defaultIfEmpty(settings.minFontSize, "24"),
    maxFontSize: defaultIfEmpty(settings.maxFontSize, "24"),
    avgFontSize: defaultIfEmpty(settings.avgFontSize, "24"),
    minFont: defaultIfEmpty(settings.minFont, ""),
    maxFont: defaultIfEmpty(settings.maxFont, ""),
    avgFont: defaultIfEmpty(settings.avgFont, ""),
    gaugePeak: defaultIfEmpty(settings.gaugePeak, "off"),
    gaugePeakColor: defaultIfEmpty(settings.gaugePeakColor, "#FF9966"),
    customSuffix: defaultIfEmpty(settings.customSuffix, ""),
    numberOfDecimalPlaces: defaultIfEmpty(settings.numberOfDecimalPlaces, "0"),
    titleColor: defaultIfEmpty(settings.titleColor, "#808080"),
    titleOutlineColor: defaultIfEmpty(settings.titleOutlineColor, "#808080"),
    sensorColor: defaultIfEmpty(settings.sensorColor, "#FFFFFF"),
	sensorOutlineColor: defaultIfEmpty(settings.sensorOutlineColor, "#FFFFFF"),
    graphHighlightColor: defaultIfEmpty(settings.graphHighlightColor, "#1a6200"),
    sensorAlignment: defaultIfEmpty(settings.sensorAlignment, "135"),
    titleAlignment: defaultIfEmpty(settings.titleAlignment, "26"),
	sensorOutlineWidth: defaultIfEmpty(settings.sensorOutlineWidth, "0"),
	titleOutlineWidth: defaultIfEmpty(settings.titleOutlineWidth, "0"),
  };
};

function defaultIfEmpty(value: string | undefined, defaultValue: string) {
  return value === undefined || value === "" ? defaultValue : value;
}
