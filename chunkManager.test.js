import assert from "node:assert/strict";
import test from "node:test";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { Chunk } from "./chunk.js";
import { ChunkManager } from "./chunkManager.js";

function drain(stack) {
    const coordinates = [];
    while (!stack.isEmpty()) {
        coordinates.push(stack.pop());
    }
    return coordinates;
}

test("chunks load nearest first, including above and below the player", () => {
    const manager = new ChunkManager(null, null);
    manager.updateChunksToLoadAndUnload(48, 72, 104);
    const coordinates = drain(manager.chunksToLoad);

    assert.deepEqual(coordinates[0], [1, 2, 3]);
    let previousDistance = -1;
    for (const [x, y, z] of coordinates) {
        const distance = (x - 1) ** 2 + (y - 2) ** 2 + (z - 3) ** 2;
        assert.ok(distance >= previousDistance, "a farther chunk loaded before a nearer chunk");
        previousDistance = distance;
    }
    assert.ok(coordinates.some(([x, y, z]) => x === 1 && y === 0 && z === 3));
    assert.ok(coordinates.some(([x, y, z]) => x === 1 && y === 3 && z === 3));
});

test("queued chunks stay inside every world boundary", () => {
    // World dimensions are 1024 x 128 x 1024, with 32-block chunks.
    const positions = [
        [0, 0, 0], [1023, 127, 1023], [-1, 64, 64], [1024, 64, 64],
        [32, -1, 64], [32, 128, 64], [32, 64, -1], [32, 64, 1024],
    ];
    for (const position of positions) {
        const manager = new ChunkManager(null, null);
        manager.updateChunksToLoadAndUnload(...position);
        const coordinates = drain(manager.chunksToLoad);
        assert.ok(coordinates.length > 0, "nearby world chunks should remain visible from outside");
        for (const [x, y, z] of coordinates) {
            assert.ok(x >= 0 && x < 32);
            assert.ok(y >= 0 && y < 4);
            assert.ok(z >= 0 && z < 32);
        }
    }

    const manager = new ChunkManager(null, null);
    manager.updateChunksToLoadAndUnload(4096, 4096, 4096);
    assert.ok(manager.chunksToLoad.isEmpty());
});

test("movement rebuilds pending stacks without reading the loaded-chunk map", () => {
    const manager = new ChunkManager(null, null);
    manager.renderRadius = 0;
    manager.renderHeight = 0;
    Object.defineProperty(manager, "chunks", {
        get() { throw new Error("queue updates must not read the loaded-chunk map"); },
    });

    manager.updateChunksToLoadAndUnload(32, 0, 32);
    manager.updateChunksToLoadAndUnload(32, 0, 32);
    assert.equal(manager.chunksToLoad.getSize(), 1, "pending loads survive repeated updates without duplicates");
    assert.deepEqual(manager.chunksToLoad.peek(), [1, 0, 1]);

    manager.updateChunksToLoadAndUnload(64, 0, 32);
    assert.equal(manager.chunksToLoad.getSize(), 1, "stale loads are canceled");
    assert.ok(manager.chunksToUnload.isEmpty(), "unprocessed loads do not need unloading");
    assert.deepEqual(manager.chunksToLoad.pop(), [2, 0, 1]); // Simulate a completed load.

    manager.updateChunksToLoadAndUnload(96, 0, 32);
    assert.deepEqual(manager.chunksToLoad.peek(), [3, 0, 1]);
    assert.deepEqual(manager.chunksToUnload.peek(), [2, 0, 1]);

    // Returning before the next frame cancels both the stale load and unload.
    manager.updateChunksToLoadAndUnload(64, 0, 32);
    assert.ok(manager.chunksToLoad.isEmpty());
    assert.ok(manager.chunksToUnload.isEmpty());

    manager.updateChunksToLoadAndUnload(96, 0, 32);
    assert.deepEqual(manager.chunksToUnload.pop(), [2, 0, 1]); // Simulate a completed unload.
    manager.updateChunksToLoadAndUnload(64, 0, 32);
    assert.deepEqual(drain(manager.chunksToLoad), [[2, 0, 1]], "returning after unloading queues a fresh load");
    assert.ok(manager.chunksToUnload.isEmpty());
});

