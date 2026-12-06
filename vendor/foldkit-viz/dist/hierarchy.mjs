//#region src/hierarchy/index.ts
function toUnknownHierarchy(node) {
	return node;
}
function eachBefore(root, fn) {
	const stack = [root];
	while (stack.length > 0) {
		const node = stack.pop();
		if (!node) break;
		fn(node);
		if (node.children) for (let i = node.children.length - 1; i >= 0; --i) {
			const c = node.children[i];
			if (c !== void 0) stack.push(c);
		}
	}
}
function eachAfter(root, fn) {
	const stack = [root];
	const next = [];
	while (stack.length > 0) {
		const node = stack.pop();
		if (!node) break;
		next.push(node);
		if (node.children) for (const child of node.children) stack.push(child);
	}
	while (next.length > 0) {
		const node = next.pop();
		if (node) fn(node);
	}
}
function hierarchy(data, getChildren = (d) => d.children) {
	const root = {
		data,
		depth: 0,
		height: 0,
		parent: null,
		value: 0,
		x0: 0,
		y0: 0,
		x1: 0,
		y1: 0
	};
	const stack = [root];
	while (stack.length > 0) {
		const node = stack.pop();
		if (!node) break;
		const childData = getChildren(node.data);
		if (childData && childData.length > 0) {
			node.children = childData.map((d) => ({
				data: d,
				depth: node.depth + 1,
				height: 0,
				parent: node,
				value: 0,
				x0: 0,
				y0: 0,
				x1: 0,
				y1: 0
			}));
			for (let i = node.children.length - 1; i >= 0; --i) {
				const c = node.children[i];
				if (c !== void 0) stack.push(c);
			}
		}
	}
	eachAfter(root, (node) => {
		const children = node.children;
		if (!children || children.length === 0) node.height = 0;
		else {
			let max = 0;
			for (const child of children) if (child.height > max) max = child.height;
			node.height = max + 1;
		}
	});
	return root;
}
function sum(root, valueFn) {
	eachAfter(root, (node) => {
		let s = Math.max(0, valueFn(node.data));
		if (node.children) for (const child of node.children) s += child.value;
		node.value = s;
	});
	return root;
}
function sort(root, compare) {
	eachBefore(root, (node) => {
		if (node.children) node.children.sort(compare);
	});
	return root;
}
function leaves(root) {
	const result = [];
	eachBefore(root, (node) => {
		if (!node.children) result.push(node);
	});
	return result;
}
function descendants(root) {
	const result = [];
	eachBefore(root, (node) => result.push(node));
	return result;
}
function partition(root, config) {
	const { width: dx, height: dy, padding = 0, round = false } = config;
	const n = root.height + 1;
	root.x0 = padding;
	root.y0 = padding;
	root.x1 = dx;
	root.y1 = dy / n;
	eachBefore(root, (node) => {
		if (node.children) dice({
			value: node.value,
			children: node.children
		}, node.x0, dy * (node.depth + 1) / n, node.x1, dy * (node.depth + 2) / n);
		let x0 = node.x0;
		let y0 = node.y0;
		let x1 = node.x1 - padding;
		let y1 = node.y1 - padding;
		if (x1 < x0) x0 = x1 = (x0 + x1) / 2;
		if (y1 < y0) y0 = y1 = (y0 + y1) / 2;
		node.x0 = x0;
		node.y0 = y0;
		node.x1 = x1;
		node.y1 = y1;
	});
	if (round) eachBefore(root, (node) => {
		node.x0 = Math.round(node.x0);
		node.y0 = Math.round(node.y0);
		node.x1 = Math.round(node.x1);
		node.y1 = Math.round(node.y1);
	});
	return root;
}
function dice(row, x0, y0, x1, y1) {
	const k = row.value !== 0 ? (x1 - x0) / row.value : 0;
	let cx = x0;
	for (const node of row.children) {
		node.y0 = y0;
		node.y1 = y1;
		node.x0 = cx;
		cx += node.value * k;
		node.x1 = cx;
	}
}
function slice(row, x0, y0, x1, y1) {
	const k = row.value !== 0 ? (y1 - y0) / row.value : 0;
	let cy = y0;
	for (const node of row.children) {
		node.x0 = x0;
		node.x1 = x1;
		node.y0 = cy;
		cy += node.value * k;
		node.y1 = cy;
	}
}
const phi = (1 + Math.sqrt(5)) / 2;
function squarifyRatio(ratio, parent, x0, y0, x1, y1) {
	const nodes = parent.children;
	if (!nodes) return;
	const n = nodes.length;
	let i0 = 0;
	let i1 = 0;
	let value = parent.value;
	while (i0 < n) {
		const dx = x1 - x0;
		const dy = y1 - y0;
		let sumValue = 0;
		while (i1 < n) {
			sumValue = nodes[i1++]?.value ?? 0;
			if (sumValue !== 0) break;
		}
		if (sumValue === 0) break;
		let minValue = sumValue;
		let maxValue = sumValue;
		const alpha = Math.max(dy / dx, dx / dy) / (value * ratio);
		let beta = sumValue * sumValue * alpha;
		let minRatio = Math.max(maxValue / beta, beta / minValue);
		for (; i1 < n; ++i1) {
			const nodeValue = nodes[i1]?.value ?? 0;
			sumValue += nodeValue;
			if (nodeValue < minValue) minValue = nodeValue;
			if (nodeValue > maxValue) maxValue = nodeValue;
			beta = sumValue * sumValue * alpha;
			const newRatio = Math.max(maxValue / beta, beta / minValue);
			if (newRatio > minRatio) {
				sumValue -= nodeValue;
				break;
			}
			minRatio = newRatio;
		}
		const row = {
			value: sumValue,
			children: nodes.slice(i0, i1)
		};
		if (dx < dy) {
			const nextY0 = value ? y0 + dy * sumValue / value : y1;
			dice(row, x0, y0, x1, nextY0);
			y0 = nextY0;
		} else {
			const nextX0 = value ? x0 + dx * sumValue / value : x1;
			slice(row, x0, y0, nextX0, y1);
			x0 = nextX0;
		}
		value -= sumValue;
		i0 = i1;
	}
}
function treemap(root, config) {
	const { width, height, paddingInner = 0, paddingOuter = 0, paddingTop = paddingOuter, paddingRight = paddingOuter, paddingBottom = paddingOuter, paddingLeft = paddingOuter, round = false } = config;
	root.x0 = 0;
	root.y0 = 0;
	root.x1 = width;
	root.y1 = height;
	const paddingStack = [0];
	eachBefore(root, (node) => {
		const p = paddingStack[node.depth] ?? 0;
		let x0 = node.x0 + p;
		let y0 = node.y0 + p;
		let x1 = node.x1 - p;
		let y1 = node.y1 - p;
		if (x1 < x0) x0 = x1 = (x0 + x1) / 2;
		if (y1 < y0) y0 = y1 = (y0 + y1) / 2;
		node.x0 = x0;
		node.y0 = y0;
		node.x1 = x1;
		node.y1 = y1;
		if (node.children) {
			const pi = paddingInner / 2;
			paddingStack[node.depth + 1] = pi;
			let cx0 = x0 + paddingLeft - pi;
			let cy0 = y0 + paddingTop - pi;
			let cx1 = x1 - paddingRight + pi;
			let cy1 = y1 - paddingBottom + pi;
			if (cx1 < cx0) cx0 = cx1 = (cx0 + cx1) / 2;
			if (cy1 < cy0) cy0 = cy1 = (cy0 + cy1) / 2;
			squarifyRatio(phi, node, cx0, cy0, cx1, cy1);
		}
	});
	if (round) eachBefore(root, (node) => {
		node.x0 = Math.round(node.x0);
		node.y0 = Math.round(node.y0);
		node.x1 = Math.round(node.x1);
		node.y1 = Math.round(node.y1);
	});
	return root;
}
function enclosesWeak(a, b) {
	const dr = a.r - b.r + Math.max(a.r, b.r, 1) * 1e-9;
	if (dr <= 0) return false;
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	return dr * dr > dx * dx + dy * dy;
}
function enclosesNot(a, b) {
	const dr = a.r - b.r;
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	return dr < 0 || dr * dr < dx * dx + dy * dy;
}
function makeBasis() {
	const z = {
		x: 0,
		y: 0,
		r: 0
	};
	return {
		b0: z,
		b1: z,
		b2: z,
		n: 0
	};
}
function basisGet(b, i) {
	return i === 0 ? b.b0 : i === 1 ? b.b1 : b.b2;
}
function basisContainsAll(enc, b) {
	if (b.n >= 1 && !enclosesWeak(enc, b.b0)) return false;
	if (b.n >= 2 && !enclosesWeak(enc, b.b1)) return false;
	if (b.n >= 3 && !enclosesWeak(enc, b.b2)) return false;
	return true;
}
function basisEnclose(b) {
	if (b.n === 0) return {
		x: 0,
		y: 0,
		r: 0
	};
	if (b.n === 1) return {
		x: b.b0.x,
		y: b.b0.y,
		r: b.b0.r
	};
	if (b.n === 2) return eb2(b.b0, b.b1);
	return eb3(b.b0, b.b1, b.b2);
}
function eb2(a, b) {
	const x21 = b.x - a.x;
	const y21 = b.y - a.y;
	const r21 = b.r - a.r;
	const l = Math.sqrt(x21 * x21 + y21 * y21);
	return {
		x: (a.x + b.x + x21 / l * r21) / 2,
		y: (a.y + b.y + y21 / l * r21) / 2,
		r: (l + a.r + b.r) / 2
	};
}
function eb3(a, b, c) {
	const x1 = a.x, y1 = a.y, r1 = a.r;
	const x2 = b.x, y2 = b.y, r2 = b.r;
	const x3 = c.x, y3 = c.y, r3 = c.r;
	const a2 = x1 - x2, a3 = x1 - x3;
	const b2 = y1 - y2, b3 = y1 - y3;
	const c2 = r2 - r1, c3 = r3 - r1;
	const d1 = x1 * x1 + y1 * y1 - r1 * r1;
	const d2 = d1 - x2 * x2 - y2 * y2 + r2 * r2;
	const d3 = d1 - x3 * x3 - y3 * y3 + r3 * r3;
	const ab = a3 * b2 - a2 * b3;
	const xa = (b2 * d3 - b3 * d2) / (ab * 2) - x1;
	const xb = (b3 * c2 - b2 * c3) / ab;
	const ya = (a3 * d2 - a2 * d3) / (ab * 2) - y1;
	const yb = (a2 * c3 - a3 * c2) / ab;
	const A = xb * xb + yb * yb - 1;
	const B2 = 2 * (r1 + xa * xb + ya * yb);
	const C = xa * xa + ya * ya - r1 * r1;
	const rr = -(Math.abs(A) > 1e-6 ? (B2 + Math.sqrt(B2 * B2 - 4 * A * C)) / (2 * A) : C / B2);
	return {
		x: x1 + xa + xb * rr,
		y: y1 + ya + yb * rr,
		r: rr
	};
}
function extendBasis(b, p) {
	const n = b.n;
	if (basisContainsAll(p, b)) {
		b.b0 = p;
		b.n = 1;
		return;
	}
	for (let i = 0; i < n; i++) {
		const bi = basisGet(b, i);
		if (enclosesNot(p, bi) && basisContainsAll(eb2(bi, p), b)) {
			b.b0 = bi;
			b.b1 = p;
			b.n = 2;
			return;
		}
	}
	for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
		const bi = basisGet(b, i);
		const bj = basisGet(b, j);
		if (enclosesNot(eb2(bi, bj), p) && enclosesNot(eb2(bi, p), bj) && enclosesNot(eb2(bj, p), bi) && basisContainsAll(eb3(bi, bj, p), b)) {
			b.b0 = bi;
			b.b1 = bj;
			b.b2 = p;
			b.n = 3;
			return;
		}
	}
}
function packEnclose(circles) {
	const n = circles.length;
	if (n === 0) return {
		x: 0,
		y: 0,
		r: 0
	};
	const cs = circles.slice();
	for (let s = n - 1; s > 0; s--) {
		const t = Math.random() * (s + 1) | 0;
		const a = cs[s];
		cs[s] = cs[t];
		cs[t] = a;
	}
	const b = makeBasis();
	let e = {
		x: 0,
		y: 0,
		r: 0
	};
	let i = 0;
	while (i < n) {
		const p = cs[i];
		if (b.n > 0 && enclosesWeak(e, p)) i++;
		else {
			extendBasis(b, p);
			e = basisEnclose(b);
			i = 0;
		}
	}
	return e;
}
function packPlace(a, b, c) {
	const dx = b.x - a.x, dy = b.y - a.y;
	const d2 = dx * dx + dy * dy;
	if (d2 === 0) {
		c.x = a.x + a.r + c.r;
		c.y = a.y;
		return;
	}
	const dac = a.r + c.r, dbc = b.r + c.r;
	const cos = Math.max(-1, Math.min(1, (d2 + dac * dac - dbc * dbc) / (2 * dac * Math.sqrt(d2))));
	const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
	const d = Math.sqrt(d2);
	c.x = a.x + dac * (cos * (dx / d) - sin * (dy / d));
	c.y = a.y + dac * (cos * (dy / d) + sin * (dx / d));
}
function chainIntersects(a, b) {
	const dx = a.x - b.x, dy = a.y - b.y;
	const dr = a.r + b.r - 1e-6;
	return dr > 0 && dr * dr > dx * dx + dy * dy;
}
function chainScore(node) {
	const a = node.c, b = node.next.c;
	const ab = a.r + b.r;
	const dx = (a.x * b.r + b.x * a.r) / ab;
	const dy = (a.y * b.r + b.y * a.r) / ab;
	return dx * dx + dy * dy;
}
function makeChainNode(c) {
	const node = { c };
	node.next = node;
	node.prev = node;
	return node;
}
function packSiblings(circles) {
	const n = circles.length;
	if (n === 0) return;
	const c0 = circles[0];
	if (!c0) return;
	c0.x = 0;
	c0.y = 0;
	if (n === 1) return;
	const c1 = circles[1];
	if (!c1) return;
	c0.x = -c1.r;
	c1.x = c0.r;
	c1.y = 0;
	if (n === 2) return;
	const c2 = circles[2];
	if (!c2) return;
	packPlace(c0, c1, c2);
	let aa = makeChainNode(c0);
	let bb = makeChainNode(c1);
	const cc = makeChainNode(c2);
	aa.next = cc.prev = bb;
	bb.next = aa.prev = cc;
	cc.next = bb.prev = aa;
	outer: for (let i = 3; i < n; i++) {
		const ci = circles[i];
		if (!ci) continue;
		packPlace(aa.c, bb.c, ci);
		let j = bb.next;
		let k = aa.prev;
		let sj = bb.c.r;
		let sk = aa.c.r;
		do
			if (sj <= sk) {
				if (chainIntersects(j.c, ci)) {
					bb = j;
					aa.next = bb;
					bb.prev = aa;
					i--;
					continue outer;
				}
				sj += j.next.c.r;
				j = j.next;
			} else {
				if (chainIntersects(k.c, ci)) {
					aa = k;
					aa.next = bb;
					bb.prev = aa;
					i--;
					continue outer;
				}
				sk += k.prev.c.r;
				k = k.prev;
			}
		while (j !== k.next);
		const newNode = makeChainNode(ci);
		newNode.prev = aa;
		newNode.next = bb;
		aa.next = bb.prev = bb = newNode;
		let minScore = chainScore(aa);
		let cur = aa.next;
		while (cur !== bb) {
			const s = chainScore(cur);
			if (s < minScore) {
				aa = cur;
				minScore = s;
			}
			cur = cur.next;
		}
		bb = aa.next;
	}
}
function pack(root, config) {
	const { width, height, padding = 0 } = config;
	eachAfter(root, (node) => {
		const n = node;
		if (!node.children || node.children.length === 0) {
			n.x = 0;
			n.y = 0;
			n.r = Math.sqrt(node.value);
		} else {
			const children = node.children.map((c) => c);
			packSiblings(children);
			const enc = packEnclose(children);
			n.r = enc.r + padding;
			for (const c of children) {
				c.x -= enc.x;
				c.y -= enc.y;
			}
		}
	});
	const rootN = root;
	const k = Math.min(width, height) / 2 / rootN.r;
	rootN.x = width / 2;
	rootN.y = height / 2;
	rootN.r *= k;
	eachBefore(root, (node) => {
		if (node.parent) {
			const n = node;
			const p = node.parent;
			n.x = p.x + n.x * k;
			n.y = p.y + n.y * k;
			n.r *= k;
		}
	});
	return root;
}
function defaultSep(a, b) {
	return a.parent === b.parent ? 1 : 2;
}
function tnNextLeft(v) {
	return v.children ? v.children[0] ?? null : v.t;
}
function tnNextRight(v) {
	return v.children ? v.children[v.children.length - 1] ?? null : v.t;
}
function tnMoveSubtree(wm, wp, shift) {
	const change = shift / (wp.i - wm.i);
	wp.c -= change;
	wp.s += shift;
	wm.c += change;
	wp.z += shift;
	wp.m += shift;
}
function tnExecuteShifts(v) {
	let shift = 0;
	let change = 0;
	const children = v.children;
	if (!children) return;
	for (let i = children.length - 1; i >= 0; --i) {
		const w = children[i];
		if (!w) continue;
		w.z += shift;
		w.m += shift;
		change += w.c;
		shift += w.s + change;
	}
}
function tnNextAncestor(vim, v, ancestor) {
	const candidate = vim.a;
	return candidate && candidate.parent === v.parent ? candidate : ancestor;
}
function makeTN(node, i, parent) {
	const tn = {
		_: node,
		parent,
		children: null,
		A: null,
		a: null,
		z: 0,
		m: 0,
		c: 0,
		s: 0,
		t: null,
		i
	};
	tn.a = tn;
	return tn;
}
function buildTNTree(root) {
	const sentinel = makeTN(root, 0, null);
	const tree = makeTN(root, 0, sentinel);
	sentinel.children = [tree];
	const stack = [tree];
	while (stack.length > 0) {
		const v = stack.pop();
		if (!v) continue;
		const kids = v._.children;
		if (kids && kids.length > 0) {
			v.children = new Array(kids.length);
			for (let i = kids.length - 1; i >= 0; --i) {
				const childNode = kids[i];
				if (!childNode) continue;
				const child = makeTN(childNode, i, v);
				v.children[i] = child;
				stack.push(child);
			}
		}
	}
	return tree;
}
function eachBeforeTN(root, fn) {
	const stack = [root];
	while (stack.length > 0) {
		const node = stack.pop();
		if (!node) break;
		fn(node);
		if (node.children) for (let i = node.children.length - 1; i >= 0; --i) {
			const child = node.children[i];
			if (child) stack.push(child);
		}
	}
}
function eachAfterTN(root, fn) {
	const stack = [root];
	const next = [];
	while (stack.length > 0) {
		const node = stack.pop();
		if (!node) break;
		next.push(node);
		if (node.children) for (const child of node.children) stack.push(child);
	}
	while (next.length > 0) {
		const node = next.pop();
		if (node) fn(node);
	}
}
function treeLayout(root, config = {}) {
	const { width = 1, height = 1, nodeSize = null, separation = defaultSep } = config;
	const t = buildTNTree(toUnknownHierarchy(root));
	function firstWalk(v) {
		const children = v.children;
		const parent = v.parent;
		if (!parent) return;
		const siblings = parent.children;
		const w = v.i > 0 ? siblings?.[v.i - 1] ?? null : null;
		if (children && children.length > 0) {
			tnExecuteShifts(v);
			const midpoint = ((children[0]?.z ?? 0) + (children[children.length - 1]?.z ?? 0)) / 2;
			if (w) {
				v.z = w.z + separation(v._, w._);
				v.m = v.z - midpoint;
			} else v.z = midpoint;
		} else if (w) v.z = w.z + separation(v._, w._);
		parent.A = apportion(v, w, parent.A ?? siblings?.[0] ?? v);
	}
	function apportion(v, w, ancestor) {
		if (!w) return ancestor;
		let vip = v, vop = v;
		let vim = w;
		let vom = vip.parent?.children?.[0] ?? vip;
		let sip = vip.m, sop = vop.m, sim = vim.m, som = vom.m;
		let nr = tnNextRight(vim), nl = tnNextLeft(vip);
		while (nr && nl) {
			vim = nr;
			vip = nl;
			vom = tnNextLeft(vom) ?? vom;
			vop = tnNextRight(vop) ?? vop;
			vop.a = v;
			const shift = vim.z + sim - vip.z - sip + separation(vim._, vip._);
			if (shift > 0) {
				tnMoveSubtree(tnNextAncestor(vim, v, ancestor), v, shift);
				sip += shift;
				sop += shift;
			}
			sim += vim.m;
			sip += vip.m;
			som += vom.m;
			sop += vop.m;
			nr = tnNextRight(vim);
			nl = tnNextLeft(vip);
		}
		if (nr && !tnNextRight(vop)) {
			vop.t = nr;
			vop.m += sim - sop;
		}
		if (nl && !tnNextLeft(vom)) {
			vom.t = nl;
			vom.m += sip - som;
			ancestor = v;
		}
		return ancestor;
	}
	function secondWalk(v) {
		const parent = v.parent;
		if (!parent) return;
		v._.x0 = v.z + parent.m;
		v.m += parent.m;
	}
	eachAfterTN(t, firstWalk);
	if (t.parent) t.parent.m = -t.z;
	eachBeforeTN(t, secondWalk);
	if (nodeSize) {
		const [dx, dy] = nodeSize;
		eachBefore(root, (node) => {
			node.x0 = node.x0 * dx;
			node.y0 = node.depth * dy;
		});
	} else {
		let left = root, right = root, bottom = root;
		eachBefore(root, (node) => {
			if (node.x0 < left.x0) left = node;
			if (node.x0 > right.x0) right = node;
			if (node.depth > bottom.depth) bottom = node;
		});
		const s = left === right ? 1 : separation(toUnknownHierarchy(left), toUnknownHierarchy(right)) / 2;
		const tx = s - left.x0;
		const kx = width / (right.x0 + s + tx);
		const ky = height / (bottom.depth || 1);
		eachBefore(root, (node) => {
			node.x0 = (node.x0 + tx) * kx;
			node.y0 = node.depth * ky;
		});
	}
	const result = [];
	eachBefore(root, (node) => {
		result.push({
			data: node.data,
			depth: node.depth,
			height: node.height,
			parent: null,
			value: node.value,
			x: node.x0,
			y: node.y0
		});
	});
	const nodeMap = /* @__PURE__ */ new Map();
	eachBefore(root, (node) => {
		const layoutNode = result[result.findIndex((r) => r.data === node.data && r.depth === node.depth)];
		if (layoutNode) nodeMap.set(node, layoutNode);
	});
	eachBefore(root, (node) => {
		const tln = nodeMap.get(node);
		if (!tln) return;
		if (node.parent) tln.parent = nodeMap.get(node.parent) ?? null;
		if (node.children) tln.children = node.children.map((c) => nodeMap.get(c)).filter((c) => c !== void 0);
	});
	return result;
}
function clusterDefaultSep(a, b) {
	return a.parent === b.parent ? 1 : 2;
}
function clusterLeafLeft(node) {
	let n = node;
	while (n.children && n.children.length > 0) {
		const child = n.children[0];
		if (!child) break;
		n = child;
	}
	return n;
}
function clusterLeafRight(node) {
	let n = node;
	while (n.children && n.children.length > 0) {
		const child = n.children[n.children.length - 1];
		if (!child) break;
		n = child;
	}
	return n;
}
function clusterLayout(root, config = {}) {
	const { width = 2 * Math.PI, height = 1, separation = clusterDefaultSep } = config;
	let previousLeaf = null;
	let leafX = 0;
	eachAfter(root, (node) => {
		const kids = node.children;
		if (!kids || kids.length === 0) {
			if (previousLeaf) leafX += separation(toUnknownHierarchy(node), toUnknownHierarchy(previousLeaf));
			node.x0 = leafX;
			node.y0 = 0;
			previousLeaf = node;
		} else {
			let sumX = 0;
			let maxY = 0;
			for (const child of kids) {
				sumX += child.x0;
				if (child.y0 > maxY) maxY = child.y0;
			}
			node.x0 = sumX / kids.length;
			node.y0 = maxY + 1;
		}
	});
	const ll = clusterLeafLeft(root);
	const lr = clusterLeafRight(root);
	const x0 = ll.x0 - separation(toUnknownHierarchy(ll), toUnknownHierarchy(lr)) / 2;
	const x1 = lr.x0 + separation(toUnknownHierarchy(lr), toUnknownHierarchy(ll)) / 2;
	const rootY = root.y0;
	eachAfter(root, (node) => {
		node.x0 = (node.x0 - x0) / (x1 - x0) * width;
		node.y0 = rootY > 0 ? (1 - node.y0 / rootY) * height : height;
	});
	const result = [];
	const nodeMap = /* @__PURE__ */ new Map();
	eachBefore(root, (node) => {
		const cln = {
			data: node.data,
			depth: node.depth,
			height: node.height,
			parent: null,
			value: node.value,
			x: node.x0,
			y: node.y0
		};
		result.push(cln);
		nodeMap.set(node, cln);
	});
	eachBefore(root, (node) => {
		const cln = nodeMap.get(node);
		if (!cln) return;
		if (node.parent) cln.parent = nodeMap.get(node.parent) ?? null;
		if (node.children) cln.children = node.children.map((c) => nodeMap.get(c)).filter((c) => c !== void 0);
	});
	return result;
}
//#endregion
export { clusterLayout, descendants, hierarchy, leaves, pack, partition, sort, sum, treeLayout, treemap };
