import {lineChart} from "../chart";
import {el, getJSON, show} from "../page";
import {toTimeElapsed} from "../util";

const params = new URL(location.href).searchParams;
const prefix = params.get("prefix");
const userDefined = params.get("userDefined") === "true";
const timestamp = params.get("timestamp");

function stop(title, message) {
    el("title").textContent = title;
    el("status").textContent = message;
    show("status", true);
}

async function load() {
    if (!prefix) return stop("No prefix", "There is no prefix in this link.");
    const query = `prefix=${encodeURIComponent(prefix)}`;
    const past = `../flaps/historical/prefix?${query}`;
    try {
        let json;
        if (timestamp) {
            json = await getJSON(`${past}&timestamp=${encodeURIComponent(timestamp)}`);
        } else {
            json = await getJSON(`../${userDefined ? "userDefined" : "flaps"}/prefix?${query}`);
            json ??= await getJSON(past);
        }
        if (json === null) return stop(prefix, "We have no report for this prefix. It may have expired.");
        draw(json);
    } catch (error) {
        stop(prefix, `Could not load the report: ${error.message}`);
    }
}

function draw(json) {
    const isPast = Boolean(json.Event && json.EventKey);
    const event = isPast ? json.Event : json;
    const end = isPast ? json.EventKey.Timestamp : Math.floor(Date.now() / 1000);
    const seconds = Math.max(1, end - event.FirstSeen);

    document.title = `${event.Prefix}, flap report`;
    el("title").textContent = event.Prefix;
    if (isPast) {
        el("status").textContent = `This flap ended ${formatTime(end)}.`;
        show("status", true);
        el("durationLabel").textContent = "Flapped for";
    }
    el("total").textContent = event.TotalPathChanges.toLocaleString();
    el("firstSeen").textContent = formatTime(event.FirstSeen);
    el("duration").textContent = toTimeElapsed(seconds);
    el("average").textContent = (event.TotalPathChanges / seconds).toFixed(2);
    show("report", true);

    drawPaths(event.PathHistory ?? []);
    if (!userDefined) drawRate(event.RateSecHistory ?? [], end);
}

function drawRate(history, end) {
    // One value a minute. The first covers a partial minute, so leave it out.
    const values = history.slice(1);
    if (!values.length) return;
    show("rate", true);
    const chart = lineChart("chartRate", [{label: "Changes per second", token: "--c1", fill: "origin"}], {
        y: {suggestedMin: 0, suggestedMax: 15},
        tooltip: {label: (c) => `${c.parsed.y}/s`}
    });
    chart.data.labels = values.map((_, i) => (end - 60 * (values.length - 1 - i)) * 1000);
    chart.data.datasets[0].data = values;
    chart.update();
}

function drawPaths(paths) {
    if (!paths.length) {
        el("rows").textContent = "No paths yet. Reload in a minute.";
        return;
    }
    const groups = new Map();
    for (const item of paths) {
        const count = item.ac + item.sc + item.wc;
        const group = groups.get(item.Path[0]) ?? {count: 0, items: []};
        group.count += count;
        group.items.push({...item, count});
        groups.set(item.Path[0], group);
    }
    const sorted = [...groups.values()].sort((a, b) => b.count - a.count);
    el("rows").replaceChildren(...sorted.map((group) => {
        const box = document.createElement("div");
        box.className = "group";
        for (const item of group.items.sort((a, b) => b.count - a.count)) {
            const line = document.createElement("div");
            line.className = "path";
            const count = document.createElement("span");
            count.className = "count";
            count.textContent = `${item.count} (${item.ac}/${item.sc}/${item.wc})`;
            const hops = document.createElement("span");
            hops.className = "hops";
            for (const asn of item.Path) {
                const hop = document.createElement("span");
                hop.textContent = asn;
                hop.dataset.asn = asn;
                hop.style.backgroundColor = asnToColor(asn);
                hops.append(hop);
            }
            line.append(count, hops);
            box.append(line);
        }
        return box;
    }));
}

/* The same ASN always gets the same colour, and close numbers get different ones. */
function asnToColor(asn) {
    let num = Number(asn);
    num ^= num >>> 16;
    num = Math.imul(num, 0x7feb352d);
    num ^= num >>> 15;
    num = Math.imul(num, 0x846ca68b);
    num ^= num >>> 16;
    num = Math.abs(num);
    return `hsl(${num % 360}, ${65 + (num % 30)}%, ${40 + (num % 20)}%, 0.3)`;
}

function formatTime(unix) {
    return new Date(unix * 1000).toLocaleString(undefined, {dateStyle: "medium", timeStyle: "short"});
}

el("print").addEventListener("click", () => window.print());

getJSON("../config/asnExplorerURL").then(({asnExplorerUrl: url}) => {
    if (!url) return;
    show("lookupBox", true);
    el("lookup").addEventListener("change", (e) => el("paths").classList.toggle("lookup-on", e.target.checked));
    el("rows").addEventListener("click", (e) => {
        const hop = e.target.closest("[data-asn]");
        if (hop && el("lookup").checked) window.open(url.replace("{asn}", hop.dataset.asn), "_blank", "noopener,noreferrer");
    });
}).catch(() => {});

load();
