import {lineChart} from "./chart";
import {el, emptyRow, getJSON, link, row, show} from "./page";
import {getRelativeTime, toTimeElapsed, truncateRouteChanges} from "./util";

const INTERVAL = 5; // seconds between statistics events
const MAX_POINTS = 51;
const MAX_ROWS = 101;

const perSecond = (n) => (n === -1 ? "..." : `${n}/s`);
const body = (id) => el(id).querySelector("tbody");

/* Charts */
const changes = lineChart("chartChanges", [
    {label: "New paths", token: "--c1", fill: "origin"},
    {label: "Repeats", token: "--c2", fill: "-1"},
    {label: "Withdrawals", token: "--c3", fill: "-1"},
    {label: "From flapping prefixes", token: "--ink", stack: "listed", fill: false, borderDash: [5, 4], pointStyle: "line"}
], {
    stacked: true,
    y: {suggestedMin: 0, suggestedMax: 15},
    tooltip: {
        label: (c) => `${c.dataset.label}: ${c.parsed.y.toFixed(1)}/s`,
        footer: (items) => `Total: ${items.filter((i) => i.dataset.stack !== "listed").reduce((s, i) => s + i.parsed.y, 0).toFixed(1)}/s`
    }
});
const active = lineChart("chartActive", [{label: "Prefixes", token: "--c1"}], {y: {suggestedMin: 0, suggestedMax: 10}});
const routes = lineChart("chartRoutes", [{label: "Routes", token: "--c1"}]);
const liveCharts = [changes, active, routes];

function addPoint(chart, time, values) {
    const {labels, datasets} = chart.data;
    if (labels.length >= MAX_POINTS) {
        labels.shift();
        datasets.forEach((set) => set.data.shift());
    }
    labels.push(time * 1000);
    datasets.forEach((set, i) => set.data.push(values[i]));
}

/* Prefix and peer tables */
let lastPrefixes = null;
let lastPeers = null;
let hideQuiet = localStorage.getItem("fa_hideZeroRate") === "true";
el("hideQuiet").checked = hideQuiet;
el("hideQuiet").addEventListener("change", (e) => {
    hideQuiet = e.target.checked;
    localStorage.setItem("fa_hideZeroRate", hideQuiet.toString());
    drawTables();
});

for (const button of document.querySelectorAll("[data-view]")) {
    button.addEventListener("click", () => {
        for (const other of document.querySelectorAll("[data-view]")) {
            other.setAttribute("aria-pressed", String(other === button));
            show(other.dataset.view, other === button);
        }
    });
}

function fill(id, items, columns, none, toRow) {
    if (!items) {
        body(id).replaceChildren(emptyRow("Waiting for data", columns));
        return;
    }
    const rows = items.slice(0, MAX_ROWS).filter((item) => !hideQuiet || item.RateSec >= 1).map((item) => {
        const tr = toRow(item);
        if (item.RateSec < 1) tr.className = "quiet";
        return tr;
    });
    body(id).replaceChildren(...(rows.length ? rows : [emptyRow(items.length ? "All quiet right now" : none, columns)]));
}

function drawTables() {
    const now = Math.floor(Date.now() / 1000);
    fill("prefixes", lastPrefixes, 4, "Nothing is flapping", (item) => row([
        link(item.Prefix, `analyze/?prefix=${encodeURIComponent(item.Prefix)}`),
        toTimeElapsed(now - item.FirstSeen),
        truncateRouteChanges(item.TotalCount),
        perSecond(item.RateSec)
    ], [1, 2, 3]));
    fill("peers", lastPeers, 3, "No peers are sending changes", (item) => {
        const open = document.createElement("button");
        open.className = "link";
        open.textContent = item.ASN;
        open.dataset.asn = item.ASN;
        return row([open, item.RateSecAvg === -1 ? "..." : `${item.RateSecAvg.toFixed(2)}/s`, perSecond(item.RateSec)], [1, 2]);
    });
}
/* Rows are redrawn every few seconds, so listen on the table itself. */
el("peers").addEventListener("click", (e) => {
    const button = e.target.closest("[data-asn]");
    if (button) showPeer(button.dataset.asn);
});

/* Live statistics */
const recent = [];
let lastSeenTime = 0;

function averageRate(count) {
    recent.push(count);
    if (recent.length > 50) recent.shift();
    const calm = [...recent].sort((a, b) => a - b).slice(0, Math.ceil(recent.length * 0.9));
    return calm.reduce((s, n) => s + n, 0) / calm.length / INTERVAL;
}

