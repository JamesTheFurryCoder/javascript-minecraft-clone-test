import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";

const cubefaces = {
  front: [
  0, 0, 0,   // vertex 0
  1, 0, 0,  // vertex 1
  0, 1, 0,   // vertex 2
  1, 1, 0,    // vertex 3
  0,1,0,
  1,0,0,
  ],
  back: [
  1, 0, 1,   // vertex 0
  0, 1, 1,  // vertex 1
  1, 1, 1,   // vertex 2
  0, 1, 1,    // vertex 3
  1,0,1,
  0,0,1,
  ],
  left: [
  0, 0, 1,   // vertex 0
  0, 1, 0,  // vertex 1
  0, 1, 1,   // vertex 2
  0, 1, 0,    // vertex 3
  0,0,1,
  0,0,0,
  ],
  right: [
  1, 0, 0,   // vertex 0
  1, 0, 1,  // vertex 1
  1, 1, 0,   // vertex 2
  1, 1, 1,    // vertex 3
  1,1,0,
  1,0,1,
  ],
  top: [
    0, 1, 0,   // vertex 0
    1, 1, 0,   // vertex 1
    0, 1, 1,   // vertex 2
    1, 1, 1,   // vertex 3
    0, 1, 1,   // vertex 2
    1, 1, 0,   // vertex 1
  ],
  bottom: [
    0, 0, 0,   // vertex 0
    0, 0, 1,   // vertex 2
    1, 0, 0,   // vertex 1
    1, 0, 0,   // vertex 1
    0, 0, 1,   // vertex 2
    1, 0, 1,   // vertex 3
  ],
}

export class Chunk {
    constructor(x,y,z) {
        this.x = x;
        this.y = y;
        this.z = z;
        this.chunkSize = 32;
        this.chunkHeight = 32;

        this.vertexPositions = [];
        this.indices = [];
        this.vertexColors = [];
        this.normals = [];
    }

    _transformCubeFace(cubeface, x, y, z) {
        for (let i = 0; i < cubeface.length; i += 3) {
            cubeface[i] += x;
            cubeface[i + 1] += y;
            cubeface[i + 2] += z;
        }
        return cubeface;
    }

    _isBlockVisible(worldBlockData, x, y, z) {
        // Check world boundaries using world-space neighbor coordinates.
        if (x < 0 || x >= worldBlockData.length
            || y < 0 || y >= worldBlockData[x].length
            || z < 0 || z >= worldBlockData[x][y].length) {
            return true;
        }
        return (worldBlockData[z]?.[y]?.[x]?.id ?? 0) === 0; // Assuming 0 means empty space
    }

    generateData(worldBlockData) {
        this.vertexPositions.length = 0;
        this.indices.length = 0;
        this.vertexColors.length = 0;
        this.normals.length = 0;

        const xStart = this.x * this.chunkSize;
        const yStart = this.y * this.chunkHeight;
        const zStart = this.z * this.chunkSize;

        const addFace = (face, x, y, z) => {
            const vertexOffset = this.vertexPositions.length / 3;
            const positions = this._transformCubeFace(face.slice(), xStart + x, yStart + y, zStart + z);
            this.vertexPositions.push(...positions);

            // Each face already contains six vertices forming two triangles.
            for (let i = 0; i < positions.length / 3; i++) {
                this.indices.push(vertexOffset + i);
                //this.vertexColors.push(1, 0, 1, 1); // Opaque magenta, matching index.js.
                let color = worldBlockData[zStart + z][yStart + y][xStart + x].color;
                this.vertexColors.push(color[0], color[1], color[2], 1); // Opaque color from block data
                
                                       
            }
                                       
        };

        for (let x = 0; x < this.chunkSize; x++) {
            for (let y = 0; y < this.chunkHeight; y++) {
                for (let z = 0; z < this.chunkSize; z++) {
                    const worldX = xStart + x;
                    const worldY = yStart + y;
                    const worldZ = zStart + z;
                    const block = worldBlockData[worldZ]?.[worldY]?.[worldX];
                    if ((block && block.id) !== 0) { // If the block is not empty
                        // Check each face of the cube to see if it should be rendered
                        if (this._isBlockVisible(worldBlockData, worldX - 1, worldY, worldZ)) { // Left face
                            addFace(cubefaces.left, x, y, z);
                        }
                        if (this._isBlockVisible(worldBlockData, worldX + 1, worldY, worldZ)) { // Right face
                            addFace(cubefaces.right, x, y, z);
                        }
                        if (this._isBlockVisible(worldBlockData, worldX, worldY - 1, worldZ)) { // Bottom face
                            addFace(cubefaces.bottom, x, y, z);
                        }
                        if (this._isBlockVisible(worldBlockData, worldX, worldY + 1, worldZ)) { // Top face
                            addFace(cubefaces.top, x, y, z);
                        }
                        if (this._isBlockVisible(worldBlockData, worldX, worldY, worldZ - 1)) { // Front face
                            addFace(cubefaces.front, x, y, z);
                        }
                        if (this._isBlockVisible(worldBlockData, worldX, worldY, worldZ + 1)) { // Back face
                            addFace(cubefaces.back, x, y, z);
                        }
                    }
                }
            }
        }

        VertexData.ComputeNormals(this.vertexPositions, this.indices, this.normals);
    }

    display(scene) {
        const mesh = new Mesh(`chunk_${this.x}_${this.y}_${this.z}`, scene);
        const vertexData = new VertexData();
        vertexData.positions = this.vertexPositions;
        vertexData.indices = this.indices;
        vertexData.colors = this.vertexColors;
        vertexData.normals = this.normals;
        vertexData.applyToMesh(mesh);
    }

    loadChunk(worldBlockData,scene) {
        this.generateData(worldBlockData);
        this.display(scene);
    }
    
    unloadChunk(scene) {
        const meshName = `chunk_${this.x}_${this.y}_${this.z}`;
        const mesh = scene.getMeshByName(meshName);
        if (mesh) {
            mesh.dispose();
        }
    }
}
