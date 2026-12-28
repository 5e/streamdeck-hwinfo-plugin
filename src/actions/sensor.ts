import {
	action,
	streamDeck,
	DidReceiveSettingsEvent,
	KeyDownEvent,
	KeyUpEvent,
	PropertyInspectorDidAppearEvent,
	SendToPluginEvent,
	SingletonAction,
	WillAppearEvent,
	WillDisappearEvent,
  } from "@elgato/streamdeck";
  import { JsonValue } from "@elgato/utils";
  import { onPopulateSensorList, handleDidReceiveSettings, handleWillAppear, onPopulateFontList } from "./sensorEvents";
  import { SensorSettings, Buttons, RegistryData } from "../types/types";
  import { SensorSelections } from "./sensorSelections";
  import { selectedRows } from "../types/statistics";

  @action({ UUID: "com.5e.hwinfo-reader.sensor" })
  export class Sensor extends SingletonAction<SensorSettings> {
	buttons: Buttons = {};
	registryData: RegistryData = {
		history: [],
		selectedNames: new Set(),
		items: []
	};

	readonly selections = new SensorSelections(this.buttons, this.registryData);

	override async onSendToPlugin(ev: SendToPluginEvent<JsonValue, SensorSettings>) {
		const payload = ev.payload as { [key: string]: any };
		const event = payload?.event ?? 'defaultEvent';

		if (event === "populateSensorList") {
			await onPopulateSensorList(this.registryData);
		} else if (event === "populateFontList") {
			// Handle populateFontList event if needed
			await onPopulateFontList();
		}
	}

	override onKeyDown(ev: KeyDownEvent<SensorSettings>) {
		const button = this.buttons[ev.action.id];
		if (button) button.pressedAt = Date.now();
	}

	override onKeyUp(ev: KeyUpEvent<SensorSettings>) {
		const button = this.buttons[ev.action.id];
		if (!button?.pressedAt) return;
		const held = Date.now() - button.pressedAt;
		button.pressedAt = undefined;
		const statsActive = selectedRows(button.settings).some(row => row !== "current");
		const peakActive = button.settings.graphType === "Gauge" && button.settings.gaugePeak === "on";
		if (held >= 1000 && (statsActive || peakActive)) {
			button.graph.stats.reset();
			return ev.action.showOk();
		}
	}

	override onWillDisappear(
		ev: WillDisappearEvent<SensorSettings>
	): void | Promise<void> {
		//ensures a queue of actions doesn't build up else after you switch screens these will all be executed at once
		clearInterval(this.buttons[ev.action.id]["graphInterval"]);
		this.buttons[ev.action.id]["graphInterval"] = undefined;
		this.buttons[ev.action.id].pressedAt = undefined;
	}
  
	override onDidReceiveSettings(
	  ev: DidReceiveSettingsEvent<SensorSettings>
	): void | Promise<void> {
	  handleDidReceiveSettings(ev, this.buttons);
	  this.selections.changed(ev.action.id);
	}
  
	override async onWillAppear(ev: WillAppearEvent<SensorSettings>) {
		await handleWillAppear(ev, this.buttons, this.registryData);
		this.selections.changed(ev.action.id);
	}
  }