function update(event, draw) {
    const {Stats: stats, List: list, ListPeers: peers, Sessions: sessions} = JSON.parse(event.data);
    if (stats.Time <= lastSeenTime) return; // already applied from the replay
    lastSeenTime = stats.Time;

    if (sessions !== -1) {
        el("openSessions").textContent = sessions;
        show("noBGPFeeds", sessions === 0);
    }
    const rate = averageRate(stats.Changes);
    addPoint(changes, stats.Time, [
        stats.Changes - stats.SamePathChanges - stats.WithdrawalChanges,
        stats.SamePathChanges, stats.WithdrawalChanges, stats.ListedChanges
    ].map((n) => n / INTERVAL));
    addPoint(active, stats.Time, [stats.Active]);
    addPoint(routes, stats.Time, [stats.RouteCount]);

    // Replayed events carry no lists.
    if (list) lastPrefixes = list.sort((a, b) => b.TotalCount - a.TotalCount);
    if (peers) lastPeers = peers.sort((a, b) => b.RateSecAvg - a.RateSecAvg);
    if (!draw) return;

    el("figFlapping").textContent = lastPrefixes ? lastPrefixes.length : "...";
    el("figRate").textContent = `${rate.toFixed(rate < 10 ? 1 : 0)}/s`;
    el("figRoutes").textContent = stats.RouteCount.toLocaleString();
    drawTables();
    liveCharts.forEach((chart) => chart.update());
}

function applyCapabilities(data) {
    const p = data.UserParameters;
    el("version").textContent = ` ${data.Version}`;
    el("criteria").textContent = p.RouteChangeCounter === 0
        ? "Every route change is listed, and dropped after a quiet minute."
        : `Listed after ${p.OverThresholdTarget} min above ${p.RouteChangeCounter} changes a minute, dropped after ${p.UnderThresholdTarget} min below ${p.ExpiryRouteChangeCounter}.`;
    el("openHistory").hidden = data.HistoryProviderAvailable === false;
    if (data.modHttp.maxUserDefined === 0) {
        for (const field of el("trackForm").querySelectorAll("input, button")) field.disabled = true;
        show("trackOff", true);
    }
}

const stream = new EventSource("flaps/statStream");
stream.addEventListener("u", (event) => update(event, true));
stream.addEventListener("c", (event) => update(event, false));
stream.addEventListener("ready", (event) => {
    applyCapabilities(JSON.parse(event.data));
    drawTables();
    liveCharts.forEach((chart) => chart.update());
});
stream.onerror = () => show("connectionLost", true);
stream.onopen = () => {
    // The server replays recent history on every connection, so start clean.
    for (const chart of liveCharts) {
        chart.data.labels = [];
        chart.data.datasets.forEach((set) => { set.data = []; });
    }
    recent.length = 0;
    lastSeenTime = 0;
    show("connectionLost", false);
};

/* Dialogs */
for (const dialog of document.querySelectorAll("dialog")) {
    dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
}

async function openList(name, url, columns, none, toRow) {
    const status = el(`${name}Status`);
    status.textContent = "Loading";
    status.hidden = false;
    body(name).replaceChildren();
    el(`${name}Dialog`).showModal();
    try {
        const items = await getJSON(url);
        body(name).replaceChildren(...(items?.length ? toRow(items) : [emptyRow(none, columns)]));
        status.hidden = true;
    } catch (error) {
        status.textContent = `Could not load this: ${error.message}`;
    }
}

el("openSessions").addEventListener("click", () => openList("sessions", "sessions", 4, "No feeds are connected", (feeds) => {
    const now = Math.floor(Date.now() / 1000);
    return feeds.sort((a, b) => (a.Hostname || a.RouterID).localeCompare(b.Hostname || b.RouterID)).map((feed) => row([
        feed.Hostname || feed.RouterID, feed.Remote, toTimeElapsed(now - feed.EstablishTime), Number(feed.ImportCount).toLocaleString()
    ], [2, 3]));
}));

el("openHistory").addEventListener("click", () => openList("history", "flaps/historical/list", 3, "No past flaps recorded", (events) =>
    events.map(({Prefix, Timestamp, AvgChangeRate}) => {
        const ended = document.createElement("time");
        const date = new Date(Timestamp * 1000);
        ended.dateTime = date.toISOString();
        ended.title = date.toLocaleString();
        ended.textContent = getRelativeTime(date);
        return row([
            link(Prefix, `analyze/?prefix=${encodeURIComponent(Prefix)}&timestamp=${Timestamp}`), ended, AvgChangeRate.toFixed(2)
        ], [2]);
    })
));

let peerChart = null;
async function showPeer(asn) {
    const status = el("peerStatus");
    el("peerTitle").textContent = `AS${asn}`;
    status.textContent = "Loading";
    show("peerChartBox", false);
    if (!el("peerDialog").open) el("peerDialog").showModal();
    try {
        const data = await getJSON(`peers/asn?asn=${encodeURIComponent(asn)}`);
        const history = data?.RateSecHistory;
        if (!history?.length) {
            status.textContent = "We have no recent changes from this peer.";
            return;
        }
        status.textContent = `${data.RateSecAvg.toFixed(2)} route changes a second on average over the last hour.`;
        show("peerChartBox", true);
        peerChart ??= lineChart("chartPeer", [{label: "Changes per second", token: "--c1", fill: "origin"}], {time: false, y: {beginAtZero: true}});
        peerChart.data.labels = history.map((_, i) => `${history.length - 1 - i} min ago`);
        peerChart.data.datasets[0].data = history;
        peerChart.update();
    } catch (error) {
        status.textContent = `Could not load this peer: ${error.message}`;
    }
}
el("peerForm").addEventListener("submit", (e) => {
    e.preventDefault();
    showPeer(el("peerAsn").value.trim());
});
