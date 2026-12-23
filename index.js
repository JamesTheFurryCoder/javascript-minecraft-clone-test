import * as BABYLON from "@babylonjs/core";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Chunk } from "./chunk.js";
import { ChunkManager } from "./chunkManager.js";
import { NoclipPlayer } from "./noclipPlayer.js";

const canvas = document.getElementById("renderCanvas");
const engine = new BABYLON.Engine(canvas, true);
const scene = new BABYLON.Scene(engine);
scene.clearColor = new BABYLON.Color4(0.08, 0.1, 0.15, 1);

const player = new NoclipPlayer(scene, canvas);

const light = new BABYLON.HemisphericLight(
  "light",
  new BABYLON.Vector3(0, 1, 0),
  scene,
);
light.intensity = 0.5;

// https://grab3d.com/skyboxes/

// 1. Create the skybox mesh
const skybox = BABYLON.MeshBuilder.CreateBox("skyBox", { size: 1000.0 }, scene);
skybox.infiniteDistance = true; // Keeps the skybox centered on the camera

// 2. Create and configure the material
const skyboxMaterial = new BABYLON.StandardMaterial("skyBoxMaterial", scene);
skyboxMaterial.backFaceCulling = false; // Render the inside faces of the cube
skyboxMaterial.disableLighting = true;  // Prevent scene lights from reflecting off the sky

// 3. Load cube faces in Babylon's order: +X, +Y, +Z, -X, -Y, -Z.
// Explicit asset URLs let Vite include the PNGs in production builds.
skyboxMaterial.reflectionTexture = BABYLON.CubeTexture.CreateFromImages(
  [
    new URL("./textures/skybox/cozy-sky-night/cubemap/px.png", import.meta.url).href,
    new URL("./textures/skybox/cozy-sky-night/cubemap/py.png", import.meta.url).href,
    new URL("./textures/skybox/cozy-sky-night/cubemap/pz.png", import.meta.url).href,
    new URL("./textures/skybox/cozy-sky-night/cubemap/nx.png", import.meta.url).href,
    new URL("./textures/skybox/cozy-sky-night/cubemap/ny.png", import.meta.url).href,
    new URL("./textures/skybox/cozy-sky-night/cubemap/nz.png", import.meta.url).href,
  ],
  scene,
);
skyboxMaterial.reflectionTexture.coordinatesMode = BABYLON.Texture.SKYBOX_MODE;

// 4. Apply material
skybox.material = skyboxMaterial;

/*
let cubefaces = {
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

let x=1;
let y=1;
let z=1;

// 3 vertices (x, y, z)
const positions = [
  0+x, 0+y, 0+z,   // vertex 0
  1+x, 0+y, 0+z,  // vertex 1
  0+x, 1+y, 0+z,   // vertex 2
  1+x, 1+y, 0+z,    // vertex 3
  0+x,1+y,0+z,
  1+x,0+y,0+z,
];

function transformCubeFace(cubeface, x, y, z) {
  for (let i = 0; i < cubeface.length; i += 3) {
    cubeface[i] += x;
    cubeface[i + 1] += y;
    cubeface[i + 2] += z;
  }
  return cubeface;
}

// 1 triangle using vertices 0, 1, 2
const indices = [0, 1, 2, 3, 4, 5];

// 3 colors (r, g, b, a) - solid red
const colors = [
  1, 0, 1, 1,  // vertex 0
  1, 0, 1, 1,  // vertex 1
  1, 0, 1, 1,   // vertex 2
  1, 0, 1, 1,  // vertex 0
  1, 0, 1, 1,  // vertex 1
  1, 0, 1, 1   // vertex 2
];

const normals = [];
VertexData.ComputeNormals(positions, indices, normals);

const topNormals = [];
VertexData.ComputeNormals(cubefaces.top, indices, topNormals);

const bottomNormals = [];
VertexData.ComputeNormals(cubefaces.bottom, indices, bottomNormals);

const customMesh = new Mesh("custom", scene);
const customMesh2 = new Mesh("custom2", scene);
const customMesh3 = new Mesh("custom3", scene);
const customMesh4 = new Mesh("custom4", scene);
const customMesh5 = new Mesh("custom5", scene);
const customMesh6 = new Mesh("custom6", scene);

const vertexData = new VertexData();
vertexData.positions = transformCubeFace(cubefaces.back, 0, 1, 0);
vertexData.indices = indices;
vertexData.colors = colors;
vertexData.normals = normals;
vertexData.applyToMesh(customMesh);

let newCubeFace = [...cubefaces.front];
newCubeFace = transformCubeFace(newCubeFace, -1, 1, 0);

const vertexData2 = new VertexData();
vertexData2.positions = newCubeFace;
vertexData2.indices = indices;
vertexData2.colors = colors;
vertexData2.normals = normals;

vertexData2.applyToMesh(customMesh2);

const vertexData3 = new VertexData();
vertexData3.positions = transformCubeFace(cubefaces.left, -1, 1, 0);
vertexData3.indices = indices;
vertexData3.colors = colors;
vertexData3.normals = normals;

vertexData3.applyToMesh(customMesh3);

const vertexData4 = new VertexData();
vertexData4.positions = transformCubeFace(cubefaces.right, 0, 1, 0);
vertexData4.indices = indices;
vertexData4.colors = colors;
vertexData4.normals = normals;

vertexData4.applyToMesh(customMesh4);

const vertexData5 = new VertexData();
vertexData5.positions = transformCubeFace(cubefaces.top, 0, 1, 0);
vertexData5.indices = indices;
vertexData5.colors = colors;
vertexData5.normals = topNormals;

vertexData5.applyToMesh(customMesh5);

const vertexData6 = new VertexData();
vertexData6.positions = transformCubeFace(cubefaces.bottom, 0, 1, 0);
vertexData6.indices = indices;
vertexData6.colors = colors;
vertexData6.normals = bottomNormals;

vertexData6.applyToMesh(customMesh6);
*/

/*
const depth = 16;
const rows = 16;
const cols = 16;

const arr3D = Array.from({ length: depth }, () =>
  Array.from({ length: rows }, () => Array(cols).fill(1))
);

console.log(arr3D[0][0][0]); // Output: 1
arr3D[0][0][0] = 0; // Change the value at (0, 0, 0) to 0

let chunk = new Chunk(0, 0, 0);
chunk.loadChunk(arr3D, scene);
*/

const chunkManager = new ChunkManager(engine, scene);

// Update the player and stream chunks around its current position.
engine.runRenderLoop(() => {
  player.update(engine.getDeltaTime() / 1000);
  scene.render();
  chunkManager.AllInOneUpdate(
    player.position.x,
    player.position.y,
    player.position.z,
  );
});

window.addEventListener("resize", () => engine.resize());