test("rebuilt load and unload stacks both pop nearest chunks first", () => {
    const manager = new ChunkManager(null, null);
    manager.renderRadius = 1;
    manager.renderHeight = 1;
    Object.defineProperty(manager, "chunks", {
        get() { throw new Error("queue updates must not read the loaded-chunk map"); },
    });
    manager.updateChunksToLoadAndUnload(320, 0, 320);
    // Complete some loads and leave others pending before moving.
    manager.chunksToLoad.pop();
    manager.chunksToLoad.pop();
    manager.chunksToLoad.pop();
    manager.updateChunksToLoadAndUnload(640, 32, 640);

    // Keep old unloads while adding unloads from the second area.
    manager.chunksToLoad.pop();
    manager.updateChunksToLoadAndUnload(704, 32, 640);
    const playerChunk = [22, 1, 20];
    for (const stack of [manager.chunksToLoad, manager.chunksToUnload]) {
        const coordinates = drain(stack);
        assert.ok(coordinates.length > 1, "each stack should contain multiple chunks");
        let previousDistance = -1;
        for (const chunk of coordinates) {
            const distance = chunk.reduce((sum, value, axis) => sum + (value - playerChunk[axis]) ** 2, 0);
            assert.ok(distance >= previousDistance, "a farther chunk was popped before a nearer chunk");
            previousDistance = distance;
        }
        assert.equal(new Set(coordinates.map((chunk) => chunk.join(","))).size, coordinates.length);
    }
});

test("direct loads reject invalid coordinates and pass the full world for neighbor checks", (t) => {
    const manager = new ChunkManager(null, null);
    const world = Array.from({ length: 33 }, () =>
        Array.from({ length: 34 }, () => new Uint8Array(35))
    );
    world[0][0][0] = 1;
    world[32][32][32] = 2;
    world[32][33][34] = 3;
    let blockData;
    const load = t.mock.method(Chunk.prototype, "loadChunk", function (data) {
        blockData = data;
    });

    for (const coordinates of [
        [-1, 0, 0], [0, -1, 0], [0, 0, -1],
        [2, 0, 0], [0, 2, 0], [0, 0, 2], [0.5, 0, 0],
    ]) {
        manager.loadChunk(coordinates, world);
    }
    assert.equal(load.mock.callCount(), 0);
    assert.equal(manager.chunks.size, 0);

    manager.loadChunk([1, 1, 1], world);
    assert.equal(load.mock.callCount(), 1);
    assert.equal(blockData, world);
    assert.equal(manager.chunks.size, 1);

    manager.loadChunk([1, 1, 1], world);
    assert.equal(load.mock.callCount(), 1, "duplicate loads must not recreate the chunk");
});

test("streaming starts at the origin and disposes distant meshes after movement", (t) => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    t.after(() => {
        scene.dispose();
        engine.dispose();
    });
    const manager = new ChunkManager(engine, scene);
    manager.renderRadius = 1;
    manager.renderHeight = 1;

    manager.AllInOneUpdate(0, 0, 0);
    assert.equal(manager.chunks.size, 1, "the first frame must initialize chunk loading");
    const originMesh = scene.getMeshByName("chunk_0_0_0");
    assert.ok(originMesh);
    assert.ok(originMesh.getTotalVertices() > 0, "generated terrain must have renderable geometry");
    for (let frame = 0; frame < 20; frame++) {
        manager.AllInOneUpdate(0, 0, 0);
    }
    assert.equal(manager.chunks.size, 6);
    assert.equal(scene.meshes.length, 6);

    for (let frame = 0; frame < 30; frame++) {
        manager.AllInOneUpdate(48, 32, 48);
    }
    assert.ok(originMesh.isDisposed());
    assert.equal(manager.chunks.size, 15);
    assert.equal(scene.meshes.length, 15);
    assert.ok(manager.chunksToLoad.isEmpty());
    assert.ok(manager.chunksToUnload.isEmpty());
    for (const mesh of scene.meshes) {
        const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
        assert.ok(minimum.x >= 0 && maximum.x <= 96);
        assert.ok(minimum.y >= 0 && maximum.y <= 96);
        assert.ok(minimum.z >= 0 && maximum.z <= 96);
    }

    for (let frame = 0; frame < 30; frame++) {
        manager.AllInOneUpdate(0, 0, 0);
    }
    const reloadedOrigin = scene.getMeshByName("chunk_0_0_0");
    assert.ok(reloadedOrigin && !reloadedOrigin.isDisposed());
    assert.notEqual(reloadedOrigin, originMesh, "returning must recreate the disposed mesh");
    assert.ok(reloadedOrigin.getTotalVertices() > 0);
    assert.equal(manager.chunks.size, 6);
    assert.equal(scene.meshes.length, 6);
});
