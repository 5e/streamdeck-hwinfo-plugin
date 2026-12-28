import { Graph } from "./graph";

export const thresholdTargets = [
	"sensorColor", "titleColor", "backgroundColor", "graphColor", "graphHighlightColor",
	"titleOutlineColor", "sensorOutlineColor", "gaugePeakColor",
] as const;
export type ThresholdTarget = typeof thresholdTargets[number];
export type ThresholdColors = Partial<Record<ThresholdTarget, string>>;
export type Threshold = {
	value: string;
	colors?: ThresholdColors;
	color?: string; // Earlier rules used one colour and a shared target list.
};

export type SensorSettings = {
	booleanMode?: string;
	booleanColors?: { yes: ThresholdColors; no: ThresholdColors };
	thresholdMode?: string;
	thresholdTargets?: ThresholdTarget[];
	thresholds?: Threshold[];
	additionalSensors?: Record<string, SensorSettings>;
	registryName: string;
	title: string;
	backgroundColor: string;
	graphColor: string;
	graphFill: string;
	graphFillOpacity: string;
	graphHistorySeconds: string;
	sensorFontSize: string;
	titleFontSize: string;
	fontName: string;
	fontWeight: string;
	graphMinValue: string;
	graphMaxValue: string;
	graphType: string;
	statRow1: string;
	statRow2: string;
	statRow3: string;
	statRow4: string;
	statGap: string;
	statLabels: string;
	minColor: string;
	maxColor: string;
	avgColor: string;
	minFontSize: string;
	maxFontSize: string;
	avgFontSize: string;
	minFont: string;
	maxFont: string;
	avgFont: string;
	gaugePeak: string;
	gaugePeakColor: string;
	customSuffix: string;
	numberOfDecimalPlaces: string;
	titleColor: string;
	titleOutlineColor: string;
	sensorColor: string;
	sensorOutlineColor: string;
	graphHighlightColor: string;
	sensorAlignment: string;
	titleAlignment: string;
	sensorOutlineWidth: string;
	titleOutlineWidth: string;
};

export type SensorState = {
	numericValue?: number;
	booleanValue?: boolean;
	isBoolean?: boolean;
	id: string;
	graph: Graph;
	lastSensorValue: string | undefined;
	rawSensorValue: string | undefined;
	settings: SensorSettings;
};

export type Button = {
	pressedAt?: number;
	graphInterval?: NodeJS.Timeout;
	sensors: SensorState[];
	activeIndex: number;
};

export type Buttons = { [key: string]: Button };

export type RegistryItem = {
	name: string;
	value: string;
};

export type SensorSnapshot = Map<string, { value: string; raw: string }>;

export type RegistryData = {
	items: RegistryItem[];
	history: SensorSnapshot[];
	selectedNames: Set<string>;
}

export type GraphHistoryEntry = {
	y: number;
	gaugePixels: number;
};
