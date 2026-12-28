import streamDeck from "@elgato/streamdeck";

import { populateRegistryData } from "./actions/populateRegistryData";
import { Sensor } from "./actions/sensor";


streamDeck.logger.setLevel("debug");

const sensor = new Sensor();
streamDeck.actions.registerAction(sensor);

streamDeck.connect().then(async () => {
  await sensor.selections.load();
  const poll = () => {
    sensor.selections.refreshIfDue();
    populateRegistryData(sensor.registryData, sensor.buttons);
  };
  poll();
  setInterval(poll, 1000);
});
