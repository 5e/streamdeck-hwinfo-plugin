import streamDeck from "@elgato/streamdeck";
import { historySize } from "../types/graph";
import type { SensorState, Buttons, RegistryData, SensorSnapshot } from "../types/types";

export function populateSensorData(buttons: Buttons, registryData: RegistryData) {
  // Keep the full registry list for the inspector, but index only selected readings.
  const labels = new Map<string, string>();
  const values = new Map<string, string | undefined>();
  for (const { name, value } of registryData.items) {
    if (!name.startsWith("Label") || !registryData.selectedNames.has(value)) continue;
    const index = name.match(/\d+$/)?.[0];
    if (!index) continue;
    labels.set(index, value);
    values.set("Value" + index, undefined);
    values.set("ValueRaw" + index, undefined);
  }
  for (const { name, value } of registryData.items) {
    if (values.has(name)) values.set(name, value);
  }
  const snapshot: SensorSnapshot = new Map();
  for (const [index, label] of labels) {
    if (snapshot.has(label)) continue;
    const value = values.get("Value" + index);
    const raw = values.get("ValueRaw" + index);
    if (value !== undefined && raw !== undefined) snapshot.set(label, { value, raw });
  }

  registryData.history.push(snapshot);
  if (registryData.history.length > historySize) registryData.history.shift();
  const inspected = streamDeck.ui.action;
  for (const [id, button] of Object.entries(buttons)) {
    for (const sensor of button.sensors) {
      const previous = sensor.isBoolean;
      applySnapshot(sensor, snapshot);
      if (id === inspected?.id && previous !== sensor.isBoolean) void sendSensorType(sensor);
    }
  }
}

export function sendSensorType(sensor: SensorState) {
  if (sensor.isBoolean === undefined) return;
  return streamDeck.ui.sendToPropertyInspector({
    event: "sensorType", name: sensor.settings.registryName, isBoolean: sensor.isBoolean,
  });
}

export function applySnapshot(sensor: SensorState, snapshot: SensorSnapshot) {
  const { settings, graph } = sensor;
  const sample = snapshot.get(settings.registryName);
  if (!settings.registryName || !sample) {
    sensor.booleanValue = undefined;
    sensor.numericValue = undefined;
    sensor.lastSensorValue = undefined;
    sensor.rawSensorValue = undefined;
    return;
  }

  const { value: sensorValue, raw: rawSensorValue } = sample;
  const numberOfDecimalPlaces = parseFloat(settings.numberOfDecimalPlaces) || 0;
  const graphMinValue = parseFloat(settings.graphMinValue);
  const graphMaxValue = parseFloat(settings.graphMaxValue);

  const formattedRawSensorValue = formatRawSensorValue(rawSensorValue, numberOfDecimalPlaces);
  const sensorValueUnit = extractSensorValueUnit(sensorValue);
  const formattedSensorValue = `${formattedRawSensorValue}${sensorValueUnit}`.replace("�", "°");

  const booleanRawSensorValue = convertLocalisedStringToBool(rawSensorValue);
  const numeric = rawSensorValue.trim() ? Number(rawSensorValue.replace(",", ".")) : NaN;
  const reading = booleanRawSensorValue === null ? numeric : booleanRawSensorValue ? 100 : 0;
  // Keep the last known type across missing samples, but never reuse a stale state.
  sensor.booleanValue = booleanRawSensorValue ?? undefined;
  if (booleanRawSensorValue !== null || Number.isFinite(numeric)) {
    sensor.isBoolean = booleanRawSensorValue !== null;
  }
  sensor.numericValue = numeric;
  if (Number.isFinite(numeric)) {
    graph.stats.record(numeric, sensorValueUnit.replace("�", "°"));
  }

  sensor.lastSensorValue = formattedSensorValue;
  sensor.rawSensorValue = formattedRawSensorValue;
  graph.addSensorValue(reading, graphMinValue, graphMaxValue);
}

function formatRawSensorValue(rawSensorValue: string, numberOfDecimalPlaces: number): string {
  const parts = rawSensorValue.split(/[\.,]/);
  if (numberOfDecimalPlaces === 0 || parts.length === 1) {
    return parts[0];
  }
  const decimalPart = (parts[1] || "").substring(0, numberOfDecimalPlaces);
  return `${parts[0]}.${decimalPart}`;
}

function extractSensorValueUnit(sensorValue: string): string {
  return sensorValue.includes(" ") ? sensorValue.replace(/.*\s/g, "") : "";
}

function convertLocalisedStringToBool(value: string) {
  const localizedBooleanMap = {
    yes: new Set([
      "yes", "oui", "ja", "sí", "sim", "是", "對", "はい", "예", "có", "نعم", "да", "так", "ano", "áno",
      "igen", "tak", "ja", "kyllä", "ναι", "evet"
    ]),
    no: new Set([
      "no", "non", "nein", "não", "否", "不", "いいえ", "아니요", "không", "لا", "нет", "ні", "ne", "nie",
      "nem", "nej", "ei", "nei", "όχι", "hayır"
    ])
  };

  if (!value) return null;
  const normalizedValue = value.trim().toLowerCase();

  if (localizedBooleanMap.yes.has(normalizedValue)) return true;
  if (localizedBooleanMap.no.has(normalizedValue)) return false;

  return null;
}
