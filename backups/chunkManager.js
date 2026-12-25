import { Chunk } from "./chunk.js";

const CHUNK_SIZE = 32;

const grass_id = {id:1, color: [0.5, 1, 0.5]};
const brown_id = {id:2, color: [0.5, 0.25, 0]};
const leaves_id = {id:3, color: [0.2, 0.8, 0.2]};

class Node {
  constructor(value) {
    this.value = value;
    this.next = null; // Points to the node below it
  }
}

class Stack {
  constructor() {
    this.top = null;
    this.size = 0;
  }

  // Add an item to the top: O(1)
  push(value) {
    const newNode = new Node(value);
    newNode.next = this.top;
    this.top = newNode;
    this.size++;
    return this.size;
  }

  // Remove and return the top item: O(1)
  pop() {
    if (this.isEmpty()) return undefined;
    const poppedValue = this.top.value;
    this.top = this.top.next;
    this.size--;
    return poppedValue;
  }

  // View the top item without removing it: O(1)
  peek() {
    return this.isEmpty() ? undefined : this.top.value;
  }

  isEmpty() {
    return this.size === 0;
  }

  getSize() {
    return this.size;
  }
}

const depth = 128;
const rows = 1024;
const cols = 1024;

/*
const WorldArray3D = Array.from({ length: rows }, () =>
  Array.from({ length: depth }, () => Array(cols).fill(1))
);
*/

const airBlock = { id: 0, color: [0, 0, 0] };
const WorldArray3D = Array.from({ length: rows }, () =>
  Array.from({ length: depth }, () => Array(cols).fill(airBlock))
);

//WorldArray3D[0][0][0] = 0;
//WorldArray3D[1][1][1] = 0;

// Terrain height
function getHeight(x, z) {
  return Math.floor(
    32 +
    Math.sin(x / 80) * 3 +
    Math.cos(z / 65) * 2 +
    Math.sin((x + z) / 120) * 2
  );
}

// Generate plains
for (let z = 0; z < rows; z++) {
  for (let x = 0; x < cols; x++) {
    const height = getHeight(x, z);

    // Underground soil
    for (let y = 0; y < height; y++) {
      WorldArray3D[z][y][x] = brown_id;
    }

    // Grass surface
    WorldArray3D[z][height][x] = grass_id;
  }
}

// Safely place a block
function setBlock(x, y, z, id) {
  if (
    x >= 0 && x < cols &&
    y >= 0 && y < depth &&
    z >= 0 && z < rows
  ) {
    WorldArray3D[z][y][x] = id;
  }
}

// Generate a tree
function generateTree(x, z) {
  const ground = getHeight(x, z);
  const trunkHeight = 4 + Math.floor(Math.random() * 3);
  const top = ground + trunkHeight;

  // Brown trunk
  for (let y = 1; y <= trunkHeight; y++) {
    setBlock(x, ground + y, z, brown_id);
  }

  // Rounded leaf canopy
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dy = -1; dy <= 2; dy++) {
        if (dx * dx + dy * dy + dz * dz <= 6) {
          // Avoid replacing the trunk
          if (dx === 0 && dz === 0 && dy <= 0) continue;

          setBlock(x + dx, top + dy, z + dz, leaves_id);
        }
      }
    }
  }
}

// Scatter trees across the plains
for (let z = 8; z < rows - 8; z += 16) {
  for (let x = 8; x < cols - 8; x += 16) {
    if (Math.random() < 0.15) {
      generateTree(
        x + Math.floor(Math.random() * 8) - 4,
        z + Math.floor(Math.random() * 8) - 4
      );
    }
  }
}

console.log(WorldArray3D[0]?.[0]?.[0]);
console.log(WorldArray3D[50]?.[50]?.[50]);

export class ChunkManager {
    constructor(engine, scene) {
        this.chunks = new Map();
        this.engine = engine;
        this.scene = scene;
        this.chunksToLoad = new Stack();
        this.chunksToUnload = new Stack();
        this.previousCylinderCoordinates = [];
        this.renderHeight = 16; // Number of chunks to render above and below the player
        this.renderRadius = 16; // Number of chunks to render around the player in x and z directions
        this.lastPlayerChunkX = null;
        this.lastPlayerChunkY = null;
        this.lastPlayerChunkZ = null;
    }

    // Generate a cylinder with h chunks above and below the player, nearest first.
    generateCylinderCoordinates(r, h, offsetX = 0, offsetY = 0, offsetZ = 0) {
        const coordinates = [];
        for (let y = -h; y <= h; y++) {
            for (let x = -r; x <= r; x++) {
                for (let z = -r; z <= r; z++) {
                    if (x * x + z * z <= r * r) {
                        coordinates.push([x + offsetX, y + offsetY, z + offsetZ]);
                    }
                }
            }
        }
        // sort coordinates by distance from the center offset 
        coordinates.sort((a, b) => {
            const distanceA = Math.hypot(a[0] - offsetX, a[1] - offsetY, a[2] - offsetZ);
            const distanceB = Math.hypot(b[0] - offsetX, b[1] - offsetY, b[2] - offsetZ);
            return distanceA - distanceB;
        });
        return coordinates;
    }

