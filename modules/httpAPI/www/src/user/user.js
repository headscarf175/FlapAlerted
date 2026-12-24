import {lineChart} from "../chart";
import {el, show} from "../page";

const INTERVAL = 5;
const MAX_POINTS = 50;
const chart = lineChart("chartRouteChange", [{label: "Changes per second", token: "--c1", fill: "origin"}], {
    y: {suggestedMin: 0, suggestedMax: 15},
    tooltip: {label: (c) => `${c.parsed.y.toFixed(1)}/s`}
});

function fail(message) {
    el("error").textContent = message;
    show("error", true);
    show("mainInfo", false);
}

const prefix = new URL(location.href).searchParams.get("prefix")?.trim();
if (!prefix) {
    fail("There is no prefix in this link.");
} else {
    const stream = new EventSource(`../userDefined/subscribe?prefix=${encodeURIComponent(prefix)}`);
    let last = null;
    let failed = false;

    stream.addEventListener("e", (event) => {
        failed = true;
        stream.close();
        show("connectionLost", false);
        fail(event.data);
    });
    stream.addEventListener("valid", () => {
        last = null;
        el("prefix").textContent = prefix;
        el("prefixLink").href = `../analyze/?prefix=${encodeURIComponent(prefix)}&userDefined=true`;
    });
    stream.addEventListener("u", (event) => {
        const {Count: count, Sessions: sessions} = JSON.parse(event.data);
        show("noBGPFeeds", sessions === 0);
        el("totalChanges").textContent = count.toLocaleString();
        if (last !== null) {
            const {labels, datasets: [set]} = chart.data;
            labels.push(Date.now());
            set.data.push((count - last) / INTERVAL);
            if (labels.length > MAX_POINTS) {
                labels.shift();
                set.data.shift();
            }
            chart.update();
        }
        last = count;
    });
    stream.onerror = () => { if (!failed) show("connectionLost", true); };
    stream.onopen = () => show("connectionLost", false);
}
