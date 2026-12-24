import "./style.css";

/* On DN42, link to the DN42 names of the same sites. */
if (location.hostname.endsWith(".dn42")) {
    for (const link of document.querySelectorAll("a[data-dn42]")) link.href = link.dataset.dn42;
}

export const el = (id) => document.getElementById(id);
export const show = (id, visible) => { el(id).hidden = !visible; };

/* The API's scraping protection expects the current time in this header. */
export async function getJSON(url) {
    const response = await fetch(url, {headers: {"X-AS": Math.floor(Date.now() / 1000).toString()}});
    if (!response.ok) throw new Error((await response.text()).trim() || `HTTP ${response.status}`);
    return response.json();
}

/* A table row from plain values or nodes. Nothing is parsed as HTML. */
export function row(cells, numeric = []) {
    const tr = document.createElement("tr");
    cells.forEach((value, i) => {
        const td = document.createElement("td");
        td.append(value);
        if (numeric.includes(i)) td.className = "num";
        tr.append(td);
    });
    return tr;
}

export function emptyRow(text, columns) {
    const tr = row([text]);
    tr.firstChild.colSpan = columns;
    tr.firstChild.className = "empty";
    return tr;
}

export function link(text, href) {
    const a = document.createElement("a");
    a.textContent = text;
    a.href = href;
    return a;
}
