import streamDeck from "@elgato/streamdeck";
import type { Buttons, RegistryData } from "../types/types";

const day = 24 * 60 * 60 * 1000;
type Selection = { name: string; additional?: string[]; lastSeen: number };
type Settings = { sensorSelections?: Record<string, Selection> };

export class SensorSelections {
  private settings?: Settings;
  private selections = new Map<string, Selection>();
  private nextRefresh = 0;
  private saving = false;
  private dirty = false;

  constructor(private buttons: Buttons, private data: RegistryData) {}

  async load() {
    this.settings = await streamDeck.settings.getGlobalSettings<Settings>();
    this.selections = new Map(Object.entries(this.settings.sensorSelections ?? {}));
    // Merge any action events received while global settings were loading.
    this.refresh(true);
  }

  refreshIfDue() {
    if (Date.now() >= this.nextRefresh) this.refresh();
  }

  private refresh(initial = false) {
    const now = Date.now();
    this.nextRefresh = now + day;
    // A page switch and a removed key both trigger willDisappear.
    for (const [id, selection] of this.selections) {
      if (!(initial && this.buttons[id]) && !this.buttons[id]?.graphInterval && selection.lastSeen <= now - 30 * day) {
        this.selections.delete(id);
        delete this.buttons[id];
        this.dirty = true;
      }
    }
    for (const [id, button] of Object.entries(this.buttons)) {
      if (initial || button.graphInterval) this.record(id, now);
    }
    this.sync();
  }

  changed(id: string) {
    if (this.settings && this.record(id, Date.now())) this.sync();
  }

  private record(id: string, now: number) {
    const names = [...new Set(this.buttons[id]?.sensors.map(s => s.settings.registryName).filter(Boolean))];
    const [name, ...additional] = names;
    const previous = this.selections.get(id);
    if (!name) {
      if (!this.selections.delete(id)) return false;
    } else {
      if (previous?.name === name && JSON.stringify(previous.additional ?? []) === JSON.stringify(additional) && now - previous.lastSeen < day) return false;
      this.selections.set(id, { name, additional, lastSeen: now });
    }
    this.dirty = true;
    return true;
  }

  private sync() {
    const names = new Set<string>();
    for (const { name, additional } of this.selections.values()) {
      names.add(name);
      for (const other of additional ?? []) names.add(other);
    };
    for (const name of this.data.selectedNames) {
      if (!names.has(name)) {
        for (const snapshot of this.data.history) snapshot.delete(name);
      }
    }
    this.data.selectedNames = names;
    void this.save();
  }

  private async save() {
    if (this.saving || !this.settings) return;
    this.saving = true;
    try {
      while (this.dirty) {
        this.dirty = false;
        await streamDeck.settings.setGlobalSettings({
          ...this.settings,
          sensorSelections: Object.fromEntries(this.selections),
        });
      }
    } catch (error) {
      this.dirty = true;
      this.nextRefresh = Date.now() + 60000;
      streamDeck.logger.error(String(error));
    } finally {
      this.saving = false;
    }
  }
}
