"use strict";

// Routing sub-team: click two points on the map, show a driving route A -> B.
// Uses the global `my_map` from index.html (MapLibre GL JS) and the public OSRM demo server.
// Call init_routing() once, right after my_map has been created in init_map().

const ROUTE_SOURCE = 'route';
const ROUTE_LAYER = 'route-line';

let route_point_a = null;   // [lng, lat]
let route_point_b = null;   // [lng, lat]
let route_marker_a = null;
let route_marker_b = null;

function init_routing() {
    // The route line needs a source and a layer, which can only be added once the style has loaded.
    my_map.on('load', () => {
        my_map.addSource(ROUTE_SOURCE, { type: 'geojson', data: empty_route() });
        my_map.addLayer({
            id: ROUTE_LAYER,
            type: 'line',
            source: ROUTE_SOURCE,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#d62828', 'line-width': 5 }
        });
    });

    my_map.on('click', on_map_click);
}

function empty_route() {
    return { type: 'FeatureCollection', features: [] };
}

function reset_route() {
    [route_marker_a, route_marker_b].forEach(m => m && m.remove());
    route_marker_a = route_marker_b = null;
    route_point_a = route_point_b = null;
    my_map.getSource(ROUTE_SOURCE).setData(empty_route());
}

function on_map_click(e) {
    if (!my_map.getSource(ROUTE_SOURCE)) return;        // style not loaded yet
    if (route_point_a && route_point_b) reset_route();  // third click starts over

    // MapLibre and OSRM both use lng,lat order, so no swapping is needed
    const point = [e.lngLat.lng, e.lngLat.lat];

    if (!route_point_a) {
        route_point_a = point;
        route_marker_a = new maplibregl.Marker({ color: '#2a9d8f' })
            .setLngLat(point)
            .addTo(my_map);
    } else {
        route_point_b = point;
        route_marker_b = new maplibregl.Marker({ color: '#d62828' })
            .setLngLat(point)
            .addTo(my_map);
        draw_route(route_point_a, route_point_b);
    }
}

async function draw_route(a, b) {
    const url = 'https://router.project-osrm.org/route/v1/driving/' +
        `${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson`;

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (route_point_b !== b) return;   // user clicked again while we were waiting

        if (data.code !== 'Ok') {
            alert('No route found between these points.');
            return;
        }

        const route = data.routes[0];
        my_map.getSource(ROUTE_SOURCE).setData({
            type: 'Feature',
            properties: {},
            geometry: route.geometry
        });

        // zoom so the whole route is visible
        const coords = route.geometry.coordinates;
        const bounds = coords.reduce(
            (bb, c) => bb.extend(c),
            new maplibregl.LngLatBounds(coords[0], coords[0])
        );
        my_map.fitBounds(bounds, { padding: 60 });

        // distance and duration in a popup on marker B
        const km = (route.distance / 1000).toFixed(1);
        const min = Math.round(route.duration / 60);
        route_marker_b
            .setPopup(new maplibregl.Popup({ offset: 25 }).setText(`${km} km, about ${min} min`))
            .togglePopup();
    } catch (err) {
        console.error(err);
        alert('Routing request failed.');
    }
}
