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

    function edit(id) {
        editing = id;
        listSensors();
        loading = true;
        for (const field of fields) {
            field.value = profile(id)[field.dataset.setting] ?? field.defaultValue ?? "";
        }
        loading = false;
        updateVisibility();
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
            if (name === "registryName") listSensors();
            if (field.localName === "sdpi-select") {
                save().then(preview);
            } else {
                clearTimeout(pending);
                pending = setTimeout(() => save().then(preview), 120);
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
