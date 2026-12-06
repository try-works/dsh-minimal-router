//#region src/simulation/forces/center.ts
function centerForce(config = {}) {
	const cx = config.cx ?? 0;
	const cy = config.cy ?? 0;
	const strength = config.strength ?? .1;
	let nodes = [];
	return Object.assign((alpha) => {
		for (let i = 0; i < nodes.length; i++) {
			const n = nodes[i];
			if (n) {
				n.vx += (cx - n.x) * strength * alpha;
				n.vy += (cy - n.y) * strength * alpha;
			}
		}
	}, { initialize(ns) {
		nodes = ns;
	} });
}
//#endregion
//#region src/simulation/lcg.ts
function lcg() {
	let s = 1;
	return () => {
		s = Math.imul(1664525, s) + 1013904223 | 0;
		return (s >>> 0) / 4294967296;
	};
}
function jiggle(random) {
	return (random() - .5) * 1e-6;
}
//#endregion
//#region src/simulation/forces/collide.ts
function collideForce(config = {}) {
	const radius = config.radius ?? 1;
	const strength = config.strength ?? 1;
	const iterations = config.iterations ?? 1;
	let nodes = [];
	let random = Math.random;
	return Object.assign((_alpha) => {
		for (let k = 0; k < iterations; k++) for (let i = 0; i < nodes.length; i++) {
			const a = nodes[i];
			if (!a) continue;
			const ax = a.x + a.vx;
			const ay = a.y + a.vy;
			for (let j = i + 1; j < nodes.length; j++) {
				const b = nodes[j];
				if (!b) continue;
				let dx = b.x + b.vx - ax;
				let dy = b.y + b.vy - ay;
				if (dx === 0) dx = jiggle(random);
				if (dy === 0) dy = jiggle(random);
				const l = Math.sqrt(dx * dx + dy * dy);
				const minDist = radius * 2;
				if (l < minDist) {
					const overlap = (minDist - l) / l * strength;
					dx *= overlap;
					dy *= overlap;
					a.vx -= dx * .5;
					a.vy -= dy * .5;
					b.vx += dx * .5;
					b.vy += dy * .5;
				}
			}
		}
	}, { initialize(ns, rng) {
		nodes = ns;
		random = rng;
	} });
}
//#endregion
//#region src/simulation/forces/link.ts
function linkForce(config) {
	const distance = config.distance ?? 30;
	const strengthVal = config.strength ?? 1;
	const iterations = config.iterations ?? 1;
	const links = config.links;
	let nodes = [];
	return Object.assign((alpha) => {
		for (let k = 0; k < iterations; k++) for (let i = 0; i < links.length; i++) {
			const link = links[i];
			if (!link) continue;
			const s = nodes[link.source];
			const t = nodes[link.target];
			if (!s || !t) continue;
			let dx = t.x + t.vx - (s.x + s.vx);
			let dy = t.y + t.vy - (s.y + s.vy);
			let l = Math.sqrt(dx * dx + dy * dy);
			if (l === 0) continue;
			l = (l - distance) / l * alpha * strengthVal;
			dx *= l;
			dy *= l;
			s.vx += dx * .5;
			s.vy += dy * .5;
			t.vx -= dx * .5;
			t.vy -= dy * .5;
		}
	}, { initialize(ns) {
		nodes = ns;
	} });
}
//#endregion
//#region src/simulation/quadtree.ts
const requireValue = (value, label) => {
	if (value === void 0) throw new Error(`Quadtree invariant violated: missing ${label}.`);
	return value;
};
function isInternal(n) {
	return Array.isArray(n);
}
function isLeaf(n) {
	return !Array.isArray(n);
}
function createQuadtree() {
	let _x0 = NaN, _y0 = NaN, _x1 = NaN, _y1 = NaN;
	let _root;
	function cover(x, y) {
		if (Number.isNaN(x) || Number.isNaN(y)) return;
		if (Number.isNaN(_x0)) {
			_x0 = Math.floor(x);
			_x1 = _x0 + 1;
			_y0 = Math.floor(y);
			_y1 = _y0 + 1;
			return;
		}
		let z = _x1 - _x0 || 1;
		let node = _root;
		while (_x0 > x || x >= _x1 || _y0 > y || y >= _y1) {
			const i = Number(y < _y0) << 1 | Number(x < _x0);
			const parent = Object.assign(new Array(4), {
				x: void 0,
				y: void 0,
				value: void 0
			});
			parent[i ^ 3] = node;
			node = parent;
			z *= 2;
			switch (i) {
				case 0:
					_x1 = _x0 + z;
					_y1 = _y0 + z;
					break;
				case 1:
					_x0 = _x1 - z;
					_y1 = _y0 + z;
					break;
				case 2:
					_x1 = _x0 + z;
					_y0 = _y1 - z;
					break;
				case 3:
					_x0 = _x1 - z;
					_y0 = _y1 - z;
					break;
			}
		}
		if (_root && isInternal(_root)) _root = node;
	}
	function add(datum, px, py) {
		const leaf = { data: datum };
		if (!_root) {
			_root = leaf;
			return;
		}
		let x0 = _x0, y0 = _y0, x1 = _x1, y1 = _y1;
		let parent;
		let node = _root;
		let i = 0;
		while (isInternal(node)) {
			const xm = (x0 + x1) / 2;
			const ym = (y0 + y1) / 2;
			const right = px >= xm;
			const bottom = py >= ym;
			i = (bottom ? 1 : 0) << 1 | (right ? 1 : 0);
			parent = node;
			const child = node[i];
			if (!child) {
				node[i] = leaf;
				return;
			}
			if (right) x0 = xm;
			else x1 = xm;
			if (bottom) y0 = ym;
			else y1 = ym;
			node = child;
		}
		const lx = node.data.x;
		const ly = node.data.y;
		if (px === lx && py === ly) {
			leaf.next = node.next ? node.next : void 0;
			node.next = leaf;
			return;
		}
		do {
			const internal = Object.assign(new Array(4), {
				x: void 0,
				y: void 0,
				value: void 0
			});
			if (parent) parent[i] = internal;
			else _root = internal;
			parent = internal;
			const xm = (x0 + x1) / 2;
			const ym = (y0 + y1) / 2;
			const ri = (py >= ym ? 1 : 0) << 1 | (px >= xm ? 1 : 0);
			const li2 = (ly >= ym ? 1 : 0) << 1 | (lx >= xm ? 1 : 0);
			i = ri;
			if (ri !== li2) {
				internal[li2] = node;
				internal[ri] = leaf;
				return;
			}
			if (ri & 1) x0 = xm;
			else x1 = xm;
			if (ri >> 1) y0 = ym;
			else y1 = ym;
		} while (true);
	}
	function addAll(nodes) {
		if (nodes.length === 0) return;
		let x0min = Infinity, y0min = Infinity, x1max = -Infinity, y1max = -Infinity;
		const xs = [];
		const ys = [];
		for (let i = 0; i < nodes.length; i++) {
			const n = requireValue(nodes[i], `node at index ${i}`);
			const x = n.x, y = n.y;
			if (Number.isNaN(x) || Number.isNaN(y)) {
				xs.push(NaN);
				ys.push(NaN);
				continue;
			}
			xs.push(x);
			ys.push(y);
			if (x < x0min) x0min = x;
			if (x > x1max) x1max = x;
			if (y < y0min) y0min = y;
			if (y > y1max) y1max = y;
		}
		if (x0min > x1max) return;
		cover(x0min, y0min);
		cover(x1max, y1max);
		for (let i = 0; i < nodes.length; i++) {
			const xi = requireValue(xs[i], `x coordinate at index ${i}`);
			const yi = requireValue(ys[i], `y coordinate at index ${i}`);
			const node = requireValue(nodes[i], `node at index ${i}`);
			if (!Number.isNaN(xi) && !Number.isNaN(yi)) add(node, xi, yi);
		}
	}
	function visit(cb) {
		if (!_root) return;
		const stack = [{
			node: _root,
			x0: _x0,
			y0: _y0,
			x1: _x1,
			y1: _y1
		}];
		while (stack.length > 0) {
			const { node, x0, y0, x1, y1 } = requireValue(stack.pop(), "visit frame");
			if (!cb(node, x0, y0, x1, y1) && isInternal(node)) {
				const xm = (x0 + x1) / 2;
				const ym = (y0 + y1) / 2;
				const child3 = node[3];
				const child2 = node[2];
				const child1 = node[1];
				const child0 = node[0];
				if (child3) stack.push({
					node: child3,
					x0: xm,
					y0: ym,
					x1,
					y1
				});
				if (child2) stack.push({
					node: child2,
					x0,
					y0: ym,
					x1: xm,
					y1
				});
				if (child1) stack.push({
					node: child1,
					x0: xm,
					y0,
					x1,
					y1: ym
				});
				if (child0) stack.push({
					node: child0,
					x0,
					y0,
					x1: xm,
					y1: ym
				});
			}
		}
	}
	function visitAfter(cb) {
		if (!_root) return;
		const quads = [];
		const next = [];
		quads.push({
			node: _root,
			x0: _x0,
			y0: _y0,
			x1: _x1,
			y1: _y1
		});
		while (quads.length > 0) {
			const frame = requireValue(quads.pop(), "post-order frame");
			next.push(frame);
			if (isInternal(frame.node)) {
				const { node, x0, y0, x1, y1 } = frame;
				const xm = (x0 + x1) / 2;
				const ym = (y0 + y1) / 2;
				const child0 = node[0];
				const child1 = node[1];
				const child2 = node[2];
				const child3 = node[3];
				if (child0) quads.push({
					node: child0,
					x0,
					y0,
					x1: xm,
					y1: ym
				});
				if (child1) quads.push({
					node: child1,
					x0: xm,
					y0,
					x1,
					y1: ym
				});
				if (child2) quads.push({
					node: child2,
					x0,
					y0: ym,
					x1: xm,
					y1
				});
				if (child3) quads.push({
					node: child3,
					x0: xm,
					y0: ym,
					x1,
					y1
				});
			}
		}
		while (next.length > 0) {
			const frame = requireValue(next.pop(), "completed post-order frame");
			cb(frame.node, frame.x0, frame.y0, frame.x1, frame.y1);
		}
	}
	return {
		get x0() {
			return _x0;
		},
		get y0() {
			return _y0;
		},
		get x1() {
			return _x1;
		},
		get y1() {
			return _y1;
		},
		get root() {
			return _root;
		},
		addAll,
		visit,
		visitAfter
	};
}
//#endregion
//#region src/simulation/forces/many-body.ts
function manyBodyForce(config = {}) {
	const strengthVal = config.strength ?? -30;
	const distanceMin2 = (config.distanceMin ?? 1) ** 2;
	const distanceMax2 = (config.distanceMax ?? Infinity) ** 2;
	const theta2 = (config.theta ?? .9) ** 2;
	let nodes = [];
	let strengths = [];
	let random = Math.random;
	function initialize() {
		strengths = nodes.map(() => strengthVal);
	}
	function accumulate(quad) {
		let strength = 0;
		let weight = 0;
		let qx = 0;
		let qy = 0;
		if (isInternal(quad)) {
			for (let i = 0; i < 4; i++) {
				const child = quad[i];
				if (child == null) continue;
				const c = Math.abs(child.value ?? 0);
				if (c === 0) continue;
				strength += child.value ?? 0;
				weight += c;
				qx += c * (child.x ?? 0);
				qy += c * (child.y ?? 0);
			}
			quad.x = weight > 0 ? qx / weight : 0;
			quad.y = weight > 0 ? qy / weight : 0;
		} else {
			quad.x = quad.data.x;
			quad.y = quad.data.y;
			let leaf = quad;
			while (leaf) {
				strength += strengths[leaf.data.index] ?? 0;
				leaf = leaf.next;
			}
		}
		quad.value = strength;
	}
	function applyToNode(node, alpha, quad, x0, _y0, x1) {
		if ((quad.value ?? 0) === 0) return true;
		const dx = (quad.x ?? 0) - node.x;
		const dy = (quad.y ?? 0) - node.y;
		const w = x1 - x0;
		let l = dx * dx + dy * dy;
		if (w * w / theta2 < l) {
			if (l < distanceMax2) {
				let ex = dx, ey = dy;
				if (ex === 0) {
					ex = jiggle(random);
					l += ex * ex;
				}
				if (ey === 0) {
					ey = jiggle(random);
					l += ey * ey;
				}
				if (l < distanceMin2) l = Math.sqrt(distanceMin2 * l);
				node.vx += ex * (quad.value ?? 0) * alpha / l;
				node.vy += ey * (quad.value ?? 0) * alpha / l;
			}
			return true;
		}
		if (isLeaf(quad)) {
			let leaf = quad;
			while (leaf) {
				if (leaf.data !== node) {
					let ex = leaf.data.x - node.x;
					let ey = leaf.data.y - node.y;
					let ll = ex * ex + ey * ey;
					if (ex === 0) {
						ex = jiggle(random);
						ll += ex * ex;
					}
					if (ey === 0) {
						ey = jiggle(random);
						ll += ey * ey;
					}
					if (ll < distanceMin2) ll = Math.sqrt(distanceMin2 * ll);
					const w2 = (strengths[leaf.data.index] ?? 0) * alpha / ll;
					node.vx += ex * w2;
					node.vy += ey * w2;
				}
				leaf = leaf.next;
			}
			return l >= distanceMax2;
		}
		return l >= distanceMax2;
	}
	return Object.assign((alpha) => {
		const qt = createQuadtree();
		qt.addAll(nodes);
		qt.visitAfter(accumulate);
		for (let i = 0; i < nodes.length; i++) {
			const node = nodes[i];
			if (!node) continue;
			qt.visit((quad, x0, y0, x1) => applyToNode(node, alpha, quad, x0, y0, x1));
		}
	}, { initialize(ns, rng) {
		nodes = ns;
		random = rng;
		initialize();
	} });
}
//#endregion
//#region src/simulation/simulation.ts
const INITIAL_RADIUS = 10;
const INITIAL_ANGLE = Math.PI * (3 - Math.sqrt(5));
function createSimulation(nodes) {
	const random = lcg();
	const forces = /* @__PURE__ */ new Map();
	let alpha = 1;
	const alphaMin = .001;
	const alphaDecay = 1 - alphaMin ** (1 / 300);
	const alphaTarget = 0;
	const velocityDecay = .6;
	function initNodes() {
		for (let i = 0; i < nodes.length; i++) {
			const node = nodes[i];
			if (node === void 0) throw new Error(`Simulation invariant violated: missing node at index ${i}.`);
			node.index = i;
			if (node.fx != null) node.x = node.fx;
			if (node.fy != null) node.y = node.fy;
			if (Number.isNaN(node.x) || Number.isNaN(node.y)) {
				const radius = INITIAL_RADIUS * Math.sqrt(.5 + i);
				const angle = i * INITIAL_ANGLE;
				node.x = radius * Math.cos(angle);
				node.y = radius * Math.sin(angle);
			}
			if (Number.isNaN(node.vx) || Number.isNaN(node.vy)) node.vx = node.vy = 0;
		}
	}
	initNodes();
	function addForce(name, force) {
		forces.set(name, force);
		force.initialize(nodes, random);
	}
	function tick(iterations = 1) {
		for (let k = 0; k < iterations; k++) {
			alpha += (alphaTarget - alpha) * alphaDecay;
			forces.forEach((force) => {
				force(alpha);
			});
			for (let i = 0; i < nodes.length; i++) {
				const node = nodes[i];
				if (node === void 0) throw new Error(`Simulation invariant violated: missing node at index ${i}.`);
				if (node.fx == null) node.x += node.vx *= velocityDecay;
				else {
					node.x = node.fx;
					node.vx = 0;
				}
				if (node.fy == null) node.y += node.vy *= velocityDecay;
				else {
					node.y = node.fy;
					node.vy = 0;
				}
			}
		}
	}
	return {
		get nodes() {
			return nodes;
		},
		get alpha() {
			return alpha;
		},
		get alphaMin() {
			return alphaMin;
		},
		get alphaDecay() {
			return alphaDecay;
		},
		get alphaTarget() {
			return alphaTarget;
		},
		get velocityDecay() {
			return velocityDecay;
		},
		addForce,
		tick
	};
}
//#endregion
//#region src/simulation/index.ts
function runForceLayout(config) {
	const width = config.width ?? 400;
	const height = config.height ?? 240;
	const strength = config.strength ?? -80;
	const linkDistance = config.linkDistance ?? 60;
	const collideRadius = config.collideRadius ?? 18;
	const iterations = config.iterations ?? 300;
	const idToIndex = /* @__PURE__ */ new Map();
	const simNodes = config.nodes.map((n, i) => {
		idToIndex.set(n.id, i);
		return {
			x: 0,
			y: 0,
			vx: 0,
			vy: 0,
			index: i
		};
	});
	const simLinks = config.links.map((l) => ({
		source: idToIndex.get(l.source) ?? -1,
		target: idToIndex.get(l.target) ?? -1
	})).filter((l) => l.source !== -1 && l.target !== -1);
	const sim = createSimulation(simNodes);
	sim.addForce("charge", manyBodyForce({ strength }));
	sim.addForce("link", linkForce({
		links: simLinks,
		distance: linkDistance
	}));
	sim.addForce("center", centerForce({
		cx: width / 2,
		cy: height / 2,
		strength: .1
	}));
	sim.addForce("collide", collideForce({
		radius: collideRadius,
		iterations: 2
	}));
	sim.tick(iterations);
	const layoutNodes = config.nodes.map((n, i) => ({
		id: n.id,
		x: Math.round(simNodes[i]?.x ?? 0),
		y: Math.round(simNodes[i]?.y ?? 0)
	}));
	const posMap = new Map(layoutNodes.map((n) => [n.id, n]));
	return {
		nodes: layoutNodes,
		links: config.links.flatMap((l) => {
			const src = posMap.get(l.source);
			const tgt = posMap.get(l.target);
			if (!src || !tgt) return [];
			return [{
				sourceId: l.source,
				targetId: l.target,
				x1: src.x,
				y1: src.y,
				x2: tgt.x,
				y2: tgt.y
			}];
		})
	};
}
//#endregion
export { runForceLayout as t };
