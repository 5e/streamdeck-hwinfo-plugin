import {
	action,
	DidReceiveSettingsEvent,
	KeyDownEvent,
	KeyUpEvent,
	SendToPluginEvent,
	SingletonAction,
	WillAppearEvent,
	WillDisappearEvent,
  } from "@elgato/streamdeck";
  import { JsonValue } from "@elgato/utils";
  import { onPopulateSensorList, handleDidReceiveSettings, handleWillAppear, onPopulateFontList } from "./sensorEvents";
  import { SensorSettings, Buttons, RegistryData } from "../types/types";
  import { SensorSelections } from "./sensorSelections";
  import { sendSensorType } from "./populateSensorData";
  import { updateScreen } from "./updateScreen";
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

		if (event === "getSensorType") {
			const sensor = this.buttons[ev.action.id]?.sensors.find(s => s.settings.registryName === payload.name);
			if (sensor) await sendSensorType(sensor);
		} else if (event === "previewSensor") {
			const button = this.buttons[ev.action.id];
			const index = button?.sensors.findIndex(sensor => sensor.id === payload.id);
			if (button && index >= 0) {
				button.activeIndex = index;
				await updateScreen(ev, this.buttons);
			}
		} else if (event === "populateSensorList") {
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
		if (button?.pressedAt === undefined) return;
		const held = Date.now() - button.pressedAt;
		button.pressedAt = undefined;
		if (held < 1000) {
			if (button.sensors.length < 2) return;
			button.activeIndex = (button.activeIndex + 1) % button.sensors.length;
			return updateScreen(ev, this.buttons);
		}
		const sensor = button.sensors[button.activeIndex];
		const statsActive = selectedRows(sensor.settings).some(row => row !== "current");
		const peakActive = sensor.settings.graphType === "Gauge" && sensor.settings.gaugePeak === "on";
		if (statsActive || peakActive) {
			sensor.graph.stats.reset();
			return ev.action.showOk();
		}
	}

	override onWillDisappear(
		ev: WillDisappearEvent<SensorSettings>
	): void | Promise<void> {
		const button = this.buttons[ev.action.id];
		if (!button) return;

		clearInterval(button.graphInterval);
		button.graphInterval = undefined;
		button.pressedAt = undefined;

		if (!button.sensors.some(sensor => sensor.settings.registryName)) {
			delete this.buttons[ev.action.id];
		}
	}
  
	override onDidReceiveSettings(
	  ev: DidReceiveSettingsEvent<SensorSettings>
	): void | Promise<void> {
	  handleDidReceiveSettings(ev, this.buttons, this.registryData);
	  this.selections.changed(ev.action.id);
	}
  
	override async onWillAppear(ev: WillAppearEvent<SensorSettings>) {
		const rendered = handleWillAppear(ev, this.buttons, this.registryData);
		this.selections.changed(ev.action.id);
		await rendered;
	}
  }
