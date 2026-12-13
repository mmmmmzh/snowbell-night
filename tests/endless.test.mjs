import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { makeBoard, PEG } from '../src/levels.js';

test('Endless variations preserve colors, power counts and minimum spacing', () => {
  const contents = a =>
    a
      .map(x => x.kind)
      .sort()
      .join('');
  for (let level = 8; level < 48; level++) {
    const reference = makeBoard(level % 8);
    const board = makeBoard(level, 467);
    assert.deepEqual(board, makeBoard(level, 467));
    assert.notDeepEqual(board, makeBoard(level, 70));
    assert.equal(contents(reference), contents(board));
    for (const p of board) {
      assert.equal(p.r, PEG[p.kind].r);
      for (const b of board.slice(p.id + 1)) {
        assert.ok(Math.hypot(b.x - p.x, b.y - p.y) >= p.r + b.r + 7);
      }
    }
  }
});
test('Reopening an endless save keeps the exact pattern and the same cleared pegs', () => {
  const game = new Game(88176);
  game.loadLevel(11);
  game.aimAt(133, 270);
  game.fire();
  while (game.phase === 'flight' || game.phase === 'settle') game.tick();
  assert.equal(game.phase, 'ready');
  const resumed = Game.restore(game.snapshot());
  assert.deepEqual(resumed.pegs, game.pegs);
  assert.deepEqual(resumed.predict(), game.predict());
});
