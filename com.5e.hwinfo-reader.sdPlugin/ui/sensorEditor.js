// The first sensor keeps the original settings layout for existing keys.
(async function () {
    const client = SDPIComponents.streamDeckClient;
    const { actionInfo } = await client.getConnectionInfo();
    const settings = actionInfo.payload.settings;
    const extras = settings.additionalSensors ??= {};
    const picker = document.getElementById("profile");
    const remove = document.getElementById("removeSensor");
    const fields = document.querySelectorAll("[data-setting]");
    let editing = "primary";
    let loading = false;

    function profile(id) {
        return id === "primary" ? settings : extras[id];
    }

    function sensorIds() {
        return ["primary", ...Object.keys(extras)];
    }

    function listSensors() {
        const options = sensorIds().map(id => new Option(profile(id).registryName || "Select a sensor", id));
        picker.replaceChildren(...options);
        picker.value = editing;
        remove.disabled = editing === "primary";
    }

    // Coalesce slider, colour picker and text input changes.
    let pending;
    function save() {
        clearTimeout(pending);
        pending = undefined;
        return client.setSettings(settings);
    }
    window.addEventListener("pagehide", () => {
        if (pending !== undefined) save();
    });

    function preview() {
        client.send("sendToPlugin", { event: "previewSensor", id: editing });
    }

    function scheduleSave() {
        clearTimeout(pending);
        pending = setTimeout(() => save().then(preview), 120);
    }

    const mode = document.querySelector('[data-setting="thresholdMode"]');
    const booleanMode = document.querySelector('[data-setting="booleanMode"]');
    const rules = document.getElementById("thresholdRules");
    const sensorTypes = new Map();
    let isBoolean = false;

    client.sendToPropertyInspector.subscribe(({ payload }) => {
        if (payload?.event !== "sensorType") return;
        sensorTypes.set(payload.name, payload.isBoolean);
        if (profile(editing).registryName === payload.name && isBoolean !== payload.isBoolean) {
            renderThresholds();
        }
    });

    function requestSensorType() {
        const name = profile(editing).registryName;
        if (name) client.send("sendToPlugin", { event: "getSensorType", name });
    }

    function updateThresholdOptions() {
        mode.closest("sdpi-item").style.display = isBoolean ? "none" : "";
        booleanMode.closest("sdpi-item").style.display = isBoolean ? "" : "none";
        document.getElementById("thresholdOptions").hidden = (isBoolean ? booleanMode : mode).value === "off";
        document.getElementById("addThreshold").closest("sdpi-item").style.display = isBoolean ? "none" : "";
    }

    // Share the renderer's visibility rules across Colors, threshold controls and previews.
    const colorFields = document.querySelectorAll("#appearance sdpi-color");
    function updateColorVisibility() {
        const sensor = profile(editing);
        const gauge = sensor.graphType === "Gauge";
        const title = Boolean(sensor.title?.trim());
        const selected = [sensor.statRow1 || "current", sensor.statRow2, sensor.statRow3, sensor.statRow4];
        const hasStats = selected.some(row => ["min", "max", "avg"].includes(row));
        const visible = {
            backgroundColor: true,
            graphColor: gauge || (sensor.graphFill !== "None" && Number(sensor.graphFillOpacity ?? 100) > 0),
            graphHighlightColor: !gauge,
            gaugePeakColor: gauge && sensor.gaugePeak === "on",
            titleColor: title,
            titleOutlineColor: title && Number(sensor.titleOutlineWidth) > 0,
            sensorColor: !hasStats || selected.includes("current"),
            // The same outline is also used by MIN, MAX and AVG.
            sensorOutlineColor: Number(sensor.sensorOutlineWidth) > 0,
        };
        for (const field of colorFields) {
            field.closest("sdpi-item").style.display = visible[field.dataset.setting] ? "" : "none";
        }
        for (const target of rules.querySelectorAll("[data-target]")) {
            target.style.display = visible[target.dataset.target] ? "" : "none";
        }    }

    const targets = {
        sensorColor: "Current value",
        titleColor: "Title",
        backgroundColor: "Background",
        graphColor: "Graph fill / gauge",
        graphHighlightColor: "Graph highlight",
        titleOutlineColor: "Title outline",
        sensorOutlineColor: "Sensor outline",
        gaugePeakColor: "Gauge peak",
    };

    function appendRule(rule, expand = false, state = "") {
        const row = document.importNode(document.getElementById("thresholdRule").content, true);
        const item = row.querySelector("details");
        item.open = expand;
        const input = row.querySelector("input");
        const label = row.querySelector(".rule-label");
        const swatches = row.querySelector(".swatches");
        const colors = rule.colors;
        function updateSummary() {
            label.textContent = state || (rule.value ? "Threshold " + rule.value : "New threshold");
            swatches.replaceChildren();
            for (const [key, name] of Object.entries(targets)) {
                if (!colors[key]) continue;
                const chip = document.createElement("span");
                chip.dataset.target = key;
                chip.style.backgroundColor = colors[key];
                chip.title = name;
                swatches.append(chip);
            }
        }

        for (const [key, name] of Object.entries(targets)) {
            const target = document.importNode(document.getElementById("thresholdTarget").content, true);
            target.querySelector(".threshold-target").dataset.target = key;
            const checkbox = target.querySelector("sdpi-checkbox");
            const color = target.querySelector("sdpi-color");
            checkbox.setAttribute("label", name);
            checkbox.value = Boolean(colors[key]);
            color.title = name;
            color.disabled = !checkbox.value;
            color.value = colors[key] ?? colors.sensorColor ?? "#ffb020";
            function changed() {
                color.disabled = !checkbox.value;
                if (checkbox.value) colors[key] = color.value;
                else delete colors[key];
                updateSummary();
                updateColorVisibility();
                scheduleSave();
            }
            checkbox.addEventListener("valuechange", changed);
            color.addEventListener("valuechange", changed);
            item.append(target);
        }
        updateSummary();
        if (state) {
            input.closest("sdpi-item").remove();
            rules.append(row);
            return;
        }
        input.value = rule.value;
        input.addEventListener("input", () => {
            if (!input.validity.valid) return;
            rule.value = input.value;
            label.textContent = rule.value ? "Threshold " + rule.value : "New threshold";
            scheduleSave();
        });
        input.addEventListener("blur", () => {
            if (!input.validity.valid) input.value = rule.value;
        });
        row.querySelector("sdpi-button").onclick = () => {
            const sensor = profile(editing);
            sensor.thresholds = sensor.thresholds.filter(entry => entry !== rule);
            item.remove();
            save().then(preview);
        };
        rules.append(row);
        return input;
    }

    document.getElementById("addThreshold").onclick = () => {
        const thresholds = profile(editing).thresholds ??= [];
        const rule = { value: "", colors: { sensorColor: thresholds.length ? "#ff4444" : "#ffb020" } };
        thresholds.push(rule);
        const input = appendRule(rule, true);
        updateColorVisibility();
        input.closest("sdpi-item").updateComplete.then(() => input.focus());
        save();
    };

    function edit(id) {
        editing = id;
        listSensors();
        loading = true;
        for (const field of fields) {
            field.value = profile(id)[field.dataset.setting] ?? field.defaultValue ?? "";
        }
        renderThresholds();
        requestSensorType();
        loading = false;
        updateVisibility();
    }

    function renderThresholds() {
        rules.replaceChildren();
        const sensor = profile(editing);
        isBoolean = sensorTypes.get(sensor.registryName) === true;
        updateThresholdOptions();
        if (isBoolean) {
            const colors = sensor.booleanColors ??= {
                yes: { sensorColor: "#50d890" },
                no: { sensorColor: "#ff5555" },
            };
            appendRule({ colors: colors.yes }, false, "YES");
            appendRule({ colors: colors.no }, false, "NO");
            updateColorVisibility();
            return;
        }
        for (const rule of sensor.thresholds ?? []) {
            // Convert old shared targets on edit. Unopened keys still render the legacy format.
            if (!rule.colors) {
                const keys = sensor.thresholdTargets ?? ["sensorColor"];
                rule.colors = Object.fromEntries(keys.map(key => [key, rule.color]));
                delete rule.color;
            }
            appendRule(rule);
        }
        delete sensor.thresholdTargets;
        updateColorVisibility();
    }

    for (const field of fields) {
        const numeric = field.matches('input[type="number"]');
        if (numeric) {
            field.setAttribute("aria-label", field.closest("sdpi-item").getAttribute("label"));
            field.title = field.min + " to " + field.max + " (step " + field.step + ")";
            field.addEventListener("blur", () => {
                if (!field.validity.valid) {
                    field.value = profile(editing)[field.dataset.setting] ?? field.defaultValue;
                }
            });
        }
        field.addEventListener(numeric ? "input" : "valuechange", () => {
            if (loading || (numeric && !field.validity.valid)) return;
            const name = field.dataset.setting;
            profile(editing)[name] = field.value;
            if (name === "thresholdMode" || name === "booleanMode") updateThresholdOptions();
            if (name.startsWith("statRow") || ["graphType", "graphFill", "graphFillOpacity", "gaugePeak",
                "title", "titleOutlineWidth", "sensorOutlineWidth"].includes(name)) {
                updateColorVisibility();
            }
            if (name === "registryName") {
                listSensors();
                renderThresholds();
                save().then(() => {
                    requestSensorType();
                    preview();
                });
            } else if (field.localName === "sdpi-select") {
                save().then(preview);
            } else {
                scheduleSave();
            }
        });
    }

    picker.addEventListener("valuechange", () => {
        if (picker.value === editing) return;
        if (pending !== undefined) save();
        edit(picker.value);
        preview();
    });
    document.getElementById("addSensor").onclick = () => {
        const id = "sensor-" + crypto.randomUUID();
        extras[id] = {};
        edit(id);
        save();
        document.querySelector('[data-tab="general"]').click();
    };
    remove.onclick = () => {
        if (editing === "primary") return;
        const ids = sensorIds();
        const previous = ids[ids.indexOf(editing) - 1];
        delete extras[editing];
        edit(previous);
        save().then(preview);
    };
    edit("primary");
})();
