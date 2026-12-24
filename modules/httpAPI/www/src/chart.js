import {
    CategoryScale, Chart, Filler, Legend, LinearScale, LineController, LineElement, PointElement, TimeScale, Tooltip
} from "chart.js";
import "chartjs-adapter-date-fns";

Chart.register(CategoryScale, Filler, Legend, LinearScale, LineController, LineElement, PointElement, TimeScale, Tooltip);

Object.assign(Chart.defaults.font, {family: '"Hyperlegible Next", system-ui, sans-serif', size: 13});

const charts = new Set();
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* Colours come from the stylesheet, so charts follow the light and dark themes. */
function paint(chart) {
    const ink = token("--ink"), soft = token("--soft"), rule = token("--rule"), ground = token("--ground");
    for (const set of chart.data.datasets) {
        const colour = token(set.token);
        set.borderColor = set.pointHoverBackgroundColor = colour;
        set.backgroundColor = set.fill === false ? colour : `${colour}38`;
        set.pointHoverBorderColor = ground;
    }
    for (const scale of Object.values(chart.options.scales)) {
        scale.ticks.color = soft;
        scale.border = {display: false};
    }
    chart.options.scales.x.grid = {display: false};
    chart.options.scales.y.grid = {color: rule};
    chart.options.plugins.legend.labels.color = ink;
    Object.assign(chart.options.plugins.tooltip, {
        backgroundColor: ink, titleColor: ground, bodyColor: ground, footerColor: ground
    });
}

/* series: [{label, token, ...Chart.js dataset options}] */
export function lineChart(id, series, {time = true, stacked = false, y = {}, tooltip = {}} = {}) {
    const chart = new Chart(document.getElementById(id), {
        type: "line",
        data: {
            labels: [],
            datasets: series.map((set) => ({
                borderWidth: 2, pointStyle: "rect", pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, data: [], ...set
            }))
        },
        options: {
            animation: false,
            maintainAspectRatio: false,
            interaction: {mode: "index", axis: "x", intersect: false},
            scales: {
                x: {
                    ...(time ? {type: "time", time: {unit: "minute", displayFormats: {minute: "HH:mm"}, tooltipFormat: "HH:mm:ss"}} : {}),
                    ticks: {maxTicksLimit: 6, maxRotation: 0}
                },
                y: {stacked, ticks: {maxTicksLimit: 6, precision: 0}, ...y}
            },
            plugins: {
                legend: {
                    display: series.length > 1,
                    align: "start",
                    labels: {usePointStyle: true, boxWidth: 12, boxHeight: 9, padding: 14}
                },
                tooltip: {usePointStyle: true, padding: 10, cornerRadius: 4, boxPadding: 4, callbacks: tooltip}
            }
        }
    });
    charts.add(chart);
    paint(chart);
    chart.update();
    return chart;
}

function repaint() {
    for (const chart of charts) {
        paint(chart);
        chart.update();
    }
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", repaint);
document.fonts?.ready.then(repaint);
