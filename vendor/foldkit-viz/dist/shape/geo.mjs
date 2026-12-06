//#region src/shape/geo.ts
const DEG = Math.PI / 180;
const REF_SCALE = 150;
function makeProjection(raw, scale, translate) {
	const [tx, ty] = translate;
	const fn = (lng, lat) => {
		const [rx, ry] = raw(lng * DEG, lat * DEG);
		return [tx + scale * rx, ty - scale * ry];
	};
	const proj = Object.assign(fn, {
		_scale: scale,
		_translate: translate,
		_raw: raw,
		withScale(s) {
			return makeProjection(raw, s, translate);
		},
		withTranslate(t) {
			return makeProjection(raw, scale, t);
		},
		fitExtent(extent, object) {
			const b = geoBoundsRaw(makeProjection(raw, REF_SCALE, [0, 0]), object);
			if (!b) return proj;
			const [[bx0, by0], [bx1, by1]] = b;
			const dx = bx1 - bx0;
			const dy = by1 - by0;
			if (dx === 0 || dy === 0) return proj;
			const [[ex0, ey0], [ex1, ey1]] = extent;
			const w = ex1 - ex0;
			const h = ey1 - ey0;
			const k = Math.min(w / dx, h / dy) * REF_SCALE;
			return makeProjection(raw, k, [ex0 + (w - k * (bx0 + bx1) / REF_SCALE) / 2, ey0 + (h - k * (by0 + by1) / REF_SCALE) / 2]);
		},
		fitSize(size, object) {
			return proj.fitExtent([[0, 0], [size[0], size[1]]], object);
		}
	});
	return proj;
}
function makeProjectionFactory(raw, defaultScale, defaultTranslate = [480, 250]) {
	return (config = {}) => makeProjection(raw, config.scale ?? defaultScale, config.translate ?? defaultTranslate);
}
/** Equirectangular (plate carrée) — D3 parity scale */
const geoEquirectangular = makeProjectionFactory((lambda, phi) => [lambda, phi], 152.63);
/**
* Mercator — conformal cylindrical, preserves shapes. The poles are infinitely far away,
* so, as d3-geo does, the map stops at a square extent of ±π around its centre (about
* ±85.05° latitude): y is held there, and a line to a pole ends at the edge.
* Source: https://github.com/d3/d3-geo/blob/main/src/projection/mercator.js (reclip)
*/
const geoMercator = makeProjectionFactory((lambda, phi) => [lambda, Math.max(-Math.PI, Math.min(Math.PI, Math.log(Math.tan(Math.PI / 4 + phi / 2))))], 961 / (2 * Math.PI));
/**
* Natural Earth 1 — pseudocylindrical, pleasing aesthetics.
* D3-geo parity: x = λ·k(φ²), y = φ·j(φ²) where k and j are polynomial
* functions of latitude. Meridians converge toward the poles correctly.
* Source: https://github.com/d3/d3-geo/blob/main/src/projection/naturalEarth1.js
*/
const geoNaturalEarth1 = makeProjectionFactory((lambda, phi) => {
	const phi2 = phi * phi;
	const phi4 = phi2 * phi2;
	return [lambda * (.8707 - .131979 * phi2 + phi4 * (-.013791 + phi4 * (.003971 * phi2 - .001529 * phi4))), phi * (1.007226 + phi2 * (.015085 + phi4 * (-.044475 + .028874 * phi2 - .005916 * phi4)))];
}, 175.295);
/** Orthographic — globe perspective projection (centre at 0°,0°) */
const geoOrthographic = makeProjectionFactory((lambda, phi) => [Math.cos(phi) * Math.sin(lambda), Math.sin(phi)], 249.5);
/** Albers equal-area conic — standard for US maps */
const geoAlbers = (() => {
	const phi1 = 29.5 * DEG;
	const phi2 = 45.5 * DEG;
	const lambda0 = -96 * DEG;
	const phi0 = 37.5 * DEG;
	const n = (Math.sin(phi1) + Math.sin(phi2)) / 2;
	const C = Math.cos(phi1) ** 2 + 2 * n * Math.sin(phi1);
	const rho0 = Math.sqrt(C - 2 * n * Math.sin(phi0)) / n;
	return makeProjectionFactory((lambda, phi) => {
		const theta = n * (lambda - lambda0);
		const rho = Math.sqrt(Math.max(0, C - 2 * n * Math.sin(phi))) / n;
		return [rho * Math.sin(theta), rho0 - rho * Math.cos(theta)];
	}, 1070, [480, 250]);
})();
/**
* Albers USA — combines Albers for contiguous US + insets for AK/HI.
* Returns the appropriate sub-projection based on lon/lat.
* Note: uses a composite approach; not suitable with fitSize.
*/
function geoAlbersUsa(config = {}) {
	const scale = config.scale ?? 1300;
	const [cx, cy] = config.translate ?? [480, 250];
	const lower48 = geoAlbers({
		scale,
		translate: [cx, cy]
	});
	const alaska = geoEquirectangular({
		scale: scale * .35,
		translate: [cx - 370, cy + 120]
	});
	const hawaii = geoMercator({
		scale: scale * .35,
		translate: [cx - 150, cy + 120]
	});
	return (lng, lat) => {
		if (lng < -127 && lat > 51) return alaska(lng, lat);
		if (lng < -140 && lat < 26) return hawaii(lng, lat);
		return lower48(lng, lat);
	};
}
/** Collect all projected coordinates from a GeoObject into an array */
function collectCoords(proj, obj, out) {
	if (obj.type === "Sphere") for (let lng = -180; lng <= 180; lng += 5) for (let lat = -90; lat <= 90; lat += 5) out.push(proj(lng, lat));
	else if (obj.type === "FeatureCollection") {
		for (const f of obj.features) if (f.geometry) collectGeomCoords(proj, f.geometry, out);
	} else if (obj.type === "Feature") {
		if (obj.geometry) collectGeomCoords(proj, obj.geometry, out);
	} else collectGeomCoords(proj, obj, out);
}
function collectGeomCoords(proj, geom, out) {
	switch (geom.type) {
		case "Point":
			out.push(proj(geom.coordinates[0], geom.coordinates[1]));
			break;
		case "MultiPoint":
			for (const c of geom.coordinates) out.push(proj(c[0], c[1]));
			break;
		case "LineString":
			for (const c of geom.coordinates) out.push(proj(c[0], c[1]));
			break;
		case "MultiLineString":
			for (const line of geom.coordinates) for (const c of line) out.push(proj(c[0], c[1]));
			break;
		case "Polygon":
			for (const ring of geom.coordinates) for (const c of ring) out.push(proj(c[0], c[1]));
			break;
		case "MultiPolygon":
			for (const poly of geom.coordinates) for (const ring of poly) for (const c of ring) out.push(proj(c[0], c[1]));
			break;
		case "GeometryCollection":
			for (const g of geom.geometries) collectGeomCoords(proj, g, out);
			break;
	}
}
/** Returns [[minX, minY], [maxX, maxY]] of projected GeoObject. null if empty. */
function geoBoundsRaw(proj, obj) {
	const pts = [];
	collectCoords(proj, obj, pts);
	if (pts.length === 0) return null;
	let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
	for (const [x, y] of pts) {
		if (x < minX) minX = x;
		if (y < minY) minY = y;
		if (x > maxX) maxX = x;
		if (y > maxY) maxY = y;
	}
	return [[minX, minY], [maxX, maxY]];
}
/**
* Bounding box of a GeoObject in projected pixel space.
* Returns `null` for empty objects.
*/
function geoBounds(proj, obj) {
	return geoBoundsRaw(proj, obj);
}
/**
* Centroid of a GeoObject in projected pixel space.
* Uses arithmetic mean of all coordinate positions.
*/
function geoCentroid(proj, obj) {
	const pts = [];
	collectCoords(proj, obj, pts);
	if (pts.length === 0) return null;
	let sx = 0, sy = 0;
	for (const [x, y] of pts) {
		sx += x;
		sy += y;
	}
	return [sx / pts.length, sy / pts.length];
}
/**
* A polygon ring as path data. Without antimeridian clipping, a ring that
* crosses 180° would jump across the whole map; unwrapping its longitudes
* instead carries it on past the edge, as Russia's and Fiji's do.
*/
function ringPath(proj, ring) {
	if (ring.length === 0) return "";
	const first = ring[0];
	if (!first) return "";
	const [x0, y0] = proj(first[0], first[1]);
	let d = `M${x0.toFixed(1)},${y0.toFixed(1)}`;
	let previous = first[0];
	let offset = 0;
	for (let i = 1; i < ring.length; i++) {
		const coord = ring[i];
		if (!coord) continue;
		const step = coord[0] - previous;
		if (step > 180) offset -= 360;
		else if (step < -180) offset += 360;
		previous = coord[0];
		const [xi, yi] = proj(coord[0] + offset, coord[1]);
		d += `L${xi.toFixed(1)},${yi.toFixed(1)}`;
	}
	return `${d}Z`;
}
function linePath(proj, coords) {
	if (coords.length === 0) return "";
	const first = coords[0];
	if (!first) return "";
	const [x0, y0] = proj(first[0], first[1]);
	let d = `M${x0.toFixed(1)},${y0.toFixed(1)}`;
	for (let i = 1; i < coords.length; i++) {
		const coord = coords[i];
		if (!coord) continue;
		const [xi, yi] = proj(coord[0], coord[1]);
		d += `L${xi.toFixed(1)},${yi.toFixed(1)}`;
	}
	return d;
}
function geometryPath(proj, geom) {
	switch (geom.type) {
		case "Point": {
			const [x, y] = proj(geom.coordinates[0], geom.coordinates[1]);
			return `M${x.toFixed(1)},${y.toFixed(1)}`;
		}
		case "MultiPoint": return geom.coordinates.map((c) => {
			const [x, y] = proj(c[0], c[1]);
			return `M${x.toFixed(1)},${y.toFixed(1)}`;
		}).join("");
		case "LineString": return linePath(proj, geom.coordinates);
		case "MultiLineString": return geom.coordinates.map((l) => linePath(proj, l)).join("");
		case "Polygon": return geom.coordinates.map((r) => ringPath(proj, r)).join("");
		case "MultiPolygon": return geom.coordinates.flatMap((poly) => poly.map((r) => ringPath(proj, r))).join("");
		case "GeometryCollection": return geom.geometries.map((g) => geometryPath(proj, g)).join("");
	}
}
/**
* Build a GeoJSON → SVG path renderer using the given projection.
* Returns a function with `.bounds()` and `.centroid()` methods.
*
* ```typescript
* const proj = geoNaturalEarth1().fitSize([960, 500], featureCollection);
* const path = geoPath(proj);
* const d = path(feature);           // SVG path string
* const [[x0,y0],[x1,y1]] = path.bounds(feature);  // bounding box
* const [cx, cy] = path.centroid(feature);           // centroid
* ```
*/
function geoPath(projection) {
	const fn = (obj) => {
		if (obj.type === "Sphere") return "";
		if (obj.type === "FeatureCollection") return obj.features.map((f) => f.geometry ? geometryPath(projection, f.geometry) : "").join("");
		if (obj.type === "Feature") return obj.geometry ? geometryPath(projection, obj.geometry) : "";
		return geometryPath(projection, obj);
	};
	return Object.assign(fn, {
		bounds: (obj) => geoBoundsRaw(projection, obj),
		centroid: (obj) => geoCentroid(projection, obj)
	});
}
/** Lat/lng grid as a GeoGeometry. step = degree interval (default 10). */
function geoGraticule(step = 10) {
	const lines = [];
	for (let lng = -180; lng <= 180; lng += step) {
		const coords = [];
		for (let lat = -90; lat <= 90; lat += 2) coords.push([lng, lat]);
		lines.push({
			type: "LineString",
			coordinates: coords
		});
	}
	for (let lat = -90; lat <= 90; lat += step) {
		const coords = [];
		for (let lng = -180; lng <= 180; lng += 2) coords.push([lng, lat]);
		lines.push({
			type: "LineString",
			coordinates: coords
		});
	}
	return {
		type: "GeometryCollection",
		geometries: lines
	};
}
//#endregion
export { geoAlbers, geoAlbersUsa, geoBounds, geoCentroid, geoEquirectangular, geoGraticule, geoMercator, geoNaturalEarth1, geoOrthographic, geoPath };
