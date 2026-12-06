//#region src/webgl/points.ts
const VERTEX = `
attribute vec2 a_position;
attribute float a_radius;
attribute float a_paint;
attribute float a_dimmed;
uniform vec2 u_size;
uniform float u_ratio;
uniform float u_pass;
varying float v_paint;
varying float v_dimmed;
varying float v_round;
void main() {
  // Pass 0 draws dimmed points, pass 1 the rest, so highlighted points land on top.
  bool shown = (u_pass < 0.5) == (a_dimmed > 0.5);
  vec2 clip = a_position / u_size * 2.0 - 1.0;
  gl_Position = shown ? vec4(clip.x, -clip.y, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = shown ? 2.0 * a_radius * u_ratio : 0.0;
  v_paint = a_paint;
  v_dimmed = a_dimmed;
  // As canvas/plot does, points of radius 1.5 or less are squares.
  v_round = a_radius > 1.5 ? 1.0 : 0.0;
}`;
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_palette;
uniform float u_paletteSize;
uniform float u_opacity;
varying float v_paint;
varying float v_dimmed;
varying float v_round;
void main() {
  if (v_round > 0.5 && length(gl_PointCoord - 0.5) > 0.5) discard;
  vec4 colour = texture2D(u_palette, vec2((v_paint + 0.5) / u_paletteSize, 0.5));
  float alpha = colour.a * u_opacity * (v_dimmed > 0.5 ? 0.15 : 1.0);
  gl_FragColor = vec4(colour.rgb * alpha, alpha);
}`;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;
/** A colour as 0–255 RGBA, from hex, rgb() or rgba(): what a GPU palette needs, read without a DOM. */
function parseColour(colour) {
	const hex = HEX.exec(colour)?.[1];
	if (hex !== void 0) {
		const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
		const channel = (at) => Number.parseInt(full.slice(at, at + 2), 16);
		return [
			channel(0),
			channel(2),
			channel(4),
			255
		];
	}
	const rgb = RGB.exec(colour);
	if (rgb !== null) return [
		Number(rgb[1]),
		Number(rgb[2]),
		Number(rgb[3]),
		Math.round(Number(rgb[4] ?? 1) * 255)
	];
	throw new RangeError(`webgl/points reads hex, rgb() and rgba() colours, not "${colour}"`);
}
function compile(gl, type, source, shaders) {
	const shader = gl.createShader(type);
	if (shader === null) throw new RangeError("webgl/points: the context made no shader");
	shaders.push(shader);
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
		const log = gl.getShaderInfoLog(shader) ?? "";
		throw new RangeError(`webgl/points: shader did not compile: ${log}`);
	}
	return shader;
}
function link(gl, cleanup) {
	const shaders = [];
	try {
		const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX, shaders);
		const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT, shaders);
		const program = gl.createProgram();
		if (program === null) throw new RangeError("webgl/points: the context made no program");
		cleanup.push(() => gl.deleteProgram(program));
		gl.attachShader(program, vertex);
		gl.attachShader(program, fragment);
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
			const log = gl.getProgramInfoLog(program) ?? "";
			throw new RangeError(`webgl/points: program did not link: ${log}`);
		}
		return program;
	} finally {
		for (const shader of shaders.reverse()) gl.deleteShader(shader);
	}
}
/** Points `from` to `to` as interleaved x, y floats, in an array room points long. */
function positions(points, from, to, room = to - from) {
	const xy = new Float32Array(room * 2);
	for (let i = from; i < to; i += 1) {
		xy[(i - from) * 2] = points.xs[i] ?? 0;
		xy[(i - from) * 2 + 1] = points.ys[i] ?? 0;
	}
	return xy;
}
/** A typed array of `room` values starting with these. */
function padded(make, values, room) {
	const out = make(room);
	out.set(values);
	return out;
}
const packedPoints = (geometry) => geometry.facets.flatMap((facet) => facet.marks.flatMap((mark) => mark.graphics.flatMap((g) => g.kind === "points" ? [[g, facet]] : [])));
function pointsLayer(gl, geometry, options = {}) {
	const cleanup = [];
	const dispose = () => {
		for (let release = cleanup.pop(); release !== void 0; release = cleanup.pop()) release();
	};
	try {
		return buildPointsLayer(gl, geometry, options, cleanup, dispose);
	} catch (error) {
		dispose();
		throw error;
	}
}
function buildPointsLayer(gl, geometry, options, cleanup, dispose) {
	const ratio = options.pixelRatio ?? 1;
	const packed = packedPoints(geometry);
	if (packed.length === 0) throw new RangeError("webgl/points draws dense dot marks only");
	const buffer = (data, usage) => {
		const made = gl.createBuffer();
		if (made === null) throw new RangeError("webgl/points: the context made no buffer");
		cleanup.push(() => gl.deleteBuffer(made));
		gl.bindBuffer(gl.ARRAY_BUFFER, made);
		gl.bufferData(gl.ARRAY_BUFFER, data, usage);
		return made;
	};
	const colourOf = (paint) => {
		if (paint !== "currentColor") return paint;
		if (options.current === void 0) throw new RangeError("webgl/points: a point is painted currentColor; pass the colour as `current`");
		return options.current;
	};
	/** A graphic's colours, one texel each, read by colour index in the fragment shader. */
	const palettePixels = (points) => {
		const swatches = new Uint8Array(points.palette.length * 4);
		points.palette.forEach((paint, i) => swatches.set(parseColour(colourOf(paint)), i * 4));
		return swatches;
	};
	const uploadPalette = (texture, points, swatches = palettePixels(points)) => {
		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, points.palette.length, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, swatches);
	};
	const upload = (target, data, usage) => {
		gl.bindBuffer(gl.ARRAY_BUFFER, target);
		gl.bufferData(gl.ARRAY_BUFFER, data, usage);
	};
	const uploadAt = (target, offset, data) => {
		gl.bindBuffer(gl.ARRAY_BUFFER, target);
		gl.bufferSubData(gl.ARRAY_BUFFER, offset, data);
	};
	const samePalette = (a, b) => a.palette.length === b.palette.length && a.palette.every((colour, i) => colour === b.palette[i]);
	const prepared = packed.map(([points, facet]) => ({
		points,
		facet,
		swatches: palettePixels(points)
	}));
	const program = link(gl, cleanup);
	const uploaded = prepared.map(({ points, facet, swatches }) => {
		const palette = gl.createTexture();
		if (palette === null) throw new RangeError("webgl/points: the context made no texture");
		cleanup.push(() => gl.deleteTexture(palette));
		gl.bindTexture(gl.TEXTURE_2D, palette);
		for (const [name, value] of [
			[gl.TEXTURE_MIN_FILTER, gl.NEAREST],
			[gl.TEXTURE_MAG_FILTER, gl.NEAREST],
			[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
			[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
		]) gl.texParameteri(gl.TEXTURE_2D, name, value);
		uploadPalette(palette, points, swatches);
		return {
			points,
			facet,
			capacity: points.count,
			position: buffer(positions(points, 0, points.count), gl.STATIC_DRAW),
			radius: points.radius instanceof Float64Array ? buffer(Float32Array.from(points.radius), gl.STATIC_DRAW) : null,
			paint: buffer(points.paint, gl.STATIC_DRAW),
			dimmed: buffer(points.dimmed ?? new Uint8Array(points.count), gl.DYNAMIC_DRAW),
			palette
		};
	});
	const attribute = (name) => gl.getAttribLocation(program, name);
	const uniform = (name) => gl.getUniformLocation(program, name);
	const [aPosition, aRadius, aPaint, aDimmed] = [
		"a_position",
		"a_radius",
		"a_paint",
		"a_dimmed"
	].map(attribute);
	const bind = (location, data, size, type) => {
		if (location === void 0 || location < 0) return;
		gl.bindBuffer(gl.ARRAY_BUFFER, data);
		gl.enableVertexAttribArray(location);
		gl.vertexAttribPointer(location, size, type, false, 0, 0);
	};
	return {
		highlight: (restyled) => {
			const next = packedPoints(restyled);
			if (!(next.length === uploaded.length && next.every(([points], i) => points.key === uploaded[i]?.points.key && points.count === uploaded[i]?.points.count))) throw new RangeError("highlight: geometry has different points from the layer’s");
			next.forEach(([points], i) => {
				const target = uploaded[i];
				if (target === void 0) return;
				gl.bindBuffer(gl.ARRAY_BUFFER, target.dimmed);
				gl.bufferSubData(gl.ARRAY_BUFFER, 0, points.dimmed ?? new Uint8Array(points.count));
			});
		},
		append: (grown) => {
			const next = packedPoints(grown);
			if (next.length !== uploaded.length || next.some(([points], i) => points.key !== uploaded[i]?.points.key)) throw new RangeError("append: geometry has different points from the layer’s");
			next.forEach(([points], i) => {
				const layer = uploaded[i];
				if (layer === void 0) return;
				const before = layer.points;
				if (points.count < before.count) throw new RangeError("append: geometry has fewer points than the layer");
				if (points.radius instanceof Float64Array !== before.radius instanceof Float64Array) throw new RangeError("append: radius changed between one for all and one per point; make a new layer");
				if (points.count > layer.capacity) {
					const room = points.count * 2;
					upload(layer.position, positions(points, 0, points.count, room), gl.DYNAMIC_DRAW);
					upload(layer.paint, padded((n) => new Uint16Array(n), points.paint, room), gl.DYNAMIC_DRAW);
					if (layer.radius !== null && points.radius instanceof Float64Array) upload(layer.radius, padded((n) => new Float32Array(n), points.radius, room), gl.DYNAMIC_DRAW);
					layer.capacity = room;
				} else if (points.count > before.count) {
					uploadAt(layer.position, before.count * 2 * 4, positions(points, before.count, points.count));
					uploadAt(layer.paint, before.count * 2, points.paint.subarray(before.count, points.count));
					if (layer.radius !== null && points.radius instanceof Float64Array) uploadAt(layer.radius, before.count * 4, Float32Array.from(points.radius.subarray(before.count, points.count)));
				}
				upload(layer.dimmed, padded((n) => new Uint8Array(n), points.dimmed ?? [], layer.capacity), gl.DYNAMIC_DRAW);
				if (!samePalette(before, points)) uploadPalette(layer.palette, points);
				layer.points = points;
			});
		},
		draw: () => {
			gl.viewport(0, 0, geometry.width * ratio, geometry.height * ratio);
			gl.clearColor(0, 0, 0, 0);
			gl.clear(gl.COLOR_BUFFER_BIT);
			gl.enable(gl.BLEND);
			gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
			gl.useProgram(program);
			gl.uniform2f(uniform("u_size"), geometry.width, geometry.height);
			gl.uniform1f(uniform("u_ratio"), ratio);
			gl.uniform1i(uniform("u_palette"), 0);
			gl.activeTexture(gl.TEXTURE0);
			for (const layer of uploaded) {
				const { points, facet } = layer;
				if (geometry.clip) {
					gl.enable(gl.SCISSOR_TEST);
					gl.scissor(facet.plot.left * ratio, (geometry.height - facet.plot.bottom) * ratio, facet.plot.width * ratio, facet.plot.height * ratio);
				} else gl.disable(gl.SCISSOR_TEST);
				bind(aPosition, layer.position, 2, gl.FLOAT);
				bind(aPaint, layer.paint, 1, gl.UNSIGNED_SHORT);
				bind(aDimmed, layer.dimmed, 1, gl.UNSIGNED_BYTE);
				if (layer.radius !== null) bind(aRadius, layer.radius, 1, gl.FLOAT);
				else if (aRadius !== void 0 && aRadius >= 0 && !(points.radius instanceof Float64Array)) {
					gl.disableVertexAttribArray(aRadius);
					gl.vertexAttrib1f(aRadius, points.radius);
				}
				gl.bindTexture(gl.TEXTURE_2D, layer.palette);
				gl.uniform1f(uniform("u_paletteSize"), points.palette.length);
				gl.uniform1f(uniform("u_opacity"), points.opacity);
				for (const pass of [0, 1]) {
					gl.uniform1f(uniform("u_pass"), pass);
					gl.drawArrays(gl.POINTS, 0, points.count);
				}
			}
			gl.disable(gl.SCISSOR_TEST);
		},
		dispose
	};
}
//#endregion
export { parseColour, pointsLayer };
