import { createCanvas } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Motion } from '../../public/js/stage/motion.js';
import { Clip } from '../../public/js/stage/nodes.js';
import { playGame, startMatch } from '../support/match.js';

const PIXEL = 20;

function createScene() {
	const stage = { masks: new Set(), forget() {} };
	const [root, node, inside] = [1, 2, 3].map(() => new Clip(stage, null));
	root.add(node, 0);
	node.add(inside, 0);
	const motion = new Motion();
	motion.note(root);
	/** Place de chaque nœud pendant le dessin. */
	const look = (one, part) => motion.show(part, 1, () => one.matrix.map(value => Math.round(value * 1000) / 1000));
	return { root, node, inside, motion, look, xOf: (one, part) => look(one, part)[4] / PIXEL };
}

test('entre deux images, un nœud glisse, et retrouve sa place', () => {
	const { root, node, motion, xOf } = createScene();
	node.setPosition(10 * PIXEL, 0);
	motion.note(root);

	assert.deepEqual([0, 0.3, 1].map(part => xOf(node, part)), [0, 3, 10]);
	assert.equal(xOf(node, 0.34), 3, 'toujours sur un pixel entier');
	assert.equal(node.matrix[4], 10 * PIXEL);
	assert.throws(() => motion.show(0.5, 1, () => { throw new Error('dessin'); }), /dessin/);
	assert.equal(node.matrix[4], 10 * PIXEL, 'même après une erreur');

	motion.note(root);
	assert.ok(motion.isEmpty, 'immobile');
});

test("ce qui est déplacé d'un coup ne traverse pas la scène", () => {
	const { root, node, motion, xOf } = createScene();
	node.setPosition(200 * PIXEL, 0);
	motion.note(root);
	assert.ok(motion.isEmpty);

	node.setTurn({ scaleX: -1 });
	motion.note(root);
	assert.ok(motion.isEmpty, 'retourné');

	node.setTurn({ rotation: node.turn.rotation + 0.2 });
	node.setPosition(210 * PIXEL, 0);
	motion.note(root);
	assert.equal(xOf(node, 0.5), 205);
});

test("ce qui était caché réapparaît à sa place, avec ce qu'il contient", () => {
	const { root, node, inside, motion } = createScene();
	node.isVisible = false;
	root.touch();
	motion.note(root);
	inside.setPosition(10 * PIXEL, 0);
	node.setPosition(10 * PIXEL, 0);
	node.isVisible = true;
	root.touch();
	motion.note(root);

	assert.ok(motion.isEmpty);
});

test("une place donnée entre deux images est montrée tout de suite", () => {
	const { root, node, motion, xOf } = createScene();
	node.setPosition(10 * PIXEL, 0);
	motion.note(root);
	node.setPosition(12 * PIXEL, 0);
	assert.equal(xOf(node, 0.5), 12);

	motion.note(root);
	motion.note(root);
	assert.ok(motion.isEmpty, "et ne revient pas en arrière à l'image suivante");
});

test('un effet glisse, sans être refait', () => {
	const { root, node, inside, motion, look, xOf } = createScene();
	node.filters = [{}];
	root.touch();
	motion.note(root);
	node.setPosition(10 * PIXEL, 0);
	node.setTurn({ scaleX: 1.2 });
	inside.setPosition(10 * PIXEL, 0);
	motion.note(root);

	assert.deepEqual(look(node, 0.5), [1.2, 0, 0, 1, 5 * PIXEL, 0]);
	assert.equal(xOf(inside, 0.5), 10);
});

async function playMarbil(isSmooth) {
	const match = await startMatch('marbil', { seed: 4 });
	const [client] = match.clients;
	client.stage.isSmooth = isSmooth;
	const canvas = createCanvas(300, 300);
	let drawings = 0;
	client.image = () => {
		for (let i = 0; i < 2; i++) {
			client.stage.advance(12.5);
			drawings += client.stage.render(canvas) ? 1 : 0;
		}
	};
	await playGame('marbil', match, { seed: 4, steps: 12 });
	assert.deepEqual(client.errors, []);
	return { drawings, events: match.events };
}

test("la fluidité montre plus d'images de la même partie", async () => {
	const [plain, smooth] = [await playMarbil(false), await playMarbil(true)];

	assert.ok(smooth.drawings > plain.drawings * 1.5, `${plain.drawings} puis ${smooth.drawings}`);
	assert.deepEqual(smooth.events, plain.events);
});
