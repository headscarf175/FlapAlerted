export function toTimeElapsed(secondsIn) {
    const secondsMinute = 60;
    const secondsHour = secondsMinute * 60;
    const secondsDay = secondsHour * 24;
    const days = Math.floor(secondsIn / secondsDay);
    const hours = Math.floor((secondsIn % secondsDay) / secondsHour).toString().padStart(2, "0");
    const minutes = Math.floor((secondsIn % secondsHour) / secondsMinute).toString().padStart(2, "0");
    const seconds = Math.floor(secondsIn % secondsMinute).toString().padStart(2, "0");
    if (days !== 0) {
        return `${days}d ${Number(hours)}h`;
    }
    return `${hours}:${minutes}:${seconds}`;
}

export function getRelativeTime(dateInput) {
    const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
    const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);

    const ranges = [
        { label: "year", seconds: 31536000 },
        { label: "month", seconds: 2592000 },
        { label: "day", seconds: 86400 },
        { label: "hour", seconds: 3600 },
        { label: "minute", seconds: 60 },
        { label: "second", seconds: 1 },
    ];

    for (const r of ranges) {
        const value = Math.floor(diffSeconds / r.seconds);
        if (value >= 1) {
            return `${value} ${r.label}${value !== 1 ? "s" : ""} ago`;
        }
    }

    return "just now";
}

const million = 1000000;
const billion = million * 1000;
const trillion = billion * 1000;

export function truncateRouteChanges(routeChanges) {
    if (routeChanges < million) {
        return Number(routeChanges).toLocaleString();
    } else if (routeChanges >= million && routeChanges < billion) {
        return `${Number(routeChanges / million).toFixed(1)}M`;
    } else if (routeChanges >= billion && routeChanges < trillion) {
        return `${Number(routeChanges / billion).toFixed(1)}B`;
    } else if (routeChanges >= trillion) {
        return `${Number(routeChanges / trillion).toFixed(1)}T`;
    }
    return routeChanges;
}