import { isSameList } from './geometry.js';

const PIXEL = 20;
/** Un nœud qui va plus loin en une seule image a été déplacé : il ne glisse pas. */
const FAR = 48 * PIXEL;
/** Cosinus du plus grand angle dont un nœud peut tourner en une image. */
const LITTLE_TURN = 0.5;

/**
 * Montre ce qui bouge entre sa place à l'image précédente du jeu et sa place actuelle : un écran affiche plus d'images
 * que les jeux d'origine n'en jouent. Les programmes n'en savent rien : chaque nœud retrouve sa vraie place dès que
 * tout est dessiné.
 */
export class Motion {
	#step = 0;
	#moving = [];

	get isEmpty() {
		return this.#moving.length === 0;
	}

	/** À appeler avant et après chaque image : ce que déplace la souris entre deux images ne glisse pas. */
	note(root) {
		this.forget();
		this.#visit(root, false, false);
	}

	forget() {
		this.#step++;
		this.#moving = [];
	}

	/** Vrai si quelque chose glisse dans ce nœud. */
	isMoving(node) {
		return node.pose !== null && node.pose.movedAt === this.#step;
	}

	/**
	 * @param {number} part de 0, l'image précédente, à 1, l'image actuelle
	 * @param {number} scale pixels du canvas par pixel de la scène
	 */
	show(part, scale, draw) {
		const shown = this.#moving.filter(({ matrix, pose }) => isSameList(matrix, pose.matrix));
		const places = shown.map(({ matrix }) => matrix);
		shown.forEach(node => node.showAt(between(node.pose.from, node.pose.matrix, part, PIXEL / scale)));
		try {
			return draw();
		} finally {
			shown.forEach((node, i) => node.showAt(places[i]));
		}
	}

	/**
	 * @param {boolean} isNew ce qui l'entoure vient d'apparaître : son ancienne place ne compte plus
	 * @param {boolean} isKept son image est gardée avec les effets de ce qui l'entoure, et serait à refaire
	 */
	#visit(node, isNew, isKept) {
		const { matrix, parent, version, children } = node;
		const last = isNew || node.pose?.parent !== parent ? null : node.pose;
		const pose = { parent, matrix, version, from: matrix, hasEffects: last !== null && last.hasEffects, movedAt: 0 };
		const isEffect = hasEffect(node);
		node.pose = pose;
		// Sans nouvelle version, rien n'a changé à l'intérieur.
		if (children !== null && last?.version !== version) {
			pose.hasEffects = false;
			for (const child of children) {
				if (isUnseen(child)) {
					child.pose = null;
					continue;
				}
				this.#visit(child, last === null, isKept || isEffect);
				pose.hasEffects ||= child.pose.hasEffects || hasEffect(child);
				pose.movedAt = Math.max(pose.movedAt, child.pose.movedAt);
			}
		}
		if (last !== null && !isKept) {
			pose.from = findStart(last.matrix, matrix, isEffect || pose.hasEffects);
			if (!isSameList(pose.from, matrix)) {
				pose.movedAt = this.#step;
				this.#moving.push(node);
			}
		}
	}
}

const hasEffect = ({ filters, blendMode }) => filters.length > 0 || blendMode !== 'normal';

function isUnseen({ isVisible, colors, maskUntil, masked }) {
	return maskUntil === null && masked === null && (!isVisible || (colors[3] <= 0 && colors[7] <= 0));
}

/** @param {boolean} isTurnKept tourner ou agrandir un effet obligerait à le refaire à chaque image de l'écran */
function findStart(old, next, isTurnKept) {
	const isNear = Math.abs(next[4] - old[4]) + Math.abs(next[5] - old[5]) < FAR;
	const isTurning = !isTurnKept && isLittle(old, next, 0) && isLittle(old, next, 2);
	return [...(isTurning ? old : next).slice(0, 4), ...(isNear ? old : next).slice(4)];
}

/** Un axe retourné ou tourné d'un coup ne passe pas par les angles d'entre-deux. */
function isLittle(old, next, i) {
	const [x, y, nextX, nextY] = [old[i], old[i + 1], next[i], next[i + 1]];
	return x * nextX + y * nextY >= LITTLE_TURN * Math.hypot(x, y) * Math.hypot(nextX, nextY);
}

/** Ce qui va d'un pixel entier à un autre reste sur ceux du canvas : une image y garde ses bords nets. */
function between(from, to, part, grain) {
	return to.map((value, i) => {
		const place = from[i] + (value - from[i]) * part;
		const isWhole = i > 3 && value % PIXEL === 0 && from[i] % PIXEL === 0;
		return isWhole ? Math.round(place / grain) * grain : place;
	});
}
