import { streamDeck } from "@elgato/streamdeck";
import { RegistryData, Buttons } from "../types/types";
import { populateSensorData } from "./populateSensorData";
import Registry from "winreg";

export function populateRegistryData(registryData: RegistryData, buttons: Buttons) {
  let regKey = new Registry({
    hive: Registry.HKCU, // open registry hive HKEY_CURRENT_USER
    key: "\\Software\\HWiNFO64\\VSB",
  });
  
  // Count each completed snapshot once. Never re-sample a stale registry value.
  regKey.values(function (err, items) {
    if (err) {
      streamDeck.logger.error(err.toString());
    }
    registryData.items = err ? [] : items;
    populateSensorData(buttons, registryData);
  });
}