    isChunkInBounds([x, y, z], worldArray3D = WorldArray3D) {
        // WorldArray3D is indexed as [x][y][z], matching Chunk's block data.
        return Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z)
            && x >= 0 && x * CHUNK_SIZE < worldArray3D.length
            && y >= 0 && y * CHUNK_SIZE < (worldArray3D[0]?.length ?? 0)
            && z >= 0 && z * CHUNK_SIZE < (worldArray3D[0]?.[0]?.length ?? 0);
    }

    // method to change what chunks to load and unload on the stack based on the player's position
    updateChunksToLoadAndUnload(playerX, playerY, playerZ) {
        let chunksToLoad = [];
        let chunksToUnload = [];
        while (!this.chunksToLoad.isEmpty()) {
            chunksToLoad.push(this.chunksToLoad.pop());
        }
        while (!this.chunksToUnload.isEmpty()) {
            chunksToUnload.push(this.chunksToUnload.pop());
        }

        const playerChunkX = Math.floor(playerX / CHUNK_SIZE);
        const playerChunkY = Math.floor(playerY / CHUNK_SIZE);
        const playerChunkZ = Math.floor(playerZ / CHUNK_SIZE);
        const currentCylinderCoordinates = this.generateCylinderCoordinates(
            this.renderRadius, this.renderHeight, playerChunkX, playerChunkY, playerChunkZ
        ).filter((coordinates) => this.isChunkInBounds(coordinates));
        const desiredChunks = new Set(currentCylinderCoordinates.map((coordinates) => coordinates.join(",")));
        const previousChunks = new Set(this.previousCylinderCoordinates.map((coordinates) => coordinates.join(",")));
        const pendingLoads = new Set(chunksToLoad.map((coordinates) => coordinates.join(",")));
        const pendingUnloads = new Set(chunksToUnload.map((coordinates) => coordinates.join(",")));

        // Keep pending loads and add newly visible chunks unless their unload can be canceled.
        chunksToLoad = currentCylinderCoordinates.filter((coordinates) => {
            const key = coordinates.join(",");
            return pendingLoads.has(key) || (!previousChunks.has(key) && !pendingUnloads.has(key));
        });
        chunksToUnload = chunksToUnload.filter((coordinates) => !desiredChunks.has(coordinates.join(",")));

        for (const coordinates of this.previousCylinderCoordinates) {
            const key = coordinates.join(",");
            // A chunk that never finished loading does not need to be unloaded.
            if (!desiredChunks.has(key) && !pendingLoads.has(key) && !pendingUnloads.has(key)) {
                chunksToUnload.push(coordinates);
            }
        }
        this.previousCylinderCoordinates = currentCylinderCoordinates;

        const distanceSquared = ([x, y, z]) =>
            (x - playerChunkX) ** 2 + (y - playerChunkY) ** 2 + (z - playerChunkZ) ** 2;
        // Push farthest first so both stacks pop the closest chunk first.
        const farthestFirst = (a, b) => distanceSquared(b) - distanceSquared(a);
        chunksToLoad.sort(farthestFirst);
        chunksToUnload.sort(farthestFirst);
        for (const coordinates of chunksToLoad) {
            this.chunksToLoad.push(coordinates);
        }
        for (const coordinates of chunksToUnload) {
            this.chunksToUnload.push(coordinates);
        }
    }

    // another version for the method above called updateChunksToLoadAndUnload, first one was heavily AI assisted...
    giveChunksToLoadAndUnload(playerX, playerY, playerZ) {
        const playerChunkX = Math.floor(playerX / CHUNK_SIZE);
        const playerChunkY = Math.floor(playerY / CHUNK_SIZE);
        const playerChunkZ = Math.floor(playerZ / CHUNK_SIZE);
        let allSharedChunksloadAndUnload = [];
        let temporaryChunksToLoad = [];
        let temporaryChunksToUnload = [];
        let currentCylinderCoordinates = this.generateCylinderCoordinates(
            this.renderRadius, this.renderHeight, playerChunkX, playerChunkY, playerChunkZ);

        // we need to actually load all cylinder coordinates into tempoeraryChunksToLoad no matter what, except for the ones that are already loaded, which we will check against this.chunks.has(chunkKey)
        for (const coordinates of currentCylinderCoordinates) {

          if (!this.isChunkInBounds(coordinates, WorldArray3D)) {
            continue;
          }

          const chunkKey = coordinates.join(",");
          if (this.chunks.has(chunkKey)) {
            //console.log(`Chunk at ${chunkKey} is already loaded.`);
            continue;
          }
              temporaryChunksToLoad.push(coordinates);
        }

        // first dump the two stacks that load and unload chunks into one shared array
        while (!this.chunksToLoad.isEmpty()) {
            allSharedChunksloadAndUnload.push(this.chunksToLoad.pop());
        }
        while (!this.chunksToUnload.isEmpty()) {
            allSharedChunksloadAndUnload.push(this.chunksToUnload.pop());
        }

        // we will now put any coordinates from allSharedChunksLoadandUnload into temporaryChunksToUnload if they are not in currentCylinderCoordinates.
        for(const coordinates of allSharedChunksloadAndUnload) {
            const key = coordinates.join(",");
            if (!currentCylinderCoordinates.some(c => c.join(",") === key)) {
                temporaryChunksToUnload.push(coordinates);
            }
          }

        // lastly we need to sort the two temporary arrays by distance from the player so that the closest chunks are loaded first and the farthest chunks are unloaded first
        const distanceSquared = ([x, y, z]) =>
            (x - playerChunkX) ** 2 + (y - playerChunkY) ** 2 + (z - playerChunkZ) ** 2;
        const farthestFirst = (a, b) => distanceSquared(b) - distanceSquared(a);
        const closestFirst = (a, b) => distanceSquared(a) - distanceSquared(b);
        temporaryChunksToLoad.sort(farthestFirst);
        temporaryChunksToUnload.sort(closestFirst);

        // finally we push the sorted chunks back onto the two stacks
        for (const coordinates of temporaryChunksToLoad) {
            this.chunksToLoad.push(coordinates);
        }
        for (const coordinates of temporaryChunksToUnload) {
            this.chunksToUnload.push(coordinates);
        }
      }

    constantPlayerPositionCheckAndUpdate(playerX, playerY, playerZ) {
        // Check if the player has moved to a new chunk
        const playerChunkX = Math.floor(playerX / CHUNK_SIZE);
        const playerChunkY = Math.floor(playerY / CHUNK_SIZE);
        const playerChunkZ = Math.floor(playerZ / CHUNK_SIZE);

        if (playerChunkX !== this.lastPlayerChunkX || playerChunkY !== this.lastPlayerChunkY || playerChunkZ !== this.lastPlayerChunkZ) {
            this.lastPlayerChunkX = playerChunkX;
            this.lastPlayerChunkY = playerChunkY;
            this.lastPlayerChunkZ = playerChunkZ;
            // Update the chunks to load and unload based on the new player position
            //this.updateChunksToLoadAndUnload(playerX, playerY, playerZ);
            this.giveChunksToLoadAndUnload(playerX, playerY, playerZ);
        }
    }

    loadChunk(chunkCoordinates, worldArray3D = WorldArray3D) {
        if (!this.isChunkInBounds(chunkCoordinates, worldArray3D)) {
            return;
        }
        const [chunkX, chunkY, chunkZ] = chunkCoordinates;
        const chunkKey = `${chunkX},${chunkY},${chunkZ}`;
        /*
        if(this.chunks.has(chunkKey)) {
            console.log(`Chunk at ${chunkKey} is already loaded.`);
            return;
        }
        */
        // Pass the full world so neighbor checks can cross chunk boundaries.
        const chunk = new Chunk(chunkX, chunkY, chunkZ);
        chunk.loadChunk(worldArray3D, this.scene);
        this.chunks.set(chunkKey, chunk);
        //console.log(`Loaded chunk at ${chunkKey}`);
    }

    unloadChunk(chunkCoordinates) {
        const [chunkX, chunkY, chunkZ] = chunkCoordinates;
        const chunkKey = `${chunkX},${chunkY},${chunkZ}`;
        if (!this.chunks.has(chunkKey)) {
            //console.log(`Chunk at ${chunkKey} is not loaded.`);
            return;
        }
        const getchunk = this.chunks.get(chunkKey);
        getchunk.unloadChunk(this.scene);
        //this.chunks.delete(chunkKey);
        //console.log(`Unloaded chunk at ${chunkKey}`);
    }

    processOneLoadAndUnloadPerFrame() {
        // Process one chunk to load
        if (!this.chunksToLoad.isEmpty()) {
            const chunkCoordinates = this.chunksToLoad.pop();
            this.loadChunk(chunkCoordinates, WorldArray3D);
        }

        if (!this.chunksToUnload.isEmpty()) {
            const chunkCoordinates = this.chunksToUnload.pop();
            this.unloadChunk(chunkCoordinates);
        }
    }

    AllInOneUpdate(playerX, playerY, playerZ) {
        this.constantPlayerPositionCheckAndUpdate(playerX, playerY, playerZ);
        this.processOneLoadAndUnloadPerFrame();
    }

}
