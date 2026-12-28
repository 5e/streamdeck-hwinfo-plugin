import streamDeck, {
  DidReceiveSettingsEvent,
  WillDisappearEvent,
  WillAppearEvent,
} from "@elgato/streamdeck";
import { SensorSettings, Button, Buttons, RegistryData } from "../types/types";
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

function applySettings(button: Button, settings: SensorSettings) {
  const next = mapSettings(settings);
  if (button.settings.registryName !== next.registryName) {
    button.graph = new Graph();
    button.lastSensorValue = undefined;
    button.rawSensorValue = undefined;
    button.pressedAt = undefined;
  }
  button.settings = next;
}

export function handleDidReceiveSettings(
  ev: DidReceiveSettingsEvent<SensorSettings>,
  buttons: Buttons
) {
  const button = buttons[ev.action.id];
  if (button) applySettings(button, ev.payload.settings);
}

export async function handleWillAppear(
  ev: WillAppearEvent<SensorSettings>,
  buttons: Buttons,
  registryData: RegistryData
) {
  if (!buttons[ev.action.id]) {
    buttons[ev.action.id] = {
      graph: new Graph(),
      lastSensorValue: undefined,
      rawSensorValue: undefined,
      graphInterval: setInterval(() => {
        updateScreen(ev, buttons);
      }, 1000),
      settings: mapSettings(ev.payload.settings),
    };
    // Existing buttons keep sampling while hidden. Replay only on first appearance.
    for (const snapshot of registryData.history) {
      applySnapshot(buttons[ev.action.id], snapshot);
    }
  } else {
    applySettings(buttons[ev.action.id], ev.payload.settings);
    if (buttons[ev.action.id]["graphInterval"] == undefined) {
      buttons[ev.action.id]["graphInterval"] = setInterval(async () => {
        updateScreen(ev, buttons);
      }, 1000);
    }
  }

  updateScreen(ev, buttons);
}

export function mapSettings(settings: SensorSettings) {
  return {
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
